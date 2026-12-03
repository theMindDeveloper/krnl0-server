// Service keys for the Views API (Decision S14, F34–F35). Read-only keys
// that other services (a screen's backend, Home Assistant) send as
// `Authorization: Bearer k0v_…`. Stored only as SHA-256 hashes in
// <data>/auth/service-keys.json (mode 0600), re-read when it changes on disk
// so `krnl0 keys` works while the server runs. A key reads only its own
// views and boards and is refused by every other route.

import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import { JsonFile } from '../fsutil.js'
import { randomToken, safeEqual, sha256Hex } from '../auth/tokens.js'

export const MAX_SERVICE_KEYS = 20
export const VIEW_NAMES = ['today', 'week', 'timer'] as const
export type ViewName = (typeof VIEW_NAMES)[number]
export const SERVICE_KEY_PREFIX = 'k0v_'
/** How often a key's "last used" is written (a screen may poll every minute). */
const TOUCH_EVERY_MS = 60_000

export const BOARD_REF = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/

const keySchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{8,16}$/),
  name: z.string().min(1).max(60),
  keyHash: z.string().regex(/^[0-9a-f]{64}$/),
  views: z.array(z.enum(VIEW_NAMES)).min(1).max(VIEW_NAMES.length),
  /** Board ids it may read; empty = the first board in the boards list. */
  boards: z.array(z.string().regex(BOARD_REF)).max(50),
  createdAt: z.number(),
  lastUsedAt: z.number().nullable(),
}).strict()
export type ServiceKey = z.infer<typeof keySchema>

const fileSchema = z.object({ v: z.literal(1), keys: z.array(keySchema).max(MAX_SERVICE_KEYS) }).strict()
type KeysFile = z.infer<typeof fileSchema>

/** What the owner sees of a key: never its hash. */
export interface ServiceKeyInfo { id: string; name: string; views: ViewName[]; boards: string[]; createdAt: number; lastUsedAt: number | null }

export const infoOf = (k: ServiceKey): ServiceKeyInfo => ({ id: k.id, name: k.name, views: [...k.views], boards: [...k.boards], createdAt: k.createdAt, lastUsedAt: k.lastUsedAt })

export class TooManyKeys extends Error {}

export class ServiceKeyStore {
  private readonly file: JsonFile<KeysFile>

  constructor(path: string, private readonly now: () => number = Date.now) {
    this.file = new JsonFile(path, fileSchema, () => ({ v: 1, keys: [] }))
  }

  list(): ServiceKey[] { return this.file.get().keys }

  get(id: string): ServiceKey | null { return this.list().find((k) => k.id === id) ?? null }

  /** A new key: the key itself is returned this once. */
  create(name: string, views: readonly ViewName[], boards: readonly string[]): { key: string; record: ServiceKey } {
    const key = randomToken(SERVICE_KEY_PREFIX)
    const record: ServiceKey = keySchema.parse({
      id: randomBytes(9).toString('base64url'),
      name: name.trim().slice(0, 60) || 'Service',
      keyHash: sha256Hex(key),
      views: [...new Set(views)],
      boards: [...new Set(boards)],
      createdAt: this.now(),
      lastUsedAt: null,
    })
    this.file.update((f) => {
      if (f.keys.length >= MAX_SERVICE_KEYS) throw new TooManyKeys(`At most ${MAX_SERVICE_KEYS} keys. Delete one first.`)
      return { ...f, keys: [...f.keys, record] }
    })
    return { key, record }
  }

  /** The key a request carries, or null. Marks it used (at most once a minute, and always the first time). */
  find(token: string | undefined): ServiceKey | null {
    if (!token || !token.startsWith(SERVICE_KEY_PREFIX) || token.length > 200) return null
    const hash = sha256Hex(token)
    const found = this.list().find((k) => safeEqual(k.keyHash, hash))
    if (!found) return null
    const now = this.now()
    if (found.lastUsedAt === null || now - found.lastUsedAt > TOUCH_EVERY_MS) {
      this.file.update((f) => ({ ...f, keys: f.keys.map((k) => (k.id === found.id ? { ...k, lastUsedAt: now } : k)) }))
      return { ...found, lastUsedAt: now }
    }
    return found
  }

  stillValid(id: string): boolean { return this.list().some((k) => k.id === id) }

  remove(id: string): boolean {
    let found = false
    this.file.update((f) => {
      const keys = f.keys.filter((k) => k.id !== id)
      found = keys.length !== f.keys.length
      return found ? { ...f, keys } : f
    })
    return found
  }
}
