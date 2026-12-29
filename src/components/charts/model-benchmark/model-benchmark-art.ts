/** Small marks for the sample models. Each piece sits on a 16 by 16 grid and takes the colour of its parent. */
export type ArtShape = { d: string; kind: 'fill' | 'line' }
export type ArtPiece = { label: string; shapes: ArtShape[] }

export const ringMark: ArtPiece = {
  label: 'Ring',
  shapes: [{ d: 'M8 2.500a5.500 5.500 0 1 0 0 11a5.500 5.500 0 1 0 0-11', kind: 'line' }, { d: 'M8 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4', kind: 'fill' }],
}

export const squareMark: ArtPiece = {
  label: 'Square',
  shapes: [{ d: 'M3 3h10v10H3z', kind: 'line' }, { d: 'M6 6h4v4H6z', kind: 'fill' }],
}

export const dotsMark: ArtPiece = {
  label: 'Dots',
  shapes: [{ d: 'M4 6.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 1 0 0-3M12 2.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 1 0 0-3M12 10.500a1.500 1.500 0 1 0 0 3a1.500 1.500 0 1 0 0-3', kind: 'fill' }, { d: 'M4 8l8-4M4 8l8 4', kind: 'line' }],
}
