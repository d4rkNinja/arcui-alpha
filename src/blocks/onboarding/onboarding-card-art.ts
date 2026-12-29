/**
 * Drawings for the onboarding card. Every scene places the same nine pieces, so moving between steps morphs one
 * drawing into the next instead of swapping pictures. Tones map to token colours in the stylesheet.
 */
export type ArtTone = 'surface' | 'soft' | 'accent' | 'line'

/** x, y, width, height, corner radius, tone */
export type ArtPiece = [number, number, number, number, number, ArtTone]

export interface ArtScene {
  pieces: ArtPiece[]
  /** A stroke drawn on once the pieces have settled. */
  stroke?: { d: string; tone: 'accent' | 'on-accent' }
}

export const artViewBox = '0 0 240 160'

export const scenes: ArtScene[] = [
  // A workspace window: sidebar, a heading, two tiles and a short list.
  {
    pieces: [
      [34, 24, 172, 116, 14, 'surface'],
      [44, 34, 44, 96, 8, 'soft'],
      [98, 58, 44, 34, 8, 'soft'],
      [98, 40, 56, 8, 4, 'accent'],
      [150, 58, 46, 34, 8, 'soft'],
      [98, 104, 98, 7, 3.5, 'line'],
      [98, 118, 66, 7, 3.5, 'line'],
      [52, 44, 28, 7, 3.5, 'accent'],
      [52, 58, 22, 7, 3.5, 'line'],
    ],
  },
  // Three teammates, the middle card forward.
  {
    pieces: [
      [84, 24, 72, 112, 14, 'surface'],
      [16, 40, 60, 88, 12, 'surface'],
      [164, 40, 60, 88, 12, 'surface'],
      [102, 42, 36, 36, 18, 'accent'],
      [32, 56, 28, 28, 14, 'soft'],
      [180, 56, 28, 28, 14, 'soft'],
      [98, 92, 44, 8, 4, 'line'],
      [30, 98, 32, 7, 3.5, 'line'],
      [178, 98, 32, 7, 3.5, 'line'],
    ],
  },
  // A repository: a main line, a branch and three commits.
  {
    pieces: [
      [30, 24, 180, 116, 14, 'surface'],
      [59, 52, 4, 58, 2, 'line'],
      [104, 36, 92, 24, 8, 'soft'],
      [52, 40, 18, 18, 9, 'accent'],
      [52, 106, 18, 18, 9, 'accent'],
      [86, 80, 18, 18, 9, 'soft'],
      [114, 44, 66, 8, 4, 'accent'],
      [114, 85, 56, 8, 4, 'line'],
      [114, 111, 72, 8, 4, 'line'],
    ],
    stroke: { d: 'M61 62c0 18 34 6 34 20', tone: 'accent' },
  },
  // Shipped: the pieces gather into a badge.
  {
    pieces: [
      [68, 28, 104, 104, 52, 'soft'],
      [82, 42, 76, 76, 38, 'surface'],
      [94, 54, 52, 52, 26, 'accent'],
      [44, 40, 10, 10, 5, 'accent'],
      [186, 36, 8, 8, 4, 'soft'],
      [190, 100, 16, 6, 3, 'accent'],
      [32, 98, 18, 6, 3, 'line'],
      [176, 130, 8, 8, 4, 'line'],
      [56, 130, 7, 7, 3.5, 'soft'],
    ],
    stroke: { d: 'M108 80l9 9 16-18', tone: 'on-accent' },
  },
]
