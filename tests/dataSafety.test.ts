// Decision S15 — one device must never empty a board everywhere, and one bad
// version must be undoable. The 2026-12-08 incident: a desktop whose board.json
// was zeroed by a power cut uploaded an empty board; the server took it and
// kept nothing older, and the phone showed an empty board.
import { afterEach, describe, expect, it } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DocStore, HISTORY_KEEP } from '../src/store/docs.js'
import { TimelogStore } from '../src/store/timelog.js'
import { boardSummary, isBlankBoard } from '../src/store/blank.js'
import { claim, pair, startTestServer, tempDir, type TestServer } from './helpers.js'

const mother = (kind: string, state: Record<string, unknown> = {}) => ({ id: `mother-${kind}`, kind, isMother: true, state })
const blank = () => ({ schemaVersion: 2, nodes: [mother('todo', { items: [] }), mother('habit', { habits: [] })], edges: [] })
const withPlans = (...texts: string[]) => ({
  schemaVersion: 2,
  nodes: [mother('todo', { items: texts.map((text, i) => ({ id: `p${i}`, text })) }), mother('habit', { habits: [] })],
  edges: [],
})

describe('isBlankBoard (the app\'s rule)', () => {
  it('is true only for mother windows with nothing in them', () => {
    expect(isBlankBoard(blank())).toBe(true)
    expect(isBlankBoard(withPlans('x'))).toBe(false)
    expect(isBlankBoard({ ...blank(), edges: [{ id: 'e' }] })).toBe(false)
    expect(isBlankBoard({ ...blank(), nodes: [...blank().nodes, { id: 'n', kind: 'text', state: {} }] })).toBe(false)
    expect(boardSummary(withPlans('a', 'b'))).toEqual({ nodes: 2, items: 2 })
  })
})

describe('the wipe guard', () => {
  it('the incident: an empty board over a board with content is refused, the board stays', async () => {
    const docs = new DocStore(tempDir())
    await docs.put('board:b1', 0, withPlans('Call Ana', 'Pay rent'))
    const r = await docs.put('board:b1', 1, blank())
    expect(r).toEqual({ ok: false, reason: 'wipe', rev: 1, body: withPlans('Call Ana', 'Pay rent') })
    expect(JSON.parse(docs.getText('board:b1')!.text)).toEqual(withPlans('Call Ana', 'Pay rent'))
  })

  it('a device that says it means it (a reset) empties the board', async () => {
    const docs = new DocStore(tempDir())
    await docs.put('board:b1', 0, withPlans('x'))
    expect(await docs.put('board:b1', 1, blank(), null, { intent: 'empty' })).toEqual({ ok: true, rev: 2 })
  })

  it('a brand-new board, an empty board over an empty one, and other documents are not affected', async () => {
    const docs = new DocStore(tempDir())
    expect(await docs.put('board:b1', 0, blank())).toEqual({ ok: true, rev: 1 })
    expect(await docs.put('board:b1', 1, blank())).toEqual({ ok: true, rev: 2 })
    await docs.put('boards', 0, { boards: [{ id: 'b1' }] })
    expect(await docs.put('boards', 1, { boards: [] })).toEqual({ ok: true, rev: 2 })
  })

  it('a stale write is still a conflict first', async () => {
    const docs = new DocStore(tempDir())
    await docs.put('board:b1', 0, withPlans('x'))
    await docs.put('board:b1', 1, withPlans('y'))
    expect(await docs.put('board:b1', 1, blank())).toMatchObject({ ok: false, reason: 'conflict', rev: 2 })
  })
})

