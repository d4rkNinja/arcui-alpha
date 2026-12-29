import { seeded } from '../../utilities/cx'

export type SeatStatus = 'available' | 'held' | 'sold'
export interface SeatTier {
  id: string
  name: string
  price: number
  /** A CSS color. The sample uses the tone tokens, so tiers follow the theme. */
  color: string
}
export interface Seat {
  id: string
  /** The part of the hall the seat is in. */
  section: string
  /** The row letter. */
  row: string
  /** The seat number along the row, counted from the left. */
  number: number
  x: number
  y: number
  rotate: number
  tier: string
  status: SeatStatus
  access?: 'wheelchair'
  note?: string
}
export interface SeatVenue {
  /** The map's own units: x, y, width, height. */
  box: [number, number, number, number]
  /** Outline of the stage, as an SVG path. */
  stage: string
  stageLabel: [number, number]
  sections: { id: string; name: string; label: [number, number] }[]
  seats: Seat[]
  /** Optional row letters drawn on the map. */
  rowLabels: { text: string; x: number; y: number }[]
  /** Optional tables drawn under the seats, in map units. */
  tables?: { x: number; y: number; width: number; height: number }[]
}
export interface SeatEvent {
  name: string
  venue: string
  date: string
}

export const seatTiers: SeatTier[] = [
  { id: 'premium', name: 'Premium', price: 128, color: 'var(--tone-violet)' },
  { id: 'stalls', name: 'Stalls', price: 92, color: 'var(--tone-teal)' },
  { id: 'circle', name: 'Circle', price: 68, color: 'var(--tone-sky)' },
  { id: 'side', name: 'Side circle', price: 44, color: 'var(--tone-amber)' },
]
export const seatEvent: SeatEvent = { name: 'Winter strings concert', venue: 'Harbour Concert Hall', date: 'Sat 14 Nov, 19:30' }
export const seatDefaultSelection = ['centre-E5', 'centre-E6']

/* Rows are arcs around a point behind the stage. */
const CX = 300
const CY = -40
const PITCH = 13
const point = (r: number, deg: number): [number, number] => [CX + r * Math.sin((deg * Math.PI) / 180), CY + r * Math.cos((deg * Math.PI) / 180)]
const fix = (n: number) => Math.round(n * 10) / 10

/** Builds the sample hall: curved stalls in three blocks with a circle behind them. */
export function buildVenue(): SeatVenue {
  const rnd = seeded(41)
  const seats: Seat[] = []

  const block = (section: string, rows: string, r0: number, from: number, to: number, tier: (row: number) => string, sold: number) => {
    ;[...rows].forEach((row, i) => {
      const r = r0 + i * 16
      const span = (r * (to - from) * Math.PI) / 180
      const count = Math.floor(span / PITCH) + 1
      const step = count > 1 ? (to - from) / (count - 1) : 0
      for (let k = 0; k < count; k++) {
        const deg = from + k * step
        const [x, y] = point(r, deg)
        const roll = rnd()
        seats.push({
          id: `${section}-${row}${k + 1}`,
          section,
          row,
          number: k + 1,
          x: fix(x),
          y: fix(y),
          rotate: fix(-deg),
          tier: tier(i),
          status: roll < sold ? 'sold' : roll > 0.95 ? 'held' : 'available',
        })
      }
    })
  }

  const front = (i: number) => (i < 3 ? 'premium' : 'stalls')
  block('left', 'ABCDEFGH', 152, -42, -20, () => 'stalls', 0.4)
  block('centre', 'ABCDEFGH', 152, -15, 15, front, 0.5)
  block('right', 'ABCDEFGH', 152, 20, 42, () => 'stalls', 0.4)
  block('circle-left', 'JKL', 292, -43, -22, () => 'side', 0.25)
  block('circle', 'JKL', 292, -17, 17, () => 'circle', 0.35)
  block('circle-right', 'JKL', 292, 22, 43, () => 'side', 0.25)

  seats.forEach((s) => {
    if (seatDefaultSelection.includes(s.id)) s.status = 'available'
    if (['centre-H1', 'left-H6', 'right-H1'].includes(s.id)) {
      s.access = 'wheelchair'
      s.status = 'available'
      s.note = 'Step-free wheelchair space'
    }
  })

  const [ax, ay] = point(94, -22)
  const [bx, by] = point(94, 22)
  const [cx, cy] = point(128, 22)
  const [dx, dy] = point(128, -22)

  return {
    box: [70, 42, 460, 298],
    stage: `M${fix(ax)} ${fix(ay)} A94 94 0 0 0 ${fix(bx)} ${fix(by)} L${fix(cx)} ${fix(cy)} A128 128 0 0 1 ${fix(dx)} ${fix(dy)} Z`,
    stageLabel: [CX, CY + 114],
    sections: [
      { id: 'left', name: 'Stalls left', label: [0, 0] },
      { id: 'centre', name: 'Stalls centre', label: [0, 0] },
      { id: 'right', name: 'Stalls right', label: [0, 0] },
      { id: 'circle-left', name: 'Circle left', label: [0, 0] },
      { id: 'circle', name: 'Circle', label: [0, 0] },
      { id: 'circle-right', name: 'Circle right', label: [0, 0] },
    ],
    seats,
    rowLabels: [],
  }
}

export const seatVenue = buildVenue()
