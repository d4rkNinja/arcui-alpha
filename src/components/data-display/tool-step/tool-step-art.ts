/** Line marks for the six built in tool kinds, on a 16 by 16 grid. Strokes use currentColor. */
export type ToolMarkKey = 'github' | 'linear' | 'postgres' | 'slack' | 'gmail' | 'web'

export const toolArt: Record<ToolMarkKey, { name: string; paths: readonly string[] }> = {
  github: { name: 'Issue tracker', paths: ['M8 2a6 6 0 1 0 0 12 6 6 0 0 0 0-12z', 'M8 7.25a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5z'] },
  linear: { name: 'Project planner', paths: ['M2.5 3h11v10h-11z', 'M5 6h6', 'M5 8.5h6', 'M5 11h3'] },
  postgres: { name: 'Database', paths: ['M3 4c0-1.1 2.2-2 5-2s5 .9 5 2-2.2 2-5 2-5-.9-5-2z', 'M3 4v8c0 1.1 2.2 2 5 2s5-.9 5-2V4', 'M3 8c0 1.1 2.2 2 5 2s5-.9 5-2'] },
  slack: { name: 'Team chat', paths: ['M2.5 3h11v8h-6l-3 3v-3h-2z'] },
  gmail: { name: 'Email', paths: ['M2 4h12v8H2z', 'M2 4.5 8 9l6-4.5'] },
  web: { name: 'Web search', paths: ['M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z', 'M10.5 10.5 14 14'] },
}

export const toolMarkViewBox = '0 0 16 16'
