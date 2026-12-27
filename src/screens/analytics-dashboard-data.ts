/** Sample footfall and sales for the fictional Tallow Lane Books, ending Wednesday 11 November 2026. Replace with your own counts. */
import { seeded } from '../utilities/cx'

export type MetricId = 'visitors' | 'pageviews' | 'signups' | 'bounce' | 'duration'
export type RangeId = '7d' | '30d' | '90d' | 'mtd' | 'lastMonth'
export type SiteId = 'web' | 'docs' | 'status'

export interface MetricMeta {
  /** Display name. */
  label: string
  /** Totals add up over the range; means average. */
  kind: 'sum' | 'mean'
  /** True when a rise is bad news, such as walk-outs. */
  badUp?: boolean
}

export const metricMeta: Record<MetricId, MetricMeta> = {
  visitors: { label: 'Door count', kind: 'sum' },
  pageviews: { label: 'Books handled', kind: 'sum' },
  signups: { label: 'Sales', kind: 'sum' },
  bounce: { label: 'Walk-outs', kind: 'mean', badUp: true },
  'duration': { label: 'Time in shop', kind: 'mean' },
}
export const metricOrder: MetricId[] = ['visitors', 'pageviews', 'signups', 'bounce', 'duration']

export const rangeMeta: Record<RangeId, { label: string; start: number; length: number }> = {
  '7d': { label: 'Past week', start: 173, length: 7 },
  '30d': { label: 'Past 30 days', start: 150, length: 30 },
  '90d': { label: 'Past 90 days', start: 90, length: 90 },
  mtd: { label: 'This month so far', start: 169, length: 11 },
  lastMonth: { label: 'Previous month', start: 138, length: 31 },
}
export const rangeOrder: RangeId[] = ['7d', '30d', '90d', 'mtd', 'lastMonth']

/** The three counting points. The ids stay `web`, `docs` and `status` so saved props keep working. */
export const siteMeta: Record<SiteId, { name: string; scale: number }> = {
  web: { name: 'Shop floor', scale: 1 },
  docs: { name: 'Cellar', scale: 0.31 },
  status: { name: 'Pavement stall', scale: 0.12 },
}

/** Door count over the 30 days that end on 11 November. Rows below are sized against it. */
export const baseVisitors = 2418

const total = 180
/** Relative shape of the last 30 days, starting Tuesday 13 October. Saturdays are busy, 30 October was cellar night and 7 November opened the winter sale. */
const lastThirty = [0.8, 0.85, 0.9, 1.1, 2.1, 1.5, 0.7, 0.75, 0.8, 0.95, 1.15, 2.2, 1.6, 0.7, 0.8, 0.85, 1, 2.6, 2.4, 1.7, 0.75, 0.8, 0.85, 1, 1.3, 2.9, 2, 0.9, 0.85, 0.9]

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
  const rnd = seeded(41)
  const raw = Array.from({ length: total }, (_, i) => {
    if (i >= total - 30) return lastThirty[i - (total - 30)]
    const weekend = i % 7 === 0 ? 0.9 : i % 7 === 1 ? 0.45 : 0
    const bump = rnd() > 0.94 ? 0.8 * rnd() : 0
    return 0.75 + 0.3 * rnd() + weekend + bump
  })
  const visitors = calibrateSum(raw, baseVisitors, 2105)
  const handled = calibrateSum(visitors.map((v) => v * (2.7 + 0.5 * rnd())), 7236, 6150)
  const sales = calibrateSum(visitors.map((v) => v * (0.15 + 0.04 * rnd())), 412, 351)
  const walkouts = calibrateMean(visitors.map(() => 19 + 4 * (rnd() - 0.5)), 18.6, 19.4)
  const dwell = calibrateMean(visitors.map(() => 1240 + 160 * (rnd() - 0.5)), 1260, 1215)
  cache = { visitors, pageviews: handled, signups: sales, bounce: walkouts, 'duration': dwell }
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

/** Numbers for one metric over a range. `scale` shrinks counts for a smaller counting point or an active filter. */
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

