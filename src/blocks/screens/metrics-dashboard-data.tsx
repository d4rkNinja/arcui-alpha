// Sample analytics data for MetricsDashboard. Everything is derived from fixed seeds, so the first render never varies.

export type RangeId = '7d' | '30d' | '90d'
export type FilterKey = 'page' | 'source' | 'country' | 'device' | 'browser'
export type Filters = Partial<Record<FilterKey, string[]>>
export type MetricId = 'visitors' | 'views' | 'signups' | 'bounce' | 'duration'
export type DimensionId = 'page' | 'entry' | 'source' | 'campaign' | 'country' | 'city' | 'device' | 'browser' | 'os'

export type AnalyticsSite = {
  id: string
  name: string
  plan?: string
  /** Traffic relative to the sample's main site. Zero means nothing has been recorded yet. */
  traffic: number
}

export type SavedView = { id: string; name: string; filters: Filters; range: RangeId }

export type AnalyticsGoal = {
  id: string
  name: string
  /** What counts as a completion. */
  trigger: string
  /** Share of visitors who complete it, from 0 to 1. */
  rate: number
  /** Change against the period before, in percent. */
  change: number
}

export type Row = {
  name: string
  /** Share of all visitors, from 0 to 1. */
  share: number
  /** Percent of visits that leave after one page. */
  bounce: number
  /** Average visit in seconds. */
  duration: number
  signupRate: number
  change: number
  /** The row this one belongs to: a city's country or a campaign's source. */
  parent?: string
}

export const ranges: Record<RangeId, { label: string; days: number }> = {
  '7d': { label: 'Last 7 days', days: 7 },
  '30d': { label: 'Last 30 days', days: 30 },
  '90d': { label: 'Last 90 days', days: 90 },
}

export const sampleSites: AnalyticsSite[] = [
  { id: 'app', name: 'northline.app', plan: 'Production', traffic: 1 },
  { id: 'docs', name: 'docs.northline.app', plan: 'Documentation', traffic: 0.44 },
  { id: 'labs', name: 'labs.northline.app', plan: 'No data yet', traffic: 0 },
]

export const sampleViews: SavedView[] = [
  { id: 'pricing', name: 'Pricing traffic', filters: { page: ['/pricing'] }, range: '30d' },
  { id: 'search', name: 'Organic search', filters: { source: ['Google', 'Bing'] }, range: '90d' },
  { id: 'mobile', name: 'Mobile, this week', filters: { device: ['Mobile'] }, range: '7d' },
]

export const sampleGoals: AnalyticsGoal[] = [
  { id: 'trial', name: 'Started a trial', trigger: 'Visits /welcome', rate: 0.034, change: 12.4 },
  { id: 'project', name: 'Created a project', trigger: 'Event project_created', rate: 0.027, change: 8.1 },
  { id: 'cli', name: 'Installed the CLI', trigger: 'Event cli_connected', rate: 0.018, change: 21.7 },
  { id: 'invite', name: 'Invited a teammate', trigger: 'Event invite_sent', rate: 0.011, change: -3.2 },
  { id: 'demo', name: 'Requested a demo', trigger: 'Form demo_request', rate: 0.0042, change: -9.6 },
]

const row = (name: string, share: number, bounce: number, duration: number, signupRate: number, change: number, parent?: string): Row => ({ name, share, bounce, duration, signupRate, change, parent })

