/** Drawn marks for the invented model makers in the wildlife centre sample: a heron neck, a tide line, a reed bed and a flower spike. */
export type ModelMarkId = 'fenwick' | 'tidemark' | 'reedbed' | 'larkspur'

export interface ModelMarkShape {
  /** Path data on a 24 by 24 grid. */
  d: string
  /** Filled shapes use the fill colour, the rest are stroked. */
  filled?: boolean
}
export interface ModelMarkArt {
  tone: string
  shapes: ModelMarkShape[]
}

export const MODEL_MARKS: Record<ModelMarkId, ModelMarkArt> = {
  fenwick: {
    tone: 'var(--tone-teal)',
    shapes: [
      { d: 'M6 21c4-1 6-4 6-8 0-3 1-6 5-7l4-1-3 3v2c0 5-4 10-12 11z', filled: true },
      { d: 'M9 21v2', filled: false },
    ],
  },
  tidemark: {
    tone: 'var(--tone-sky)',
    shapes: [
      { d: 'M2 9c3-3 5 3 8 0s5 3 8 0 3 0 4 0' },
      { d: 'M2 16c3-3 5 3 8 0s5 3 8 0 3 0 4 0' },
    ],
  },
  reedbed: {
    tone: 'var(--tone-amber)',
    shapes: [
      { d: 'M7 22V9M12 22V4M17 22V11' },
      { d: 'M12 3c2 2 2 5 0 8-2-3-2-6 0-8z', filled: true },
      { d: 'M7 8c1.5 1.5 1.5 3 0 4.5-1.5-1.5-1.5-3 0-4.5z', filled: true },
    ],
  },
  larkspur: {
    tone: 'var(--tone-orchid)',
    shapes: [
      { d: 'M12 22V8' },
      { d: 'M12 9l-4-2M12 13l4-2M12 17l-4-2M12 5l3-3' },
      { d: 'M12 2l1 3-3 0z', filled: true },
    ],
  },
}
