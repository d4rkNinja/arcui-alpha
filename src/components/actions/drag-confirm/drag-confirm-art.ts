/** Drawings and sample data for the box office hold card. */

/** A ticket outline with a notch on each short side, drawn on a 24 by 24 grid. */
export const TICKET_PATH = 'M3 7h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4Z'

/** The perforation between stub and body, as a dashed vertical line on the same grid. */
export const PERFORATION_PATH = 'M9 7v10'

export type SeatState = 'open' | 'sold' | 'mine'

/** A small house plan: rows A to D, eight seats each. Row C seats 4 and 5 are the pair being held. */
export const HOUSE_ROWS: { row: string; seats: SeatState[] }[] = [
  { row: 'A', seats: ['sold', 'sold', 'open', 'open', 'open', 'open', 'sold', 'sold'] },
  { row: 'B', seats: ['open', 'sold', 'sold', 'open', 'open', 'open', 'open', 'open'] },
  { row: 'C', seats: ['open', 'open', 'sold', 'mine', 'mine', 'open', 'open', 'sold'] },
  { row: 'D', seats: ['sold', 'open', 'open', 'open', 'sold', 'sold', 'open', 'open'] },
]
