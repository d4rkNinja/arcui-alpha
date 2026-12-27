import { seeded } from '../../utilities/cx'

/** Sample data for the activity ridges. Counts belong to an invented creamery. */
export type TerrainMetric = 'sessions' | 'deploys' | 'errors'

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export const HOURS = 24
/** The shop floor is open from 10:00 up to 20:00. */
export const isServing = (hour: number) => hour >= 10 && hour < 20

type Curve = 'shop' | 'morning' | 'afternoon'

/** The metric keys keep their old names. They stand for scoops sold, batches churned and melted pints. */
export const METRIC_INFO: Record<TerrainMetric, { label: string; noun: string; total: number; delta: number; goodWhenUp: boolean; days: number[]; seed: number; curve: Curve }> = {
  sessions: { label: 'Scoops served', noun: 'scoops', total: 21380, delta: 6.1, goodWhenUp: true, days: [0.62, 0.7, 0.78, 0.92, 1.35, 1.6, 1.3], seed: 52, curve: 'shop' },
  deploys: { label: 'Tubs churned', noun: 'tubs', total: 61, delta: -3.4, goodWhenUp: true, days: [1.2, 1.1, 1, 1.15, 0.9, 0.35, 0], seed: 63, curve: 'morning' },
  errors: { label: 'Melted tubs', noun: 'melted tubs', total: 158, delta: -8.7, goodWhenUp: false, days: [0.4, 0.5, 0.8, 0.7, 1.1, 1.9, 1.5], seed: 71, curve: 'afternoon' },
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
    if (kind === 'shop') {
      if (h < 9) w = 0.03
      else if (h === 9) w = 0.2
      else if (h === 10) w = 0.5
      else if (h < 20) w = 0.7 + 0.3 * Math.sin(((h - 11) / 8) * Math.PI)
      else if (h === 20) w = 0.4
      else if (h === 21) w = 0.12
      else w = 0.03
    } else if (kind === 'morning') {
      if (h < 4) w = 0.03
      else if (h < 10) w = 0.8 + 0.2 * Math.sin(((h - 4) / 5) * Math.PI)
      else if (h === 10) w = 0.5
      else if (h < 14) w = 0.25
      else w = 0.05
    } else {
      if (h < 10) w = 0.05
      else if (h < 18) w = 0.5 + 0.5 * Math.sin(((h - 10) / 7) * Math.PI)
      else if (h === 18) w = 0.3
      else w = 0.05
      if (rand() > 0.8) w *= 1.8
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
  busiest: { day: number; total: number; servingShare: number }
}

export function readStats(grid: number[][]): TerrainStats {
  const cells = grid.flatMap((row, day) => row.map((value, hour) => ({ day, hour, value })))
  const totals = grid.map((row) => row.reduce((a, b) => a + b, 0))
  const best = totals.indexOf(Math.max(...totals))
  const serving = grid[best].reduce((n, v, h) => n + (isServing(h) ? v : 0), 0)
  return {
    total: totals.reduce((a, b) => a + b, 0),
    peaks: [...cells].sort((a, b) => b.value - a.value || a.day - b.day || a.hour - b.hour).slice(0, 3),
    busiest: { day: best, total: totals[best], servingShare: (serving / (totals[best] || 1)) * 100 },
  }
}

export const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`
