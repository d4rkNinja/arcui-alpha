/** Line marks for the six farm tools. Strokes use the named semantic colour variable. */
export type ToolMarkKey = 'github' | 'linear' | 'postgres' | 'slack' | 'gmail' | 'web'

export const toolArt: Record<ToolMarkKey, { name: string; tone: string; paths: readonly string[] }> = {
  github: { name: 'Shelf log', tone: 'foreground', paths: ['M2 4h12', 'M2 8h12', 'M2 12h12', 'M4 2v12', 'M12 2v12'] },
  linear: { name: 'Tent tasks', tone: 'tone-violet', paths: ['M2 13 8 3l6 10z', 'M6.500 13 8 9.500l1.500 3.500'] },
  postgres: { name: 'Climate store', tone: 'tone-sky', paths: ['M6.500 9V3a1.500 1.500 0 013 0v6a3 3 0 11-3 0z', 'M8 6v5'] },
  slack: { name: 'Crew chat', tone: 'tone-orchid', paths: ['M2.500 3h11v7h-6l-3 3v-3h-2z'] },
  gmail: { name: 'Supplier mail', tone: 'tone-rose', paths: ['M2 4h12v8H2z', 'M2 4.500 8 9l6-4.500'] },
  web: { name: 'Market search', tone: 'tone-teal', paths: ['M7 2.500a4.500 4.500 0 100 9 4.500 4.500 0 000-9z', 'M10.500 10.500 14 14'] },
}

export const toolMarkViewBox = '0 0 16 16'
