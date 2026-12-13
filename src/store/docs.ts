// Documents with revisions (F9, Decisions S1, S6). The server never reads a
// document beyond its top-level `schemaVersion`.
//
//   <docs>/<file>.r<rev>.json  the body of revision <rev>, as the client sent it
//   <docs>/<file>.meta.json    { rev, schemaVersion, updatedAt, size, deleted }
//
// A write is one atomic step (Decision S11): the new body is written under its
// own revision's name first, then the meta pointer is replaced. A crash between
// the two leaves the old meta pointing at the old body — never a new body under
// an old revision.
//
// History (Decision S15): earlier bodies of each document stay
// (`<file>.r<rev>.json` with rev <= meta.rev), also after a delete, so one bad
// upload can be undone: `restore` writes an old body as a new revision. They
// are thinned over time (S15 amendment, `keptRevisions`): every recent one,
// then one per slot (minute, 10 minutes, hour, day) back to 30 days.
//
//   <docs>/<file>%history.json  when each body was written, its size, and
//                               whether it is held ("pinned"). '%' is never
//                               in a document's own file name.
//
// A deleted document keeps its meta as a tombstone, so a client that was
// offline learns about the delete instead of bringing the document back.

import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { ensureDir, KeyedLock, writeFileAtomic, writeJsonAtomic } from '../fsutil.js'
import { boardSummary, isBlankBoard } from './blank.js'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

/**
 * Which earlier versions of a document stay (Decision S15 as amended
 * 2026-12-13, data-safety F7). A desktop pushes a version about every second
 * while the owner moves things, so "the last 50" covered under a minute.
 */
export const HISTORY_POLICY = {
  /** The newest this many versions of the last `recentMs` all stay. */
  recentMax: 50,
  recentMs: 10 * MIN,
  /** The newest this many versions stay whatever their age (a document left alone for weeks). */
  floor: 10,
  /**
   * Then the newest version of each slot, by age. Slots are aligned to the
   * clock (UTC days) and nest (a minute in 10 minutes in an hour in a day), so
   * the version that survives a slot is also the one the next, wider slot keeps.
   */
  tiers: [
    { within: 10 * MIN, every: MIN },
    { within: DAY, every: 10 * MIN },
    { within: 7 * DAY, every: HOUR },
    { within: 30 * DAY, every: DAY },
  ],
  /** A version held because a wipe was refused or the document was restored or reset over it. */
  pinFor: 30 * DAY,
  pinsMax: 10,
  /** Hard limits per document; only the newest version is above them. */
  maxVersions: 400,
  maxBytes: 256 * 1024 * 1024,
} as const

export type HistoryPolicy = typeof HISTORY_POLICY

/** Most versions an upload may ask to keep with `historyKeep` (S16), and the size of a burst kept whole. */
export const HISTORY_KEEP = HISTORY_POLICY.recentMax

/** One stored version, as the thinning sees it. */
export interface HistoryEntry {
  rev: number
  /** When it was written (ms since 1970). */
  at: number
  size: number
  /** When it was pinned (ms), if it was. */
  pinnedAt?: number
  /** A board's windows and items, for the history list (not used to thin). */
  summary?: Summary | null
}

type Summary = { nodes: number; items: number }

/**
 * Decision S15 (amended): the revisions to keep out of `entries`, judged at
 * `now`. Pure, so a month of edits can be checked without a disk.
 *
 * Order of rules: the newest always stays; then the hard limits win over
 * everything else; within them, pins, the floor, the recent burst and one
 * version per slot stay. When over a limit, the version whose loss leaves the
 * smallest gap in time goes first (dense bursts before the lone version of a
 * week ago), pinned ones last.
 */
