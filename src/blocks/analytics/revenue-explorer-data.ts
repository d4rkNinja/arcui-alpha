/** Sample monthly revenue (in thousands of dollars) for the revenue explorer: 24 months, Sep 2024 to Aug 2026. */
export const COUNT = 24
export const LAST = COUNT - 1
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** New business revenue added each month. */
export const added = [43, 45, 46, 40, 48, 50, 52, 51, 53, 56, 57, 59, 68, 64, 62, 47, 67, 69, 73, 72, 71, 72, 66, 64]
/** Expansion revenue from existing customers. */
export const expansion = [14, 16, 17, 15, 18, 19, 20, 21, 22, 22, 23, 23, 20, 27, 30, 31, 33, 26, 31, 31, 30, 31, 30, 33]
/** Churned revenue, as negative values. */
export const churn = [-22, -23, -24, -23, -25, -24, -26, -26, -27, -27, -28, -28, -27, -29, -28, -29, -31, -30, -35, -37, -37, -33, -38, -34]

export const net = added.map((v, i) => v + expansion[i] + churn[i])
export const stack = added.map((v, i) => v + expansion[i])

/** Monthly recurring revenue at the end of Aug 2025, in dollars. */
const MRR_AUG_2025 = 1_798_500
const mrrCache: number[] = new Array<number>(COUNT).fill(MRR_AUG_2025)
// Walk outward from Aug 2025 (index 11): earlier months subtract later net change, later months add their own.
for (let i = 10; i >= 0; i--) mrrCache[i] = mrrCache[i + 1] - net[i + 1] * 1000
for (let i = 12; i < COUNT; i++) mrrCache[i] = mrrCache[i - 1] + net[i] * 1000
/** MRR at the end of month `i`. Index -1 is the month before the data starts. */
export const mrrAt = (i: number) => (i < 0 ? mrrCache[0] - net[0] * 1000 : mrrCache[i])

export const monthOf = (i: number) => (8 + i + 120) % 12
export const yearOf = (i: number) => 2024 + Math.floor((8 + i) / 12)
export const monthName = (i: number) => monthNames[monthOf(i)]
export const monthLong = (i: number) => `${monthName(i)} ${yearOf(i)}`

export interface Win { a: number; b: number }
export const presets: Array<{ value: string; label: string; win: Win }> = [
  { value: '3', label: '3M', win: { a: LAST - 2, b: LAST } },
  { value: '6', label: '6M', win: { a: LAST - 5, b: LAST } },
  { value: '12', label: '12M', win: { a: LAST - 11, b: LAST } },
  { value: 'all', label: 'All', win: { a: 0, b: LAST } },
]

const avg = (list: number[]) => list.reduce((x, y) => x + y, 0) / Math.max(1, list.length)
const slice = (list: number[], a: number, b: number) => list.slice(a, b + 1)

export interface Kpis {
  mrr: number
  mrrDelta: number
  since: string
  netAvg: number
  netDelta: number | null
  churnRate: number
  churnDelta: number | null
  months: number
}

/** Figures for a month window, compared with the window of the same length right before it when there is one. */
export function kpis({ a, b }: Win): Kpis {
  const months = b - a + 1
  const rate = (from: number, to: number) => avg(Array.from({ length: to - from + 1 }, (_, k) => (Math.abs(churn[from + k]) * 1000) / mrrAt(from + k - 1) * 100))
  const netAvg = avg(slice(net, a, b))
  const hasPrev = a - months >= 0
  const churnRate = rate(a, b)
  return {
    mrr: mrrAt(b),
    mrrDelta: (mrrAt(b) / mrrAt(a - 1) - 1) * 100,
    since: monthLong(a - 1),
    netAvg,
    netDelta: hasPrev ? (netAvg / avg(slice(net, a - months, a - 1)) - 1) * 100 : null,
    churnRate,
    churnDelta: hasPrev ? churnRate - rate(a - months, a - 1) : null,
    months,
  }
}

/** The range of values the chart needs for a window, given which series are visible and whether last period is drawn. */
export function domain({ a, b }: Win, on: { added: boolean; expansion: boolean; churn: boolean }, compare: boolean) {
  const from = Math.max(0, Math.floor(a))
  const to = Math.min(LAST, Math.ceil(b))
  const shift = Math.round(b - a) + 1
  let top = 0
  let bottom = 0
  for (let i = from; i <= to; i++) {
    const tops = [on.expansion ? stack[i] : on.added ? added[i] : 0]
    const j = i - shift
    if (compare && j >= 0) tops.push(on.expansion ? stack[j] : on.added ? added[j] : 0)
    top = Math.max(top, ...tops)
    if (on.churn) bottom = Math.min(bottom, churn[i])
  }
  if (top <= 0) top = 100
  return { top: top * 1.04, bottom: bottom * 1.04 }
}

/** Smooth path through points using a Catmull-Rom to Bezier conversion. */
export function smooth(points: Array<[number, number]>): string {
  if (!points.length) return ''
  if (points.length === 1) return `M${points[0][0]} ${points[0][1]}`
  let d = `M${points[0][0].toFixed(2)} ${points[0][1].toFixed(2)}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i]
    const p1 = points[i]
    const p2 = points[i + 1]
    const p3 = points[i + 2] ?? p2
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += `C${c1x.toFixed(2)} ${c1y.toFixed(2)} ${c2x.toFixed(2)} ${c2y.toFixed(2)} ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`
  }
  return d
}
