/** Artwork for the rink desk security block: a skate wheel badge that sits in the middle of the sample pairing code. */

export const BADGE_GRID = 25
/** Modules inside this square are left empty so the badge is readable. */
export const BADGE_CLEAR = { from: 9, to: 15 }

export const inBadge = (x: number, y: number) => x >= BADGE_CLEAR.from && x <= BADGE_CLEAR.to && y >= BADGE_CLEAR.from && y <= BADGE_CLEAR.to

export interface BadgeShape {
  cx: number
  cy: number
  r: number
  fill: string
}

const MID = 12.5

/** Tyre, rim, bearing and hub of one wheel, drawn back to front. */
export const WHEEL_BADGE: BadgeShape[] = [
  { cx: MID, cy: MID, r: 3.6, fill: 'currentColor' },
  { cx: MID, cy: MID, r: 2.5, fill: 'var(--surface)' },
  { cx: MID, cy: MID, r: 1.7, fill: 'currentColor' },
  { cx: MID, cy: MID, r: 0.7, fill: 'var(--surface)' },
]
