// Decision S15 amendment (data-safety F7): history spread over time. On the
// owner's 0.4.0 server a desktop pushed a version about every second while the
// owner moved cards (17 versions in 26 seconds at 07:19), so "the last 50"
// covered under a minute and "this morning" or "yesterday" was gone.
import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { DocStore, HISTORY_POLICY, keptRevisions, type HistoryEntry } from '../src/store/docs.js'
import { tempDir } from './helpers.js'

const SEC = 1000
const MIN = 60 * SEC
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const T0 = Date.UTC(2026, 10, 1) // 2026-11-01 00:00 UTC

/** Adds versions one by one and thins after each, like the store does. */
class Timeline {
  kept: HistoryEntry[] = []
  rev = 0
  maxCount = 0
  maxBytes = 0
  constructor(private readonly size = 50_000) {}
  edit(at: number, pinnedAt?: number): number {
    this.rev++
    const all = [...this.kept, { rev: this.rev, at, size: this.size }]
    if (pinnedAt !== undefined) {
      const prev = all.find((e) => e.rev === this.rev - 1)
      if (prev) prev.pinnedAt = pinnedAt
    }
    const keep = keptRevisions(all, at)
    this.kept = all.filter((e) => keep.has(e.rev))
    this.maxCount = Math.max(this.maxCount, this.kept.length)
    this.maxBytes = Math.max(this.maxBytes, this.kept.reduce((n, e) => n + e.size, 0))
    return this.rev
  }
  /** Edits every `step` ms from `from` for `length` ms. */
  burst(from: number, length: number, step = SEC): void {
    for (let t = from; t < from + length; t += step) this.edit(t)
  }
  has(from: number, to: number): boolean { return this.kept.some((e) => e.at >= from && e.at < to) }
}

const board = (i: number) => ({ schemaVersion: 2, nodes: [{ id: 'mother-todo', kind: 'todo', isMother: true, state: { items: [{ id: `p${i}`, text: `v${i}` }] } }], edges: [] })

describe('keptRevisions: a month of 1-second bursts', () => {
  // Three sessions a day of one-second edits: 07:00-07:20, 13:00-13:10, 21:00-21:15.
  const sessions = [{ h: 7, len: 20 * MIN }, { h: 13, len: 10 * MIN }, { h: 21, len: 15 * MIN }]
  const tl = new Timeline()
  for (let d = 0; d < 35; d++) for (const s of sessions) tl.burst(T0 + d * DAY + s.h * HOUR, s.len)
  // Day 35, the 07:19 incident: 26 seconds of edits.
  const today = T0 + 35 * DAY
  tl.burst(today + 7 * HOUR + 19 * MIN, 26 * SEC)
  const now = today + 7 * HOUR + 19 * MIN + 26 * SEC

  it('never holds more than the hard limits, at any step', () => {
    expect(tl.maxCount).toBeLessThanOrEqual(HISTORY_POLICY.maxVersions)
    expect(tl.maxBytes).toBeLessThanOrEqual(HISTORY_POLICY.maxBytes)
    // Three short sessions a day need far fewer than the limit.
    expect(tl.maxCount).toBeLessThan(200)
  })

  it('a burst does not push out yesterday or last week', () => {
    // Yesterday: every 10 minutes of the sessions still has its version.
    const yesterday = today - DAY
    for (const s of sessions) {
      for (let t = yesterday + s.h * HOUR; t < yesterday + s.h * HOUR + s.len; t += 10 * MIN) {
        if (now - t < DAY) expect(tl.has(t, t + 10 * MIN), `10 minutes at ${new Date(t).toISOString()}`).toBe(true)
      }
    }
    // Two to seven days back: each session hour has a version.
    for (let d = 2; d <= 6; d++) for (const s of sessions) expect(tl.has(today - d * DAY + s.h * HOUR, today - d * DAY + (s.h + 1) * HOUR)).toBe(true)
    // Eight to 29 days back: each day has a version.
    for (let d = 8; d <= 29; d++) expect(tl.has(today - d * DAY, today - (d - 1) * DAY), `day -${d}`).toBe(true)
    // Older than 30 days: gone.
    expect(tl.kept.some((e) => now - e.at > 31 * DAY)).toBe(false)
  })

  it('the burst itself is kept whole, and the newest version is there', () => {
    const burst = tl.kept.filter((e) => e.at >= today + 7 * HOUR + 19 * MIN)
    expect(burst).toHaveLength(26)
    expect(tl.kept.some((e) => e.rev === tl.rev)).toBe(true)
  })
})

