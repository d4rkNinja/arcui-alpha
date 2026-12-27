/** Small pictures for the sample steps, drawn for a bike hire depot. Colours are theme tokens, so they follow light and dark. */
export interface StepGlyph {
  tone: string
  /** Stroke paths on a 16 by 16 grid. */
  paths: string[]
}

export type StepGlyphName = 'inbox' | 'assistant' | 'chat' | 'tracker'

export const stepGlyphs: Record<StepGlyphName, StepGlyph> = {
  /** A docking post with a wheel resting in it. */
  inbox: { tone: 'var(--tone-sky)', paths: ['M2.500 13.500h11', 'M5 13.500V4.500h3.500', 'M11 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'] },
  /** A spanner. */
  assistant: { tone: 'var(--tone-teal)', paths: ['M10.500 2.500a3 3 0 0 0-2.700 4.200L2.500 12v1.500H4L9.300 8.200A3 3 0 0 0 13.500 5.500l-1.800 1.800-1.700-.4-.4-1.700 1.800-1.800z'] },
  /** A handlebar bell. */
  chat: { tone: 'var(--tone-amber)', paths: ['M3 10.500a5 5 0 0 1 10 0z', 'M2 10.500h12', 'M8 3.500v2', 'M6.500 13h3'] },
  /** A luggage tag on a string. */
  tracker: { tone: 'var(--tone-violet)', paths: ['M4 2.500h5l4 4v7H4z', 'M7 5.500h.01', 'M6.500 10h4'] },
}