export function keptRevisions(entries: readonly HistoryEntry[], now: number, p: HistoryPolicy = HISTORY_POLICY): Set<number> {
  const all = [...entries].sort((a, b) => b.rev - a.rev)
  const keep = new Set<number>()
  const first = all[0]
  if (!first) return keep
  keep.add(first.rev)
  for (const e of all.slice(0, p.floor)) keep.add(e.rev)
  let recent = 0
  for (const e of all) {
    if (recent >= p.recentMax) break
    if (now - e.at < p.recentMs) { keep.add(e.rev); recent++ }
  }
  const pins = all
    .filter((e) => e.pinnedAt !== undefined && now - e.pinnedAt < p.pinFor)
    .sort((a, b) => (b.pinnedAt ?? 0) - (a.pinnedAt ?? 0))
    .slice(0, p.pinsMax)
  const pinned = new Set(pins.map((e) => e.rev))
  for (const r of pinned) keep.add(r)
  const slots = new Set<string>()
  for (const e of all) {
    // Newest first, so the first version seen in a slot is that slot's newest.
    const age = Math.max(0, now - e.at)
    const tier = p.tiers.findIndex((t) => age < t.within)
    const t = p.tiers[tier]
    if (!t) continue
    const slot = `${tier}:${Math.floor(e.at / t.every)}`
    if (!slots.has(slot)) { slots.add(slot); keep.add(e.rev) }
  }

  const kept = all.filter((e) => keep.has(e.rev)) // newest first
  let bytes = kept.reduce((n, e) => n + e.size, 0)
  while (kept.length > 1 && (kept.length > p.maxVersions || bytes > p.maxBytes)) {
    let best = -1
    let bestPin = 0
    let bestGap = 0
    for (let i = 1; i < kept.length; i++) {
      const newer = kept[i - 1]
      const older = kept[i + 1]
      if (!newer) continue
      const gap = older ? newer.at - older.at : Number.POSITIVE_INFINITY
      const pin = pinned.has(kept[i]?.rev ?? -1) ? 1 : 0
      if (best === -1 || pin < bestPin || (pin === bestPin && gap < bestGap)) { best = i; bestPin = pin; bestGap = gap }
    }
    const [gone] = kept.splice(best, 1)
    if (!gone) break
    bytes -= gone.size
    keep.delete(gone.rev)
  }
  return keep
}

const indexSchema = z.object({
  revs: z.record(z.string(), z.object({
    at: z.number(),
    size: z.number(),
    pinnedAt: z.number().optional(),
    summary: z.object({ nodes: z.number(), items: z.number() }).nullable().optional(),
  })),
})
type HistoryIndex = z.infer<typeof indexSchema>['revs']
type IndexEntry = HistoryIndex[string]

const toIndex = (e: HistoryEntry): IndexEntry => ({
  at: e.at,
  size: e.size,
  ...(e.pinnedAt !== undefined ? { pinnedAt: e.pinnedAt } : {}),
  ...(e.summary !== undefined ? { summary: e.summary } : {}),
})

export const DOC_NAME = /^[A-Za-z0-9][A-Za-z0-9:._-]{0,127}$/

/**
 * Decision S16: data documents (the owner's health and the coach's log). The
 * app merges them itself; only clients that say so at hello hear about them,
 * and only a purge deletes them (an older app would read a missing file as a
 * delete). The server still reads nothing inside them.
 */
export const isDataDoc = (name: string): boolean => name.startsWith('health:') || name.startsWith('coach:')
export const MAX_DOC_BYTES = 20 * 1024 * 1024

const metaSchema = z.object({
  rev: z.number().int().min(0),
  schemaVersion: z.number().nullable(),
  updatedAt: z.string(),
  size: z.number().int().min(0),
  deleted: z.boolean().optional(),
})
export type DocMeta = z.infer<typeof metaSchema>

export interface DocChange { kind: 'doc'; name: string; rev: number; deleted: boolean; by: string | null }

export type PutResult =
  | { ok: true; rev: number }
  | { ok: false; reason: 'conflict'; rev: number; body: unknown; deleted: boolean }
  | { ok: false; reason: 'schema'; storedSchemaVersion: number }
  | { ok: false; reason: 'invalid'; message: string }
  /** Decision S15: an empty board would replace a board with content, and the device did not say it means it. */
  | { ok: false; reason: 'wipe'; rev: number; body: unknown }

/** How an upload describes itself (the `X-KRNL0-Intent` header). */
export interface PutOptions {
  intent?: string | null
  /** Decision S16: keep only the newest this many bodies, the current one included (`X-KRNL0-History: latest` = 1), instead of S15's spread. */
  historyKeep?: number
}

export interface Revision {
  rev: number
  updatedAt: string
  size: number
  deleted: boolean
  summary: { nodes: number; items: number } | null
}

export type RestoreResult =
  | { ok: true; rev: number }
  | { ok: false; reason: 'missing' }

export type DeleteResult =
  | { ok: true; rev: number }
  | { ok: false; reason: 'conflict'; rev: number; body: unknown; deleted: boolean }
  | { ok: false; reason: 'missing' }

/** ':' is not allowed in Windows file names. */
const fileOf = (name: string): string => name.replace(/:/g, '%3A')
const nameOf = (file: string): string => file.replace(/%3A/g, ':')

export class DocStore {
  private readonly lock = new KeyedLock()

  constructor(
    private readonly dir: string,
    private readonly onChange: (c: DocChange) => void = () => {},
    private readonly now: () => Date = () => new Date(),
  ) {
    ensureDir(dir)
  }

