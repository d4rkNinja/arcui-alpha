/** Small marks for the sample assistants, drawn for a swimming bath. Strokes use currentColor and are coloured in CSS. */
export type ShapeName = 'burst' | 'bloom' | 'ring' | 'star' | 'slash'

/** Stroke paths on a 16 by 16 grid. */
export const miniGlyphs: Record<ShapeName, string[]> = {
  /** Three threads of steam. */
  burst: ['M4.500 14c-1.500-2 1.500-3 0-5s1.500-3 0-5', 'M8 14c-1.500-2 1.500-3 0-5s1.500-3 0-5', 'M11.500 14c-1.500-2 1.500-3 0-5s1.500-3 0-5'],
  /** Ripples spreading from a drop. */
  bloom: ['M8 6.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z', 'M8 2.800a5.200 5.200 0 1 0 0 10.400 5.200 5.200 0 0 0 0-10.400z', 'M8 0.800v1.200M8 14v1.200'],
  /** A lifebuoy. */
  ring: ['M8 2.500a5.500 5.500 0 1 0 0 11 5.500 5.500 0 0 0 0-11z', 'M8 5.800a2.200 2.200 0 1 0 0 4.400 2.200 2.200 0 0 0 0-4.400z', 'M4.100 4.100l1.800 1.800M11.900 4.100l-1.800 1.800M4.100 11.900l1.800-1.800M11.900 11.900l-1.800-1.800'],
  /** A starfish. */
  star: ['M8 1.600l1.700 4.400 4.700.3-3.600 3 1.200 4.600L8 11.300l-4 2.600 1.200-4.600-3.600-3 4.700-.3z'],
  /** A lane rope with floats. */
  slash: ['M1.500 8h13', 'M3.500 6.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z', 'M8 6.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z', 'M12.500 6.200a1.800 1.800 0 1 0 0 3.600 1.800 1.800 0 0 0 0-3.600z'],
}
