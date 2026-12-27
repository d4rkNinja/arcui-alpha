/** Drawn marks for the five invented services the wildlife centre connects: weather, tag tracking, lab results, volunteer texts and donations. */
export type ServiceMarkId = 'tideline' | 'hollowmap' | 'pawprint' | 'larkpost' | 'sedgepay'

export interface ServiceMarkShape {
  /** Path data on a 24 by 24 grid. */
  d: string
  filled?: boolean
}
export interface ServiceMarkArt {
  tone: string
  shapes: ServiceMarkShape[]
}

export const SERVICE_MARKS: Record<ServiceMarkId, ServiceMarkArt> = {
  tideline: {
    tone: 'var(--tone-sky)',
    shapes: [{ d: 'M2 8c3-3 5 3 8 0s5 3 8 0 3 0 4 0' }, { d: 'M2 14c3-3 5 3 8 0s5 3 8 0 3 0 4 0' }, { d: 'M2 20c3-3 5 3 8 0s5 3 8 0 3 0 4 0' }],
  },
  hollowmap: {
    tone: 'var(--tone-teal)',
    shapes: [{ d: 'M12 22s7-6.500 7-12a7 7 0 0 0-14 0c0 5.500 7 12 7 12z' }, { d: 'M12 7.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z', filled: true }],
  },
  pawprint: {
    tone: 'var(--tone-amber)',
    shapes: [
      { d: 'M12 13c3 0 5 3 5 5 0 2-2 2.500-5 2.500S7 20 7 18c0-2 2-5 5-5z', filled: true },
      { d: 'M5 9.500a1.800 2.300 0 1 0 0 .1zM9 5.500a1.800 2.300 0 1 0 0 .1zM15 5.500a1.800 2.300 0 1 0 0 .1zM19 9.500a1.800 2.300 0 1 0 0 .1z', filled: true },
    ],
  },
  larkpost: {
    tone: 'var(--tone-violet)',
    shapes: [{ d: 'M3 6h18v12H3z' }, { d: 'M3 7l9 7 9-7' }],
  },
  sedgepay: {
    tone: 'var(--tone-rose)',
    shapes: [{ d: 'M12 22c-5-3-7-7-6-13 4 0 7 1 9 4 1 2 .5 6-3 9z', filled: true }, { d: 'M12 22c0-5 1-8 4-11' }],
  },
}
