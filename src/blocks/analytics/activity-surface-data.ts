import { seeded } from '../../utilities/cx'

/** Sample data for the weekly activity terrain. */
export type TerrainMetric = 'sessions' | 'deploys' | 'errors'

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export const HOURS = 24
/** Working hours run from 09:00 up to 18:00. */
export const isWorking = (hour: number) => hour >= 9 && hour < 18

type Curve = 'work' | 'release' | 'load'

export const METRIC_INFO: Record<TerrainMetric, { label: string; noun: string; total: number; delta: number; goodWhenUp: boolean; days: number[]; seed: number; curve: Curve }> = {
  sessions: { label: 'Sessions', noun: 'sessions', total: 48260, delta: 6.1, goodWhenUp: true, days: [1.3, 1.45, 1.55, 1.4, 1.15, 0.42, 0.36], seed: 52, curve: 'work' },
  deploys: { label: 'Deploys', noun: 'deploys', total: 312, delta: -3.4, goodWhenUp: true, days: [1.1, 1.3, 1.25, 1.2, 0.7, 0.12, 0.08], seed: 63, curve: 'release' },
  errors: { label: 'Errors', noun: 'errors', total: 1284, delta: -8.7, goodWhenUp: false, days: [0.9, 1.6, 1, 1.1, 0.8, 0.4, 0.5], seed: 71, curve: 'load' },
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

function hourWeights(kind: Curve, rand: () => number): number[] {
  return Array.from({ length: HOURS }, (_, h) => {
    let w: number
    if (kind === 'work') {
      if (h < 6) w = 0.04
      else if (h < 9) w = 0.1 + (h - 6) * 0.16
      else if (h === 13) w = 0.68
      else if (h < 18) w = 0.78 + 0.22 * Math.sin(((h - 9) / 4) * Math.PI) ** 2
      else if (h < 22) w = 0.46 - (h - 18) * 0.09
      else w = 0.07
    } else if (kind === 'release') {
      if (h < 9) w = 0.01
      else if (h < 12) w = 0.7 + 0.3 * Math.sin(((h - 9) / 3) * Math.PI)
      else if (h < 14) w = 0.3
      else if (h < 17) w = 0.85
      else w = 0.04
    } else {
      w = h >= 9 && h < 19 ? 0.4 + 0.4 * Math.sin(((h - 9) / 10) * Math.PI) : 0.08
      if (rand() > 0.9) w *= 2.4
    }
    return w * (0.88 + rand() * 0.24)
  })
}

/** 7 days by 24 hours of whole numbers. Each metric's grid adds up to its total exactly. */
export function buildGrid(metric: TerrainMetric): number[][] {
  const info = METRIC_INFO[metric]
  const rand = seeded(info.seed)
  const weights = info.days.map(() => hourWeights(info.curve, rand))
  const dayTotals = distribute(info.days, info.total)
  return dayTotals.map((t, d) => distribute(weights[d], t))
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
