// Live change notices over WebSocket (F10, F14, Decision S9). Writes go over
// HTTP; this channel only says what changed, so a client re-reads it.

import { randomBytes } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { Duplex } from 'node:stream'
import { WebSocketServer, type WebSocket } from 'ws'
import { z } from 'zod'
import { PROTOCOL, VERSION } from '../version.js'
import { isDataDoc, type DocChange } from '../store/docs.js'
import type { TimelogChange } from '../store/timelog.js'
import type { AssetChange } from '../store/assets.js'

export type Change = DocChange | TimelogChange | AssetChange

export const MAX_WS_MESSAGE = 64 * 1024
/**
 * What this server offers beyond protocol 1, said in /api/v1/health and the
 * hello. 'data' (S16): it keeps health and coach documents. 'healthSync'
 * (S17): it syncs Google Health for the owner (only when switched on).
 */
export function serverFeatures(cfg: { healthSync: boolean }): string[] {
  return ['data', ...(cfg.healthSync ? ['healthSync'] : [])]
}
const HEARTBEAT_MS = 30_000
const HELLO_TIMEOUT_MS = 10_000

/** Who a connection belongs to; re-checked on every heartbeat so a revoke closes it. */
export interface WsPrincipal { kind: 'session' | 'device' | 'service'; id: string; stillValid: () => boolean }

/**
 * A Views API connection (Decision S14). It never receives document, time-log
 * or asset notices: only view notices its key may read, sent by the views
 * watcher. `sent` remembers the last ETag told per view and board.
 */
export interface ServiceConn { id: string; keyId: string; sent: Map<string, string>; send: (body: unknown) => void }

const helloSchema = z.object({
  type: z.literal('hello'),
  protocol: z.number().int(),
  client: z.enum(['web', 'desktop', 'service']),
  version: z.string().max(40).optional(),
  /** Decision S16: 'data' = this client syncs health and coach documents (older ones never hear of them). */
  features: z.array(z.string().max(20)).max(10).optional(),
})

interface Conn { id: string; ws: WebSocket; principal: WsPrincipal; ready: boolean; alive: boolean; sent: Map<string, string>; data: boolean }

export class SyncHub {
  private readonly wss = new WebSocketServer({ noServer: true, maxPayload: MAX_WS_MESSAGE, perMessageDeflate: false })
  private readonly conns = new Map<string, Conn>()
  private readonly timer: NodeJS.Timeout
  private serviceReady: ((c: ServiceConn) => void) | null = null

  constructor(private readonly info: () => { timeZone: string; features: readonly string[] }) {
    this.timer = setInterval(() => this.heartbeat(), HEARTBEAT_MS)
    this.timer.unref()
  }

  get size(): number { return this.conns.size }

  /** Completes an upgrade the caller has already authenticated. */
  accept(req: IncomingMessage, socket: Duplex, head: Buffer, principal: WsPrincipal): void {
    this.wss.handleUpgrade(req, socket, head, (ws) => this.attach(ws, principal))
  }

  private attach(ws: WebSocket, principal: WsPrincipal): void {
    const conn: Conn = { id: randomBytes(9).toString('base64url'), ws, principal, ready: false, alive: true, sent: new Map(), data: false }
    this.conns.set(conn.id, conn)
    const helloTimer = setTimeout(() => { if (!conn.ready) ws.close(4002, 'hello expected') }, HELLO_TIMEOUT_MS)
    ws.on('pong', () => { conn.alive = true })
    ws.on('close', () => { clearTimeout(helloTimer); this.conns.delete(conn.id) })
    ws.on('error', () => { /* closed below by ws */ })
    ws.on('message', (data, isBinary) => {
      if (isBinary) { ws.close(1003, 'text only'); return }
      let msg: unknown
      try { msg = JSON.parse(data.toString()) } catch { ws.close(1007, 'bad json'); return }
      if (!conn.ready) {
        const hello = helloSchema.safeParse(msg)
        if (!hello.success) { ws.close(4002, 'hello expected'); return }
        if (hello.data.protocol !== PROTOCOL) {
          const older = hello.data.protocol < PROTOCOL
          this.send(ws, {
            type: 'error',
            code: 'protocol',
            message: older
              ? `This server speaks protocol ${PROTOCOL}; update the KRNL0 app.`
              : `This app speaks protocol ${hello.data.protocol}; update the KRNL0 server (krnl0 update or docker compose pull).`,
            serverProtocol: PROTOCOL,
          })
          ws.close(4000, 'protocol')
          return
        }
        conn.ready = true
        conn.data = hello.data.features?.includes('data') === true
        clearTimeout(helloTimer)
        this.send(ws, { type: 'hello', protocol: PROTOCOL, version: VERSION, connectionId: conn.id, timeZone: this.info().timeZone, serverTime: Date.now(), features: this.info().features })
        if (principal.kind === 'service') this.serviceReady?.(this.serviceOf(conn))
        return
      }
      const ping = z.object({ type: z.literal('ping') }).safeParse(msg)
      if (ping.success) this.send(ws, { type: 'pong', at: Date.now() })
    })
  }

  private send(ws: WebSocket, body: unknown): void {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(body))
  }

  /** A change to every app and browser; never to a service (F47). */
  broadcast(change: Change): void {
    const data = change.kind === 'doc' && isDataDoc(change.name)
    for (const c of this.conns.values()) {
      if (!c.ready || c.principal.kind === 'service') continue
      if (data && !c.data) continue // S16: an app that does not sync health never hears of it
      this.send(c.ws, { type: 'change', ...change })
    }
  }

  /** Tells every tab to reload (a new server version is about to run). */
  notify(body: Record<string, unknown>): void {
    for (const c of this.conns.values()) if (c.ready && c.principal.kind !== 'service') this.send(c.ws, body)
  }

  /** Called when a service connection has said hello (the views watcher takes it from there). */
  onServiceReady(fn: (c: ServiceConn) => void): void { this.serviceReady = fn }

  /** The service connections that said hello. */
  services(): ServiceConn[] {
    const out: ServiceConn[] = []
    for (const c of this.conns.values()) if (c.ready && c.principal.kind === 'service') out.push(this.serviceOf(c))
    return out
  }

  private serviceOf(c: Conn): ServiceConn {
    return { id: c.id, keyId: c.principal.id, sent: c.sent, send: (body) => this.send(c.ws, body) }
  }

  private heartbeat(): void {
    for (const c of this.conns.values()) {
      if (!c.principal.stillValid()) { c.ws.close(4001, 'signed out'); continue }
      if (!c.alive) { c.ws.terminate(); continue }
      c.alive = false
      c.ws.ping()
    }
  }

  /** Closes the connections of one session or device right away (revoke). */
  closeFor(kind: WsPrincipal['kind'], id: string): void {
    for (const c of this.conns.values()) if (c.principal.kind === kind && c.principal.id === id) c.ws.close(4001, 'signed out')
  }

  close(): void {
    clearInterval(this.timer)
    for (const c of this.conns.values()) c.ws.close(1001, 'server stopping')
    this.wss.close()
  }
}
