// The server's Google Health sync (Decision S17). The syncing itself is the
// KRNL0 app's own code: engine/health.mjs from the web bundle (as S14 loads
// views.mjs). This file holds the schedule, the sealed sign-in, a fetch that
// reaches only Google, and the writes (through the document store, merged by
// the engine on a conflict). It reads nothing inside the documents itself.

import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import type { DocStore } from '../store/docs.js'
import { writeJsonAtomic } from '../fsutil.js'
import { log } from '../log.js'
import { SigninStore, type signinSchema } from './signin.js'

/** The engine this server speaks (HEALTH_ENGINE in the app's module). */
export const HEALTH_ENGINE = 1
export const EVERY_MS = 15 * 60_000
export const SESSION_EVERY_MS = 5 * 60_000
/** A session hint lapses by itself (a laptop that crashed mid-session). */
export const HINT_MS = 3 * 3600_000
const TICK_MS = 60_000
/** The only hosts the syncer's fetch reaches (S17). */
export const GOOGLE_HOSTS = new Set(['oauth2.googleapis.com', 'health.googleapis.com'])

interface EngineResult { ok: boolean; message: string; needsSignIn: boolean; writes: Array<{ name: string; body: unknown }>; state: unknown }
export interface HealthEngine {
  serverSync(input: {
    readDoc: (name: string) => unknown; state: unknown; fetch: typeof fetch; client: { id: string; secret: string }
    refreshToken: string; scopes: readonly string[]; now: number; timeZone: string; sleep?: (ms: number) => Promise<void>
  }): Promise<EngineResult>
  mergeDataDoc(name: string, a: unknown, b: unknown): unknown
  /** A forget that arrived after the sync read Google wins (absent in older engines). */
  beforeWrite?(name: string, body: unknown, readDoc: (name: string) => unknown): unknown
}

type EngineState = { ok: true; mod: HealthEngine; mtime: number } | { ok: false; message: string }

/** Loads engine/health.mjs from the web bundle; re-checks the file at most every 30 s. */
export class HealthEngineLoader {
  private state: EngineState | null = null
  private checkedAt = 0
  constructor(private readonly webDir: () => string | null) {}

  peek(): EngineState | null { return this.state }

  async get(now = Date.now()): Promise<EngineState> {
    if (this.state && now - this.checkedAt < 30_000) return this.state
    this.checkedAt = now
    const web = this.webDir()
    if (!web) return (this.state = { ok: false, message: 'This server has no KRNL0 web bundle, so it cannot sync health.' })
    const file = join(web, 'engine', 'health.mjs')
    let mtime = 0
    try { mtime = statSync(file).mtimeMs } catch {
      return (this.state = { ok: false, message: 'The KRNL0 web bundle has no health engine: update the server.' })
    }
    if (this.state?.ok && this.state.mtime === mtime) return this.state
    try {
      const mod = (await import(`${pathToFileURL(file).href}?v=${Math.round(mtime)}`)) as Record<string, unknown>
      if (mod.HEALTH_ENGINE !== HEALTH_ENGINE) return (this.state = { ok: false, message: `The web bundle's health engine is version ${String(mod.HEALTH_ENGINE)}, this server's ${HEALTH_ENGINE}: update both together.` })
      if (typeof mod.serverSync !== 'function' || typeof mod.mergeDataDoc !== 'function') return (this.state = { ok: false, message: 'The health engine in the web bundle is incomplete.' })
      return (this.state = { ok: true, mod: mod as unknown as HealthEngine, mtime })
    } catch (err) {
      return (this.state = { ok: false, message: `The health engine could not be loaded: ${err instanceof Error ? err.message : String(err)}` })
    }
  }
}

const runStateSchema = z.object({
  lastRunAt: z.string().nullable().default(null),
  ok: z.boolean().nullable().default(null),
  message: z.string().nullable().default(null),
  needsSignIn: z.boolean().default(false),
  sessionUntil: z.number().nullable().default(null),
  engineState: z.unknown().optional(),
})
type RunState = z.infer<typeof runStateSchema>

