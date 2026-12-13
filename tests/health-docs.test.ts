// Decision S16: health data is plain documents; the owner's forget reaches the backups.
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { dataPaths } from '../src/paths.js'
import { makeBackup, purgeDocFromBackups } from '../src/store/backup.js'
import { DocStore } from '../src/store/docs.js'
import { claim, nextMessage, opened, pair, startTestServer, tempDir, type TestServer } from './helpers.js'

let server: TestServer | null = null
afterEach(async () => {
  await server?.stop()
  server = null
})

const docFiles = (dir: string): string[] => (existsSync(dir) ? readdirSync(dir) : [])

describe('purge from backups (S16)', () => {
  it('removes the bodies and leaves a tombstone in every backup', async () => {
    const root = tempDir()
    const paths = dataPaths(root)
    const store = new DocStore(paths.docs)
    await store.put('health:day:2026-12-10', 0, { v: 1, hr: [70] })
    await store.put('board:b1', 0, { schemaVersion: 2 })
    const b1 = makeBackup(paths, 'one', new Date('2026-12-10T00:00:00Z'))
    await store.put('health:day:2026-12-10', 1, { v: 1, hr: [71] })
    const b2 = makeBackup(paths, 'two', new Date('2026-12-11T00:00:00Z'))
    expect(docFiles(join(paths.backups, b1.name, 'users', 'owner', 'docs'))).toContain('health%3Aday%3A2026-12-10%history.json')
    expect(purgeDocFromBackups(paths, 'health:day:2026-12-10')).toBe(2)
    for (const b of [b1, b2]) {
      const docs = join(paths.backups, b.name, 'users', 'owner', 'docs')
      const files = docFiles(docs)
      expect(files.filter((f) => f.startsWith('health%3Aday%3A2026-12-10.') && !f.endsWith('.meta.json'))).toEqual([])
      expect(files).not.toContain('health%3Aday%3A2026-12-10%history.json') // S15's history index goes too
      const meta = JSON.parse(readFileSync(join(docs, 'health%3Aday%3A2026-12-10.meta.json'), 'utf8')) as { deleted?: boolean }
      expect(meta.deleted).toBe(true)
      // Other documents are untouched.
      expect(files.some((f) => f.startsWith('board%3Ab1.r'))).toBe(true)
    }
    expect(purgeDocFromBackups(paths, 'health:day:2026-01-01')).toBe(0)
  })
})

