/** Drawing data for the sprout: a soft dumpling body with a two leaf shoot. Coordinates sit in a 120 by 120 box. */
export const sproutArt = {
  body: 'M60 36C87 36 103 57 103 80C103 100 86 110 60 110C34 110 17 100 17 80C17 57 33 36 60 36Z',
  /** The soft underside that gives the body weight. */
  shade: 'M17 82C20 100 36 110 60 110C84 110 100 100 103 82C96 96 80 102 60 102C40 102 24 96 17 82Z',
  stem: 'M0 2C0 -4 1 -8 0 -12',
  /** One leaf growing from the tip of the stem, drawn toward the right. Mirrored for the left. */
  leaf: 'M0 0C3 -10 13 -15 23 -12C20 -2 10 3 0 0Z',
  /** Petals of the bloom that opens when a job is done, placed around the stem tip. */
  petals: [[0, -8], [7.600, -2.500], [4.700, 6.500], [-4.700, 6.500], [-7.600, -2.500]] as const,
  eyes: [46, 74] as const,
  star: 'M0 -7Q1.500 -1.500 7 0Q1.500 1.500 0 7Q-1.500 1.500 -7 0Q-1.500 -1.500 0 -7Z',
  /** Default pupil color and shade, derived from a custom body color. */
  shadeMix: 'color-mix(in oklab, var(--mascot-body) 80%, black)',
  eyeMix: 'color-mix(in oklab, var(--mascot-body) 25%, black)',
} as const