export const rows: Record<DimensionId, Row[]> = {
  page: [
    row('/', 0.58, 44, 71, 0.021, 14.2), row('/pricing', 0.27, 31, 134, 0.061, 18.9), row('/docs/quickstart', 0.19, 27, 268, 0.048, 24.5),
    row('/changelog', 0.12, 52, 96, 0.012, 6.3), row('/integrations', 0.1, 38, 112, 0.033, 11.8), row('/blog/incident-reviews', 0.09, 66, 184, 0.008, 41.2),
    row('/signup', 0.08, 22, 88, 0.31, 16.4), row('/docs/api', 0.07, 33, 312, 0.019, 9.7), row('/security', 0.04, 47, 103, 0.027, -4.8), row('/careers', 0.02, 58, 76, 0.001, -12.3),
  ],
  entry: [
    row('/', 0.46, 44, 74, 0.022, 13.1), row('/docs/quickstart', 0.14, 26, 254, 0.044, 27.9), row('/blog/incident-reviews', 0.11, 68, 171, 0.007, 44.6),
    row('/pricing', 0.1, 34, 128, 0.058, 10.2), row('/changelog', 0.08, 55, 84, 0.011, 3.4), row('/integrations', 0.07, 41, 101, 0.029, 8.8), row('/docs/api', 0.04, 36, 296, 0.016, -2.1),
  ],
  source: [
    row('Direct', 0.34, 39, 131, 0.031, 12.6), row('Google', 0.29, 42, 118, 0.026, 19.3), row('GitHub', 0.12, 33, 176, 0.042, 31.0), row('LinkedIn', 0.08, 57, 69, 0.014, 7.2),
    row('Hacker News', 0.06, 71, 92, 0.009, 58.4), row('Newsletter', 0.05, 29, 163, 0.052, 4.9), row('Bing', 0.03, 46, 102, 0.021, -1.7), row('YouTube', 0.02, 49, 88, 0.017, -8.4), row('Reddit', 0.01, 63, 77, 0.01, 2.2),
  ],
  campaign: [
    row('launch-week', 0.061, 48, 97, 0.033, 62.0, 'LinkedIn'), row('brand-search', 0.052, 31, 142, 0.057, 9.4, 'Google'), row('october-changelog', 0.038, 27, 171, 0.049, 6.6, 'Newsletter'),
    row('api-guides', 0.029, 36, 219, 0.028, 14.1, 'Google'), row('maintainer-sponsorship', 0.017, 34, 158, 0.039, 22.8, 'GitHub'),
  ],
  country: [
    row('United States', 0.36, 40, 128, 0.031, 13.8), row('Germany', 0.13, 38, 141, 0.033, 17.2), row('India', 0.12, 45, 117, 0.022, 34.5), row('United Kingdom', 0.1, 41, 119, 0.029, 9.1),
    row('Brazil', 0.08, 48, 104, 0.019, 21.4), row('Japan', 0.07, 36, 156, 0.027, -2.9), row('France', 0.06, 44, 109, 0.024, 6.5), row('Canada', 0.05, 39, 122, 0.03, 11.0), row('Netherlands', 0.03, 35, 138, 0.034, 15.7),
  ],
  city: [
    row('San Francisco', 0.084, 37, 139, 0.036, 16.1, 'United States'), row('New York', 0.079, 41, 121, 0.03, 12.0, 'United States'), row('Berlin', 0.058, 36, 149, 0.035, 19.4, 'Germany'),
    row('Bengaluru', 0.055, 43, 126, 0.025, 38.2, 'India'), row('London', 0.053, 40, 122, 0.03, 8.3, 'United Kingdom'), row('São Paulo', 0.039, 47, 108, 0.02, 23.0, 'Brazil'),
    row('Tokyo', 0.037, 35, 161, 0.028, -3.4, 'Japan'), row('Paris', 0.029, 43, 112, 0.025, 5.2, 'France'), row('Toronto', 0.024, 38, 125, 0.031, 10.6, 'Canada'),
    row('Munich', 0.022, 39, 133, 0.031, 14.9, 'Germany'), row('Pune', 0.021, 46, 113, 0.019, 29.7, 'India'), row('Amsterdam', 0.019, 34, 142, 0.035, 15.0, 'Netherlands'),
  ],
  device: [row('Desktop', 0.68, 37, 149, 0.036, 15.6), row('Mobile', 0.29, 54, 68, 0.012, 24.1), row('Tablet', 0.03, 49, 91, 0.017, -6.2)],
  browser: [row('Chrome', 0.61, 41, 124, 0.029, 17.0), row('Safari', 0.19, 46, 101, 0.022, 11.4), row('Firefox', 0.12, 35, 158, 0.037, 8.9), row('Edge', 0.08, 39, 119, 0.026, 3.1)],
  os: [row('macOS', 0.41, 36, 152, 0.038, 13.2), row('Windows', 0.24, 39, 133, 0.028, 12.5), row('iOS', 0.19, 52, 73, 0.013, 22.6), row('Linux', 0.09, 32, 181, 0.041, 18.8), row('Android', 0.07, 58, 61, 0.009, 27.3)],
}

export const dimensionLabel: Record<DimensionId, string> = {
  page: 'Page', entry: 'Entry page', source: 'Source', campaign: 'Campaign', country: 'Country', city: 'City', device: 'Device', browser: 'Browser', os: 'System',
}

export const filterKeys: { key: FilterKey; label: string }[] = [
  { key: 'page', label: 'Page' }, { key: 'source', label: 'Source' }, { key: 'country', label: 'Country' }, { key: 'device', label: 'Device' }, { key: 'browser', label: 'Browser' },
]

/** The filter a row of each dimension adds. Entry pages, campaigns, cities and systems filter nothing of their own. */
export const filterOf: Partial<Record<DimensionId, FilterKey>> = { page: 'page', entry: 'page', source: 'source', country: 'country', device: 'device', browser: 'browser' }

/** A stable fraction from 0 to 1 for any pair of numbers. */
const noise = (a: number, b: number) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v) }
const seedOf = (text: string) => [...text].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 7)

const HISTORY = 180
/** The last day of the sample, fixed so server and browser agree. */
const END = Date.UTC(2026, 10, 11)
const dayFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const dayLabel = (index: number) => dayFormat.format(END - (HISTORY - 1 - index) * 86_400_000)

