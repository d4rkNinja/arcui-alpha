/**
 * Marks for the fictional sample customers. Each one is drawn on a 24 by 24 grid, filled with the
 * brand tone, with holes cut by the even odd rule.
 */
export type ReelMarkName =
  | 'bars' | 'ring' | 'square' | 'peak' | 'bolt' | 'drop' | 'dots' | 'petal' | 'cube' | 'wave' | 'star' | 'leaf'
  | 'orbit' | 'halves' | 'steps' | 'hex' | 'chevrons' | 'tiles' | 'arch' | 'pinwheel' | 'lens' | 'slashes' | 'crescent' | 'spark'

export const reelMarkPaths: Record<ReelMarkName, string> = {
  bars: 'M4 13a2 2 0 0 1 4 0v7a2 2 0 0 1-4 0zM10 9a2 2 0 0 1 4 0v11a2 2 0 0 1-4 0zM16 4a2 2 0 0 1 4 0v16a2 2 0 0 1-4 0z',
  ring: 'M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zM12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z',
  square: 'M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5zM9 7a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2z',
  peak: 'M9 4l8 16H1zM17 9l6 11h-4.500l-4-8z',
  bolt: 'M13.500 2 4 13.500h6.500L9.500 22 20 10h-7z',
  drop: 'M12 2c4 5 7.500 8.700 7.500 12.500a7.500 7.500 0 0 1-15 0C4.500 10.700 8 7 12 2zM8.500 14.500a3.500 3.500 0 0 0 3.500 3.500v-2a1.500 1.500 0 0 1-1.500-1.500z',
  dots: 'M12 2a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM6.500 13a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM17.500 13a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9z',
  petal: 'M11 2v9H2a9 9 0 0 1 9-9zM13 2a9 9 0 0 1 9 9h-9zM22 13a9 9 0 0 1-9 9v-9zM11 22a9 9 0 0 1-9-9h9z',
  cube: 'M12 2l9 4.800-9 4.800-9-4.800zM2 8.800l9 4.800V22l-9-4.800zM22 8.800v8.400L13 22v-8.400z',
  wave: 'M2 10c3.300-5 6.700-5 10 0s6.700 5 10 0v4c-3.300 5-6.700 5-10 0s-6.700-5-10 0zM2 18c3.300-4 6.700-4 10 0v3c-3.300-4-6.700-4-10 0z',
  star: 'M10 2h4v6.500L18.600 4l2.800 2.800-4.500 4.700H22v4h-6.500l4.500 4.600-2.800 2.800-4.600-4.500V22h-3.200v-4.400L4.800 22 2 19.200l4.500-4.700H2v-4h6L3.500 6 6.300 3.200 10 7z',
  leaf: 'M3 21C3 10 10 3 21 3c0 11-7 18-18 18zM6.500 16.200l1.300 1.300 9.700-9.700-1.300-1.300z',
  orbit: 'M11 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM11 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM20 2a2.500 2.500 0 1 1 0 5 2.500 2.500 0 0 1 0-5z',
  halves: 'M2 11a10 10 0 0 1 20 0zM6 13h12a6 6 0 0 1-12 0z',
  steps: 'M3 15h5v6H3zM9.500 9h5v12h-5zM16 3h5v18h-5z',
  hex: 'M12 1.500l9 5.200v10.600l-9 5.200-9-5.200V6.700zM12 7.500L8 9.800v4.400l4 2.300 4-2.300V9.800z',
  chevrons: 'M3 4h6l8 8-8 8H3l8-8zM13 4h3l8 8-8 8h-3l8-8z',
  tiles: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM17 13a4 4 0 1 1 0 8 4 4 0 0 1 0-8z',
  arch: 'M3 21V11a9 9 0 0 1 18 0v10h-5V11a4 4 0 0 0-8 0v10zM10.500 16h3v5h-3z',
  pinwheel: 'M12 12V2l10 10zM12 12h10L12 22zM12 12v10L2 12zM12 12H2L12 2z',
  lens: 'M9 5a7 7 0 1 1 0 14A7 7 0 0 1 9 5zM15 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14z',
  slashes: 'M8 3h5L7 21H2zM16 3h5l-6 18h-5z',
  crescent: 'M14 2a10 10 0 1 1-12 12c6 3 14-4 12-12z',
  spark: 'M12 1c1 6.500 4.500 10 11 11-6.500 1-10 4.500-11 11-1-6.500-4.500-10-11-11C7.500 11 11 7.500 12 1z',
}
