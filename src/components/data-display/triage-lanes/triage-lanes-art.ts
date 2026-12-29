/** Line drawings for the ticket triage board. Paths sit on a 24 by 24 grid and are stroked with the current colour. */
export type Glyph = readonly string[]

/** What a customer wants. */
export const intentArt: Record<'billing' | 'refund' | 'bug' | 'feature' | 'question', Glyph> = {
  /** A payment card. */
  billing: ['M3 6h18v12H3z', 'M3 10h18'],
  /** A coin with a return arrow. */
  refund: ['M5 12a7 7 0 1 1 2 5', 'M5 17v-5h5'],
  /** A wrench. */
  bug: ['M14 6a4 4 0 0 0 5 5l-9 9a2 2 0 0 1-3-3l9-9a4 4 0 0 0-2-2z'],
  /** A light bulb. */
  feature: ['M9 17h6', 'M10 20h4', 'M8 11a4 4 0 1 1 8 0c0 2-1.5 3-2 4h-4c-.5-1-2-2-2-4z'],
  /** A question mark in a square. */
  question: ['M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4', 'M12 17.5v.5', 'M4 4h16v16H4z'],
}

/** How the customer feels. */
export const moodArt: Record<'positive' | 'neutral' | 'negative', Glyph> = {
  positive: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M8.5 14a4 4 0 0 0 7 0', 'M9 9.5v.5', 'M15 9.5v.5'],
  neutral: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M9 15h6', 'M9 9.5v.5', 'M15 9.5v.5'],
  negative: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M8.5 16a4 4 0 0 1 7 0', 'M9 9.5v.5', 'M15 9.5v.5'],
}

/** How the ticket arrived: email, help widget, phone, in-app chat. */
export const channelArt: Record<'email' | 'desk' | 'radio' | 'app', { paths: Glyph }> = {
  email: { paths: ['M3 6h18v12H3z', 'M3 7l9 6 9-6'] },
  desk: { paths: ['M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z', 'M9 9a3 3 0 1 1 4.5 2.6c-1 .6-1.5 1.2-1.5 2.4', 'M12 17v.5'] },
  radio: { paths: ['M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z'] },
  app: { paths: ['M4 5h16v11H10l-5 4v-4H4z', 'M8 10h8'] },
}

/** One input splitting into three, used beside the board title. */
export const routerArt: Glyph = ['M3 12h6', 'M9 12c4 0 3-7 8-7h3', 'M9 12h11', 'M9 12c4 0 3 7 8 7h3']