  private bodyPath(name: string, rev: number): string { return join(this.dir, `${fileOf(name)}.r${rev}.json`) }
  /** Before revision-named bodies (not released, kept for safety). */
  private legacyBodyPath(name: string): string { return join(this.dir, `${fileOf(name)}.json`) }
  private metaPath(name: string): string { return join(this.dir, `${fileOf(name)}.meta.json`) }
  private indexPath(name: string): string { return join(this.dir, `${fileOf(name)}%history.json`) }

  /** The history index; empty when missing or damaged (times then come from the files). */
  private readIndex(name: string): HistoryIndex {
    try {
      const p = this.indexPath(name)
      return existsSync(p) ? indexSchema.parse(JSON.parse(readFileSync(p, 'utf8'))).revs : {}
    } catch { return {} }
  }

  private writeIndex(name: string, revs: HistoryIndex): void {
    try { writeJsonAtomic(this.indexPath(name), { revs }) } catch { /* best effort: times fall back to the files */ }
  }

  /** Time and size of a body: from the index, else from the file. Null when the body is gone. */
  private entryOf(name: string, rev: number, index: HistoryIndex): HistoryEntry | null {
    const known = index[String(rev)]
    if (known) return { rev, ...known }
    try {
      const st = statSync(this.bodyPath(name, rev))
      return { rev, at: st.mtimeMs, size: st.size }
    } catch { return null }
  }

  /**
   * Hold revision `rev` (S15 amendment): a refused wipe, a reset or a restore
   * puts something over it. Once an hour at most, so a device retrying a
   * refused wipe does not write on every try.
   */
  private pin(name: string, rev: number): void {
    const index = this.readIndex(name)
    const e = this.entryOf(name, rev, index)
    if (!e) return
    const now = this.now().getTime()
    if (e.pinnedAt !== undefined && now - e.pinnedAt < HOUR) return
    index[String(rev)] = toIndex({ ...e, pinnedAt: now })
    this.writeIndex(name, index)
  }

  meta(name: string): DocMeta | null {
    const p = this.metaPath(name)
    if (!existsSync(p)) return null
    return metaSchema.parse(JSON.parse(readFileSync(p, 'utf8')))
  }

  list(): Array<DocMeta & { name: string }> {
    if (!existsSync(this.dir)) return []
    return readdirSync(this.dir)
      .filter((f) => f.endsWith('.meta.json'))
      .map((f) => nameOf(f.slice(0, -'.meta.json'.length)))
      .filter((n) => DOC_NAME.test(n))
      .sort()
      .flatMap((name) => {
        const m = this.meta(name)
        return m ? [{ name, ...m }] : []
      })
  }

  /** The stored JSON text, or null when missing or deleted. */
  getText(name: string): { meta: DocMeta; text: string } | null {
    const meta = this.meta(name)
    if (!meta || meta.deleted) return null
    const p = this.bodyPath(name, meta.rev)
    if (existsSync(p)) return { meta, text: readFileSync(p, 'utf8') }
    const legacy = this.legacyBodyPath(name)
    if (existsSync(legacy)) return { meta, text: readFileSync(legacy, 'utf8') }
    return null
  }

  private current(name: string): { rev: number; body: unknown; deleted: boolean } {
    const meta = this.meta(name)
    if (!meta) return { rev: 0, body: null, deleted: false }
    if (meta.deleted) return { rev: meta.rev, body: null, deleted: true }
    const got = this.getText(name)
    return { rev: meta.rev, body: got ? (JSON.parse(got.text) as unknown) : null, deleted: false }
  }

  put(name: string, baseRev: number, body: unknown, by: string | null = null, opts: PutOptions = {}): Promise<PutResult> {
    if (!DOC_NAME.test(name)) return Promise.resolve({ ok: false, reason: 'invalid', message: 'Bad document name.' })
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return Promise.resolve({ ok: false, reason: 'invalid', message: 'A document must be a JSON object.' })
    }
    const text = JSON.stringify(body)
    if (Buffer.byteLength(text) > MAX_DOC_BYTES) return Promise.resolve({ ok: false, reason: 'invalid', message: 'The document is too large.' })
    const incoming = (body as Record<string, unknown>).schemaVersion
    const incomingSv = typeof incoming === 'number' && Number.isFinite(incoming) ? incoming : null

