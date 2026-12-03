// Builds Views API views (Decision S14). The board logic is the KRNL0 app's
// own: engine/views.mjs from the web bundle, loaded here and reloaded when
// the bundle changes. This file only finds the board, caches the result,
// checks it against the version-1 schema and gives it an ETag.

import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import type { DocStore } from '../store/docs.js'
import { log } from '../log.js'
import { viewSchema } from './schema.js'
import { VIEW_NAMES, type ServiceKey, type ViewName } from './keys.js'

/** The views API this server speaks (VIEWS_API in the app's views module). */
export const VIEWS_API = 1

export interface BoardRef { id: string; name: string }

/** What the server uses from engine/views.mjs. */
export interface ViewsModule {
  boardFromDoc(body: unknown): unknown
  buildView(view: ViewName, board: unknown, opts: { nowMs: number; timeZone: string; board: BoardRef }): Record<string, unknown>
}

export type ModuleState =
  | { ok: true; mod: ViewsModule; mtime: number }
  | { ok: false; problem: 'no-web' | 'no-module' | 'mismatch' | 'broken'; message: string }

const CHECK_EVERY_MS = 30_000

/**
 * Loads engine/views.mjs from the web bundle. Whoever controls the web folder
 * runs code here: only the owner sets it, and released bundles are
 * hash-checked (threat model).
 */
export class ViewsLoader {
  private state: ModuleState | null = null
  private checkedAt = 0
  private loading: Promise<ModuleState> | null = null

  constructor(private readonly webDir: () => string | null) {}

  /** The module, or why there is none. Re-checks the file at most every 30 s. */
  async get(now = Date.now()): Promise<ModuleState> {
    if (this.state && now - this.checkedAt < CHECK_EVERY_MS) return this.state
    if (this.loading) return this.loading
    this.loading = this.load(now).finally(() => { this.loading = null })
    return this.loading
  }

  peek(): ModuleState | null { return this.state }

  private async load(now: number): Promise<ModuleState> {
    this.checkedAt = now
    const web = this.webDir()
    if (!web) return (this.state = { ok: false, problem: 'no-web', message: 'This server has no KRNL0 web bundle, so it cannot build views.' })
    const file = join(web, 'engine', 'views.mjs')
    let mtime = 0
    try { mtime = statSync(file).mtimeMs } catch {
      return (this.state = { ok: false, problem: 'no-module', message: 'The KRNL0 web bundle is older than this server: update the server to build views.' })
    }
    if (this.state?.ok && this.state.mtime === mtime) return this.state
    try {
      // The query makes a changed bundle load as a new module.
      const mod = (await import(`${pathToFileURL(file).href}?v=${Math.round(mtime)}`)) as Record<string, unknown>
      if (mod.VIEWS_API !== VIEWS_API) {
        return (this.state = { ok: false, problem: 'mismatch', message: `The web bundle speaks views API ${String(mod.VIEWS_API)}, this server ${VIEWS_API}: update both together.` })
      }
      if (typeof mod.buildView !== 'function' || typeof mod.boardFromDoc !== 'function') {
        return (this.state = { ok: false, problem: 'broken', message: 'The views module in the web bundle is incomplete.' })
      }
      return (this.state = { ok: true, mod: mod as unknown as ViewsModule, mtime })
    } catch (err) {
      return (this.state = { ok: false, problem: 'broken', message: `The views module could not be loaded: ${err instanceof Error ? err.message : String(err)}` })
    }
  }
}

export class ViewProblem extends Error {
  constructor(readonly code: 'not-allowed' | 'not-found' | 'no-module' | 'view-broken', message: string) { super(message) }
}

export interface Built {
  view: ViewName
  boardId: string
  /** The view as sent. */
  text: string
  /** Quoted strong ETag over everything but generatedAt. */
  etag: string
  nextChangeAt: number
}

interface CacheEntry extends Built { rev: number; listRev: number; moduleMtime: number }

const CACHE_MAX = 64

const boardsListOf = (body: unknown): BoardRef[] => {
  const list = (body as { boards?: unknown } | null)?.boards
  if (!Array.isArray(list)) return []
  const out: BoardRef[] = []
  for (const b of list) {
    const id = (b as { id?: unknown } | null)?.id
    const name = (b as { name?: unknown } | null)?.name
    if (typeof id === 'string' && id) out.push({ id, name: typeof name === 'string' && name.trim() ? name.trim().slice(0, 200) : 'Board' })
  }
  return out
}

export class ViewsService {
  private readonly cache = new Map<string, CacheEntry>()
  private warnedBroken = 0

