import { seeded } from '../../utilities/cx'
import { canadaTiles, europeTiles, usTiles, type TileSpec } from './region-map-art'

export type RegionMetricId = 'revenue' | 'growth' | 'penetration'

export interface RegionPlace {
  name: string
  /** Share of the region's revenue, from 0 to 1. */
  share: number
}

export interface RegionTile {
  id: string
  name: string
  /** Column on the tile grid, from 0. */
  x: number
  /** Row on the tile grid, from 0. */
  y: number
  /** The places that make up the region, listed when it is opened. */
  places?: RegionPlace[]
}

export interface RegionArea {
  id: string
  name: string
  /** Plural noun for the tiles, such as "states". */
  noun: string
  cols: number
  rows: number
  tiles: RegionTile[]
  values: Record<RegionMetricId, Record<string, number>>
}

export interface RegionMetric {
  id: RegionMetricId
  label: string
  /** Words after the headline figure. */
  headline: string
  /** Caption under the scale. */
  shaded: string
  format: (value: number) => string
}

const money = (v: number) => (v >= 999_500 ? `$${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `$${Math.round(v / 1000)}K` : `$${Math.round(v)}`)

export const regionMetrics: RegionMetric[] = [
  { id: 'revenue', label: 'Revenue', headline: 'annual recurring revenue', shaded: 'Annual recurring revenue', format: money },
  { id: 'growth', label: 'Growth', headline: 'growth year over year', shaded: 'Revenue growth year over year', format: (v) => `${v < 0 ? '\u2212' : '+'}${Math.abs(v).toFixed(1)}%` },
  { id: 'penetration', label: 'Penetration', headline: 'of target accounts are customers', shaded: 'Share of target accounts that are customers', format: (v) => `${v.toFixed(1)}%` },
]

function area(id: string, name: string, noun: string, specs: TileSpec[], seed: number): RegionArea {
  const rand = seeded(seed)
  const values: RegionArea['values'] = { revenue: {}, growth: {}, penetration: {} }
  const tiles = specs.map(([code, label, x, y, weight, places]): RegionTile => {
    values.revenue[code] = Math.round(weight * (30_000 + rand() * 16_000))
    values.growth[code] = Math.round((rand() * 46 - 8) * 10) / 10
    values.penetration[code] = Math.round((3 + rand() * 19 + Math.min(8, weight / 20)) * 10) / 10
    const names = places.split(', ')
    const first = 0.48 + rand() * 0.14
    const second = 0.18 + rand() * 0.1
    return { id: code, name: label, x, y, places: names.map((n, i) => ({ name: n, share: i === 0 ? first : i === 1 ? second : 1 - first - second })) }
  })
  return { id, name, noun, cols: Math.max(...specs.map((s) => s[2])) + 1, rows: Math.max(...specs.map((s) => s[3])) + 1, tiles, values }
}

/** Sample regions. Pass your own through the `areas` prop. */
export const regionAreas: RegionArea[] = [
  area('us', 'United States', 'states', usTiles, 7),
  area('ca', 'Canada', 'provinces', canadaTiles, 19),
  area('eu', 'Europe', 'countries', europeTiles, 31),
]
