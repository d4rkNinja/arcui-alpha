/** Mushroom cap outlines used as the marks for the three assistant models. Strokes use currentColor. */
export type CapKind = 'button' | 'oyster' | 'morel'

export const capArt: Record<CapKind, { viewBox: string; paths: readonly string[] }> = {
  button: {
    viewBox: '0 0 16 16',
    paths: ['M2 8.5C2 5 4.7 2.5 8 2.5s6 2.5 6 6z', 'M6.5 8.5v4.5h3V8.5'],
  },
  oyster: {
    viewBox: '0 0 16 16',
    paths: ['M1.5 7c1-3 4-4.5 7-4s5 2.500 5.500 4.500c-3-1.500-8-1.500-12.500-.5z', 'M7 7.500c-.500 2-.500 3.500 0 5.500'],
  },
  morel: {
    viewBox: '0 0 16 16',
    paths: ['M4.500 9C4.500 4 6 2 8 2s3.500 2 3.500 7z', 'M6 9v4.500h4V9', 'M6.500 5.500h3M6.500 7.500h3'],
  },
}
