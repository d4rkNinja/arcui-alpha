export interface RevenueData {
  /** Month of the first value, as `YYYY-MM`. */
  start: string
  /** Monthly recurring revenue at the end of the month before `start`. */
  opening: number
  /** New monthly revenue from customers who joined that month. */
  added: number[]
  /** Extra monthly revenue from existing customers who upgraded. */
  expansion: number[]
  /** Monthly revenue lost, as negative values. */
  churn: number[]
}

/** Sample figures: 24 months of subscription revenue in dollars. */
export const sampleRevenue: RevenueData = {
  start: '2024-10',
  opening: 1_284_000,
  added: [52, 48, 45, 64, 41, 39, 43, 44, 42, 38, 40, 46, 56, 55, 53, 69, 51, 53, 58, 59, 61, 57, 60, 66].map((v) => v * 1000),
  expansion: [14, 15, 16, 26, 14, 13, 15, 16, 15, 14, 15, 16, 19, 20, 21, 33, 19, 18, 21, 22, 23, 21, 22, 24].map((v) => v * 1000),
  churn: [-21, -22, -23, -25, -24, -23, -22, -23, -24, -27, -26, -25, -24, -25, -26, -28, -26, -25, -24, -25, -23, -24, -22, -23].map((v) => v * 1000),
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface Win { a: number; b: number }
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

const avg = (list: number[]) => list.reduce((x, y) => x + y, 0) / Math.max(1, list.length)
const slice = (list: number[], a: number, b: number) => list.slice(a, b + 1)

/** Sum of one series across a month window. */
export const total = (list: number[], { a, b }: Win) => slice(list, a, b).reduce((x, y) => x + y, 0)

/** Everything the chart derives from a data set. */
export function makeRevenue({ start, opening, added, expansion, churn }: RevenueData) {
  const count = added.length
  const last = count - 1
  const [startYear, startMonth] = start.split('-').map(Number)
  const net = added.map((v, i) => v + expansion[i] + churn[i])
  const stack = added.map((v, i) => v + expansion[i])
  const running: number[] = []
  net.reduce((sum, v) => { running.push(sum + v); return sum + v }, opening)
  /** Monthly recurring revenue at the end of month `i`. Index -1 is the month before the data starts. */
  const mrrAt = (i: number) => (i < 0 ? opening : running[i])

  const monthOf = (i: number) => (startMonth - 1 + i + 1200) % 12
  const yearOf = (i: number) => startYear + Math.floor((startMonth - 1 + i) / 12)
  const monthName = (i: number) => MONTHS[monthOf(i)]
  const monthLong = (i: number) => `${monthName(i)} ${yearOf(i)}`

  const tail = (n: number): Win => ({ a: Math.max(0, last - n + 1), b: last })
  const presets: Array<{ value: string; label: string; win: Win }> = [
    { value: '3', label: '3M', win: tail(3) },
    { value: '6', label: '6M', win: tail(6) },
    { value: '12', label: '12M', win: tail(12) },
    { value: 'all', label: 'All', win: { a: 0, b: last } },
  ]

  /** Figures for a month window, compared with the window of the same length right before it when there is one. */
  const kpis = ({ a, b }: Win): Kpis => {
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
  const domain = ({ a, b }: Win, on: { added: boolean; expansion: boolean; churn: boolean }, compare: boolean) => {
    const from = Math.max(0, Math.floor(a))
    const to = Math.min(last, Math.ceil(b))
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
    if (top <= 0) top = Math.max(...stack, 1)
    return { top: top * 1.08, bottom: bottom * 1.12 }
  }

  return { count, last, added, expansion, churn, net, stack, mrrAt, monthOf, yearOf, monthName, monthLong, presets, kpis, domain }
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
