export type RegionMetricId = 'revenue' | 'growth' | 'penetration'

export interface RegionTile {
  id: string
  name: string
  /** Column on the tile grid, from 0. */
  x: number
  /** Row on the tile grid, from 0. */
  y: number
}

export interface RegionArea {
  id: string
  name: string
  /** Plural noun for the rooms, such as "rooms". */
  noun: string
  cols: number
  rows: number
  tiles: RegionTile[]
  values: Record<RegionMetricId, Record<string, number>>
}

export interface RegionMetric {
  id: RegionMetricId
  label: string
  /** Label of the headline figure. */
  headline: string
  /** Caption under the scale. */
  shaded: string
  format: (value: number) => string
}

const minus = (text: string) => text.replace('-', '\u2212')
const fees = (v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(1)}k` : `$${Math.round(v)}`)

export const regionMetrics: RegionMetric[] = [
  { id: 'revenue', label: 'Fees', headline: 'Class fees this term', shaded: 'Shaded by class fees collected this term', format: fees },
  { id: 'growth', label: 'Change', headline: 'Change on last term', shaded: 'Shaded by change in fees on last term', format: (v) => minus(`${v >= 0 ? '+' : ''}${v.toFixed(1)}%`) },
  { id: 'penetration', label: 'Fill rate', headline: 'Seats filled across the week', shaded: 'Shaded by share of seats filled', format: (v) => `${v.toFixed(1)}%` },
]

/** Room id, room name, column, row, fees, change on last term, fill rate. */
type RoomRow = [string, string, number, number, number, number, number]

const split = (rows: RoomRow[]) => ({
  tiles: rows.map(([id, name, x, y]): RegionTile => ({ id, name, x, y })),
  values: {
    revenue: Object.fromEntries(rows.map((r) => [r[0], r[4]])),
    growth: Object.fromEntries(rows.map((r) => [r[0], r[5]])),
    penetration: Object.fromEntries(rows.map((r) => [r[0], r[6]])),
  } as RegionArea['values'],
})

const main = split([
  ['AS', 'Aster studio', 0, 0, 18400, 8.2, 88.4],
  ['BS', 'Birch studio', 1, 0, 15200, 14.9, 81.2],
  ['CS', 'Cedar studio', 2, 0, 9600, -3.1, 64],
  ['BR', 'Barre room', 3, 0, 7300, 21.7, 72.5],
  ['AB', 'Aerial bay', 4, 0, 5900, 35, 93.1],
  ['DS', 'Dune studio', 0, 1, 12100, 4.4, 76.3],
  ['ES', 'Ember studio', 1, 1, 10400, -6.8, 58.9],
  ['TW', 'Tap workshop', 2, 1, 4100, -1.2, 47.6],
  ['WH', 'Warm up hall', 3, 1, 2600, 0.6, 39.2],
  ['PL', 'Pilates loft', 4, 1, 6800, 18.3, 84.7],
  ['KC', 'Kids corner', 5, 1, 3300, 9.5, 61.8],
])

const annex = split([
  ['HS', 'Heron studio', 0, 0, 8800, 5.1, 79],
  ['IS', 'Ivy studio', 1, 0, 7100, 12, 70.4],
  ['JS', 'Juniper studio', 2, 0, 5200, -2.4, 55.9],
  ['KS', 'Kestrel studio', 3, 0, 3900, 7.7, 62.3],
  ['LR', 'Lantern room', 0, 1, 6400, 24.6, 90.2],
  ['MR', 'Maple room', 1, 1, 2800, -9.3, 41.5],
  ['NR', 'Nettle room', 2, 1, 1900, 1.8, 33.7],
])

export const regionAreas: RegionArea[] = [
  { id: 'main', name: 'Main building', noun: 'rooms', cols: 6, rows: 2, ...main },
  { id: 'annex', name: 'Annex across the yard', noun: 'rooms', cols: 4, rows: 2, ...annex },
]
