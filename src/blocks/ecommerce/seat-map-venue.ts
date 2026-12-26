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
  section: string
  row: string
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
  stage: string
  stageLabel: [number, number]
  sections: { id: string; name: string; label: [number, number] }[]
  seats: Seat[]
  rowLabels: { text: string; x: number; y: number }[]
}
export interface SeatEvent {
  name: string
  venue: string
  date: string
}

export const seatTiers: SeatTier[] = [
  { id: 'premium', name: 'Premium', price: 148, color: 'var(--tone-violet)' },
  { id: 'stalls', name: 'Stalls', price: 112, color: 'var(--tone-sky)' },
  { id: 'circle', name: 'Circle', price: 86, color: 'var(--tone-teal)' },
  { id: 'side', name: 'Side circle', price: 64, color: 'var(--tone-amber)' },
]
export const seatEvent: SeatEvent = { name: 'Autumn gala concert', venue: 'Harbour Hall, main auditorium', date: 'Sat 14 Nov, 7:30 pm' }
export const seatDefaultSelection = ['stalls-centre-G6', 'stalls-centre-G7']

const F = { x: 300, y: -60 }
const rad = (d: number) => (d * Math.PI) / 180
const point = (r: number, deg: number) => ({ x: F.x + r * Math.sin(rad(deg)), y: F.y + r * Math.cos(rad(deg)) })
const letters = 'ABCDEFGHIJKLM'
const PITCH = 11

/** Builds the sample hall: curved rows around the stage, in three stalls blocks and three circle blocks. */
export function buildVenue(): SeatVenue {
  const rnd = seeded(41)
  const seats: Seat[] = []
  const rowLabels: SeatVenue['rowLabels'] = []
  const block = (section: string, rows: number, r0: number, a: number, b: number, tierOf: (row: number) => string, labelSide: 'left' | 'right' | null, step = 13) => {
    for (let i = 0; i < rows; i++) {
      const r = r0 + i * step
      const n = Math.max(4, Math.floor((rad(b - a) * r) / PITCH))
      const row = letters[i]
      for (let k = 0; k < n; k++) {
        const deg = a + ((k + 0.5) * (b - a)) / n
        const p = point(r, deg)
        const tier = tierOf(i)
        const roll = rnd()
        const sold = roll < (tier === 'premium' ? 0.3 : tier === 'side' ? 0.43 : tier === 'circle' ? 0.62 : 0.66)
        const held = !sold && roll > 0.965
        const seat: Seat = {
          id: `${section}-${row}${k + 1}`,
          section,
          row,
          number: k + 1,
          x: +p.x.toFixed(1),
          y: +p.y.toFixed(1),
          rotate: +(-deg).toFixed(1),
          tier,
          status: sold ? 'sold' : held ? 'held' : 'available',
        }
        if (k === 0 || k === n - 1) seat.note = 'Aisle seat'
        if (i === rows - 1 && section.startsWith('stalls') && section !== 'stalls-centre' && (labelSide === 'left' ? k >= n - 2 : k < 2)) {
          seat.access = 'wheelchair'
          seat.status = 'available'
          seat.note = 'Wheelchair space'
        }
        seats.push(seat)
      }
      if (labelSide) {
        const edge = labelSide === 'left' ? a - 3.2 : b + 3.2
        const p = point(r, edge)
        rowLabels.push({ text: row, x: +p.x.toFixed(1), y: +p.y.toFixed(1) })
      }
    }
  }
  const stalls = (row: number) => (row < 3 ? 'premium' : 'stalls')
  block('stalls-centre', 13, 110, -13, 13, stalls, null)
  block('stalls-left', 13, 110, -62, -17, () => 'stalls', 'left')
  block('stalls-right', 13, 110, 17, 62, () => 'stalls', 'right')
  block('circle-centre', 4, 310, -30, 30, () => 'circle', null)
  block('circle-left', 6, 310, -70, -36, () => 'side', 'left')
  block('circle-right', 6, 310, 36, 70, () => 'side', 'right')
  seats.forEach((s) => {
    if (seatDefaultSelection.includes(s.id)) s.status = 'available'
  })
  const st = (r: number, d: number) => point(r, d)
  const a = st(54, -24), b = st(54, 24), c = st(92, 24), e = st(92, -24)
  const stage = `M${a.x.toFixed(1)} ${a.y.toFixed(1)} A54 54 0 0 0 ${b.x.toFixed(1)} ${b.y.toFixed(1)} L${c.x.toFixed(1)} ${c.y.toFixed(1)} A92 92 0 0 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)} Z`
  const lab = (r: number, d: number): [number, number] => {
    const p = point(r, d)
    return [+p.x.toFixed(1), +p.y.toFixed(1)]
  }
  return {
    box: [-80, -20, 760, 350],
    stage,
    stageLabel: lab(73, 0),
    sections: [
      { id: 'stalls-left', name: 'Stalls left', label: lab(292, -40) },
      { id: 'stalls-centre', name: 'Stalls centre', label: lab(282, 0) },
      { id: 'stalls-right', name: 'Stalls right', label: lab(292, 40) },
      { id: 'circle-left', name: 'Circle left', label: lab(392, -54) },
      { id: 'circle-centre', name: 'Circle centre', label: lab(372, 0) },
      { id: 'circle-right', name: 'Circle right', label: lab(392, 54) },
    ],
    seats,
    rowLabels,
  }
}

export const seatVenue = buildVenue()
