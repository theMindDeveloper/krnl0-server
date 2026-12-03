// Views API (requirements views-api.md F33–F48, Decision S14).

import { afterEach, describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { browserLogin, claim, nextMessage, opened, pair, startTestServer, type Json, type TestServer } from './helpers.js'

const WEB = resolve(__dirname, 'fixtures', 'views-web')

let server: TestServer | null = null
afterEach(async () => {
  await server?.stop()
  server = null
})

interface Owner { token: string; auth: Record<string, string> }

async function viewsServer(env: Record<string, string> = {}): Promise<{ s: TestServer; owner: Owner }> {
  server = await startTestServer({ KRNL0_VIEWS_API: 'on', KRNL0_WEB_DIR: WEB, ...env })
  await claim(server)
  const { token } = await pair(server)
  return { s: server, owner: { token, auth: { Authorization: `Bearer ${token}` } } }
}

const revs = new Map<string, number>()
async function putDoc(s: TestServer, owner: Owner, name: string, body: unknown): Promise<void> {
  const r = await s.request('PUT', `/api/v1/docs/${name}`, { json: { baseRev: revs.get(name) ?? 0, body }, headers: owner.auth })
  if (r.status !== 200) throw new Error(`put ${name}: ${r.status} ${r.text}`)
  revs.set(name, Number(r.json().rev))
}

async function twoBoards(s: TestServer, owner: Owner): Promise<void> {
  revs.clear()
  await putDoc(s, owner, 'boards', { boards: [{ id: 'b1', name: 'Home' }, { id: 'b2', name: 'Work' }] })
  await putDoc(s, owner, 'board:b1', { schemaVersion: 2, nodes: [{ id: 'p1', kind: 'plan', text: 'Send the invoice' }] })
  await putDoc(s, owner, 'board:b2', { schemaVersion: 2, nodes: [{ id: 'w1', kind: 'plan', text: 'Work thing' }] })
}

async function makeKey(s: TestServer, owner: Owner, body: Record<string, unknown>): Promise<{ key: string; id: string }> {
  const r = await s.request('POST', '/api/v1/service-keys', { json: body, headers: owner.auth })
  if (r.status !== 201) throw new Error(`key: ${r.status} ${r.text}`)
  return { key: String(r.json().key), id: String(r.json().id) }
}

const bearer = (key: string): Record<string, string> => ({ Authorization: `Bearer ${key}` })

describe('the switch (F33)', () => {
  it('is off by default: every Views API route answers 404', async () => {
    server = await startTestServer({ KRNL0_WEB_DIR: WEB })
    await claim(server)
    const { token } = await pair(server)
    expect((await server.request('GET', '/api/v1/views/today', { headers: bearer('k0v_whatever') })).status).toBe(404)
    expect((await server.request('GET', '/api/v1/service-keys', { headers: bearer(token) })).status).toBe(404)
    expect((await server.request('GET', '/api/v1/health')).json()).toMatchObject({ viewsApi: false })
  })
})

describe('service keys (F34, F35, F48)', () => {
  it('shown once, stored as a hash, listed without secrets', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key, id } = await makeKey(s, owner, { name: 'Hall screen', views: ['today'] })
    expect(key).toMatch(/^k0v_[A-Za-z0-9_-]{43}$/)
    const stored = readFileSync(join(s.dir, 'auth', 'service-keys.json'), 'utf8')
    expect(stored).not.toContain(key)
    const list = await s.request('GET', '/api/v1/service-keys', { headers: owner.auth })
    expect(list.json()).toMatchObject({ keys: [{ id, name: 'Hall screen', views: ['today'], boards: [], lastUsedAt: null }], boards: [{ id: 'b1', name: 'Home' }, { id: 'b2', name: 'Work' }] })
    expect(list.text).not.toContain('keyHash')
    expect((await s.request('GET', '/api/v1/health')).json()).toMatchObject({ viewsApi: true })
  })

  it('refuses unknown boards and bad views', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    expect((await s.request('POST', '/api/v1/service-keys', { json: { name: 'x', views: ['today'], boards: ['nope'] }, headers: owner.auth })).status).toBe(400)
    expect((await s.request('POST', '/api/v1/service-keys', { json: { name: 'x', views: ['secrets'] }, headers: owner.auth })).status).toBe(400)
    expect((await s.request('POST', '/api/v1/service-keys', { json: { name: 'x', views: [] }, headers: owner.auth })).status).toBe(400)
  })

  it('a service key reads views and nothing else; owner credentials do not read views', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    for (const [method, path] of [['GET', '/api/v1/docs'], ['GET', '/api/v1/docs/board:b1'], ['GET', '/api/v1/devices'], ['GET', '/api/v1/server'],
      ['GET', '/api/v1/assets'], ['GET', '/api/v1/timelog'], ['GET', '/api/v1/service-keys'], ['POST', '/api/v1/service-keys'], ['DELETE', '/api/v1/service-keys/abc']] as const) {
      expect((await s.request(method, path, { headers: bearer(key), json: method === 'POST' ? { name: 'x', views: ['today'] } : undefined })).status, `${method} ${path}`).toBe(401)
    }
    expect((await s.request('GET', '/api/v1/views/today', { headers: owner.auth })).status).toBe(401)
    const { cookie } = await browserLogin(s)
    expect((await s.request('GET', '/api/v1/views/today', { headers: { Cookie: cookie } })).status).toBe(401)
    for (const path of ['/api/v1/views', '/api/v1/views/today']) expect((await s.request('GET', path)).status, path).toBe(401)
    expect((await s.request('GET', '/api/v1/service-keys')).status).toBe(401)
  })

  it('a deleted key stops at once and its socket closes', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key, id } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    expect((await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })).status).toBe(200)
    const ws = s.ws(bearer(key))
    await opened(ws)
    const gone = new Promise<number>((r) => ws.once('close', (code) => r(code)))
    expect((await s.request('DELETE', `/api/v1/service-keys/${id}`, { headers: owner.auth })).status).toBe(200)
    expect(await gone).toBe(4001)
    expect((await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })).status).toBe(401)
  })

  it('first use is recorded', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })
    const list = (await s.request('GET', '/api/v1/service-keys', { headers: owner.auth })).json() as { keys: Array<{ lastUsedAt: number | null }> }
    expect(list.keys[0]?.lastUsedAt).toEqual(expect.any(Number))
  })
})

