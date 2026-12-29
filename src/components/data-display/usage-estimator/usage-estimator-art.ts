/** Line marks for the invented model makers in the sample, on a 24 by 24 grid. Stroke only, drawn in the current text color. */
export type ModelMarkId = 'northwind' | 'corvus' | 'pico' | 'summit'

export const MODEL_MARKS: Record<ModelMarkId, string> = {
  northwind: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5',
  corvus: 'M12 2.5l8 4.7v9.6l-8 4.7-8-4.7V7.2z',
  pico: 'M13 2L5 13h6l-1 9 9-12h-6z',
  summit: 'M3 20l9-16 9 16z',
}