describe('keptRevisions: limits and pins', () => {
  it('a month of nonstop edits stays under the count limit, spread over the month', () => {
    const now = T0 + 31 * DAY
    const entries: HistoryEntry[] = []
    let rev = 0
    for (let t = T0; t < now - 10 * MIN; t += MIN) entries.push({ rev: ++rev, at: t, size: 1000 })
    for (let t = now - 10 * MIN; t <= now; t += SEC) entries.push({ rev: ++rev, at: t, size: 1000 })
    const keep = keptRevisions(entries, now)
    expect(keep.size).toBeLessThanOrEqual(HISTORY_POLICY.maxVersions)
    expect(keep.has(rev)).toBe(true)
    const kept = entries.filter((e) => keep.has(e.rev))
    expect(kept.some((e) => now - e.at > 29 * DAY)).toBe(true)
    expect(kept.some((e) => now - e.at > 3 * DAY && now - e.at < 4 * DAY)).toBe(true)
  })

  it('the byte limit drops the densest versions first and never the newest', () => {
    const now = T0 + 2 * DAY
    const size = 20 * 1024 * 1024 // the largest document
    const entries: HistoryEntry[] = []
    for (let i = 0; i < 40; i++) entries.push({ rev: i + 1, at: now - (39 - i) * SEC, size }) // a burst
    entries.unshift({ rev: 0, at: now - DAY - HOUR, size }) // yesterday
    const keep = keptRevisions(entries, now)
    expect([...keep].length * size).toBeLessThanOrEqual(HISTORY_POLICY.maxBytes)
    expect(keep.has(40)).toBe(true)
    expect(keep.has(0)).toBe(true)
  })

  it('a pinned version survives a burst for 30 days, then thins like any other', () => {
    const tl = new Timeline()
    tl.burst(T0, 30 * SEC)
    const pinned = tl.rev
    tl.edit(T0 + 30 * SEC, T0 + 30 * SEC) // a refused wipe pinned the version before this edit
    tl.burst(T0 + 31 * SEC, 5 * MIN)
    tl.burst(T0 + 20 * DAY, 5 * MIN)
    expect(tl.kept.some((e) => e.rev === pinned)).toBe(true)
    // Not the newest of its minute: without the pin it would be gone.
    expect(tl.kept.some((e) => e.rev === pinned - 1)).toBe(false)
    tl.burst(T0 + 31 * DAY, MIN)
    expect(tl.kept.some((e) => e.rev === pinned)).toBe(false)
  })

  it('a document left alone for weeks keeps its last versions', () => {
    const tl = new Timeline()
    tl.burst(T0, 2 * MIN)
    tl.edit(T0 + 60 * DAY)
    expect(tl.kept).toHaveLength(HISTORY_POLICY.floor)
  })
})

describe('DocStore with a clock', () => {
  const clocked = () => {
    let t = T0 + 7 * HOUR
    const dir = tempDir()
    const docs = new DocStore(dir, () => {}, () => new Date(t))
    return { dir, docs, tick: (ms: number) => { t += ms } }
  }

  it('this morning survives an evening of 1-second edits; every listed version restores, also after a delete', async () => {
    const { docs, tick } = clocked()
    let rev = 0
    for (let i = 0; i < 120; i++) { await docs.put('board:b1', rev, board(++rev)); tick(SEC) }
    const morning = rev // 07:02
    tick(12 * HOUR)
    for (let i = 0; i < 120; i++) { await docs.put('board:b1', rev, board(++rev)); tick(SEC) }
    const h = docs.history('board:b1')
    expect(h.map((r) => r.rev)).toContain(morning)
    expect(h.find((r) => r.rev === morning)).toMatchObject({ updatedAt: new Date(T0 + 7 * HOUR + 119 * SEC).toISOString(), summary: { nodes: 1, items: 1 } })
    expect(h.length).toBeLessThan(80)

    await docs.delete('board:b1', rev)
    const after = docs.history('board:b1')
    expect(after[0]).toMatchObject({ deleted: true })
    for (const r of after.filter((x) => !x.deleted).slice(0, 5).concat(after.filter((x) => x.rev === morning))) {
      const back = await docs.restore('board:b1', r.rev)
      expect(back.ok).toBe(true)
    }
    const restored = await docs.restore('board:b1', morning)
    expect(restored.ok).toBe(true)
    expect(JSON.parse(docs.getText('board:b1')!.text)).toEqual(board(morning))
  })

  it('a refused wipe and a restore hold the version they would cover', async () => {
    const { docs, tick } = clocked()
    let rev = 0
    for (let i = 0; i < 10; i++) { await docs.put('board:b1', rev, board(++rev)); tick(SEC) }
    const beforeWipe = rev
    const empty = { schemaVersion: 2, nodes: [{ id: 'mother-todo', kind: 'todo', isMother: true, state: { items: [] } }], edges: [] }
    expect(await docs.put('board:b1', rev, empty)).toMatchObject({ ok: false, reason: 'wipe' })
    for (let i = 0; i < 70; i++) { await docs.put('board:b1', rev, board(++rev)); tick(SEC) }
    const beforeRestore = rev
    expect(await docs.restore('board:b1', beforeWipe)).toEqual({ ok: true, rev: ++rev })
    tick(SEC)
    for (let i = 0; i < 70; i++) { await docs.put('board:b1', rev, board(++rev)); tick(SEC) }
    const revs = docs.history('board:b1').map((r) => r.rev)
    expect(revs).toContain(beforeWipe)
    expect(revs).toContain(beforeRestore)
    expect(revs).not.toContain(beforeWipe - 1)
  })

  it('the history index is not a document, survives a sweep, and goes with a purge', async () => {
    const { dir, docs, tick } = clocked()
    await docs.put('board:b1', 0, board(1))
    tick(SEC)
    await docs.put('board:b1', 1, board(2))
    expect(existsSync(join(dir, 'board%3Ab1%history.json'))).toBe(true)
    expect(docs.list().map((d) => d.name)).toEqual(['board:b1'])
    expect(new DocStore(dir).sweep()).toBe(0)
    await docs.delete('board:b1', 2)
    await docs.purge('board:b1')
    expect(readdirSync(dir)).toEqual(['board%3Ab1.meta.json'])
  })

  it('X-KRNL0-History: latest still keeps only the newest body, with no index (S16)', async () => {
    const { dir, docs, tick } = clocked()
    await docs.put('health:day:2026-11-01', 0, { schemaVersion: 1, i: 0 })
    tick(HOUR)
    for (let i = 1; i < 5; i++) { await docs.put('health:day:2026-11-01', i, { schemaVersion: 1, i }, null, { historyKeep: 1 }); tick(HOUR) }
    expect(docs.history('health:day:2026-11-01').map((r) => r.rev)).toEqual([5])
    expect(readdirSync(dir).sort()).toEqual(['health%3Aday%3A2026-11-01.meta.json', 'health%3Aday%3A2026-11-01.r5.json'])
  })
})
