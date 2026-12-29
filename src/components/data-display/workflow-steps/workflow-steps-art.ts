/** Line marks for the kinds of app in a step, on a 16 by 16 grid. Stroke only, drawn in the current text color. */
export interface StepGlyph {
  /** Stroke paths on a 16 by 16 grid. */
  paths: string[]
}

export type StepGlyphName = 'inbox' | 'assistant' | 'chat' | 'tracker'

export const stepGlyphs: Record<StepGlyphName, StepGlyph> = {
  inbox: { paths: ['M2 4h12v8H2z', 'M2 4.5 8 9l6-4.5'] },
  assistant: { paths: ['M8 2l1.6 4.4L14 8l-4.4 1.6L8 14l-1.6-4.4L2 8l4.4-1.6z'] },
  chat: { paths: ['M2.5 3h11v8h-6l-3 3v-3h-2z'] },
  tracker: { paths: ['M3 2.5h10v11H3z', 'M5.5 8l1.8 1.8L10.8 6'] },
}
