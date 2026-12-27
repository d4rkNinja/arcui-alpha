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

/** Sample rows for a callout dispatch board. Values are fictional. */
export const VARIABLES: EnvVariable[] = [
  v('1', 'CALLOUT_DB_URL', 'postgres://dispatch:local@localhost:5432/callouts', ['Local', 'Staging'], false, 'Sep 3', 'Orla Fenwick'),
  v('2', 'CALLOUT_DB_URL', 'postgres://dispatch:sample-secret@db.kestrelridge.example:5432/callouts', ['Live'], true, 'Sep 3', 'Orla Fenwick'),
  v('3', 'FEATURE_LIVE_TRACKING', 'true', all, false, 'Aug 27', 'Bryn Halloran'),
  v('4', 'MAP_TILE_URL', 'http://localhost:4000/tiles', ['Local'], false, 'Aug 11', 'Tobias Wren'),
  v('5', 'MAP_TILE_URL', 'https://tiles.kestrelridge.example', ['Staging', 'Live'], false, 'Aug 11', 'Tobias Wren'),
  v('6', 'PAGER_GATEWAY_KEY', 'pg_test_sample_0000', ['Local', 'Staging'], true, 'Jul 22', 'Maren Tolliver'),
  v('7', 'PAGER_GATEWAY_KEY', 'pg_live_sample_0000', ['Live'], true, 'Jul 22', 'Maren Tolliver'),
  v('8', 'WEATHER_FEED_URL', 'https://feeds.highfell.example/forecast', ['Staging', 'Live'], false, 'Jul 6', 'Ioan Peverell'),
  v('9', 'LOGBOOK_DETAIL', 'debug', ['Local'], false, 'Jun 18', 'Orla Fenwick'),
  v('10', 'LOGBOOK_DETAIL', 'info', ['Staging', 'Live'], false, 'Jun 18', 'Orla Fenwick'),
  v('11', 'MUSTER_QUEUE_URL', 'redis://localhost:6379', all, true, 'Jun 5', 'Tobias Wren'),
  v('12', 'SESSION_SECRET', 'sample-session-secret', all, true, 'May 23', 'Ioan Peverell'),
  v('13', 'RADIO_BRIDGE_HOST', 'bridge.kestrelridge.example', ['Live'], false, 'May 9', 'Bryn Halloran'),
  v('14', 'HUT_ACCESS_CODE', 'hut_sample_01', all, false, 'Apr 17', 'Maren Tolliver'),
]

export const SAMPLE_DOTENV = `# Dispatch board
export CALLOUT_TIMEOUT_MS=8000
CONTROL_ROOM_EMAIL="control@kestrelridge.example"
LOGBOOK_DETAIL=info # live default
3RD_HUT=nope
FEATURE_LIVE_TRACKING=true`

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
