/** Small line marks for the quickstart tabs, drawn on a 16 by 16 grid in currentColor. */
export const tabMarks: Record<string, string[]> = {
  board: ['M2 3h12v8H2z', 'M5 14h6', 'M8 11v3'],
  kiosk: ['M4 2h8v12H4z', 'M7 11.5h2'],
  app: ['M5.5 2h5A1.5 1.5 0 0 1 12 3.5v9a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 4 12.5v-9A1.5 1.5 0 0 1 5.5 2z', 'M7 12h2'],
  html: ['M5 4 2 8l3 4', 'M11 4l3 4-3 4', 'M9.5 3 6.5 13'],
  npm: ['M2 3h12v10H2z', 'M5.5 11V6h3v5', 'M8.5 6h2'],
  pnpm: ['M2 2h4v4H2z', 'M6 6h4v4H6z', 'M10 10h4v4h-4z', 'M10 2h4v4h-4z', 'M2 10h4v4H2z'],
  yarn: ['M8 1.8a6.2 6.2 0 1 0 .01 0z', 'M5 6.5c1.5 3 3.5 4 6 4', 'M6 5c0 3 2 5.5 5 6'],
  bun: ['M2.5 8.6C2.5 5.5 5 3 8 3s5.5 2.5 5.5 5.6c0 2.6-2.4 4.4-5.5 4.4s-5.5-1.8-5.5-4.4z', 'M6 9.5c.6.6 1.4.6 2 0', 'M8 9.5c.6.6 1.4.6 2 0'],
}
