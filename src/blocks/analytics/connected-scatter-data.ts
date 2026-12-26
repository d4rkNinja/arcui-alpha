import { seeded } from '../../utilities/cx'

export interface ScatterPoint {
  /** Value on the horizontal axis, such as acquisition cost. */
  x: number
  /** Value on the vertical axis, such as lifetime value. */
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

const paid: [number, number][] = [
  [760, 3000], [810, 3040], [850, 3090], [890, 3110], [950, 3120], [1010, 3100], [1070, 3090], [1130, 3080], [1190, 3070],
  [1240, 3060], [1280, 3070], [1310, 3130], [1320, 3200], [1300, 3380], [1250, 3600], [1170, 3880], [1070, 4250], [960, 4640],
]

const wander = (seed: number, fn: (t: number) => [number, number]): ScatterPoint[] => {
  const r = seeded(seed)
  return Array.from({ length: 18 }, (_, i) => {
    const [x, y] = fn(i / 17)
    return { x: Math.round(x + (r() - 0.5) * 16), y: Math.round(y + (r() - 0.5) * 70) }
  })
}

export const scatterSeries: ScatterSeries[] = [
  {
    id: 'paid', name: 'Paid search', points: paid.map(([x, y]) => ({ x, y })),
    notes: [{ index: 5, text: 'Broad match on', side: 'above' }, { index: 14, text: 'Annual plans', side: 'left' }],
  },
  {
    id: 'organic', name: 'Organic',
    points: wander(5, (t) => [340 + 190 * t + 40 * Math.sin(t * Math.PI), 2150 + 1200 * t ** 1.4]),
    notes: [{ index: 9, text: 'Guides launched', side: 'left' }],
  },
  {
    id: 'partners', name: 'Partners',
    points: wander(9, (t) => [620 + 360 * Math.sin(t * Math.PI * 0.9), 2400 + 2800 * t ** 1.2]),
    notes: [{ index: 11, text: 'New resellers', side: 'left' }],
  },
]

export const scatterXAxis: ScatterAxis = { name: 'CAC', title: 'Customer acquisition cost', min: 200, max: 1800, step: 200 }
export const scatterYAxis: ScatterAxis = { name: 'LTV', title: '12 month lifetime value', min: 2000, max: 6000, step: 1000 }
