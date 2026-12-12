// The owner's Google sign-in, handed over by their KRNL0 app (Decision S17).
// Sealed with AES-256-GCM: <data>/state/health-signin.json, key in
// <data>/state/health.key (0600). `state/` is in no backup and no export.
// Never returned by any route, never logged.

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { ensureDir, writeFileAtomic } from '../fsutil.js'

export const signinSchema = z.object({
  mode: z.enum(['shared', 'own']),
  clientId: z.string().min(1).max(300),
  clientSecret: z.string().max(300),
  refreshToken: z.string().min(1).max(2000),
  scopes: z.array(z.enum(['metrics', 'activity', 'sleep', 'settings'])).max(4),
}).strict()
export type HealthSignin = z.infer<typeof signinSchema> & { handedAt: string }

const sealedSchema = z.object({ v: z.literal(1), iv: z.string(), tag: z.string(), data: z.string() })

export class SigninStore {
  private readonly file: string
  private readonly keyFile: string

  constructor(stateDir: string) {
    this.file = join(stateDir, 'health-signin.json')
    this.keyFile = join(stateDir, 'health.key')
  }

  private key(create: boolean): Buffer | null {
    if (existsSync(this.keyFile)) {
      const k = Buffer.from(readFileSync(this.keyFile, 'utf8').trim(), 'base64')
      if (k.length === 32) return k
    }
    if (!create) return null
    ensureDir(join(this.keyFile, '..'))
    const k = randomBytes(32)
    writeFileAtomic(this.keyFile, k.toString('base64'), 0o600)
    return k
  }

  has(): boolean { return this.read() !== null }

  read(): HealthSignin | null {
    if (!existsSync(this.file)) return null
    const key = this.key(false)
    if (!key) return null
    try {
      const s = sealedSchema.parse(JSON.parse(readFileSync(this.file, 'utf8')))
      const d = createDecipheriv('aes-256-gcm', key, Buffer.from(s.iv, 'base64'))
      d.setAuthTag(Buffer.from(s.tag, 'base64'))
      const text = Buffer.concat([d.update(Buffer.from(s.data, 'base64')), d.final()]).toString('utf8')
      const v = JSON.parse(text) as HealthSignin
      return signinSchema.parse({ mode: v.mode, clientId: v.clientId, clientSecret: v.clientSecret, refreshToken: v.refreshToken, scopes: v.scopes }) && v
    } catch {
      return null
    }
  }

  write(v: z.infer<typeof signinSchema>, now = new Date()): void {
    const key = this.key(true)!
    const iv = randomBytes(12)
    const c = createCipheriv('aes-256-gcm', key, iv)
    const data = Buffer.concat([c.update(JSON.stringify({ ...v, handedAt: now.toISOString() }), 'utf8'), c.final()])
    writeFileAtomic(this.file, JSON.stringify({ v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }), 0o600)
  }

  clear(): void {
    rmSync(this.file, { force: true })
  }
}
