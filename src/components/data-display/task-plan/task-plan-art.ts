/** Drawings for the sailing school plan, on a 16 by 16 grid. They take the colour of their parent. */
export type PlanShape = { d: string; kind: 'fill' | 'line' }

/** A small anchor, used as the planner's mark. */
export const anchorShapes: PlanShape[] = [
  { d: 'M8 4.500v9.500', kind: 'line' },
  { d: 'M5.500 6.500h5', kind: 'line' },
  { d: 'M2.500 9.500c.5 2.800 2.600 4.500 5.500 4.500s5-1.700 5.500-4.500', kind: 'line' },
  { d: 'M8 1.500a1.500 1.500 0 1 0 0 3 1.500 1.500 0 0 0 0-3z', kind: 'fill' },
]
