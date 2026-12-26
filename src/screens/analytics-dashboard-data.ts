/** Sample analytics for the fictional site haiden.io, ending Wednesday 11 November 2026. Replace with your own data. */
import { seeded } from '../utilities/cx'

export type MetricId = 'visitors' | 'pageviews' | 'signups' | 'bounce' | 'duration'
export type RangeId = '7d' | '30d' | '90d' | 'mtd' | 'lastMonth'
export type SiteId = 'web' | 'docs' | 'status'

export interface MetricMeta {
  /** Display name. */
  label: string
  /** Totals add up over the range; means average. */
  kind: 'sum' | 'mean'
  /** True when a rise is bad news, such as bounce rate. */
  badUp?: boolean
}

export const metricMeta: Record<MetricId, MetricMeta> = {
  visitors: { label: 'Visitors', kind: 'sum' },
  pageviews: { label: 'Page views', kind: 'sum' },
  signups: { label: 'Signups', kind: 'sum' },
  bounce: { label: 'Bounce rate', kind: 'mean', badUp: true },
  duration: { label: 'Visit duration', kind: 'mean' },
}
export const metricOrder: MetricId[] = ['visitors', 'pageviews', 'signups', 'bounce', 'duration']

export const rangeMeta: Record<RangeId, { label: string; start: number; length: number }> = {
  '7d': { label: 'Last 7 days', start: 173, length: 7 },
  '30d': { label: 'Last 30 days', start: 150, length: 30 },
  '90d': { label: 'Last 90 days', start: 90, length: 90 },
  mtd: { label: 'Month to date', start: 169, length: 11 },
  lastMonth: { label: 'Last month', start: 138, length: 31 },
}
export const rangeOrder: RangeId[] = ['7d', '30d', '90d', 'mtd', 'lastMonth']

export const siteMeta: Record<SiteId, { name: string; scale: number }> = {
  web: { name: 'haiden.io', scale: 1 },
  docs: { name: 'docs.haiden.io', scale: 0.38 },
  status: { name: 'status.haiden.io', scale: 0.07 },
}

const total = 180
const lastThirty = [1.5, 1.45, 1.55, 1.6, 1.2, 1.25, 1.7, 2.4, 3.8, 2.8, 2.1, 1.8, 1.5, 1.4, 1.75, 1.7, 1.65, 1.7, 1.5, 1.4, 1.5, 1.6, 2.1, 2.95, 2.7, 2.3, 1.9, 1.5, 1.45, 1.7]

function calibrateSum(raw: number[], last: number, prev: number): number[] {
  const n = raw.length
  const sum = (a: number, b: number) => raw.slice(a, b).reduce((x, y) => x + y, 0)
  const kLast = last / sum(n - 30, n)
  const kPrev = prev / sum(n - 60, n - 30)
  const out = raw.map((v, i) => Math.round(v * (i >= n - 30 ? kLast : kPrev)))
  for (const [a, b, target] of [[n - 30, n, last], [n - 60, n - 30, prev]] as const) {
    out[b - 1] += target - out.slice(a, b).reduce((x, y) => x + y, 0)
  }
  return out
}

function calibrateMean(raw: number[], last: number, prev: number): number[] {
  const n = raw.length
  const mean = (a: number, b: number) => raw.slice(a, b).reduce((x, y) => x + y, 0) / (b - a)
  const shiftLast = last - mean(n - 30, n)
  const shiftPrev = prev - mean(n - 60, n - 30)
  return raw.map((v, i) => v + (i >= n - 30 ? shiftLast : shiftPrev))
}

let cache: Record<MetricId, number[]> | null = null

/** Daily values for the last 180 days, oldest first. Built once. */
export function dailySeries(): Record<MetricId, number[]> {
  if (cache) return cache
  const rnd = seeded(11)
  const raw = Array.from({ length: total }, (_, i) => {
    if (i >= total - 30) return lastThirty[i - (total - 30)]
    const weekend = i % 7 === 5 || i % 7 === 6 ? -0.2 : 0
    const bump = rnd() > 0.93 ? 0.9 * rnd() : 0
    return 1.2 + 0.6 * rnd() + weekend + bump
  })
  const visitors = calibrateSum(raw, 55333, 45490)
  const pv = calibrateSum(visitors.map((v) => v * (2.7 + 0.4 * rnd())), 160860, 131960)
  const signups = calibrateSum(visitors.map((v) => v * (0.03 + 0.01 * rnd())), 1926, 1639)
  const bounce = calibrateMean(visitors.map(() => 42 + 5 * (rnd() - 0.5)), 41.9, 40.9)
  const duration = calibrateMean(visitors.map(() => 150 + 30 * (rnd() - 0.5)), 149, 148.4)
  cache = { visitors, pageviews: pv, signups, bounce, duration }
  return cache
}

const endDay = Date.UTC(2026, 10, 11)

/** Label for a day index, such as Oct 13. */
export function dayLabel(index: number): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(endDay - (total - 1 - index) * 86_400_000))
}

export function rangeText(range: RangeId): string {
  const r = rangeMeta[range]
  return `${dayLabel(r.start)} to ${dayLabel(r.start + r.length - 1)}`
}

export interface Summary {
  /** Total or mean for the range. */
  value: number
  /** Same for the period just before. */
  previous: number
  /** Percent change, or points for rates. */
  change: number
  /** Daily values in range. */
  days: number[]
  /** Daily values of the previous period. */
  before: number[]
  /** Day index of the first day. */
  start: number
}

