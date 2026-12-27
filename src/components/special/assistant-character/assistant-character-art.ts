/** Drawing data for the library owl: an egg shaped body, ear tufts, face discs, a beak, side wings and a quill. */
export const owlArt = {
  /** The tall egg body. */
  body: 'M60 28C86 28 93 54 93 76C93 98 79 109 60 109C41 109 27 98 27 76C27 54 34 28 60 28Z',
  /** An ear tuft pointing up from its base, drawn for the left side. */
  tuft: 'M0 0L-5 -19L14 -7Z',
  tuftAnchors: { left: { x: 40, y: 38 }, right: { x: 80, y: 38 } },
  /** A folded wing hanging from the shoulder, drawn for the left side. */
  wing: 'M0 0C-11 5 -13 26 -4 38C3 31 7 13 0 0Z',
  wingAnchors: { left: { x: 33, y: 62 }, right: { x: 87, y: 62 } },
  /** Face disc centres and radius. */
  discs: { left: { x: 47, y: 60 }, right: { x: 73, y: 60 }, r: 14.5 },
  beak: 'M55 70L65 70L60 79Z',
  /** Three feather chevrons on the belly. */
  belly: ['M48 87Q60 94 72 87', 'M50 95Q60 101 70 95', 'M53 102Q60 106 67 102'],
  /** Two feet on the perch. */
  feet: [
    { x: 47, y: 107, width: 10, height: 5, rx: 2.5 },
    { x: 63, y: 107, width: 10, height: 5, rx: 2.5 },
  ],
  /** The perch the owl stands on, and the row where it writes. */
  perch: { x1: 28, x2: 92, y: 113 },
  /** A quill that points up and to the right from its nib. */
  quill: 'M0 0C2 -7 9 -13 17 -14C16 -6 10 1 3 2ZM0 0L-3 4',
  /** A four point star, used as the sparkle when a job is filed. */
  star: 'M0 -8Q1.500 -1.500 8 0Q1.500 1.500 0 8Q-1.500 1.500 -8 0Q-1.500 -1.500 0 -8Z',
  /** Darker body color, used for the tufts, belly marks and feet. */
  shade: 'color-mix(in oklab, var(--mascot-body) 78%, black)',
  /** Default pupil color, derived from the body. */
  eye: 'color-mix(in oklab, var(--mascot-body) 25%, black)',
} as const