describe('history and restore', () => {
  it(`a burst keeps its newest ${HISTORY_KEEP} versions, newest first (spread over time: historyRetention.test.ts)`, async () => {
    const at = new Date('2026-12-13T07:19:00Z')
    const docs = new DocStore(tempDir(), () => {}, () => at)
    for (let i = 0; i < HISTORY_KEEP + 10; i++) await docs.put('board:b1', i, withPlans(`v${i + 1}`))
    const h = docs.history('board:b1')
    expect(h).toHaveLength(HISTORY_KEEP)
    expect(h[0]).toMatchObject({ rev: HISTORY_KEEP + 10, deleted: false, summary: { nodes: 2, items: 1 } })
    expect(h.at(-1)?.rev).toBe(11)
  })

  it('restore brings an old version back as a new revision (never backwards)', async () => {
    const changes: number[] = []
    const docs = new DocStore(tempDir(), (c) => changes.push(c.rev))
    await docs.put('board:b1', 0, withPlans('Call Ana', 'Pay rent'))
    await docs.put('board:b1', 1, blank(), null, { intent: 'empty' })
    expect(await docs.restore('board:b1', 1)).toEqual({ ok: true, rev: 3 })
    expect(JSON.parse(docs.getText('board:b1')!.text)).toEqual(withPlans('Call Ana', 'Pay rent'))
    expect(changes).toEqual([1, 2, 3])
    expect(await docs.restore('board:b1', 9)).toEqual({ ok: false, reason: 'missing' })
  })

  it('a deleted board keeps its history and can be brought back', async () => {
    const docs = new DocStore(tempDir())
    await docs.put('board:b1', 0, withPlans('keep me'))
    await docs.delete('board:b1', 1)
    expect(docs.history('board:b1').map((r) => [r.rev, r.deleted])).toEqual([[2, true], [1, false]])
    expect(await docs.restore('board:b1', 1)).toEqual({ ok: true, rev: 3 })
    expect(JSON.parse(docs.getText('board:b1')!.text)).toEqual(withPlans('keep me'))
  })

  it('sweep keeps history and removes only bodies newer than the meta', async () => {
    const dir = tempDir()
    const docs = new DocStore(dir)
    await docs.put('board:b1', 0, withPlans('a'))
    await docs.put('board:b1', 1, withPlans('b'))
    writeFileSync(join(dir, 'board%3Ab1.r3.json'), '{"half": true}')
    expect(new DocStore(dir).sweep()).toBe(1)
    expect(existsSync(join(dir, 'board%3Ab1.r1.json'))).toBe(true)
    expect(existsSync(join(dir, 'board%3Ab1.r2.json'))).toBe(true)
  })
})

describe('time log lines after a power cut', () => {
  it('zeros at the end of a month file do not swallow the next entry', async () => {
    const dir = tempDir()
    const tl = new TimelogStore(dir)
    await tl.append('b1', [{ month: '2026-12', entry: { id: 'e1', type: 'app.opened' } }])
    const file = join(dir, 'b1', '2026-12.jsonl')
    writeFileSync(file, readFileSync(file, 'utf8') + '\0'.repeat(200))
    await tl.append('b1', [{ month: '2026-12', entry: { id: 'e2', type: 'app.closed' } }])
    expect((tl.query('b1', '2026-12', '2026-12')['2026-12'] ?? []).map((e) => (e as { id: string }).id)).toEqual(['e1', 'e2'])
  })
})

describe('over HTTP', () => {
  let server: TestServer | null = null
  afterEach(async () => { await server?.stop(); server = null })

  it('refuses a wipe with 409 "wipe" and the board, accepts it with X-KRNL0-Intent, lists history and restores', async () => {
    server = await startTestServer()
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    expect((await server.request('PUT', '/api/v1/docs/board:b1', { json: { baseRev: 0, body: withPlans('Call Ana') }, headers: auth })).status).toBe(200)

    const wipe = await server.request('PUT', '/api/v1/docs/board:b1', { json: { baseRev: 1, body: blank() }, headers: auth })
    expect(wipe.status).toBe(409)
    expect(wipe.json()).toMatchObject({ error: { code: 'wipe', rev: 1, body: withPlans('Call Ana') } })

    const reset = await server.request('PUT', '/api/v1/docs/board:b1', { json: { baseRev: 1, body: blank() }, headers: { ...auth, 'X-KRNL0-Intent': 'empty' } })
    expect(reset.status).toBe(200)

    const hist = await server.request('GET', '/api/v1/docs/board:b1/history', { headers: auth })
    expect(hist.status).toBe(200)
    expect((hist.json().revisions as Array<{ rev: number }>).map((r) => r.rev)).toEqual([2, 1])

    const back = await server.request('POST', '/api/v1/docs/board:b1/restore', { json: { rev: 1 }, headers: auth })
    expect(back.status).toBe(200)
    expect(back.json()).toEqual({ rev: 3 })
    const got = await server.request('GET', '/api/v1/docs/board:b1', { headers: auth })
    expect(got.json()).toMatchObject({ rev: 3, body: withPlans('Call Ana') })

    expect((await server.request('POST', '/api/v1/docs/board:b1/restore', { json: { rev: 99 }, headers: auth })).status).toBe(404)
  })

  it('never deletes the list of boards', async () => {
    server = await startTestServer()
    await claim(server)
    const d = await pair(server)
    const auth = { Authorization: `Bearer ${d.token}` }
    await server.request('PUT', '/api/v1/docs/boards', { json: { baseRev: 0, body: { boards: [{ id: 'b1' }] } }, headers: auth })
    const del = await server.request('DELETE', '/api/v1/docs/boards?baseRev=1', { headers: auth })
    expect(del.status).toBe(409)
    expect(del.json()).toMatchObject({ error: { code: 'protected' } })
  })
})