/** Numbers for one metric over a range. `scale` shrinks counts for a smaller site or an active filter. */
export function summarize(metric: MetricId, range: RangeId, scale = 1): Summary {
  const { start, length } = rangeMeta[range]
  const all = dailySeries()[metric]
  const meta = metricMeta[metric]
  const k = meta.kind === 'sum' ? scale : 1
  const days = all.slice(start, start + length).map((v) => v * k)
  const before = all.slice(start - length, start).map((v) => v * k)
  const agg = (a: number[]) => (meta.kind === 'sum' ? a.reduce((x, y) => x + y, 0) : a.reduce((x, y) => x + y, 0) / a.length)
  const value = agg(days)
  const previous = agg(before)
  const change = meta.kind === 'sum' ? ((value / previous) - 1) * 100 : metric === 'bounce' ? value - previous : ((value / previous) - 1) * 100
  return { value, previous, change, days, before, start }
}

export function formatMetric(metric: MetricId, value: number): string {
  if (metric === 'bounce') return `${value.toFixed(1)}%`
  if (metric === 'duration') { const s = Math.round(value); return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s` }
  return Math.round(value).toLocaleString('en-US')
}

export function formatChange(metric: MetricId, change: number): string {
  const abs = Math.abs(change).toFixed(1)
  return metric === 'bounce' ? `${abs} pts` : `${abs}%`
}

export interface Row {
  /** Stable id. */
  id: string
  /** Name. */
  name: string
  /** Visitors over the last 30 days. */
  visitors: number
  /** Percent change versus the period before. */
  change: number
  /** Optional second figure, such as a conversion rate. */
  extra?: string
}

const rows = (list: [string, number, number, string?][]): Row[] => list.map(([name, visitors, change, extra]) => ({ id: name, name, visitors, change, extra }))

export const pages = rows([['/', 32093, 18.2], ['/pricing', 14940, 17.0], ['/product/invoicing', 8853, 34.6], ['/signup', 6640, 27.6], ['/blog/net-30-is-dead', 5201, 15.8], ['/features', 4210, 12.4], ['/docs', 3880, 9.1], ['/about', 2940, 5.3], ['/changelog', 2310, 19.8], ['/contact', 1870, 4.2], ['/login', 1640, 2.2], ['/blog', 1205, 8.6]])
export const entryPages = rows([['/', 21400, 16.4], ['/pricing', 7200, 14.1], ['/blog/net-30-is-dead', 4900, 15.2], ['/product/invoicing', 3600, 28.9], ['/features', 1800, 10.2], ['/docs', 1500, 6.3]])
export const referrers = rows([['Direct', 19920, 31.6], ['Google', 14940, 21.9], ['X', 4703, 16.2], ['Hacker News', 3431, 37.9], ['GitHub', 2656, 22.5], ['Bing', 1980, 12.2], ['LinkedIn', 1540, 9.0], ['Reddit', 1120, 24.3], ['Product Hunt', 890, 61.0], ['Newsletter', 760, 7.7], ['DuckDuckGo', 540, 3.2]])
export const campaigns = rows([['launch-week', 6200, 44.0], ['pricing-test', 3100, 12.0], ['newsletter-nov', 2400, 8.0], ['partner-q4', 1900, 21.0]])
export const countries = rows([['United States', 21400, 19.8], ['Germany', 8200, 24.1], ['United Kingdom', 6900, 15.3], ['France', 3700, 12.6], ['Switzerland', 3100, 30.2], ['Canada', 2900, 9.4], ['Netherlands', 2200, 17.0], ['Other', 6900, 14.0]])
export const devices = rows([['Desktop', 30400, 18.9, 'Device'], ['Mobile', 21100, 25.2, 'Device'], ['Tablet', 3800, 6.1, 'Device'], ['Chrome', 28700, 20.3, 'Browser'], ['Safari', 14200, 22.8, 'Browser'], ['Firefox', 5600, 8.9, 'Browser'], ['Edge', 4100, 11.5, 'Browser']])
export const goals = rows([['Signed up', 1926, 17.5, '3.5%'], ['Started trial', 1204, 13.2, '2.2%'], ['Viewed pricing', 14940, 17.0, '27.0%'], ['Booked demo', 312, 22.4, '0.6%'], ['Upgraded', 188, 9.8, '0.3%'], ['Downloaded report', 905, 31.0, '1.6%']])

export const savedViews = [
  { id: 'launch', label: 'Launch week', when: 'Nov 3', range: '7d' as RangeId, filter: null as string | null },
  { id: 'pricing', label: 'Pricing page', when: '30d', range: '30d' as RangeId, filter: 'Page is /pricing' },
  { id: 'organic', label: 'Organic search', when: '90d', range: '90d' as RangeId, filter: 'Source is Google' },
  { id: 'dach', label: 'DACH visitors', when: '30d', range: '30d' as RangeId, filter: 'Country is Germany' },
]

/** Every filter the popover offers, with the share of visitors it keeps. */
export const filterOptions: { label: string; share: number }[] = [
  ...referrers.map((r) => ({ label: `Source is ${r.name}`, share: r.visitors / 55333 })),
  ...pages.map((p) => ({ label: `Page is ${p.name}`, share: p.visitors / 55333 })),
  ...countries.map((c) => ({ label: `Country is ${c.name}`, share: c.visitors / 55333 })),
  ...devices.map((d) => ({ label: `${d.extra ?? 'Device'} is ${d.name}`, share: d.visitors / 55333 })),
]

/** Thirty one-minute counts for the realtime strip. */
export function realtimeSeed(): number[] {
  const rnd = seeded(5)
  const values = Array.from({ length: 30 }, () => Math.round(80 + rnd() * 90))
  values[29] = 139
  return values
}
