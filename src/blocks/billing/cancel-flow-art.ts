/** Artwork for the season pass cancel flow: a top view of an oval rink with a skater dot that moves one stop per step. */

export const RINK_VIEWBOX = '0 0 120 72'
/** Outer edge of the skating lane. */
export const RINK_OUTER = 'M30 10 H90 A26 26 0 0 1 90 62 H30 A26 26 0 0 1 30 10 Z'
/** Inner edge of the lane, around the centre floor. */
export const RINK_INNER = 'M34 22 H86 A14 14 0 0 1 86 50 H34 A14 14 0 0 1 34 22 Z'
/** Line down the middle of the lane. */
export const RINK_LANE = 'M30 16 H90 A20 20 0 0 1 90 56 H30 A20 20 0 0 1 30 16 Z'

export interface RinkPoint {
  x: number
  y: number
}

const STOPS: RinkPoint[] = [
  { x: 30, y: 16 },
  { x: 110, y: 36 },
  { x: 30, y: 56 },
]
const KEPT: RinkPoint = { x: 60, y: 16 }
const EXIT: RinkPoint = { x: 10, y: 36 }

/** Where the skater stands for a step, or after the flow ends. */
export function skaterAt(stage: number, outcome: '' | 'kept' | 'cancelled'): RinkPoint {
  if (outcome === 'kept') return KEPT
  if (outcome === 'cancelled') return EXIT
  return STOPS[Math.max(0, Math.min(STOPS.length - 1, stage))]
}

export const RINK_FLOOR = 'var(--surface-muted)'
export const RINK_LINE = 'var(--border-strong)'
export const RINK_SKATER = 'var(--accent)'
