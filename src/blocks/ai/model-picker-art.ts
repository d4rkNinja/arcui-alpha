/** Small island signs drawn on a 24 by 24 grid. One per engine family: a lighthouse, a ring buoy, a gull, a swell and a sailboat. */
export type MarkName = 'burst' | 'knot' | 'spark' | 'wave' | 'bolt'

export interface MarkShape {
  /** A semantic colour variable for the stroke. */
  tone: string
  /** Stroked path data, drawn with round caps and joins. */
  paths: string[]
}

export const markShapes: Record<MarkName, MarkShape> = {
  burst: {
    tone: 'var(--tone-amber)',
    paths: ['M9 21 L10.4 10 H13.6 L15 21 Z', 'M10 10 V6.5 H14 V10', 'M9.4 6.5 L12 3.5 L14.6 6.5', 'M7 8 H3.5', 'M17 8 H20.5', 'M6 21 H18'],
  },
  knot: {
    tone: 'var(--foreground)',
    paths: ['M12 3.5 a8.5 8.5 0 1 0 0.01 0 Z', 'M12 8.5 a3.5 3.5 0 1 0 0.01 0 Z', 'M6 6 L9.5 9.5', 'M18 6 L14.5 9.5', 'M6 18 L9.5 14.5', 'M18 18 L14.5 14.5'],
  },
  spark: {
    tone: 'var(--tone-sky)',
    paths: ['M2.5 10 C6 5.5 10 7 12 11.5 C14 7 18 5.5 21.5 10', 'M12 11.5 V15'],
  },
  wave: {
    tone: 'var(--tone-teal)',
    paths: ['M2.5 9 q2.4 -3 4.8 0 t4.8 0 t4.8 0 t4.8 0', 'M2.5 15 q2.4 -3 4.8 0 t4.8 0 t4.8 0 t4.8 0'],
  },
  bolt: {
    tone: 'var(--tone-violet)',
    paths: ['M12 3 V16.5', 'M12 4.5 L18 15 H12', 'M10.5 8.5 L6 15 H10.5', 'M4 17.5 H20 L17.5 21 H6.5 Z'],
  },
}
