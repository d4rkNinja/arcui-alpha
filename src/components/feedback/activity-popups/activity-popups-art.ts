/** Path data for the fictional company marks in the sample feed, on a 20 by 20 grid and drawn in currentColor. */
export const companyMarks: Record<'northwind' | 'fernway' | 'lumen', string[]> = {
  northwind: ['M4 16V4l12 12V4'],
  fernway: ['M10 17V6', 'M10 10C6 10 4 7 4 4c4 0 6 2 6 6Z', 'M10 13c4 0 6-3 6-6-4 0-6 2-6 6Z'],
  lumen: ['M10 3v4', 'M10 13v4', 'M3 10h4', 'M13 10h4', 'M5.5 5.5 7 7', 'M13 13l1.500 1.500'],
}
