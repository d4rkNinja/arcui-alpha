/** The small lighthouse mark shown beside the assistant's name, on a 16 by 16 grid. It takes the colour of its parent. */
export type LighthouseShape = { d: string; kind: 'fill' | 'line' }

export const lighthouseShapes: LighthouseShape[] = [
  { d: 'M7 2h2v3H7z', kind: 'fill' },
  { d: 'M6.500 5.500h3l1 8.500h-5z', kind: 'fill' },
  { d: 'M2.500 3.500H5M11 3.500h2.500', kind: 'line' },
  { d: 'M3.500 14.500h9', kind: 'line' },
]
