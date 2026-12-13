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
// History (Decision S15): the last HISTORY_KEEP bodies of each document stay
// (`<file>.r<rev>.json` with rev <= meta.rev), also after a delete, so one bad
// upload can be undone: `restore` writes an old body as a new revision.
//
// A deleted document keeps its meta as a tombstone, so a client that was
// offline learns about the delete instead of bringing the document back.

import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { ensureDir, KeyedLock, writeFileAtomic, writeJsonAtomic } from '../fsutil.js'
import { boardSummary, isBlankBoard } from './blank.js'

/** Bodies kept per document (Decision S15). */
export const HISTORY_KEEP = 50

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
export interface PutOptions { intent?: string | null   /** Decision S16: bodies to keep, the current one included (`X-KRNL0-History: latest` = 1). Default HISTORY_KEEP. */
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
        if (cur.body !== null && !isBlankBoard(cur.body)) return { ok: false, reason: 'wipe', rev: cur.rev, body: cur.body } satisfies PutResult
      }
      const next = rev + 1
      this.writeRevision(name, next, text, incomingSv, Math.max(1, Math.min(HISTORY_KEEP, opts.historyKeep ?? HISTORY_KEEP)))
      this.onChange({ kind: 'doc', name, rev: next, deleted: false, by })
      return { ok: true, rev: next } satisfies PutResult
    })
  }

  private writeRevision(name: string, next: number, text: string, schemaVersion: number | null, keep = HISTORY_KEEP): void {
    writeFileAtomic(this.bodyPath(name, next), text)
    writeJsonAtomic(this.metaPath(name), { rev: next, schemaVersion, updatedAt: this.now().toISOString(), size: Buffer.byteLength(text) } satisfies DocMeta)
    this.pruneHistory(name, next, keep)
  }

  /** Decision S15: the stored revisions of a document, newest first. */
  history(name: string): Revision[] {
    if (!DOC_NAME.test(name)) return []
    const meta = this.meta(name)
    if (!meta) return []
    const out: Revision[] = []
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
        if (rev !== meta.rev || meta.deleted) updatedAt = st.mtime.toISOString()
        summary = name.startsWith('board:') ? boardSummary(JSON.parse(readFileSync(p, 'utf8'))) : null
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
      try {
        const v = (JSON.parse(text) as Record<string, unknown>).schemaVersion
        sv = typeof v === 'number' && Number.isFinite(v) ? v : null
      } catch { return { ok: false, reason: 'missing' } satisfies RestoreResult }
      const next = meta.rev + 1
      this.writeRevision(name, next, text, sv)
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

  /** Keeps the newest HISTORY_KEEP bodies up to `current` (best effort); drops the pre-revision body. */
  private pruneHistory(name: string, current: number, keep = HISTORY_KEEP): void {
    const old = this.bodyRevs(name).filter((r) => r <= current).sort((a, b) => b - a).slice(keep)
    for (const r of old) rmSync(this.bodyPath(name, r), { force: true })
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
