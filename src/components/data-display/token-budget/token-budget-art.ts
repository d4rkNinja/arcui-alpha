/** Marks for the three sample models: one, two and three stacked layers. Strokes use currentColor. */
export type CapKind = 'large' | 'mini' | 'long'

export const capArt: Record<CapKind, { viewBox: string; paths: readonly string[] }> = {
  large: { viewBox: '0 0 16 16', paths: ['M8 2l6 3-6 3-6-3z', 'M2 9l6 3 6-3'] },
  mini: { viewBox: '0 0 16 16', paths: ['M8 4l6 4-6 4-6-4z'] },
  long: { viewBox: '0 0 16 16', paths: ['M8 1.5l6 3-6 3-6-3z', 'M2 8l6 3 6-3', 'M2 11.5l6 3 6-3'] },
}