    return this.lock.run(name, () => {
      const meta = this.meta(name)
      const rev = meta?.rev ?? 0
      if (baseRev !== rev) {
        const cur = this.current(name)
        return { ok: false, reason: 'conflict', rev: cur.rev, body: cur.body, deleted: cur.deleted } satisfies PutResult
      }
      const stored = meta && !meta.deleted ? meta.schemaVersion : null
      if (stored !== null && (incomingSv === null || incomingSv < stored)) {
        return { ok: false, reason: 'schema', storedSchemaVersion: stored } satisfies PutResult
      }
      // Decision S15: one device must not empty a board everywhere by accident
      // (a damaged file read as a new board). Only a device that says so may.
      if (name.startsWith('board:') && opts.intent !== 'empty' && meta && !meta.deleted && isBlankBoard(body)) {
        const cur = this.current(name)
        if (cur.body !== null && !isBlankBoard(cur.body)) {
          this.pin(name, cur.rev)
          return { ok: false, reason: 'wipe', rev: cur.rev, body: cur.body } satisfies PutResult
        }
      }
      if (opts.intent === 'empty' && meta && !meta.deleted) this.pin(name, rev)
      const next = rev + 1
      const keep = opts.historyKeep === undefined ? undefined : Math.max(1, Math.min(HISTORY_KEEP, opts.historyKeep))
      this.writeRevision(name, next, text, incomingSv, keep, name.startsWith('board:') ? boardSummary(body) : null)
      this.onChange({ kind: 'doc', name, rev: next, deleted: false, by })
      return { ok: true, rev: next } satisfies PutResult
    })
  }

  /** `keep`: only the newest this many bodies (S16); otherwise S15's spread. */
  private writeRevision(name: string, next: number, text: string, schemaVersion: number | null, keep: number | undefined, summary: Summary | null): void {
    const now = this.now()
    const size = Buffer.byteLength(text)
    writeFileAtomic(this.bodyPath(name, next), text)
    writeJsonAtomic(this.metaPath(name), { rev: next, schemaVersion, updatedAt: now.toISOString(), size } satisfies DocMeta)
    this.pruneHistory(name, next, { at: now.getTime(), size, summary }, keep)
  }

  /** Decision S15: the stored revisions of a document, newest first. */
  history(name: string): Revision[] {
    if (!DOC_NAME.test(name)) return []
    const meta = this.meta(name)
    if (!meta) return []
    const out: Revision[] = []
    const index = this.readIndex(name)
    if (meta.deleted) out.push({ rev: meta.rev, updatedAt: meta.updatedAt, size: 0, deleted: true, summary: null })
    for (const rev of this.bodyRevs(name).sort((a, b) => b - a)) {
      if (rev > meta.rev) continue
      const p = this.bodyPath(name, rev)
      let size = 0
      let updatedAt = meta.updatedAt
      let summary: Revision['summary'] = null
      try {
        const st = statSync(p)
        size = st.size
        const known = index[String(rev)]
        if (rev !== meta.rev || meta.deleted) updatedAt = new Date(known?.at ?? st.mtimeMs).toISOString()
        // The index holds the summary, so a long history is not read body by body.
        if (known?.summary !== undefined) summary = known.summary
        else summary = name.startsWith('board:') ? boardSummary(JSON.parse(readFileSync(p, 'utf8'))) : null
      } catch { continue }
      out.push({ rev, updatedAt, size, deleted: false, summary })
    }
    return out
  }

  /**
   * Decision S15: bring revision `rev` back as a new revision (never moves a
   * document backwards: devices ignore a revision lower than the one they have).
   */
  restore(name: string, rev: number, by: string | null = null): Promise<RestoreResult> {
    if (!DOC_NAME.test(name)) return Promise.resolve({ ok: false, reason: 'missing' })
    return this.lock.run(name, () => {
      const meta = this.meta(name)
      const p = this.bodyPath(name, rev)
      if (!meta || rev > meta.rev || !existsSync(p)) return { ok: false, reason: 'missing' } satisfies RestoreResult
      const text = readFileSync(p, 'utf8')
      let sv: number | null = null
      let parsed: unknown
      try {
        parsed = JSON.parse(text)
        const v = (parsed as Record<string, unknown>).schemaVersion
        sv = typeof v === 'number' && Number.isFinite(v) ? v : null
      } catch { return { ok: false, reason: 'missing' } satisfies RestoreResult }
      // The version being covered stays (S15 amendment), so a restore can be undone.
      const covered = meta.deleted ? Math.max(0, ...this.bodyRevs(name).filter((r) => r <= meta.rev)) : meta.rev
      if (covered > 0) this.pin(name, covered)
      const next = meta.rev + 1
      this.writeRevision(name, next, text, sv, undefined, name.startsWith('board:') ? boardSummary(parsed) : null)
      this.onChange({ kind: 'doc', name, rev: next, deleted: false, by })
      return { ok: true, rev: next } satisfies RestoreResult
    })
  }

  delete(name: string, baseRev: number, by: string | null = null): Promise<DeleteResult> {
    if (!DOC_NAME.test(name)) return Promise.resolve({ ok: false, reason: 'missing' })
    return this.lock.run(name, () => {
      const meta = this.meta(name)
      if (!meta || meta.deleted) return { ok: false, reason: 'missing' } satisfies DeleteResult
      if (baseRev !== meta.rev) {
        const cur = this.current(name)
        return { ok: false, reason: 'conflict', rev: cur.rev, body: cur.body, deleted: cur.deleted } satisfies DeleteResult
      }
      const next = meta.rev + 1
      // Tombstone first, then remove the bodies: a crash in between leaves a
      // deleted document with a stray file, never a live one without a body.
      writeJsonAtomic(this.metaPath(name), { rev: next, schemaVersion: meta.schemaVersion, updatedAt: this.now().toISOString(), size: 0, deleted: true } satisfies DocMeta)
      // The bodies stay as history (Decision S15): a deleted board can be restored.
      this.onChange({ kind: 'doc', name, rev: next, deleted: true, by })
      return { ok: true, rev: next } satisfies DeleteResult
    })
  }

  /**
   * Decision S16: the owner's forget. Removes every body of a deleted
   * document (its history too); the tombstone meta stays so devices learn of
   * the delete. Returns how many bodies went. A live document is left alone.
   */
  purge(name: string): Promise<number> {
    if (!DOC_NAME.test(name)) return Promise.resolve(0)
    return this.lock.run(name, () => {
      const meta = this.meta(name)
      if (meta && !meta.deleted) return 0
      let n = 0
      for (const r of this.bodyRevs(name)) { rmSync(this.bodyPath(name, r), { force: true }); n++ }
      rmSync(this.legacyBodyPath(name), { force: true })
      rmSync(this.indexPath(name), { force: true })
      return n
    })
  }

  /** The revisions of a document that have a body file. */
  private bodyRevs(name: string): number[] {
    const prefix = `${fileOf(name)}.`
    let files: string[] = []
    try { files = readdirSync(this.dir) } catch { return [] }
    const revs: number[] = []
    for (const f of files) {
      if (!f.startsWith(prefix)) continue
      const m = /^r(\d+)\.json$/.exec(f.slice(prefix.length))
      if (m) revs.push(Number(m[1]))
    }
    return revs
  }

  /**
   * Records the new body `current` and thins the bodies up to it (best
   * effort): S15's spread (`keptRevisions`), or only the newest `keep` (S16,
   * no index: those documents are written every minute and never restored).
   * Drops the pre-revision body. Runs on every write; no timers.
   */
  private pruneHistory(name: string, current: number, added: Omit<HistoryEntry, 'rev'>, keep?: number): void {
    const revs = this.bodyRevs(name).filter((r) => r <= current)
    if (keep !== undefined) {
      for (const r of revs.sort((a, b) => b - a).slice(keep)) rmSync(this.bodyPath(name, r), { force: true })
      rmSync(this.indexPath(name), { force: true })
    } else {
      const index = this.readIndex(name)
      index[String(current)] = toIndex({ rev: current, ...added })
      const entries = revs.flatMap((r) => { const e = this.entryOf(name, r, index); return e ? [e] : [] })
      const kept = keptRevisions(entries, added.at)
      const next: HistoryIndex = {}
      for (const e of entries) {
        if (kept.has(e.rev)) next[String(e.rev)] = toIndex(e)
        else rmSync(this.bodyPath(name, e.rev), { force: true })
      }
      this.writeIndex(name, next)
    }
    rmSync(this.legacyBodyPath(name), { force: true })
  }

  /**
   * On start: remove bodies written by a crash before their meta flipped
   * (a revision newer than the meta, or of a document with no meta). Older
   * bodies are history and stay (Decision S15).
   */
  sweep(): number {
    let removed = 0
    let files: string[] = []
    try { files = readdirSync(this.dir) } catch { return 0 }
    for (const f of files) {
      const m = /^(.+)\.r(\d+)\.json$/.exec(f)
      if (!m) continue
      const name = nameOf(m[1] ?? '')
      let meta: DocMeta | null = null
      try { meta = DOC_NAME.test(name) ? this.meta(name) : null } catch { continue } // a damaged meta: keep everything
      if (!meta || Number(m[2]) > meta.rev) {
        rmSync(join(this.dir, f), { force: true })
        removed++
      }
    }
    return removed
  }
}
