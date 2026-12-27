/** Marks for the orchard co-op's record sources, drawn on a 16 by 16 grid. They take the colour of their parent. */
export type MarkShape = { d: string; kind: 'fill' | 'line' }
export type MarkPiece = { label: string; shapes: MarkShape[] }

/** A fruit tree on a short trunk, for the orchard sheet. */
export const treeMark: MarkPiece = {
  label: 'Orchard sheet',
  shapes: [
    { d: 'M8 2.500a4.500 4 0 0 0-1 7.900h4A4.500 4 0 0 0 8 2.500z', kind: 'line' },
    { d: 'M8 10.500v4M5.500 14.500h5', kind: 'line' },
    { d: 'M6.500 6h.01M9.500 5h.01M9 8h.01', kind: 'fill' },
  ],
}

/** A slatted picking crate, for the orders desk. */
export const crateMark: MarkPiece = {
  label: 'Orders desk',
  shapes: [
    { d: 'M2 5h12v8.500H2z', kind: 'line' },
    { d: 'M2 8h12M2 10.800h12', kind: 'line' },
    { d: 'M5 5V3h6v2', kind: 'line' },
  ],
}

/** A cloud with a snowflake tick, for the weather post. */
export const frostMark: MarkPiece = {
  label: 'Weather post',
  shapes: [
    { d: 'M4.500 10.500a2.800 2.800 0 0 1 .4-5.500 3.600 3.600 0 0 1 6.800 1 2.300 2.300 0 0 1-.2 4.500z', kind: 'line' },
    { d: 'M6 13.500v1.500M8 13v2M10 13.500v1.500', kind: 'line' },
  ],
}

/** A single leaf for the run header. */
export const leafMark: MarkPiece = {
  label: 'Leaf',
  shapes: [
    { d: 'M3 13C3 7 6.500 3 13.500 2.500 13 9.500 9.500 13.500 3 13z', kind: 'line' },
    { d: 'M3 13l6-6', kind: 'line' },
  ],
}