  constructor(private readonly o: { docs: DocStore; loader: ViewsLoader; timeZone: string; now?: () => number }) {}

  private now(): number { return (this.o.now ?? Date.now)() }

  /** The boards in the owner's boards list, in its order. */
  boards(): BoardRef[] {
    const got = this.o.docs.getText('boards')
    if (!got) return []
    try { return boardsListOf(JSON.parse(got.text)) } catch { return [] }
  }

  /** The boards a key may read: its own list (those that exist), or the first board. */
  boardsFor(key: ServiceKey): BoardRef[] {
    const all = this.boards()
    if (key.boards.length === 0) return all.slice(0, 1)
    return key.boards.flatMap((id) => all.filter((b) => b.id === id))
  }

  /** A view a key asked for; ViewProblem when it may not or cannot have it. */
  async viewFor(key: ServiceKey, view: string, boardId: string | null): Promise<Built> {
    if (!(VIEW_NAMES as readonly string[]).includes(view)) throw new ViewProblem('not-found', 'No such view.')
    if (!key.views.includes(view as ViewName)) throw new ViewProblem('not-allowed', 'This key may not read this view.')
    const allowed = this.boardsFor(key)
    const board = boardId === null ? allowed[0] : allowed.find((b) => b.id === boardId)
    // A board the key may not read answers like one that does not exist.
    if (!board) throw new ViewProblem('not-found', 'No such board.')
    return this.build(view as ViewName, board.id)
  }

  /** Builds (or reuses) one view of one board. */
  async build(view: ViewName, boardId: string): Promise<Built> {
    const state = await this.o.loader.get()
    if (!state.ok) throw new ViewProblem('no-module', state.message)
    const now = this.now()
    const doc = this.o.docs.getText(`board:${boardId}`)
    if (!doc) throw new ViewProblem('not-found', 'No such board.')
    const listRev = this.o.docs.meta('boards')?.rev ?? 0
    const cacheKey = `${view}|${boardId}`
    const hit = this.cache.get(cacheKey)
    if (hit && hit.rev === doc.meta.rev && hit.listRev === listRev && hit.moduleMtime === state.mtime && now < hit.nextChangeAt) return hit

    const ref = this.boards().find((b) => b.id === boardId) ?? { id: boardId, name: 'Board' }
    let out: Record<string, unknown>
    try {
      const board = state.mod.boardFromDoc(JSON.parse(doc.text))
      if (!board) throw new Error('not a board')
      out = state.mod.buildView(view, board, { nowMs: now, timeZone: this.o.timeZone, board: ref })
    } catch (err) {
      this.warnBroken(`could not be built: ${err instanceof Error ? err.message : String(err)}`, view)
      throw new ViewProblem('view-broken', 'This view could not be built. Update the KRNL0 server.')
    }
    const checked = viewSchema.safeParse(out)
    if (!checked.success) {
      const first = checked.error.issues[0]
      this.warnBroken(`does not match version 1 at ${first?.path.join('.') ?? '?'}`, view)
      throw new ViewProblem('view-broken', 'This view does not match what this server promises. Update the KRNL0 server.')
    }
    const { generatedAt: _g, ...stable } = checked.data
    const etag = `"v1-${createHash('sha256').update(JSON.stringify(stable)).digest('base64url').slice(0, 27)}"`
    const next = Date.parse(checked.data.nextChangeAt)
    const entry: CacheEntry = {
      view,
      boardId,
      text: JSON.stringify(checked.data),
      etag,
      // nextChangeAt is written to the second: the change itself may come up to
      // a second later (a timer started at :12.8 ends at :37.8), so the view is
      // kept until that second is over, never past it.
      nextChangeAt: Number.isFinite(next) ? Math.max(next + 1000, now + 1000) : now + 60_000,
      rev: doc.meta.rev,
      listRev,
      moduleMtime: state.mtime,
    }
    this.cache.delete(cacheKey)
    this.cache.set(cacheKey, entry)
    if (this.cache.size > CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string)
    return entry
  }

  /** When the last built copy of a view changes by itself, or null if it was never built. */
  cachedNextChange(view: ViewName, boardId: string): number | null {
    return this.cache.get(`${view}|${boardId}`)?.nextChangeAt ?? null
  }

  /** A broken views module is logged at most once an hour (no view content: NF15). */
  private warnBroken(what: string, view: string): void {
    const now = this.now()
    if (now - this.warnedBroken < 3600_000) return
    this.warnedBroken = now
    log.warn(`A view ${what}`, { view })
  }
}
