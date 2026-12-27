/** Sample monthly patron pledges (in dollars) for the Lantern Hill Chamber Choir friends scheme: 24 months, Nov 2024 to Oct 2026. */
export const COUNT = 24
export const LAST = COUNT - 1
const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** Pledges from patrons who joined that month. They peak when the season opens and at the winter concerts. */
export const added = [520, 480, 450, 640, 410, 390, 430, 440, 420, 310, 260, 280, 560, 500, 470, 690, 450, 430, 480, 490, 470, 340, 290, 300]
/** Extra monthly giving from existing patrons who raised their pledge. */
export const expansion = [140, 150, 160, 260, 140, 130, 150, 160, 150, 120, 110, 110, 170, 180, 190, 330, 170, 160, 180, 190, 180, 140, 130, 140]
/** Pledges that lapsed, as negative values. They rise over the summer break. */
export const churn = [-210, -220, -230, -250, -240, -230, -220, -230, -240, -270, -310, -330, -240, -250, -260, -280, -260, -250, -240, -250, -270, -300, -340, -350]

export const net = added.map((v, i) => v + expansion[i] + churn[i])
export const stack = added.map((v, i) => v + expansion[i])

/** Total monthly pledges standing at the end of Oct 2025, in dollars. */
const PLEDGES_AUG_2025 = 17_985
const pledgeCache: number[] = new Array<number>(COUNT).fill(PLEDGES_AUG_2025)
// Walk outward from Oct 2025 (index 11): earlier months subtract later net change, later months add their own.
for (let i = 10; i >= 0; i--) pledgeCache[i] = pledgeCache[i + 1] - net[i + 1]
for (let i = 12; i < COUNT; i++) pledgeCache[i] = pledgeCache[i - 1] + net[i]
/** Standing monthly pledges at the end of month `i`. Index -1 is the month before the data starts. */
export const mrrAt = (i: number) => (i < 0 ? pledgeCache[0] - net[0] : pledgeCache[i])

export const monthOf = (i: number) => (10 + i) % 12
export const yearOf = (i: number) => 2024 + Math.floor((10 + i) / 12)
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

/** Sum of one series across a month window. */
export const total = (list: number[], { a, b }: Win) => slice(list, a, b).reduce((x, y) => x + y, 0)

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
  const rate = (from: number, to: number) => avg(Array.from({ length: to - from + 1 }, (_, k) => (Math.abs(churn[from + k]) / mrrAt(from + k - 1)) * 100))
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

/** The range of values the chart needs for a window, given which series are visible and whether the earlier period is drawn. */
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
  if (top <= 0) top = 1000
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