describe('views (F36–F39, F43)', () => {
  it('lists what the key may read and answers the view', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today', 'timer'] })
    expect((await s.request('GET', '/api/v1/views', { headers: bearer(key) })).json()).toEqual({ version: 1, views: ['today', 'timer'], boards: [{ id: 'b1', name: 'Home' }] })
    const r = await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })
    expect(r.status).toBe(200)
    expect(r.json()).toMatchObject({ version: 1, view: 'today', board: { id: 'b1', name: 'Home' }, timeZone: 'Europe/Berlin', plans: [{ text: 'Send the invoice' }], plansCount: 1 })
    expect((await s.request('GET', '/api/v1/views/timer', { headers: bearer(key) })).json()).toMatchObject({ view: 'timer', timer: { status: 'idle' } })
  })

  it('refuses views and boards the key may not read', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Timer only', views: ['timer'] })
    expect((await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })).status).toBe(403)
    const other = await s.request('GET', '/api/v1/views/timer?board=b2', { headers: bearer(key) })
    const missing = await s.request('GET', '/api/v1/views/timer?board=zz', { headers: bearer(key) })
    expect(other.status).toBe(404)
    expect(missing.status).toBe(404)
    expect(other.json()).toEqual(missing.json())
    expect((await s.request('GET', '/api/v1/views/secrets', { headers: bearer(key) })).status).toBe(404)
  })

  it('a key for a named board reads that board', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Work screen', views: ['today'], boards: ['b2'] })
    expect((await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })).json()).toMatchObject({ board: { id: 'b2', name: 'Work' }, plans: [{ text: 'Work thing' }] })
    expect((await s.request('GET', '/api/v1/views/today?board=b1', { headers: bearer(key) })).status).toBe(404)
  })
})

describe('cheap polling (F40)', () => {
  it('answers 304 while nothing changed, 200 after a change', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    const first = await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })
    const etag = String(first.headers.etag)
    expect(etag).toMatch(/^"v1-/)
    const again = await s.request('GET', '/api/v1/views/today', { headers: { ...bearer(key), 'If-None-Match': etag } })
    expect(again.status).toBe(304)
    expect(again.text).toBe('')
    await putDoc(s, owner, 'board:b1', { schemaVersion: 2, nodes: [{ id: 'p1', kind: 'plan', text: 'Send the invoice' }, { id: 'p2', kind: 'plan', text: 'Call the bank' }] })
    const changed = await s.request('GET', '/api/v1/views/today', { headers: { ...bearer(key), 'If-None-Match': etag } })
    expect(changed.status).toBe(200)
    expect(changed.headers.etag).not.toBe(etag)
  })
})

