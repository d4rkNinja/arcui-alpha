/**
 * Marks for the depositor index. Each one is a small piece of film hardware drawn on a 24 by 24 grid:
 * filled with the tone colour, holes cut with the even odd rule.
 */
export type ReelMarkName = 'bars' | 'ring' | 'square' | 'peak' | 'bolt' | 'drop' | 'dots' | 'petal' | 'cube' | 'wave' | 'star' | 'leaf'

export const reelMarkPaths: Record<ReelMarkName, string> = {
  // Strip of 35 mm stock with sprocket holes on both edges.
  bars: 'M5 2h14v20H5zM7 4h2v2H7zM7 9h2v2H7zM7 14h2v2H7zM7 18h2v2H7zM15 4h2v2h-2zM15 9h2v2h-2zM15 14h2v2h-2zM15 18h2v2h-2zM11 5h2v14h-2z',
  // Take up reel with four spokes cut out.
  ring: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 3.600a2.400 2.400 0 1 1 0 4.800 2.400 2.400 0 0 1 0-4.800zM20.400 12a2.400 2.400 0 1 1-4.800 0 2.400 2.400 0 0 1 4.800 0zM12 15.600a2.400 2.400 0 1 1 0 4.800 2.400 2.400 0 0 1 0-4.800zM8.400 12a2.400 2.400 0 1 1-4.800 0 2.400 2.400 0 0 1 4.800 0zM12 10.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z',
  // A single frame in its gate.
  square: 'M3 5h18v14H3zM6 8v8h12V8z',
  // Play head.
  peak: 'M6 3l15 9-15 9zM10 8.500v7l5.500-3.500z',
  // Arc lamp flash.
  bolt: 'M13 2 4 14h6l-1 8 9-12h-6z',
  // Film can with its lid.
  drop: 'M4 9h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM6 3h12a2 2 0 0 1 2 2v2H4V5a2 2 0 0 1 2-2z',
  // Three small take up spools.
  dots: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM6 14a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM18 14a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  // Shutter blades.
  petal: 'M12 2c3 3 3 7 0 10-3-3-3-7 0-10zM22 12c-3 3-7 3-10 0 3-3 7-3 10 0zM12 22c-3-3-3-7 0-10 3 3 3 7 0 10zM2 12c3-3 7-3 10 0-3 3-7 3-10 0z',
  // Camera body with lens hood.
  cube: 'M3 7h11v10H3zM15 10l6-3v10l-6-3z',
  // Curl of loose celluloid.
  wave: 'M2 12c3-6 6-6 10 0s7 6 10 0v6c-3 6-6 6-10 0s-7-6-10 0z',
  // Studio star.
  star: 'M12 2l2.900 6.600 7.100.700-5.300 4.800 1.500 7-6.200-3.700-6.200 3.700 1.500-7L2 9.300l7.100-.700z',
  // Pressed leaf from an album cover.
  leaf: 'M4 20C4 9 10 4 20 4c0 10-5 16-16 16zM4 20 14 10',
}
