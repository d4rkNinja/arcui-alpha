/** Line drawings for the passenger report board. Paths sit on a 24 by 24 grid and are stroked with the current colour. */
export type Glyph = readonly string[]

/** What a passenger wants. */
export const intentArt: Record<'billing' | 'refund' | 'bug' | 'feature' | 'question', Glyph> = {
  /** A punched fare ticket. */
  billing: ['M3 8h18v3a2 2 0 0 0 0 4v3H3v-3a2 2 0 0 0 0-4z', 'M14 8v10'],
  /** A coin with a return arrow. */
  refund: ['M5 12a7 7 0 1 1 2 5', 'M5 17v-5h5'],
  /** A spanner. */
  bug: ['M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 0-2-2z'],
  /** A lamp with a rising spark. */
  feature: ['M9 17h6', 'M10 20h4', 'M8 11a4 4 0 1 1 8 0c0 2-1.5 3-2 4h-4c-.5-1-2-2-2-4z'],
  /** A question mark inside a lantern frame. */
  question: ['M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4', 'M12 17.5v.5', 'M4 4h16v16H4z'],
}

/** How the passenger feels, drawn as a window with a face. */
export const moodArt: Record<'positive' | 'neutral' | 'negative', Glyph> = {
  positive: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M8.5 14a4 4 0 0 0 7 0', 'M9 9.5v.5', 'M15 9.5v.5'],
  neutral: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M9 15h6', 'M9 9.5v.5', 'M15 9.5v.5'],
  negative: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M8.5 16a4 4 0 0 1 7 0', 'M9 9.5v.5', 'M15 9.5v.5'],
}

/** How the report reached the desk. */
export const channelArt: Record<'email' | 'desk' | 'radio' | 'app', { tone: string; paths: Glyph }> = {
  /** A sealed letter. */
  email: { tone: 'var(--tone-rose)', paths: ['M3 6h18v12H3z', 'M3 7l9 6 9-6'] },
  /** A desk bell. */
  desk: { tone: 'var(--tone-teal)', paths: ['M5 16a7 7 0 0 1 14 0z', 'M3 19h18', 'M12 6V4', 'M10 4h4'] },
  /** A guard's handheld radio. */
  radio: { tone: 'var(--tone-amber)', paths: ['M8 8h8v13H8z', 'M10 8V3', 'M10.5 12h3', 'M10.5 15h3'] },
  /** A phone with a route line. */
  app: { tone: 'var(--tone-violet)', paths: ['M8 3h8v18H8z', 'M10.5 18h3', 'M10 8c2 0 2 3 4 3'] },
}

/** A small engine seen from the side, used beside the board title. */
export const locoArt: { tone: string; paths: Glyph } = {
  tone: 'var(--tone-amber)',
  paths: ['M3 9h13l5 4v5H3z', 'M16 9V5h3', 'M7 13h4', 'M6 21h3', 'M15 21h3'],
}
