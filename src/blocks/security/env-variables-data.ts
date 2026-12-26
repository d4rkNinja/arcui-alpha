export type EnvName = 'Development' | 'Preview' | 'Production'
export const envNames: EnvName[] = ['Development', 'Preview', 'Production']

export type EnvVariable = {
  id: string
  key: string
  value: string
  environments: EnvName[]
  /** Sensitive values are write-only: they are never rendered. */
  sensitive: boolean
  /** Display text such as "Aug 12" or "just now". */
  updated: string
  updatedBy: string
}

const v = (id: string, key: string, value: string, environments: EnvName[], sensitive: boolean, updated: string, updatedBy: string): EnvVariable => ({ id, key, value, environments, sensitive, updated, updatedBy })
const all: EnvName[] = ['Development', 'Preview', 'Production']

/** Sample rows. Values are fictional. */
export const VARIABLES: EnvVariable[] = [
  v('1', 'DATABASE_URL', 'postgres://app:local@localhost:5432/storefront', ['Development', 'Preview'], false, 'Aug 12', 'Emma Collins'),
  v('2', 'DATABASE_URL', 'postgres://app:sample-secret@db.northwind.example:5432/storefront', ['Production'], true, 'Aug 12', 'Emma Collins'),
  v('3', 'FEATURE_NEW_CHECKOUT', 'true', all, false, 'Aug 9', 'Marcus Johnson'),
  v('4', 'NEXT_PUBLIC_API_URL', 'http://localhost:4000', ['Development'], false, 'Jul 28', 'Ryan Sullivan'),
  v('5', 'NEXT_PUBLIC_API_URL', 'https://api.northwind.example', ['Preview', 'Production'], false, 'Jul 28', 'Ryan Sullivan'),
  v('6', 'STRIPE_SECRET_KEY', 'sk_test_sample_0000', ['Development', 'Preview'], true, 'Jul 14', 'Sofia Ramirez'),
  v('7', 'STRIPE_SECRET_KEY', 'sk_live_sample_0000', ['Production'], true, 'Jul 14', 'Sofia Ramirez'),
  v('8', 'SENTRY_DSN', 'https://sample@o0.ingest.example/1', ['Preview', 'Production'], false, 'Jun 30', 'Daniel Kim'),
  v('9', 'LOG_LEVEL', 'debug', ['Development'], false, 'Jun 21', 'Emma Collins'),
  v('10', 'LOG_LEVEL', 'info', ['Preview', 'Production'], false, 'Jun 21', 'Emma Collins'),
  v('11', 'REDIS_URL', 'redis://localhost:6379', all, true, 'Jun 2', 'Ryan Sullivan'),
  v('12', 'AUTH_SECRET', 'sample-auth-secret', all, true, 'May 19', 'Daniel Kim'),
  v('13', 'CDN_HOST', 'cdn.northwind.example', ['Production'], false, 'May 4', 'Marcus Johnson'),
  v('14', 'ANALYTICS_ID', 'ana_sample_01', all, false, 'Apr 22', 'Sofia Ramirez'),
]

export const SAMPLE_DOTENV = `# Storefront
export API_TIMEOUT_MS=8000
SUPPORT_EMAIL="help@northwind.example"
LOG_LEVEL=info # production default
2FAST=nope
FEATURE_NEW_CHECKOUT=true`

const KEY = /^[A-Za-z_][A-Za-z0-9_]*$/
export const isEnvKey = (key: string) => KEY.test(key)

function unquote(raw: string) {
  const t = raw.trim()
  const q = t[0]
  if ((q === '"' || q === "'") && t.length > 1) {
    const end = t.indexOf(q, 1)
    if (end > 0) return t.slice(1, end)
  }
  return t.replace(/\s+#.*$/, '').trim()
}

/** Parses .env text. Comments, blanks and an export prefix are handled; later duplicates win; `skipped` counts earlier ones. */
export function parseEnvLines(text: string) {
  const found = new Map<string, string>()
  const bad: string[] = []
  let skipped = 0
  for (const line of text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))) {
    const m = line.replace(/^export\s+/, '').match(/^([^=\s]+)\s*=(.*)$/)
    if (m && isEnvKey(m[1])) {
      if (found.has(m[1])) skipped += 1
      found.set(m[1], unquote(m[2]))
    } else bad.push(line)
  }
  return { ok: [...found.entries()] as [string, string][], bad, skipped }
}

/** Valid `[key, value]` pairs and the lines that could not be read. */
export function parseEnv(text: string) {
  const { ok, bad } = parseEnvLines(text)
  return { ok, bad }
}

/** Six characters that identify a value without exposing it. */
export function fingerprint(value: string) {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619) >>> 0
  return h.toString(16).padStart(8, '0').slice(0, 6)
}
