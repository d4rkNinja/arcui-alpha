import { seeded } from '../../utilities/cx'

export interface ScatterPoint {
  /** Value on the horizontal axis, such as monthly acquisition spend. */
  x: number
  /** Value on the vertical axis, such as net new ARR. */
  y: number
}
export interface ScatterNote {
  /** Month index the note labels. */
  index: number
  text: string
  /** Where the label sits against its point. */
  side?: 'above' | 'left'
}
export interface ScatterSeries {
  id: string
  name: string
  /** Points in time order. Every series needs the same number of points. */
  points: ScatterPoint[]
  notes?: ScatterNote[]
}
export interface ScatterAxis {
  /** Short name used in the readout. */
  name: string
  /** Title printed on the axis. */
  title: string
  min: number
  max: number
  step: number
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** Month labels from January 2025, one per point. */
export const scatterMonths = Array.from({ length: 18 }, (_, i) => `${MONTHS[i % 12]} ${2025 + Math.floor(i / 12)}`)

const wander = (seed: number, fn: (t: number) => [number, number]): ScatterPoint[] => {
  const r = seeded(seed)
  return Array.from({ length: 18 }, (_, i) => {
    const [x, y] = fn(i / 17)
    return { x: Math.round(x + (r() - 0.5) * 3), y: Math.round(y + (r() - 0.5) * 5) }
  })
}

/** Sample monthly spend and net new ARR for three acquisition channels, in thousands of dollars. */
export const scatterSeries: ScatterSeries[] = [
  {
    id: 'search', name: 'Paid search',
    points: wander(21, (t) => [42 + 82 * Math.sin(t * Math.PI * 0.72), 40 + 30 * t + 105 * t ** 3]),
    notes: [{ index: 9, text: 'Bids capped', side: 'left' }],
  },
  {
    id: 'partners', name: 'Partners',
    points: wander(33, (t) => [28 + 64 * t - 10 * Math.sin(t * Math.PI), 26 + 130 * t - 18 * Math.sin(t * Math.PI * 2)]),
    notes: [{ index: 7, text: 'Reseller launch', side: 'left' }],
  },
  {
    id: 'outbound', name: 'Outbound',
    points: wander(47, (t) => [96 - 36 * t + 22 * Math.sin(t * Math.PI), 58 + 46 * t + 18 * Math.sin(t * Math.PI * 1.6)]),
    notes: [{ index: 11, text: 'New playbook', side: 'above' }],
  },
]

export const scatterXAxis: ScatterAxis = { name: 'Spend', title: 'Acquisition spend per month', min: 0, max: 150, step: 30 }
export const scatterYAxis: ScatterAxis = { name: 'Net new ARR', title: 'Net new ARR', min: 0, max: 200, step: 40 }
