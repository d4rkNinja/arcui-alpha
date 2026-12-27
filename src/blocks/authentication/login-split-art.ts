/** Artwork for the rink sign in block: a disco ball over lane lines, plus a small wheel mark for the brand. */

export const SCENE_VIEWBOX = '0 0 200 150'

/** Lane lines on the floor, from the outside in. */
export const FLOOR_LANES = [
  'M30 96 H170 A22 22 0 0 1 170 140 H30 A22 22 0 0 1 30 96 Z',
  'M44 104 H156 A14 14 0 0 1 156 132 H44 A14 14 0 0 1 44 104 Z',
]

export const BALL = { cx: 100, cy: 46, r: 24 }
/** The cord from the ceiling to the ball. */
export const BALL_CORD = 'M100 0 V22'
/** Meridian ellipses (rx) and parallel lines (y) that form the mirror facets. */
export const BALL_MERIDIANS = [9, 17]
export const BALL_PARALLELS = [34, 46, 58]

/** Light spokes thrown across the floor. */
export const BEAMS = ['M100 70 L40 120', 'M100 70 L100 124', 'M100 70 L160 120']

export const SCENE_INK = 'var(--border-strong)'
export const SCENE_FILL = 'var(--surface)'
export const SCENE_GLOW = 'var(--accent)'

/** Tyre, rim and hub of the brand wheel on a 24 unit grid. */
export const WHEEL_MARK = [
  { r: 9, fill: 'none', stroke: 'var(--accent)', strokeWidth: 2.4 },
  { r: 4, fill: 'none', stroke: 'var(--accent)', strokeWidth: 1.6 },
  { r: 1.4, fill: 'var(--accent)', stroke: 'none', strokeWidth: 0 },
]
