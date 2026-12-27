/** Artwork for the lodge sign in block: a floor plan of the bathhouse with four pools, rising steam, and a dashed walk from the entrance door to the hot pool. */

export const PLAN_VIEWBOX = '0 0 600 800'

export const PLAN_FILL = 'color-mix(in oklab, var(--accent-strong) 82%, black)'
export const WALL_STROKE = 'color-mix(in oklab, var(--accent-subtle) 62%, transparent)'
export const BENCH_STROKE = 'color-mix(in oklab, var(--accent-subtle) 30%, transparent)'
export const STEAM_STROKE = 'color-mix(in oklab, white 70%, transparent)'
export const WALK_STROKE = 'color-mix(in oklab, var(--tone-amber) 75%, white)'
export const DOOR_FILL = 'color-mix(in oklab, var(--tone-amber) 75%, white)'
export const DOOR_RING = 'color-mix(in oklab, white 85%, transparent)'

export interface Pool {
  id: string
  x: number
  y: number
  w: number
  h: number
  fill: string
  /** Wavy lines drawn inside the water. */
  ripples: string
}

/** Horizontal ripples inside a pool. Deterministic, no randomness. */
function ripples(x: number, y: number, w: number, h: number, rows: number, amp: number): string {
  const segments = Math.max(1, Math.floor((w - 28) / 14))
  const lines: string[] = []
  for (let r = 1; r <= rows; r += 1) {
    const at = y + (h * r) / (rows + 1)
    lines.push(`M${x + 14} ${at.toFixed(1)} q7 ${-amp} 14 0${' t14 0'.repeat(segments - 1)}`)
  }
  return lines.join(' ')
}

const water = (heat: number) => `color-mix(in oklab, var(--tone-amber) ${heat}%, var(--accent-strong))`

/** Hot, warm, cool and cold plunge, from the warmest to the coldest. */
export const POOLS: Pool[] = [
  { id: 'hot', x: 56, y: 150, w: 252, h: 190, fill: water(46), ripples: ripples(56, 150, 252, 190, 3, 4) },
  { id: 'warm', x: 348, y: 150, w: 196, h: 120, fill: water(26), ripples: ripples(348, 150, 196, 120, 2, 3) },
  { id: 'cool', x: 348, y: 310, w: 196, h: 140, fill: water(8), ripples: ripples(348, 310, 196, 140, 2, 3) },
  { id: 'plunge', x: 56, y: 380, w: 112, h: 70, fill: 'color-mix(in oklab, var(--accent-subtle) 40%, var(--accent-strong))', ripples: ripples(56, 380, 112, 70, 1, 2) },
]

/** Three curls of steam above the hot pool. */
export const STEAM = ['M110 130c-16-22 16-34 0-58', 'M182 130c-16-22 16-34 0-58', 'M254 130c-16-22 16-34 0-58']

/** Changing room benches along the lower wall. */
export const BENCHES = Array.from({ length: 5 }, (_, i) => ({ x: 56 + i * 104, y: 520, w: 80, h: 22 }))

/** The outer wall and the inner partition between pools and changing room. */
export const WALLS = 'M32 100 H568 V700 H332 M268 700 H32 V100 M32 480 H568'

/** The walk from the entrance door up to the hot pool. */
export const WALK = 'M300 716 V600 H200 V440 H182 V352'
export const DOOR = { cx: 300, cy: 716 }
export const HOT_EDGE = { cx: 182, cy: 352 }

/** A short rule of tick marks under the plan, like a thermometer scale. */
export const SCALE = Array.from({ length: 13 }, (_, i) => ({ x: 56 + i * 40.67, tall: i % 4 === 0 }))
