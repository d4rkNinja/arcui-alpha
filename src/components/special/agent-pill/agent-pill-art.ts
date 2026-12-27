/** Little cap and stem outlines used as the marks for the two farm scouts. Strokes use currentColor. */
export type ScoutKind = 'tent' | 'spawn'

export const scoutArt: Record<ScoutKind, { viewBox: string; paths: readonly string[] }> = {
  tent: {
    viewBox: '0 0 16 16',
    paths: ['M2 13 8 3l6 10z', 'M6.500 13 8 9.500l1.500 3.500'],
  },
  spawn: {
    viewBox: '0 0 16 16',
    paths: ['M3 8c0-3 2-5 5-5s5 2 5 5z', 'M7 8v5h2V8', 'M3.500 13h9'],
  },
}
