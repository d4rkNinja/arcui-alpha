/** Line drawing of a night train on a short stretch of track under a crescent moon. Paths sit on a 160 by 56 grid and use the current colour. */
export const trainArt = {
  viewBox: '0 0 160 56',
  /** Rails and sleepers. */
  track: ['M0 48h160', 'M0 51h160', 'M10 48v3', 'M30 48v3', 'M50 48v3', 'M70 48v3', 'M90 48v3', 'M110 48v3', 'M130 48v3', 'M150 48v3'],
  /** Engine and two carriages with lit windows. */
  body: ['M8 22h30l8 8v14H8z', 'M14 22v-6h6v6', 'M30 26h8', 'M52 20h44v24H52z', 'M58 26h8', 'M72 26h8', 'M86 26h6', 'M100 20h44v24h-44z', 'M106 26h8', 'M120 26h8', 'M134 26h4', 'M46 38h6', 'M96 38h4'],
  /** Wheels. */
  wheels: ['M13 44a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M31 44a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M58 44a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M84 44a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M106 44a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M132 44a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
  /** Moon. */
  moon: ['M140 6a6 6 0 1 0 8 8a7 7 0 0 1-8-8z'],
  moonTone: 'var(--tone-amber)',
} as const

/** A small signal lamp used beside the board title. */
export const lampArt = { tone: 'var(--tone-amber)', paths: ['M12 3v3', 'M7 9a5 5 0 0 1 10 0v6H7z', 'M5 15h14', 'M9 19h6', 'M12 9v3'] } as const
