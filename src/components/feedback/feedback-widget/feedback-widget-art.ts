/** One face per rating on a 24 by 24 grid: brows where they help, two eyes and a mouth. Drawn with currentColor. */
const head = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z'
const eyes = 'M9 10h.01M15 10h.01'

export const facePaths: Record<'awful' | 'poor' | 'okay' | 'good' | 'great', string> = {
  awful: `${head}M7.5 8l3 1.5M16.5 8l-3 1.5M9 11.5h.01M15 11.5h.01M8.5 17c1.8-2.4 5.200-2.4 7 0`,
  poor: `${head}${eyes}M8.5 16.5c1.8-1.8 5.200-1.8 7 0`,
  okay: `${head}${eyes}M8.5 15.5h7`,
  good: `${head}${eyes}M8.5 14.5c1.8 1.8 5.200 1.8 7 0`,
  great: `${head}${eyes}M8 13.5h8c-.5 2.5-2 4-4 4s-3.500-1.5-4-4Z`,
}