/** Shelves and sections people stopped at, busiest first. */
export const pages = rows([['Fiction A to Z', 1420, 14.2], ['Cellar rarities', 930, 38.5], ['Local history', 812, 9.6], ['Sale trolley', 702, 52], ['Maps and atlases', 540, 6.1], ['Science fiction', 455, 12.5], ['Poetry', 420, 11], ['Cookery', 388, 4.3], ['Art monographs', 301, -2.4], ['Travel', 276, 7.7], ['Music and scores', 190, 3.2], ['Story corner', 160, 8.6]])
/** Where people first stopped after coming in. */
export const entryPages = rows([['Front door table', 1480, 12], ['Cellar steps', 410, 40.1], ['Window display', 330, 18.2], ['Side lane shelf', 198, 5.5]])
/** How people say they heard of the shop. */
export const referrers = rows([['Walk-by', 820, 9.9], ['Word of mouth', 440, 21.4], ['Town trail map', 290, 16.2], ['Parish newsletter', 170, -3.8], ['Pennywhistle noticeboard', 160, 30.2], ['Fenland FM mention', 120, 61], ['Crawl passport', 95, 24.3], ['Library Friends sheet', 80, 7.7], ['School bookfair flyer', 50, 3.2]])
/** Events that drew people in. */
export const campaigns = rows([['Winter sale', 610, 44], ['Cellar night', 380, 31], ['Poetry evening', 160, 12], ['Signing day', 120, 21]])
/** Where visitors live. */
export const countries = rows([['Marlow Down', 1020, 12.1], ['Holloway Green', 410, 16.8], ['Tilbury Fen', 260, 9.4], ['Elsewhere in the county', 230, 14], ['Greywether', 210, 24.3], ['Saltmarsh', 150, 6.6], ['Further away', 138, 22.5]])
/** Who comes in and why. */
export const devices = rows([['Regulars', 1100, 6.9, 'Visitor'], ['First timers', 760, 31.2, 'Visitor'], ['Tourists', 320, 19.9, 'Visitor'], ['Dealers', 238, 2.1, 'Visitor'], ['Browsing', 900, 8, 'Reason'], ['Hunting a title', 700, 12.3, 'Reason'], ['Gifts', 520, 35, 'Reason'], ['Selling us books', 298, 10, 'Reason']])
/** Outcomes, with the share of door count that reached each. */
export const goals = rows([['Bought a book', 412, 17.4, '17.0%'], ['Asked for a book search', 178, 13.2, '7.4%'], ['Joined the cellar club', 96, 28, '4.0%'], ['Bought a gift token', 73, 31, '3.0%'], ['Sold us a lot', 64, -4.1, '2.6%'], ['Booked a valuation', 41, 22.4, '1.7%']])

export const savedViews = [
  { id: 'launch', label: 'Winter sale week', when: 'Nov 5', range: '7d' as RangeId, filter: 'Event is Winter sale' as string | null },
  { id: 'pricing', label: 'Cellar rarities', when: '30d', range: '30d' as RangeId, filter: 'Shelf is Cellar rarities' },
  { id: 'organic', label: 'Town trail walkers', when: '90d', range: '90d' as RangeId, filter: 'Found via Town trail map' },
  { id: 'dach', label: 'Greywether visitors', when: '30d', range: '30d' as RangeId, filter: 'Lives in Greywether' },
]

/** Every filter the panel offers, the name of the row it comes from and the share of door count it keeps. */
export const filterOptions: { label: string; name: string; share: number }[] = [
  ...referrers.map((r) => ({ label: `Found via ${r.name}`, name: r.name, share: r.visitors / baseVisitors })),
  ...campaigns.map((r) => ({ label: `Event is ${r.name}`, name: r.name, share: r.visitors / baseVisitors })),
  ...pages.map((p) => ({ label: `Shelf is ${p.name}`, name: p.name, share: p.visitors / baseVisitors })),
  ...countries.map((c) => ({ label: `Lives in ${c.name}`, name: c.name, share: c.visitors / baseVisitors })),
  ...devices.map((d) => ({ label: `${d.extra ?? 'Visitor'} is ${d.name}`, name: d.name, share: d.visitors / baseVisitors })),
]

/** Thirty one-minute counts of people in the shop for the live strip. */
export function realtimeSeed(): number[] {
  const rnd = seeded(5)
  const values = Array.from({ length: 30 }, () => Math.round(5 + rnd() * 13))
  values[29] = 11
  return values
}
