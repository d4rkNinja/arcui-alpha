/** Small geometric signs on a 24 by 24 grid, one per model family. Original artwork, not vendor logos. */
export type MarkName = 'burst' | 'knot' | 'spark' | 'wave' | 'bolt'

export interface MarkShape {
  /** A semantic colour variable for the stroke. */
  tone: string
  /** Stroked path data, drawn with round caps and joins. */
  paths: string[]
}

export const markShapes: Record<MarkName, MarkShape> = {
  burst: {
    tone: 'var(--accent)',
    paths: ['M12 4 V20', 'M5 8 L19 16', 'M19 8 L5 16'],
  },
  knot: {
    tone: 'var(--tone-violet)',
    paths: ['M9 6 a6 6 0 1 0 0.01 0 Z', 'M15 6 a6 6 0 1 0 0.01 0 Z'],
  },
  spark: {
    tone: 'var(--tone-amber)',
    paths: ['M12 3.5 C13 9 15 11 20.5 12 C15 13 13 15 12 20.5 C11 15 9 13 3.5 12 C9 11 11 9 12 3.5 Z'],
  },
  wave: {
    tone: 'var(--tone-sky)',
    paths: ['M3.5 9.5 q2.1 -3 4.25 0 t4.25 0 t4.25 0 t4.25 0', 'M3.5 15.5 q2.1 -3 4.25 0 t4.25 0 t4.25 0 t4.25 0'],
  },
  bolt: {
    tone: 'var(--tone-teal)',
    paths: ['M13.5 3 L5.5 13.5 H11.5 L10.5 21 L18.5 10.5 H12.5 Z'],
  },
}
