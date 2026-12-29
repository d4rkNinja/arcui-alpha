export type EnvName = 'Local' | 'Staging' | 'Live'
export const envNames: EnvName[] = ['Local', 'Staging', 'Live']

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
const all: EnvName[] = ['Local', 'Staging', 'Live']

/** Sample rows for a storefront app. Every value is fictional. */
export const VARIABLES: EnvVariable[] = [
  v('1', 'DATABASE_URL', 'postgres://app:local@localhost:5432/store', ['Local', 'Staging'], false, 'Sep 3', 'Maya Chen'),
  v('2', 'DATABASE_URL', 'postgres://app:sample-secret@db.northline.example:5432/store', ['Live'], true, 'Sep 3', 'Maya Chen'),
  v('3', 'PAYMENTS_SECRET_KEY', 'pay_test_sample_0000', ['Local', 'Staging'], true, 'Aug 27', 'Sam Okafor'),
  v('4', 'PAYMENTS_SECRET_KEY', 'pay_live_sample_0000', ['Live'], true, 'Aug 27', 'Sam Okafor'),
  v('5', 'NEXT_PUBLIC_SITE_URL', 'http://localhost:3000', ['Local'], false, 'Aug 11', 'Dana Reyes'),
  v('6', 'NEXT_PUBLIC_SITE_URL', 'https://shop.northline.example', ['Staging', 'Live'], false, 'Aug 11', 'Dana Reyes'),
  v('7', 'FEATURE_NEW_CHECKOUT', 'true', ['Local', 'Staging'], false, 'Jul 22', 'Priya Natarajan'),
  v('8', 'LOG_LEVEL', 'debug', ['Local'], false, 'Jun 18', 'Maya Chen'),
  v('9', 'LOG_LEVEL', 'info', ['Staging', 'Live'], false, 'Jun 18', 'Maya Chen'),
  v('11', 'ANALYTICS_WRITE_KEY', 'an_test_sample_0000', ['Local', 'Staging'], false, 'Jun 5', 'Priya Natarajan'),
  v('10', 'SESSION_SECRET', 'sample-session-secret', all, true, 'May 23', 'Sam Okafor'),
]

export const SAMPLE_DOTENV = `# Copied from .env.local
SEARCH_INDEX_NAME=products
export SHIPPING_API_TOKEN="shp_test_sample_4e9c"
LOG_LEVEL=warn
2FA_SECRET=JBSWY3DPEHPK3PXP
LOG_LEVEL=error`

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

export type EnvLine = { line: number; key: string; state: 'ok' | 'duplicate' | 'invalid'; /** For a duplicate, the line that wins. */ winner?: number }

/** One entry per assignment line, so an import can say what happens to each before it runs. */
export function describeEnvLines(text: string): EnvLine[] {
  const out: EnvLine[] = []
  const last = new Map<string, EnvLine>()
  text.split('\n').forEach((raw, index) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const body = line.replace(/^export\s+/, '')
    const m = body.match(/^([^=\s]+)\s*=/)
    const entry: EnvLine = { line: index + 1, key: m ? m[1] : body, state: m && isEnvKey(m[1]) ? 'ok' : 'invalid' }
    if (entry.state === 'ok') {
      const earlier = last.get(entry.key)
      if (earlier) { earlier.state = 'duplicate'; earlier.winner = entry.line }
      last.set(entry.key, entry)
    }
    out.push(entry)
  })
  return out
}

/** Six characters that identify a value without exposing it. */
export function fingerprint(value: string) {
  let h = 2166136261
  for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619) >>> 0
  return h.toString(16).padStart(8, '0').slice(0, 6)
}
