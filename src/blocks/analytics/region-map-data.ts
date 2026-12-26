import { seeded } from '../../utilities/cx'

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
  /** Plural noun for the regions, such as "states". */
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
  /** Caption under the legend. */
  shaded: string
  format: (value: number) => string
}

const minus = (text: string) => text.replace('-', '\u2212')
const money = (v: number) => (v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : `$${Math.round(v / 1e3)}K`)

export const regionMetrics: RegionMetric[] = [
  { id: 'revenue', label: 'Revenue', headline: 'Annual recurring revenue', shaded: 'Shaded by annual recurring revenue', format: money },
  { id: 'growth', label: 'Growth', headline: 'Year over year growth', shaded: 'Shaded by year over year growth', format: (v) => minus(`${v >= 0 ? '+' : ''}${v.toFixed(1)}%`) },
  { id: 'penetration', label: 'Penetration', headline: 'Share of target accounts won', shaded: 'Shaded by share of target accounts won', format: (v) => `${v.toFixed(1)}%` },
]

const tiles = (rows: [string, string, number, number][]): RegionTile[] => rows.map(([id, name, x, y]) => ({ id, name, x, y }))

const usTiles = tiles([
  ['AK', 'Alaska', 0, 0], ['ME', 'Maine', 10, 0],
  ['VT', 'Vermont', 9, 1], ['NH', 'New Hampshire', 10, 1],
  ['WA', 'Washington', 0, 2], ['ID', 'Idaho', 1, 2], ['MT', 'Montana', 2, 2], ['ND', 'North Dakota', 3, 2], ['MN', 'Minnesota', 4, 2], ['IL', 'Illinois', 5, 2], ['WI', 'Wisconsin', 6, 2], ['MI', 'Michigan', 7, 2], ['NY', 'New York', 8, 2], ['RI', 'Rhode Island', 9, 2], ['MA', 'Massachusetts', 10, 2],
  ['OR', 'Oregon', 0, 3], ['NV', 'Nevada', 1, 3], ['WY', 'Wyoming', 2, 3], ['SD', 'South Dakota', 3, 3], ['IA', 'Iowa', 4, 3], ['IN', 'Indiana', 5, 3], ['OH', 'Ohio', 6, 3], ['PA', 'Pennsylvania', 7, 3], ['NJ', 'New Jersey', 8, 3], ['CT', 'Connecticut', 9, 3],
  ['CA', 'California', 0, 4], ['UT', 'Utah', 1, 4], ['CO', 'Colorado', 2, 4], ['NE', 'Nebraska', 3, 4], ['MO', 'Missouri', 4, 4], ['KY', 'Kentucky', 5, 4], ['WV', 'West Virginia', 6, 4], ['VA', 'Virginia', 7, 4], ['MD', 'Maryland', 8, 4], ['DE', 'Delaware', 9, 4],
  ['AZ', 'Arizona', 1, 5], ['NM', 'New Mexico', 2, 5], ['KS', 'Kansas', 3, 5], ['AR', 'Arkansas', 4, 5], ['TN', 'Tennessee', 5, 5], ['NC', 'North Carolina', 6, 5], ['SC', 'South Carolina', 7, 5], ['DC', 'District of Columbia', 8, 5],
  ['OK', 'Oklahoma', 3, 6], ['LA', 'Louisiana', 4, 6], ['MS', 'Mississippi', 5, 6], ['AL', 'Alabama', 6, 6], ['GA', 'Georgia', 7, 6],
  ['HI', 'Hawaii', 0, 7], ['TX', 'Texas', 3, 7], ['FL', 'Florida', 8, 7],
])

const caTiles = tiles([
  ['YT', 'Yukon', 0, 0], ['NT', 'Northwest Territories', 1, 0], ['NU', 'Nunavut', 2, 0], ['NL', 'Newfoundland and Labrador', 5, 0],
  ['BC', 'British Columbia', 0, 1], ['AB', 'Alberta', 1, 1], ['SK', 'Saskatchewan', 2, 1], ['MB', 'Manitoba', 3, 1], ['ON', 'Ontario', 4, 1], ['QC', 'Quebec', 5, 1], ['NB', 'New Brunswick', 6, 1], ['PE', 'Prince Edward Island', 7, 1],
  ['NS', 'Nova Scotia', 6, 2],
])

/** Builds sample values for every metric from fixed anchors plus deterministic noise. */
function build(list: RegionTile[], seed: number, anchors: Record<string, number>, restTotal: number, cap: number): RegionArea['values'] {
  const rnd = seeded(seed)
  const rest = list.filter((t) => !(t.id in anchors))
  const weights = rest.map(() => rnd() ** 2 + 0.1)
  const sum = weights.reduce((a, b) => a + b, 0)
  const revenue: Record<string, number> = { ...anchors }
  rest.forEach((t, i) => (revenue[t.id] = Math.round(Math.min(cap, (weights[i] / sum) * restTotal) / 1e4) * 1e4))
  const growth: Record<string, number> = {}
  const penetration: Record<string, number> = {}
  list.forEach((t) => {
    growth[t.id] = Math.round((rnd() * 40 - 6) * 10) / 10
    penetration[t.id] = Math.round((rnd() * 28 + 3) * 10) / 10
  })
  return { revenue, growth, penetration }
}

export const regionAreas: RegionArea[] = [
  {
    id: 'us', name: 'United States', noun: 'states', cols: 11, rows: 8, tiles: usTiles,
    values: build(usTiles, 41, {
      CA: 9.8e6, NY: 6.3e6, TX: 5.1e6, WA: 3.5e6, MA: 3.0e6, IL: 1.8e6, CO: 1.7e6, NJ: 1.7e6, GA: 1.7e6, FL: 1.8e6,
      OR: 1.05e6, UT: 0.95e6, AZ: 1.05e6, MN: 1.05e6, OH: 0.95e6, PA: 1.15e6, NC: 1.05e6, VA: 0.95e6, SC: 0.95e6, MI: 0.95e6, MD: 0.95e6,
      NV: 0.4e6, NM: 0.3e6, NE: 0.3e6, IA: 0.4e6, WI: 0.6e6, MO: 0.4e6, TN: 0.5e6, AL: 0.4e6, LA: 0.35e6, OK: 0.3e6, IN: 0.5e6, KY: 0.4e6, CT: 0.4e6, NH: 0.25e6, ID: 0.5e6, HI: 0.3e6,
      WY: 0.12e6, ND: 0.15e6, SD: 0.15e6, KS: 0.2e6, AR: 0.18e6, MS: 0.15e6, WV: 0.2e6, DE: 0.12e6, DC: 0.15e6, RI: 0.2e6, VT: 0.13e6, ME: 0.2e6, MT: 0.15e6, AK: 0.15e6,
    }, 0, 2.9e6),
  },
  {
    id: 'ca', name: 'Canada', noun: 'provinces', cols: 8, rows: 3, tiles: caTiles,
    values: build(caTiles, 77, { ON: 4.2e6, QC: 2.6e6, BC: 2.1e6, AB: 1.9e6 }, 2.4e6, 0.9e6),
  },
]
