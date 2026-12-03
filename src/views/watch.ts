// Live view notices (F42). Tells each Views API connection when a view it may
// read really changed: after a board write that changes the view, and at the
// view's nextChangeAt (a timer ends, midnight). Works only while a service
// connection is open; with none, it does nothing.

import type { Change, ServiceConn, SyncHub } from '../sync/hub.js'
import type { ServiceKeyStore } from './keys.js'
import { ViewProblem, type ViewsService } from './service.js'

const DEBOUNCE_MS = 250
const MAX_WAIT_MS = 6 * 3600_000

export class ViewsWatcher {
  private debounce: NodeJS.Timeout | null = null
  private clock: NodeJS.Timeout | null = null
  private running: Promise<void> | null = null
  private again = false
  private stopped = false
  /** Connections whose views are known (keyed by their `sent` map): only they get notices. */
  private readonly primed = new WeakSet<Map<string, string>>()

  constructor(
    private readonly hub: SyncHub,
    private readonly keys: ServiceKeyStore,
    private readonly views: ViewsService,
    private readonly now: () => number = Date.now,
  ) {
    hub.onServiceReady((c) => { void this.prime(c) })
  }

  /** A stored change: boards and the boards list can change views. */
  onChange(c: Change): void {
    if (c.kind !== 'doc' || !(c.name === 'boards' || c.name.startsWith('board:'))) return
    if (this.hub.services().length === 0) return
    if (this.debounce) clearTimeout(this.debounce)
    this.debounce = setTimeout(() => { this.debounce = null; void this.check() }, DEBOUNCE_MS)
    this.debounce.unref()
  }

  /** A new connection: remember what it would see now, send nothing. */
  private async prime(c: ServiceConn): Promise<void> {
    await this.forEachView(c, (pair, etag) => { c.sent.set(pair, etag) })
    this.primed.add(c.sent)
    this.plan()
  }

  /** Sends a notice for every view whose ETag moved since the connection last heard. */
  private check(): Promise<void> {
    if (this.running) { this.again = true; return this.running }
    this.running = (async () => {
      do {
        this.again = false
        for (const c of this.hub.services()) {
          // Still learning what it sees: a notice now would be for a change it never missed.
          if (!this.primed.has(c.sent)) continue
          await this.forEachView(c, (pair, etag, view, board) => {
            if (c.sent.get(pair) === etag) return
            c.sent.set(pair, etag)
            c.send({ type: 'change', kind: 'view', view, board, etag })
          })
        }
      } while (this.again && !this.stopped)
    })().finally(() => { this.running = null; this.plan() })
    return this.running
  }

  /** Runs `fn` for each view and board the connection's key may read, with the view's ETag now. */
  private async forEachView(c: ServiceConn, fn: (pair: string, etag: string, view: string, board: string) => void): Promise<void> {
    const key = this.keys.get(c.keyId)
    if (!key) return
    for (const board of this.views.boardsFor(key)) {
      for (const view of key.views) {
        try {
          const built = await this.views.build(view, board.id)
          fn(`${view}|${board.id}`, built.etag, view, board.id)
        } catch (err) {
          if (!(err instanceof ViewProblem)) throw err
        }
      }
    }
  }

  /** Wakes at the earliest moment a watched view changes by itself. */
  private plan(): void {
    if (this.clock) { clearTimeout(this.clock); this.clock = null }
    if (this.stopped || this.hub.services().length === 0) return
    let next = Infinity
    for (const c of this.hub.services()) {
      const key = this.keys.get(c.keyId)
      if (!key) continue
      for (const board of this.views.boardsFor(key)) {
        for (const view of key.views) {
          const at = this.views.cachedNextChange(view, board.id)
          if (at !== null && at < next) next = at
        }
      }
    }
    if (!Number.isFinite(next)) return
    const wait = Math.min(MAX_WAIT_MS, Math.max(1000, next - this.now() + 500))
    this.clock = setTimeout(() => { this.clock = null; void this.check() }, wait)
    this.clock.unref()
  }

  stop(): void {
    this.stopped = true
    if (this.debounce) clearTimeout(this.debounce)
    if (this.clock) clearTimeout(this.clock)
  }
}
