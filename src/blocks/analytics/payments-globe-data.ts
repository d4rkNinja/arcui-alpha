import { seeded } from '../../utilities/cx'

/** Sample data for the cone globe: seed cone batches arriving at one seed bank. Replace `GLOBE_TX` with a query on your batch records. */
export interface GlobeCity { name: string; code: string; lat: number; lon: number }
export interface GlobeTx { id: number; minute: number; city: number; amount: number }

/** Index 0 is the seed bank: every batch arcs in to it. The other entries are invented collection districts. */
export const GLOBE_CITIES: GlobeCity[] = [
  { name: 'Fernhollow Seed Bank', code: 'FSB', lat: 46.5, lon: -121 },
  { name: 'Quartzleaf Ridge', code: 'QLR', lat: 53, lon: -123.5 },
  { name: 'Mossgate Fell', code: 'MGF', lat: 59.5, lon: 24 },
  { name: 'Wattlefern Gully', code: 'WFG', lat: -36.5, lon: 145 },
  { name: 'Emberstone Pass', code: 'EMP', lat: 43, lon: -109.5 },
  { name: 'Cobblebrook', code: 'CBB', lat: 48, lon: -67.5 },
  { name: 'Reedmere Bend', code: 'RMB', lat: 45, lon: -90 },
  { name: 'Dustbell Gap', code: 'DBG', lat: 35, lon: -107 },
  { name: 'Hazelwick', code: 'HZW', lat: 34, lon: -85 },
  { name: 'Alerce Terrace', code: 'ALT', lat: -39, lon: -71.5 },
  { name: 'Jacaranda Reach', code: 'JCR', lat: -22.5, lon: -49.5 },
  { name: 'Lindenvale', code: 'LDV', lat: 49, lon: 9 },
  { name: 'Bramblewold', code: 'BBW', lat: 56, lon: -3 },
  { name: 'Spindlewood', code: 'SPW', lat: 60.5, lon: 11 },
  { name: 'Frostmarrow', code: 'FMW', lat: 63, lon: 31 },
  { name: 'Corkoak Cove', code: 'COC', lat: 40, lon: -6.5 },
  { name: 'Nightjar Steppe', code: 'NJS', lat: 55, lon: 61 },
  { name: 'Gaurwood Landing', code: 'GWL', lat: 19.5, lon: 97.5 },
  { name: 'Larchtail Spur', code: 'LTS', lat: 53.5, lon: 104 },
  { name: 'Maplefall', code: 'MPF', lat: 44, lon: 136 },
  { name: 'Camphor Meadow', code: 'CPM', lat: 35.5, lon: 139 },
  { name: 'Baobab Basin', code: 'BBB', lat: -4, lon: 13.5 },
  { name: 'Thornveld Quarter', code: 'TVQ', lat: -27.5, lon: 27.5 },
  { name: 'Huonpine Cut', code: 'HPC', lat: -43, lon: 146 },
]

/** The sample day stops here: 15:27:40 depot time, in minutes. */
export const LIVE_MINUTE = 15 * 60 + 27 + 40 / 60
export const DAY_MINUTES = 1440
export const HQ = 0
/** Sample kilograms of cones delivered to the seed bank by `LIVE_MINUTE`. */
export const TONNES_TODAY = 7_380

const TOP: Record<number, number> = { 1: 812, 2: 655, 3: 540 }
const WEIGHTS = [0.9, 0.7, 0.6, 0.95, 0.8, 0.75, 0.7, 0.85, 0.65, 0.8, 0.7, 0.6, 0.75, 0.65, 0.6, 0.7, 0.85, 0.9, 0.95, 0.75, 0.9]

function build(): GlobeTx[] {
  const rand = seeded(4417)
  const rest = TONNES_TODAY - Object.values(TOP).reduce((a, b) => a + b, 0)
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
  // Pin the day total: any rounding gap lands on the last batch.
  const gap = TONNES_TODAY - out.reduce((a, t) => a + t.amount, 0)
  out.sort((a, b) => a.minute - b.minute)
  out[out.length - 1].amount += gap
  return out
}
export const GLOBE_TX: GlobeTx[] = build()

/** Coarse continent outlines as [lon, lat] rings. Used only to decide which dots are land. */
export const LAND: number[][][] = [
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