function dailyVisitors(seed: number, scale: number) {
  return Array.from({ length: HISTORY }, (_, i) => {
    const weekend = (i + 2) % 7 < 2 ? 0.68 : 1
    const growth = 0.7 + (0.55 * i) / HISTORY
    const launch = i === 172 ? 1.9 : i === 173 ? 1.45 : i === 151 ? 1.6 : 1
    return Math.round(1900 * scale * weekend * growth * launch * (0.88 + noise(i, seed) * 0.24))
  })
}

/** The share of traffic the filters keep, with the bounce, duration and signup rates of what is left. */
function mix(filters: Filters) {
  let share = 1, bounce = 41.6, duration = 126, signups = 0.029
  for (const { key } of filterKeys) {
    const picked = rows[key].filter((r) => filters[key]?.includes(r.name))
    if (!picked.length) continue
    const total = picked.reduce((a, r) => a + r.share, 0)
    const average = (of: (r: Row) => number) => picked.reduce((a, r) => a + of(r) * r.share, 0) / total
    share *= Math.min(1, total)
    bounce += (average((r) => r.bounce) - 41.6) * 0.8
    duration += (average((r) => r.duration) - 126) * 0.8
    signups *= average((r) => r.signupRate) / 0.029
  }
  return { share, bounce, duration, signups }
}

export type DayPoint = { label: string; visitors: number; views: number; signups: number; bounce: number; duration: number }

const point = (visitors: number, i: number, seed: number, m: ReturnType<typeof mix>): DayPoint => ({
  label: dayLabel(i),
  visitors: Math.round(visitors * m.share),
  views: Math.round(visitors * m.share * (2.75 + noise(i, seed + 1) * 0.3)),
  signups: Math.round(visitors * m.share * m.signups * (0.8 + noise(i, seed + 2) * 0.4)),
  bounce: Math.round((m.bounce + (noise(i, seed + 3) - 0.5) * 6 - (i / HISTORY - 0.5) * 3) * 10) / 10,
  duration: Math.round(m.duration + (noise(i, seed + 4) - 0.5) * 24 + (i / HISTORY - 0.5) * 10),
})

/** The chosen range and the same number of days before it. */
export function series(site: AnalyticsSite, filters: Filters, range: RangeId) {
  const days = ranges[range].days
  const seed = seedOf(site.id)
  const m = mix(filters)
  const all = dailyVisitors(seed, site.traffic).map((v, i) => point(v, i, seed, m))
  return { current: all.slice(-days), previous: all.slice(-days * 2, -days) }
}

export type Totals = Record<MetricId, number>

export function totals(points: DayPoint[]): Totals {
  const sum = (key: 'visitors' | 'views' | 'signups') => points.reduce((a, p) => a + p[key], 0)
  const visitors = sum('visitors')
  const weighted = (key: 'bounce' | 'duration') => (visitors ? points.reduce((a, p) => a + p[key] * p.visitors, 0) / visitors : 0)
  return { visitors, views: sum('views'), signups: sum('signups'), bounce: Math.round(weighted('bounce') * 10) / 10, duration: Math.round(weighted('duration')) }
}

export type BreakdownRow = Row & { visitors: number; views: number; signups: number }

/** One dimension's rows for what the filters and range keep, largest first. */
export function breakdown(dimension: DimensionId, visitors: number, filters: Filters, range: RangeId, siteId: string): BreakdownRow[] {
  const own = filterOf[dimension]
  const wanted = own ? filters[own] : undefined
  const parentFilter = dimension === 'city' ? filters.country : dimension === 'campaign' ? filters.source : undefined
  const kept = rows[dimension].filter((r) => (!wanted?.length || wanted.includes(r.name)) && (!parentFilter?.length || parentFilter.includes(r.parent!)))
  // Shares are of all visitors. With its own filter on, a dimension is re-based on what that filter keeps.
  const base = wanted?.length ? Math.min(1, rows[own!].filter((r) => wanted.includes(r.name)).reduce((a, r) => a + r.share, 0)) || 1 : parentFilter?.length ? rows[dimension === 'city' ? 'country' : 'source'].filter((r) => parentFilter.includes(r.name)).reduce((a, r) => a + r.share, 0) || 1 : 1
  const seed = seedOf(siteId + range)
  return kept.map((r) => {
    const n = seedOf(r.name)
    const count = Math.round((visitors * r.share * (0.92 + noise(n, seed) * 0.16)) / base)
    const rowVisitors = Math.min(visitors, count)
    return { ...r, visitors: rowVisitors, views: Math.round(rowVisitors * (1.3 + noise(n, seed + 1) * 0.9)), signups: Math.round(rowVisitors * r.signupRate), change: Math.round((r.change * (range === '7d' ? 0.6 : range === '90d' ? 1.3 : 1)) * 10) / 10 }
  }).sort((a, b) => b.visitors - a.visitors)
}

export const formatNumber = (v: number) => v.toLocaleString('en-US')
export const formatDuration = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, '0')}s` : `${Math.round(s)}s`)
/** A stable live count for tick `t`. */
export const online = (t: number, scale: number) => Math.round((96 + noise(t, 3) * 34 + Math.sin(t / 5) * 12) * scale)
