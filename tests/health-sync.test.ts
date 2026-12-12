// Decision S17: the server syncs Google Health for the owner, behind a switch,
// with the app's own engine (tests/fixtures/health-web/engine/health.mjs).
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { dataPaths } from '../src/paths.js'
import { makeBackup } from '../src/store/backup.js'
import { googleOnly } from '../src/health/syncer.js'
import { claim, pair, startTestServer, type TestServer } from './helpers.js'

const WEB = resolve(__dirname, 'fixtures', 'health-web')
let server: TestServer | null = null
afterEach(async () => { await server?.stop(); server = null })

const MIN = 60_000
const today = (): string => new Date().toISOString().slice(0, 10)

/** A fake Google: heart rate every minute of the last two hours, and the token endpoint. */
function fakeGoogle(opts: { tokenError?: string } = {}): { fetch: typeof fetch; asked: string[] } {
  const asked: string[] = []
  const f = (async (input: Parameters<typeof fetch>[0]) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    asked.push(url.hostname)
    const json = (b: unknown, status = 200): Response => new Response(JSON.stringify(b), { status, headers: { 'content-type': 'application/json' } })
    if (url.hostname === 'oauth2.googleapis.com') return opts.tokenError ? json({ error: opts.tokenError }, 400) : json({ access_token: 'at', expires_in: 3600 })
    if (url.pathname.endsWith('/pairedDevices')) return json({ pairedDevices: [{ name: 'users/me/pairedDevices/d1', model: 'Fitbit Air', battery: { level: 55 } }] })
    const m = /dataTypes\/([^/]+)\/dataPoints/.exec(url.pathname)
    if (m?.[1] === 'heart-rate') {
      const q = [...(url.searchParams.get('filter') ?? '').matchAll(/"([^"]+)"/g)].map((x) => x[1]!)
      const a = Date.parse(q[0]!), b = Math.min(Date.parse(q[1]!), Date.now())
      const pts = []
      for (let t = Math.max(a, Date.now() - 120 * MIN); t < b; t += MIN) pts.push({ heartRate: { sampleTime: { physicalTime: new Date(Math.floor(t / MIN) * MIN).toISOString() }, beatsPerMinute: 68 } })
      return json({ dataPoints: pts })
    }
    return json({ dataPoints: [] })
  }) as typeof fetch
  return { fetch: f, asked }
}

const SIGNIN = { mode: 'own', clientId: 'cid.apps.googleusercontent.com', clientSecret: 'csecret', refreshToken: '1//refresh-token-secret', scopes: ['metrics', 'activity', 'sleep', 'settings'] }

async function until(ok: () => Promise<boolean> | boolean, ms = 15_000): Promise<void> {
  const end = Date.now() + ms
  while (!(await ok())) { if (Date.now() > end) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 100)) }
}

