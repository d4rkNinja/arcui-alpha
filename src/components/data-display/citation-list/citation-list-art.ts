/** Small pictures for the bath and sauna sources. Colours are theme tokens, so the glyphs follow light and dark. */
export interface SourceGlyph {
  name: string
  /** Token colour for the stroke. */
  tone: string
  /** Stroke paths on a 16 by 16 grid. */
  paths: string[]
}

export const sourceGlyphs: SourceGlyph[] = [
  { name: 'waves', tone: 'var(--tone-sky)', paths: ['M1.5 6c1.6-1.6 3.2-1.6 4.8 0s3.2 1.6 4.8 0 2.4-1.2 3.4-.4', 'M1.5 11c1.6-1.6 3.2-1.6 4.8 0s3.2 1.6 4.8 0 2.4-1.2 3.4-.4'] },
  { name: 'flame', tone: 'var(--tone-amber)', paths: ['M8 14.5c-2.6 0-4.2-1.8-4.2-4 0-2.2 1.8-3.4 2.4-5.6 1 .9 1.5 1.8 1.6 2.8C9 6.900 9.500 5.300 9.200 2.500c2.300 1.600 3 3.800 3 5.800 0 3.600-1.700 6.200-4.200 6.200z'] },
  { name: 'drop', tone: 'var(--tone-teal)', paths: ['M8 2c2.500 3 4 5 4 7a4 4 0 0 1-8 0c0-2 1.500-4 4-7z'] },
  { name: 'clock', tone: 'var(--tone-violet)', paths: ['M8 2.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11z', 'M8 5v3.200l2 1.300'] },
  { name: 'locker', tone: 'var(--tone-orchid)', paths: ['M3.500 2.500h9v11h-9z', 'M8 2.500v11', 'M6.200 8h.6M9.200 8h.6'] },
  { name: 'shield', tone: 'var(--tone-rose)', paths: ['M8 1.800l5 1.800v4c0 3-2 5-5 6.600C5 12.600 3 10.600 3 7.600v-4z'] },
]
