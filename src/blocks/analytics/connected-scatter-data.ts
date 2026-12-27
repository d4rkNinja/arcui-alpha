import { seeded } from '../../utilities/cx'

export interface ScatterPoint {
  /** Value on the horizontal axis, such as weekly outgoings. */
  x: number
  /** Value on the vertical axis, such as weekly takings. */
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
/** Month labels from June 2025, one per point. */
export const scatterMonths = Array.from({ length: 18 }, (_, i) => `${MONTHS[(5 + i) % 12]} ${2025 + Math.floor((5 + i) / 12)}`)

const wander = (seed: number, fn: (t: number) => [number, number]): ScatterPoint[] => {
  const r = seeded(seed)
  return Array.from({ length: 18 }, (_, i) => {
    const [x, y] = fn(i / 17)
    return { x: Math.round(x + (r() - 0.5) * 14), y: Math.round(y + (r() - 0.5) * 60) }
  })
}

/** Sample sessions for a community pottery studio. All figures are fictional. */
export const scatterSeries: ScatterSeries[] = [
  {
    id: 'wheel', name: 'Wheel nights',
    points: wander(21, (t) => [600 + 300 * Math.sin(t * Math.PI * 0.8) + 150 * t, 560 + 820 * t ** 1.2]),
    notes: [{ index: 4, text: 'Second kiln fired', side: 'above' }, { index: 12, text: 'Waitlist of nine', side: 'left' }],
  },
  {
    id: 'glaze', name: 'Glaze Saturdays',
    points: wander(33, (t) => [450 + 520 * t - 140 * Math.sin(t * Math.PI), 520 + 380 * Math.sin(t * Math.PI * 0.9) + 260 * t]),
    notes: [{ index: 7, text: 'Open studio week', side: 'left' }],
  },
  {
    id: 'clubs', name: 'Half-term clubs',
    points: wander(47, (t) => [1200 - 420 * t ** 0.8, 900 + 300 * Math.sin(t * Math.PI * 1.3) + 380 * t]),
    notes: [{ index: 10, text: 'Sibling rate', side: 'left' }],
  },
]

export const scatterXAxis: ScatterAxis = { name: 'Outgoings', title: 'Outgoings per week', min: 300, max: 1500, step: 300 }
export const scatterYAxis: ScatterAxis = { name: 'Takings', title: 'Takings per week', min: 300, max: 2100, step: 300 }
