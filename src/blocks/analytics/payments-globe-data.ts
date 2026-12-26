import { seeded } from '../../utilities/cx'

/** Sample data for the payments globe. Replace `TX` with a query on your payments table. */
export interface GlobeCity { name: string; code: string; lat: number; lon: number }
export interface GlobeTx { id: number; minute: number; city: number; amount: number }

/** Index 0 is headquarters: every payment arcs home to it. */
export const GLOBE_CITIES: GlobeCity[] = [
  { name: 'San Francisco', code: 'US', lat: 37.8, lon: -122.4 },
  { name: 'London', code: 'GB', lat: 51.5, lon: -0.1 },
  { name: 'New York', code: 'US', lat: 40.7, lon: -74 },
  { name: 'Tokyo', code: 'JP', lat: 35.7, lon: 139.7 },
  { name: 'Los Angeles', code: 'US', lat: 34, lon: -118.2 },
  { name: 'Chicago', code: 'US', lat: 41.9, lon: -87.6 },
  { name: 'Toronto', code: 'CA', lat: 43.7, lon: -79.4 },
  { name: 'Mexico City', code: 'MX', lat: 19.4, lon: -99.1 },
  { name: 'São Paulo', code: 'BR', lat: -23.5, lon: -46.6 },
  { name: 'Buenos Aires', code: 'AR', lat: -34.6, lon: -58.4 },
  { name: 'Paris', code: 'FR', lat: 48.9, lon: 2.4 },
  { name: 'Berlin', code: 'DE', lat: 52.5, lon: 13.4 },
  { name: 'Madrid', code: 'ES', lat: 40.4, lon: -3.7 },
  { name: 'Stockholm', code: 'SE', lat: 59.3, lon: 18.1 },
  { name: 'Amsterdam', code: 'NL', lat: 52.4, lon: 4.9 },
  { name: 'Lagos', code: 'NG', lat: 6.5, lon: 3.4 },
  { name: 'Cairo', code: 'EG', lat: 30, lon: 31.2 },
  { name: 'Johannesburg', code: 'ZA', lat: -26.2, lon: 28 },
  { name: 'Dubai', code: 'AE', lat: 25.2, lon: 55.3 },
  { name: 'Mumbai', code: 'IN', lat: 19.1, lon: 72.9 },
  { name: 'Singapore', code: 'SG', lat: 1.35, lon: 103.8 },
  { name: 'Seoul', code: 'KR', lat: 37.6, lon: 127 },
  { name: 'Sydney', code: 'AU', lat: -33.9, lon: 151.2 },
  { name: 'Jakarta', code: 'ID', lat: -6.2, lon: 106.8 },
]

/** The sample day stops here: 16:42:06 UTC, in minutes. */
export const LIVE_MINUTE = 16 * 60 + 42 + 6 / 60
export const DAY_MINUTES = 1440
export const HQ = 0
export const REVENUE_TODAY = 3_941_371

const TOP: Record<number, number> = { 1: 334_224, 2: 224_252, 3: 197_804 }
const WEIGHTS = [0.9, 0.7, 0.6, 0.95, 0.8, 0.75, 0.7, 0.85, 0.65, 0.8, 0.7, 0.6, 0.75, 0.65, 0.6, 0.7, 0.85, 0.9, 0.95, 0.75, 0.9]