export interface HealthSyncStatus {
  on: boolean
  /** null when the engine works; else why not. */
  engineProblem: string | null
  signedIn: boolean
  mode: 'shared' | 'own' | null
  needsSignIn: boolean
  lastRunAt: string | null
  ok: boolean | null
  /** The last run's words (no sign-in details: they never leave the sealed file). */
  message: string | null
  sessionUntil: string | null
  nextRunAt: string | null
  running: boolean
}

export interface HealthSyncerDeps {
  on: () => boolean
  timeZone: () => string
  docs: DocStore
  stateDir: string
  loader: HealthEngineLoader
  fetch?: typeof fetch
  now?: () => number
  sleep?: (ms: number) => Promise<void>
}

/** A fetch that reaches only Google's token and Health hosts (S17). */
export function googleOnly(f: typeof fetch): typeof fetch {
  return ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    if (url.protocol !== 'https:' || !GOOGLE_HOSTS.has(url.hostname)) return Promise.reject(new Error(`The health engine may only reach Google (asked for ${url.hostname}).`))
    // a redirect would leave Google's hosts unchecked: refused
    return f(input, { ...init, redirect: 'error' })
  }) as typeof fetch
}

export class HealthSyncer {
  readonly signin: SigninStore
  private readonly runFile: string
  private timer: NodeJS.Timeout | null = null
  private busy: Promise<HealthSyncStatus> | null = null

  constructor(private readonly deps: HealthSyncerDeps) {
    this.signin = new SigninStore(deps.stateDir)
    this.runFile = join(deps.stateDir, 'health-sync.json')
  }

  private now(): number { return this.deps.now?.() ?? Date.now() }

  private readRun(): RunState {
    try { return runStateSchema.parse(existsSync(this.runFile) ? JSON.parse(readFileSync(this.runFile, 'utf8')) : {}) } catch { return runStateSchema.parse({}) }
  }

  private writeRun(next: RunState): void { writeJsonAtomic(this.runFile, next) }

  private sessionActive(run: RunState, now: number): boolean { return run.sessionUntil !== null && run.sessionUntil > now }

  private nextRunAt(run: RunState, now: number): number | null {
    if (!this.deps.on() || !this.signin.has() || run.needsSignIn) return null
    const last = run.lastRunAt ? Date.parse(run.lastRunAt) : 0
    return last + (this.sessionActive(run, now) ? SESSION_EVERY_MS : EVERY_MS)
  }

