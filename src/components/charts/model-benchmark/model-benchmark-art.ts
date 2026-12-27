/** Small drawings for the sailing school's answer comparison. Each piece sits on a 16 by 16 grid and takes the colour of its parent. */
export type ArtShape = { d: string; kind: 'fill' | 'line' }
export type ArtPiece = { label: string; shapes: ArtShape[] }

/** A tiller bar joined to a rudder blade. */
export const tillerArt: ArtPiece = {
  label: 'Tiller',
  shapes: [
    { d: 'M1.5 3.500L9.500 8.500', kind: 'line' },
    { d: 'M9 6.500h3.500v8H9z', kind: 'fill' },
  ],
}

/** A lead line used to sound the depth of a channel. */
export const soundingArt: ArtPiece = {
  label: 'Lead line',
  shapes: [
    { d: 'M8 1.500v7.500', kind: 'line' },
    { d: 'M6.500 4h3M6.500 6.500h3', kind: 'line' },
    { d: 'M5.500 9.500h5l-1 5h-3z', kind: 'fill' },
  ],
}

/** A burgee flag on a short staff. */
export const reefArt: ArtPiece = {
  label: 'Burgee',
  shapes: [
    { d: 'M3 1.500v13', kind: 'line' },
    { d: 'M4 2.500l9.500 2.800L4 8.200z', kind: 'fill' },
  ],
}