describe('health sync (S17)', () => {
  it('is off by default: 404, and the server says only "data"', async () => {
    server = await startTestServer({ KRNL0_WEB_DIR: WEB })
    await claim(server)
    const d = await pair(server)
    expect((await server.request('GET', '/api/v1/health-sync', { headers: { Authorization: `Bearer ${d.token}` } })).status).toBe(404)
    expect((await server.request('GET', '/api/v1/health')).json()).toMatchObject({ features: ['data'] })
  })

  it('refuses a stranger and a service key on every route', async () => {
    server = await startTestServer({ KRNL0_WEB_DIR: WEB, KRNL0_HEALTH_SYNC: 'on', KRNL0_VIEWS_API: 'on' })
    await claim(server)
    const d = await pair(server)
    const made = await server.request('POST', '/api/v1/service-keys', { json: { name: 'screen', views: ['today'] }, headers: { Authorization: `Bearer ${d.token}` } })
    const key = { Authorization: `Bearer ${String(made.json().key)}` }
    const routes: Array<[string, string, unknown?]> = [['GET', '/api/v1/health-sync'], ['PUT', '/api/v1/health-sync/signin', SIGNIN], ['DELETE', '/api/v1/health-sync/signin'], ['POST', '/api/v1/health-sync/run'], ['POST', '/api/v1/health-sync/hint', { running: true }]]
    for (const [method, path, json] of routes) {
      expect((await server.request(method, path, json ? { json } : {})).status, `${method} ${path}`).toBe(401)
      expect((await server.request(method, path, { headers: key, ...(json ? { json } : {}) })).status, `${method} ${path} (service key)`).toBe(401)
    }
  })

  it('syncs with the handed-over sign-in, never shows it, keeps it out of backups', async () => {
    const g = fakeGoogle()
    server = await startTestServer({ KRNL0_WEB_DIR: WEB, KRNL0_HEALTH_SYNC: 'on' }, undefined, { healthFetch: g.fetch })
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    expect((await server.request('GET', '/api/v1/health')).json()).toMatchObject({ features: ['data', 'healthSync'] })
    const put = await server.request('PUT', '/api/v1/health-sync/signin', { json: SIGNIN, headers: auth })
    expect(put.status).toBe(200)
    expect(put.text).not.toContain('refresh-token-secret')
    expect(put.text).not.toContain('csecret')
    await until(async () => (await server!.request('GET', `/api/v1/docs/health:day:${today()}`, { headers: auth })).status === 200)
    const day = (await server.request('GET', `/api/v1/docs/health:day:${today()}`, { headers: auth })).json().body as { hr: Array<number | null> }
    expect(day.hr.filter((x) => x === 68).length).toBeGreaterThan(30)
    const status = (await server.request('GET', '/api/v1/health-sync', { headers: auth })).json()
    expect(status).toMatchObject({ on: true, signedIn: true, mode: 'own', ok: true, needsSignIn: false, engineProblem: null })
    expect(JSON.stringify(status)).not.toContain('refresh-token-secret')
    // only Google was reached
    expect([...new Set(g.asked)].sort()).toEqual(['health.googleapis.com', 'oauth2.googleapis.com'])
    // sealed at rest; not in a backup
    const paths = dataPaths(server.dir)
    expect(readFileSync(join(paths.state, 'health-signin.json'), 'utf8')).not.toContain('refresh-token-secret')
    const b = makeBackup(paths, 'test')
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]))
    expect(files(join(paths.backups, b.name)).some((f) => f.includes('health-signin') || f.includes('health.key'))).toBe(false)
    // the status document says the watch and the sync time
    const st = (await server.request('GET', '/api/v1/docs/health:status', { headers: auth })).json().body as { devices: Array<{ model: string }> }
    expect(st.devices[0]?.model).toBe('Fitbit Air')
    // taking it back
    expect((await server.request('DELETE', '/api/v1/health-sync/signin', { headers: auth })).json()).toMatchObject({ signedIn: false })
    expect(existsSync(join(paths.state, 'health-signin.json'))).toBe(false)
  })

  it('a sign-in Google ended is dropped and the status asks for a new one', async () => {
    server = await startTestServer({ KRNL0_WEB_DIR: WEB, KRNL0_HEALTH_SYNC: 'on' }, undefined, { healthFetch: fakeGoogle({ tokenError: 'invalid_grant' }).fetch })
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    await server.request('PUT', '/api/v1/health-sync/signin', { json: SIGNIN, headers: auth })
    await until(async () => (await server!.request('GET', '/api/v1/health-sync', { headers: auth })).json().needsSignIn === true)
    expect((await server.request('GET', '/api/v1/health-sync', { headers: auth })).json()).toMatchObject({ signedIn: false, ok: false })
  })

  it('a session hint makes it sync every 5 minutes, and lapses', async () => {
    server = await startTestServer({ KRNL0_WEB_DIR: WEB, KRNL0_HEALTH_SYNC: 'on' }, undefined, { healthFetch: fakeGoogle().fetch })
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    const on = (await server.request('POST', '/api/v1/health-sync/hint', { json: { running: true }, headers: auth })).json()
    const until3h = Date.parse(String(on.sessionUntil)) - Date.now()
    expect(until3h).toBeGreaterThan(2.9 * 3600_000)
    expect(until3h).toBeLessThanOrEqual(3 * 3600_000)
    expect((await server.request('POST', '/api/v1/health-sync/hint', { json: { running: false }, headers: auth })).json().sessionUntil).toBeNull()
    expect((await server.request('POST', '/api/v1/health-sync/hint', { json: { running: 'yes' }, headers: auth })).status).toBe(400)
  })

  it('without the engine in the web bundle it says so and syncs nothing', async () => {
    server = await startTestServer({ KRNL0_WEB_DIR: resolve(__dirname, 'fixtures', 'views-web'), KRNL0_HEALTH_SYNC: 'on' }, undefined, { healthFetch: fakeGoogle().fetch })
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    await server.request('PUT', '/api/v1/health-sync/signin', { json: SIGNIN, headers: auth })
    await until(async () => (await server!.request('GET', '/api/v1/health-sync', { headers: auth })).json().ok === false)
    expect(String((await server.request('GET', '/api/v1/health-sync', { headers: auth })).json().message)).toMatch(/no health engine/)
  })
})

describe('googleOnly (S17)', () => {
  it('reaches only Google over https, and follows no redirect', async () => {
    let redirect: RequestRedirect | undefined
    const f = googleOnly((async (_u: unknown, init?: RequestInit) => { redirect = init?.redirect; return new Response('{}') }) as typeof fetch)
    await f('https://health.googleapis.com/v4/x')
    expect(redirect).toBe('error')
    await expect(f('https://oauth2.googleapis.com/token')).resolves.toBeTruthy()
    await expect(f('https://health.googleapis.com/v4/users/me')).resolves.toBeTruthy()
    await expect(f('https://evil.example/steal')).rejects.toThrow(/only reach Google/)
    await expect(f('http://health.googleapis.com/v4')).rejects.toThrow(/only reach Google/)
  })
})