  status(): HealthSyncStatus {
    const now = this.now()
    const run = this.readRun()
    const s = this.signin.read()
    const engine = this.deps.loader.peek()
    const next = this.nextRunAt(run, now)
    return {
      on: this.deps.on(),
      engineProblem: engine && !engine.ok ? engine.message : null,
      signedIn: !!s,
      mode: s?.mode ?? null,
      needsSignIn: run.needsSignIn,
      lastRunAt: run.lastRunAt,
      ok: run.ok,
      message: run.message,
      sessionUntil: this.sessionActive(run, now) ? new Date(run.sessionUntil!).toISOString() : null,
      nextRunAt: next !== null ? new Date(Math.max(next, now)).toISOString() : null,
      running: this.busy !== null,
    }
  }

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => { void this.tick() }, TICK_MS)
    this.timer.unref()
    setTimeout(() => { void this.tick() }, 5_000).unref()
  }

  stop(): void { if (this.timer) clearInterval(this.timer); this.timer = null }

  /** Runs when due (the timer, a hint). */
  async tick(): Promise<void> {
    const next = this.nextRunAt(this.readRun(), this.now())
    if (next !== null && next <= this.now()) await this.run()
  }

  /** The owner's app hands its Google sign-in over (S17 point 3). */
  setSignin(v: z.infer<typeof signinSchema>): HealthSyncStatus {
    this.signin.write(v, new Date(this.now()))
    const run = this.readRun()
    this.writeRun({ ...run, needsSignIn: false, message: null, ok: null })
    setTimeout(() => { void this.run() }, 10).unref()
    return this.status()
  }

  clearSignin(): HealthSyncStatus {
    this.signin.clear()
    const run = this.readRun()
    this.writeRun({ ...run, needsSignIn: false, sessionUntil: null })
    return this.status()
  }

  /** A computer's session started (sync every 5 minutes) or ended. Lapses by itself after 3 hours. */
  hint(running: boolean): HealthSyncStatus {
    const now = this.now()
    const run = this.readRun()
    this.writeRun({ ...run, sessionUntil: running ? now + HINT_MS : null })
    if (running) setTimeout(() => { void this.tick() }, 10).unref()
    return this.status()
  }

  /** One sync now (shared with one already running). */
  run(): Promise<HealthSyncStatus> {
    if (this.busy) return this.busy
    this.busy = this.runOnce().finally(() => { this.busy = null })
    return this.busy
  }

  private async runOnce(): Promise<HealthSyncStatus> {
    const run = this.readRun()
    const signin = this.signin.read()
    if (!this.deps.on() || !signin) return this.status()
    const engine = await this.deps.loader.get(this.now())
    if (!engine.ok) {
      this.writeRun({ ...run, lastRunAt: new Date(this.now()).toISOString(), ok: false, message: engine.message })
      return this.status()
    }
    const startedAt = this.now()
    let result: EngineResult
    try {
      result = await engine.mod.serverSync({
        readDoc: (name) => this.readDoc(name),
        state: run.engineState ?? null,
        fetch: googleOnly(this.deps.fetch ?? fetch),
        client: { id: signin.clientId, secret: signin.clientSecret },
        refreshToken: signin.refreshToken,
        scopes: signin.scopes,
        now: startedAt,
        timeZone: this.deps.timeZone(),
        ...(this.deps.sleep ? { sleep: this.deps.sleep } : {}),
      })
    } catch (err) {
      result = { ok: false, message: err instanceof Error ? err.message : String(err), needsSignIn: false, writes: [], state: run.engineState ?? null }
    }
    let written = 0
    for (const w of result.writes) if (await this.write(engine.mod, w.name, w.body)) written++
    if (result.needsSignIn) this.signin.clear() // Google ended it: never tried again with it
    const fresh = this.readRun()
    this.writeRun({
      ...fresh,
      lastRunAt: new Date(startedAt).toISOString(), ok: result.ok, message: result.message,
      needsSignIn: result.needsSignIn, engineState: result.state,
    })
    log.info('Health sync', { ok: result.ok, documents: written, needsSignIn: result.needsSignIn })
    return this.status()
  }

  private readDoc(name: string): unknown {
    const t = this.deps.docs.getText(name)
    try { return t ? JSON.parse(t.text) as unknown : null } catch { return null }
  }

  /** Writes one document, merged with what a computer wrote meanwhile (no history: S16). */
  private async write(engine: HealthEngine, name: string, bodyIn: unknown): Promise<boolean> {
    for (let round = 0; round < 6; round++) {
      const body = engine.beforeWrite ? engine.beforeWrite(name, bodyIn, (n) => this.readDoc(n)) : bodyIn
      if (typeof body !== 'object' || body === null) return false
      const meta = this.deps.docs.meta(name)
      const t = meta && !meta.deleted ? this.deps.docs.getText(name) : null
      let cur: unknown = null
      try { cur = t ? JSON.parse(t.text) as unknown : null } catch { cur = null }
      const merged = cur ? engine.mergeDataDoc(name, cur, body) : body
      if (typeof merged !== 'object' || merged === null) return false
      if (cur && JSON.stringify(cur) === JSON.stringify(merged)) return false
      const r = await this.deps.docs.put(name, meta?.rev ?? 0, merged, null, { historyKeep: 1 })
      if (r.ok) return true
      if (r.reason !== 'conflict') return false
    }
    return false
  }
}
