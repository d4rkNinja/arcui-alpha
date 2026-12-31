/** Types, sample data and the threshold evaluation behind the alert rules screen. Everything here is deterministic. */

export type AlertDirection = 'above' | 'below'
export type AlertSeverity = 'critical' | 'warning' | 'info'

export interface AlertMetric {
  id: string
  label: string
  /** Shown after values, such as "ms" or "%". */
  unit: string
  min: number
  max: number
  step: number
  /** One reading every 15 minutes, oldest first. The last one is now. */
  samples: number[]
}

export interface AlertRule {
  id: string
  name: string
  service: string
  metricId: string
  direction: AlertDirection
  threshold: number
  /** How long the metric must stay past the threshold before the rule fires. */
  windowMinutes: number
  severity: AlertSeverity
  /** Ids of the channels that are notified. */
  channels: string[]
  snoozed?: boolean
  muted?: boolean
}

export interface AlertChannel {
  id: string
  name: string
  target: string
  /** Notifies the on-call rotation rather than a fixed address. */
  pagesOnCall?: boolean
}

export interface OnCallPerson {
  name: string
  /** Such as "Primary, until Fri 09:00". */
  role: string
}

/** Minutes between two samples. */
export const STEP_MINUTES = 15
const POINTS = 7 * 24 * (60 / STEP_MINUTES)

type Spike = [start: number, length: number, peak: number]

/** A seeded day and night curve with a few spikes, so the sample history is the same on every render. */
function series(seed: number, base: number, swing: number, noise: number, spikes: Spike[], decimals = 0): number[] {
  let state = seed
  const random = () => (state = (state * 48271) % 2147483647) / 2147483647
  let drift = 0
  return Array.from({ length: POINTS }, (_, i) => {
    drift = drift * 0.7 + (random() - 0.5) * noise
    let value = base + swing * Math.sin((i / 96) * Math.PI * 2 - 1.9) + drift
    const spike = spikes.find(([start, length]) => i >= start && i < start + length)
    if (spike) value = spike[2] + (random() - 0.5) * noise * 0.6
    return Number(value.toFixed(decimals))
  })
}

export const sampleMetrics: AlertMetric[] = [
  { id: 'latency', label: 'API p95 latency', unit: 'ms', min: 0, max: 2000, step: 25, samples: series(11, 360, 80, 70, [[40, 1, 720], [128, 5, 860], [214, 1, 690], [301, 9, 940], [372, 1, 670], [455, 2, 820], [521, 1, 710], [575, 6, 905], [668, 4, 880]]) },
  { id: 'errors', label: 'Checkout error rate', unit: '%', min: 0, max: 20, step: 0.1, samples: series(23, 0.8, 0.25, 0.35, [[95, 1, 2.6], [262, 3, 3.9], [410, 1, 2.4], [556, 2, 3.1]], 2) },
  { id: 'queue', label: 'Job queue depth', unit: 'jobs', min: 0, max: 20000, step: 100, samples: series(37, 2100, 900, 500, [[150, 6, 6400], [344, 2, 5600], [488, 9, 7800]]) },
  { id: 'cpu', label: 'Database CPU', unit: '%', min: 0, max: 100, step: 1, samples: series(41, 54, 14, 7, [[180, 3, 89], [395, 6, 93], [610, 2, 88]]) },
  { id: 'signin', label: 'Sign in success rate', unit: '%', min: 50, max: 100, step: 0.5, samples: series(53, 98.4, 0.4, 0.6, [[220, 3, 93.5], [505, 4, 92], [640, 1, 95]], 1) },
  { id: 'cache', label: 'Cache hit ratio', unit: '%', min: 50, max: 100, step: 0.5, samples: series(67, 95, 1.2, 1.4, [[117, 5, 86], [330, 2, 88], [470, 8, 84]], 1) },
]

export const sampleRules: AlertRule[] = [
  { id: 'latency', name: 'Slow API responses', service: 'api-gateway', metricId: 'latency', direction: 'above', threshold: 600, windowMinutes: 30, severity: 'critical', channels: ['chat', 'paging'] },
  { id: 'errors', name: 'Checkout errors', service: 'checkout', metricId: 'errors', direction: 'above', threshold: 2, windowMinutes: 30, severity: 'critical', channels: ['chat', 'paging'] },
  { id: 'queue', name: 'Job queue backlog', service: 'worker', metricId: 'queue', direction: 'above', threshold: 5000, windowMinutes: 60, severity: 'warning', channels: ['chat'] },
  { id: 'cpu', name: 'Database CPU', service: 'postgres', metricId: 'cpu', direction: 'above', threshold: 85, windowMinutes: 60, severity: 'warning', channels: ['chat', 'email'] },
  { id: 'signin', name: 'Sign in failures', service: 'auth', metricId: 'signin', direction: 'below', threshold: 96, windowMinutes: 30, severity: 'warning', channels: ['chat'], snoozed: true },
  { id: 'cache', name: 'Cache misses', service: 'cdn', metricId: 'cache', direction: 'below', threshold: 90, windowMinutes: 60, severity: 'info', channels: ['email'], muted: true },
]

export const sampleChannels: AlertChannel[] = [
  { id: 'chat', name: 'Team chat', target: '#incidents' },
  { id: 'paging', name: 'Paging', target: 'Platform rotation', pagesOnCall: true },
  { id: 'email', name: 'Email', target: 'platform@acme.example' },
]

export const sampleOnCall: OnCallPerson[] = [
  { name: 'Amara Osei', role: 'Primary, until Fri 09:00' },
  { name: 'Jonas Weber', role: 'Secondary, until Fri 09:00' },
  { name: 'Priya Nair', role: 'Next, from Fri 09:00' },
]

/** A stretch of samples past the threshold. `end` is exclusive. */
export interface Breach {
  start: number
  end: number
  peak: number
  /** Long enough for the rule to fire. */
  fires: boolean
}

export function evaluate(samples: number[], direction: AlertDirection, threshold: number, windowMinutes: number): Breach[] {
  const need = Math.max(1, Math.ceil(windowMinutes / STEP_MINUTES))
  const past = (v: number) => (direction === 'above' ? v > threshold : v < threshold)
  const out: Breach[] = []
  let start = -1
  for (let i = 0; i <= samples.length; i++) {
    if (i < samples.length && past(samples[i])) {
      if (start < 0) start = i
    } else if (start >= 0) {
      const run = samples.slice(start, i)
      out.push({ start, end: i, peak: direction === 'above' ? Math.max(...run) : Math.min(...run), fires: i - start >= need })
      start = -1
    }
  }
  return out
}

export const formatDuration = (minutes: number) => {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h ? (m ? `${h}\u00a0h ${m}\u00a0min` : `${h}\u00a0h`) : `${m}\u00a0min`
}

export const formatValue = (value: number, unit: string) => `${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}${unit === '%' ? '%' : ` ${unit}`}`

const clock = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' })

/** The moment sample `index` of `length` was taken, given when the last one was. */
export const sampleTime = (endsAt: string, index: number, length: number) => new Date(Date.parse(endsAt) - (length - 1 - index) * STEP_MINUTES * 60_000)
export const formatTime = (date: Date) => clock.format(date)
export const formatDay = (date: Date) => weekday.format(date)