describe('DELETE /api/v1/docs/:name?purge=1 (S16)', () => {
  it('deletes the document and purges the backups; without purge the backups keep it', async () => {
    server = await startTestServer()
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    for (const name of ['health:daily', 'board:b1']) {
      expect((await server.request('PUT', `/api/v1/docs/${name}`, { json: { baseRev: 0, body: { v: 1 } }, headers: auth })).status).toBe(200)
    }
    const paths = dataPaths(server.dir)
    const b = makeBackup(paths, 'test')
    const backupDocs = join(paths.backups, b.name, 'users', 'owner', 'docs')

    const kept = await server.request('DELETE', '/api/v1/docs/board:b1?baseRev=1', { headers: auth })
    expect(kept.json()).toEqual({ rev: 2 })
    expect(docFiles(backupDocs).some((f) => f.startsWith('board%3Ab1.r'))).toBe(true)

    const purged = await server.request('DELETE', '/api/v1/docs/health:daily?baseRev=1&purge=1', { headers: auth })
    expect(purged.json()).toEqual({ rev: 2, purged: true })
    expect(docFiles(backupDocs).some((f) => f.startsWith('health%3Adaily.r'))).toBe(false)
    const got = await server.request('GET', '/api/v1/docs/health:daily', { headers: auth })
    expect(got.status).toBe(404)
    expect(got.json()).toMatchObject({ error: { code: 'deleted', rev: 2 } })

    // History (S15) goes too: nothing of the document is left in the docs folder.
    const live = join(paths.docs)
    expect(docFiles(live).filter((f) => f.startsWith('health%3Adaily.') && !f.endsWith('.meta.json'))).toEqual([])
    expect(docFiles(live).some((f) => f.startsWith('board%3Ab1.r'))).toBe(true)

    // A second device's forget finds it already deleted: still 404, backups stay purged.
    const again = await server.request('DELETE', '/api/v1/docs/health:daily?baseRev=2&purge=1', { headers: auth })
    expect(again.status).toBe(404)
  })

  it('refuses a stranger and a real service key', async () => {
    server = await startTestServer({ KRNL0_VIEWS_API: 'on', KRNL0_WEB_DIR: resolve(__dirname, 'fixtures', 'views-web') })
    await claim(server)
    const d = await pair(server)
    const made = await server.request('POST', '/api/v1/service-keys', { json: { name: 'screen', views: ['today'] }, headers: { Authorization: `Bearer ${d.token}` } })
    expect(made.status).toBe(201)
    const key = { Authorization: `Bearer ${String(made.json().key)}` }
    expect((await server.request('DELETE', '/api/v1/docs/health:daily?baseRev=0&purge=1')).status).toBe(401)
    for (const [method, path] of [['GET', '/api/v1/docs'], ['GET', '/api/v1/docs/health:day:2026-12-10'], ['PUT', '/api/v1/docs/health:daily'], ['DELETE', '/api/v1/docs/health:daily?baseRev=0&purge=1']] as const) {
      expect((await server.request(method, path, { headers: key, ...(method === 'PUT' ? { json: { baseRev: 0, body: { v: 1 } } } : {}) })).status, `${method} ${path}`).toBe(401)
    }
  })

  it('X-KRNL0-History: latest keeps only the current body; boards keep their history', async () => {
    server = await startTestServer()
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    for (let rev = 0; rev < 5; rev++) {
      expect((await server.request('PUT', '/api/v1/docs/health:day:2026-12-12', { json: { baseRev: rev, body: { v: 1, n: rev } }, headers: { ...auth, 'X-KRNL0-History': 'latest' } })).status).toBe(200)
      expect((await server.request('PUT', '/api/v1/docs/board:b1', { json: { baseRev: rev, body: { schemaVersion: 2, n: rev, nodes: [{ id: 'p', kind: 'plan', text: String(rev) }] } }, headers: auth })).status).toBe(200)
    }
    const files = docFiles(dataPaths(server.dir).docs)
    expect(files.filter((f) => f.startsWith('health%3Aday%3A2026-12-12.r'))).toEqual(['health%3Aday%3A2026-12-12.r5.json'])
    expect(files.filter((f) => f.startsWith('board%3Ab1.r')).length).toBe(5)
  })

  it('an older app cannot delete health data, nor hears of it; a new one says so at hello (S16)', async () => {
    server = await startTestServer()
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    const oldWs = server.ws(auth)
    const newWs = server.ws(auth)
    await opened(oldWs)
    await opened(newWs)
    oldWs.send(JSON.stringify({ type: 'hello', protocol: 1, client: 'desktop', version: '0.20.0' }))
    newWs.send(JSON.stringify({ type: 'hello', protocol: 1, client: 'desktop', version: '0.21.0', features: ['data'] }))
    await nextMessage(oldWs)
    expect(await nextMessage(newWs)).toMatchObject({ type: 'hello', features: ['data'] })
    expect((await server.request('GET', '/api/v1/health')).json()).toMatchObject({ features: ['data'] })
    const oldSaw: string[] = []
    oldWs.on('message', (m) => { const j = JSON.parse(String(m)) as { type: string; name?: string }; if (j.type === 'change' && j.name) oldSaw.push(j.name) })
    const heard = nextMessage(newWs, (m) => m.type === 'change' && m.name === 'health:day:2026-12-12')
    expect((await server.request('PUT', '/api/v1/docs/health:day:2026-12-12', { json: { baseRev: 0, body: { v: 1 } }, headers: auth })).status).toBe(200)
    await heard
    const board = nextMessage(oldWs, (m) => m.type === 'change' && m.name === 'board:b1')
    expect((await server.request('PUT', '/api/v1/docs/board:b1', { json: { baseRev: 0, body: { schemaVersion: 2 } }, headers: auth })).status).toBe(200)
    await board
    expect(oldSaw).toEqual(['board:b1'])
    // A plain delete (what an older app sends for a file it does not have) is refused; a purge is not.
    const plain = await server.request('DELETE', '/api/v1/docs/health:day:2026-12-12?baseRev=1', { headers: auth })
    expect(plain.status).toBe(409)
    expect(plain.json()).toMatchObject({ error: { code: 'protected' } })
    expect((await server.request('DELETE', '/api/v1/docs/coach:b1:log:2026-12?baseRev=0', { headers: auth })).status).toBe(409)
    expect((await server.request('DELETE', '/api/v1/docs/health:day:2026-12-12?baseRev=1&purge=1', { headers: auth })).status).toBe(200)
    oldWs.close()
    newWs.close()
  })
})
