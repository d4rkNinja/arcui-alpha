import { seeded } from '../../utilities/cx'

/** Sample data for the activity terrain. Counts are made up. */
export type TerrainMetric = 'sessions' | 'deploys' | 'errors'

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export const HOURS = 24
/** Working hours are 09:00 up to 18:00. */
export const isWorking = (hour: number) => hour >= 9 && hour < 18

export const METRIC_INFO: Record<TerrainMetric, { label: string; noun: string; total: number; delta: number; goodWhenUp: boolean; days: number[]; seed: number; curve: 'work' | 'flat' | 'spiky' }> = {
  sessions: { label: 'Sessions', noun: 'sessions', total: 231253, delta: 8.6, goodWhenUp: true, days: [1, 1.02, 1.1, 0.97, 0.9, 0.35, 0.3], seed: 9, curve: 'work' },
  deploys: { label: 'Deploys', noun: 'deploys', total: 186, delta: 3.1, goodWhenUp: true, days: [1, 1.1, 1.15, 1.05, 0.7, 0.08, 0.05], seed: 21, curve: 'work' },
  errors: { label: 'Errors', noun: 'errors', total: 3412, delta: -12.4, goodWhenUp: false, days: [1, 1.1, 0.95, 1.2, 0.85, 0.5, 0.45], seed: 33, curve: 'spiky' },
}

/** Splits `total` over `weights` into whole numbers that add up exactly. */
export function distribute(weights: number[], total: number): number[] {
  const sum = weights.reduce((a, b) => a + b, 0) || 1
  const raw = weights.map((w) => (w / sum) * total)
  const out = raw.map(Math.floor)
  let left = total - out.reduce((a, b) => a + b, 0)
  raw
    .map((v, i) => ({ i, r: v - Math.floor(v) }))
    .sort((a, b) => b.r - a.r)
    .forEach(({ i }) => {
      if (left > 0) {
        out[i] += 1
        left -= 1
      }
    })
  return out
}

function hourWeights(kind: 'work' | 'flat' | 'spiky', weekend: boolean, rand: () => number): number[] {
  return Array.from({ length: HOURS }, (_, h) => {
    let w: number
    if (h < 7) w = 0.12
    else if (h === 7) w = 0.3
    else if (h === 8) w = 0.6
    else if (h < 18) w = 0.85 + 0.15 * Math.sin(((h - 9) / 8) * Math.PI)
    else if (h === 18) w = 0.5
    else if (h === 19) w = 0.3
    else w = 0.2
    if (weekend) w = 0.25 + w * 0.5
    if (kind === 'flat') w = 0.4 + w * 0.6
    if (kind === 'spiky') w = w * (rand() > 0.82 ? 1.9 : 1)
    return w * (0.88 + rand() * 0.24)
  })
}

/** 7 days by 24 hours of whole numbers. Sessions are tuned so the sample week reads like the reference: 231,253 in total, Wednesday busiest at 44,019 with 70.8% in working hours. */
export function buildGrid(metric: TerrainMetric): number[][] {
  const info = METRIC_INFO[metric]
  const rand = seeded(info.seed)
  const weights = info.days.map((_, d) => hourWeights(info.curve, d >= 5, rand))
  if (metric !== 'sessions') {
    const dayTotals = distribute(info.days, info.total)
    return dayTotals.map((t, d) => distribute(weights[d], t))
  }
  const WED = 2
  const WED_TOTAL = 44019
  const wed = weights[WED].map((w) => w)
  const pinned = new Map<number, number>([[15, 4745], [14, 4694]])
  const workingTarget = Math.round(0.708 * WED_TOTAL)
  const workIdx = wed.map((_, h) => h).filter((h) => isWorking(h) && !pinned.has(h))
  const restIdx = wed.map((_, h) => h).filter((h) => !isWorking(h))
  const wedRow = new Array<number>(HOURS).fill(0)
  pinned.forEach((v, h) => { wedRow[h] = v })
  distribute(workIdx.map((h) => wed[h]), workingTarget - 4745 - 4694).forEach((v, i) => { wedRow[workIdx[i]] = v })
  distribute(restIdx.map((h) => wed[h]), WED_TOTAL - workingTarget).forEach((v, i) => { wedRow[restIdx[i]] = v })

  const others = [0, 1, 3, 4, 5, 6]
  const otherTotals = distribute(others.map((d) => info.days[d]), info.total - WED_TOTAL)
  const grid: number[][] = new Array(7)
  grid[WED] = wedRow
  others.forEach((d, i) => {
    if (d === 3) {
      const idx = weights[d].map((_, h) => h).filter((h) => h !== 14)
      const row = new Array<number>(HOURS).fill(0)
      row[14] = 4679
      distribute(idx.map((h) => weights[d][h]), otherTotals[i] - 4679).forEach((v, k) => { row[idx[k]] = v })
      grid[d] = row
    } else {
      grid[d] = distribute(weights[d], otherTotals[i])
    }
  })
  return grid
}

export interface TerrainStats {
  total: number
  peaks: Array<{ day: number; hour: number; value: number }>
  busiest: { day: number; total: number; workingShare: number }
}

export function readStats(grid: number[][]): TerrainStats {
  const cells = grid.flatMap((row, day) => row.map((value, hour) => ({ day, hour, value })))
  const totals = grid.map((row) => row.reduce((a, b) => a + b, 0))
  const best = totals.indexOf(Math.max(...totals))
  const working = grid[best].reduce((n, v, h) => n + (isWorking(h) ? v : 0), 0)
  return {
    total: totals.reduce((a, b) => a + b, 0),
    peaks: [...cells].sort((a, b) => b.value - a.value || a.day - b.day || a.hour - b.hour).slice(0, 3),
    busiest: { day: best, total: totals[best], workingShare: (working / (totals[best] || 1)) * 100 },
  }
}

export const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`