function build(): GlobeTx[] {
  const rand = seeded(2026)
  const rest = REVENUE_TODAY - Object.values(TOP).reduce((a, b) => a + b, 0)
  const weightSum = WEIGHTS.reduce((a, b) => a + b, 0)
  const out: GlobeTx[] = []
  let id = 0
  GLOBE_CITIES.forEach((_, city) => {
    const target = TOP[city] ?? Math.floor((rest * WEIGHTS[city === 0 ? 20 : city - 4]) / weightSum)
    const count = city > 0 && city < 4 ? 34 : 24
    const rows = Array.from({ length: count }, () => ({ minute: LIVE_MINUTE * Math.pow(rand(), 0.85), weight: 0.3 + rand() * 1.7 }))
    const total = rows.reduce((a, r) => a + r.weight, 0)
    let given = 0
    rows.forEach((r, i) => {
      const amount = i === rows.length - 1 ? target - given : Math.floor((target * r.weight) / total)
      given += amount
      out.push({ id: id++, minute: r.minute, city, amount })
    })
  })
  // Pin the day total: any rounding gap lands on the last payment.
  const gap = REVENUE_TODAY - out.reduce((a, t) => a + t.amount, 0)
  out.sort((a, b) => a.minute - b.minute)
  out[out.length - 1].amount += gap
  return out
}
export const GLOBE_TX: GlobeTx[] = build()

/** Coarse continent outlines as [lon, lat] rings. Used only to decide which dots are land. */
const LAND: number[][][] = [
  [[-168, 66], [-160, 71], [-140, 70], [-120, 70], [-95, 72], [-80, 70], [-62, 60], [-55, 50], [-66, 44], [-76, 35], [-81, 25], [-97, 26], [-97, 19], [-88, 16], [-83, 9], [-78, 8], [-90, 14], [-105, 20], [-112, 30], [-118, 34], [-124, 40], [-125, 49], [-135, 58], [-150, 60], [-165, 60]],
  [[-55, 60], [-45, 60], [-20, 70], [-20, 80], [-60, 82], [-70, 76]],
  [[-78, 8], [-62, 11], [-50, 0], [-35, -6], [-40, -22], [-48, -28], [-58, -38], [-65, -42], [-68, -52], [-74, -50], [-72, -30], [-71, -18], [-81, -5]],
  [[-10, 36], [-9, 43], [-2, 48], [5, 52], [10, 57], [5, 62], [15, 69], [30, 71], [60, 69], [80, 73], [110, 77], [140, 72], [170, 70], [180, 66], [160, 58], [140, 52], [142, 46], [130, 42], [122, 38], [122, 30], [110, 20], [106, 10], [100, 2], [98, 14], [92, 22], [80, 14], [77, 8], [72, 20], [66, 25], [57, 25], [50, 30], [56, 18], [44, 12], [35, 28], [35, 36], [27, 37], [20, 40], [12, 38], [8, 44], [0, 38]],
  [[-17, 21], [-10, 35], [10, 37], [32, 31], [35, 28], [43, 12], [51, 12], [40, -3], [40, -15], [33, -26], [20, -35], [14, -25], [12, -5], [8, 4], [-8, 4], [-17, 14]],
  [[114, -22], [122, -18], [131, -12], [142, -11], [146, -19], [153, -27], [150, -37], [140, -38], [131, -31], [115, -34]],
  [[-5, 50], [2, 51], [0, 58], [-6, 58]],
  [[130, 31], [135, 34], [141, 36], [142, 44], [140, 41], [135, 36]],
  [[95, 5], [106, -6], [102, -4], [98, 2]],
  [[106, -6], [114, -8], [110, -7]],
  [[-85, 22], [-74, 20], [-78, 22]],
]

function inside(lon: number, lat: number, ring: number[][]) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

export interface GlobeDot { lat: number; lon: number; land: boolean }
let cache: GlobeDot[] | null = null
/** Evenly spaced dots over the sphere (Fibonacci lattice), flagged as land or ocean. */
export function globeDots(count = 9600): GlobeDot[] {
  if (cache) return cache
  const golden = Math.PI * (3 - Math.sqrt(5))
  cache = Array.from({ length: count }, (_, i) => {
    const y = 1 - ((i + 0.5) / count) * 2
    const lat = (Math.asin(y) * 180) / Math.PI
    const lon = ((((i * golden) % (Math.PI * 2)) * 180) / Math.PI + 180) % 360 - 180
    return { lat, lon, land: LAND.some((ring) => inside(lon, lat, ring)) }
  })
  return cache
}
