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
  /** The zone of the barn the place is in. */
  section: string
  /** The bench the place is on. */
  row: string
  /** The place along the bench, counted from the west end. */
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
  /** Outline of the press floor, as an SVG path. */
  stage: string
  stageLabel: [number, number]
  sections: { id: string; name: string; label: [number, number] }[]
  seats: Seat[]
  /** Bench letters, drawn at the west end of each bench. */
  rowLabels: { text: string; x: number; y: number }[]
  /** Tabletops drawn under the benches, in map units. */
  tables?: { x: number; y: number; width: number; height: number }[]
}
export interface SeatEvent {
  name: string
  venue: string
  date: string
}

export const seatTiers: SeatTier[] = [
  { id: 'press', name: 'Press view', price: 46, color: 'var(--tone-violet)' },
  { id: 'barn', name: 'Barn table', price: 34, color: 'var(--tone-teal)' },
  { id: 'loft', name: 'Loft rail', price: 22, color: 'var(--tone-amber)' },
]
export const seatEvent: SeatEvent = { name: 'Thornapple harvest supper', venue: 'Thornapple Press House, packing barn', date: 'Sat 17 Oct, 6:30 pm' }
export const seatDefaultSelection = ['west-A6', 'west-A7']

const PLACES = 12
const PITCH = 20

/** Builds the sample barn: four long tables on the barn floor with a bench on each side, and a rail of stools in the loft. */
export function buildVenue(): SeatVenue {
  const rnd = seeded(41)
  const seats: Seat[] = []
  const rowLabels: SeatVenue['rowLabels'] = []
  const tables: NonNullable<SeatVenue['tables']> = []

  const bench = (section: string, row: string, x0: number, y: number, count: number, pitch: number, tier: string, chance: number, wheel: number | null) => {
    for (let k = 0; k < count; k++) {
      const roll = rnd()
      const sold = roll < chance
      const held = !sold && roll > 0.965
      const seat: Seat = {
        id: `${section}-${row}${k + 1}`,
        section,
        row,
        number: k + 1,
        x: x0 + k * pitch,
        y,
        rotate: 0,
        tier,
        status: sold ? 'sold' : held ? 'held' : 'available',
      }
      if (k === 0 || k === count - 1) seat.note = 'End of the bench'
      if (wheel === k) {
        seat.access = 'wheelchair'
        seat.status = 'available'
        seat.note = 'Step-free place'
      }
      seats.push(seat)
    }
  }

  const zone = (section: string, x0: number, benches: [string, number, string, number | null][]) => {
    benches.forEach(([row, y, tier, wheel]) => {
      bench(section, row, x0, y, PLACES, PITCH, tier, tier === 'press' ? 0.35 : 0.55, wheel)
      rowLabels.push({ text: row, x: x0 - 20, y })
    })
    const tops = [...new Set(benches.map(([, y]) => Math.floor((y - 100) / 90)))]
    tops.forEach((t) => tables.push({ x: x0 - 12, y: 107 + t * 90, width: (PLACES - 1) * PITCH + 24, height: 8 }))
  }

  zone('west', 50, [['A', 100, 'press', null], ['B', 122, 'press', 0], ['C', 190, 'barn', null], ['D', 212, 'barn', null]])
  zone('east', 490, [['E', 100, 'press', null], ['F', 122, 'press', null], ['G', 190, 'barn', null], ['H', 212, 'barn', PLACES - 1]])
  bench('loft', 'J', 150, 292, 20, 22, 'loft', 0.5, null)
  rowLabels.push({ text: 'J', x: 126, y: 292 })
  tables.push({ x: 138, y: 299, width: 442, height: 9 })

  seats.forEach((s) => {
    if (seatDefaultSelection.includes(s.id)) s.status = 'available'
  })

  return {
    box: [0, 0, 760, 350],
    stage: 'M300 16 Q300 12 304 12 H456 Q460 12 460 16 V42 Q460 46 456 46 H304 Q300 46 300 42 Z',
    stageLabel: [380, 33],
    sections: [
      { id: 'west', name: 'Orchard side', label: [166, 76] },
      { id: 'east', name: 'Press side', label: [606, 76] },
      { id: 'loft', name: 'Loft rail', label: [364, 334] },
    ],
    seats,
    rowLabels,
    tables,
  }
}

export const seatVenue = buildVenue()