describe('the schema is the promise (F44)', () => {
  it('a view with an unpromised field is not sent', async () => {
    const { s, owner } = await viewsServer()
    revs.clear()
    await putDoc(s, owner, 'boards', { boards: [{ id: 'b1', name: 'Home' }] })
    await putDoc(s, owner, 'board:b1', { schemaVersion: 2, nodes: [], leak: 'private note' })
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    const r = await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })
    expect(r.status).toBe(503)
    expect(r.json()).toMatchObject({ error: { code: 'view-broken' } })
    expect(r.text).not.toContain('private note')
  })

  it('no views module: 503 with what to update', async () => {
    const { s, owner } = await viewsServer({ KRNL0_WEB_DIR: resolve(__dirname, 'fixtures') })
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    const r = await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })
    expect(r.status).toBe(503)
    expect(r.json()).toMatchObject({ error: { code: 'views-unavailable' } })
  })
})

describe('limits (F45)', () => {
  it('241 requests in 15 minutes: the last is 429 with Retry-After', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    const id = (s.ctx.serviceKeys.list()[0]?.id) ?? ''
    for (let i = 0; i < 240; i++) s.ctx.viewLimiter.take(id)
    const r = await s.request('GET', '/api/v1/views/today', { headers: bearer(key) })
    expect(r.status).toBe(429)
    expect(r.headers['retry-after']).toBe('60')
  })
})

describe('live notices (F42)', () => {
  async function serviceSocket(s: TestServer, key: string) {
    const ws = s.ws(bearer(key))
    await opened(ws)
    ws.send(JSON.stringify({ type: 'hello', protocol: 1, client: 'service' }))
    expect(await nextMessage(ws)).toMatchObject({ type: 'hello' })
    // The watcher primes the socket's ETags right after hello.
    await new Promise((r) => setTimeout(r, 150))
    return ws
  }

  it('a change in the view: a view notice; a change outside it: nothing; never document notices', async () => {
    const { s, owner } = await viewsServer()
    await twoBoards(s, owner)
    const { key } = await makeKey(s, owner, { name: 'Hall', views: ['today'] })
    const ws = await serviceSocket(s, key)
    const seen: Json[] = []
    ws.on('message', (d: Buffer) => seen.push(JSON.parse(d.toString()) as Json))

    // Outside the view: a node that is not a plan.
    await putDoc(s, owner, 'board:b1', { schemaVersion: 2, nodes: [{ id: 'p1', kind: 'plan', text: 'Send the invoice' }, { id: 'x', kind: 'image' }] })
    await new Promise((r) => setTimeout(r, 700))
    expect(seen).toEqual([])

    const notice = nextMessage(ws, (m) => m.type === 'change')
    await putDoc(s, owner, 'board:b1', { schemaVersion: 2, nodes: [{ id: 'p1', kind: 'plan', text: 'Sent the invoice' }] })
    expect(await notice).toMatchObject({ type: 'change', kind: 'view', view: 'today', board: 'b1', etag: expect.stringMatching(/^"v1-/) })
    expect(seen.some((m) => m.kind === 'doc')).toBe(false)
    ws.close()
  })

  it('a time-driven change sends a notice at nextChangeAt', async () => {
    const { s, owner } = await viewsServer()
    revs.clear()
    await putDoc(s, owner, 'boards', { boards: [{ id: 'b1', name: 'Home' }] })
    await putDoc(s, owner, 'board:b1', { schemaVersion: 2, nodes: [], timerEndsAt: Date.now() + 1500 })
    const { key } = await makeKey(s, owner, { name: 'Timer', views: ['timer'] })
    const ws = await serviceSocket(s, key)
    const notice = await nextMessage(ws, (m) => m.type === 'change', 6000)
    expect(notice).toMatchObject({ kind: 'view', view: 'timer', board: 'b1' })
    const r = await s.request('GET', '/api/v1/views/timer', { headers: bearer(key) })
    expect(r.json()).toMatchObject({ timer: { status: 'over' } })
    ws.close()
  }, 10_000)
})
