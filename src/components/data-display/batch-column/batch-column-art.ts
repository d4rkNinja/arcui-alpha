/** Line drawings for the night train service sheet. Paths sit on a 24 by 24 grid and are stroked with the current colour. */

/** Four rolling stock outlines, picked by a hash of the service name. */
export const stockArt: ReadonlyArray<{ tone: string; paths: string[] }> = [
  /** Sleeper coach with berth windows. */
  { tone: 'var(--tone-violet)', paths: ['M2 7h20v9H2z', 'M5 10h3', 'M10.5 10h3', 'M16 10h3', 'M5 19h3', 'M16 19h3', 'M2 13h20'] },
  /** Mail wagon with a sliding door. */
  { tone: 'var(--tone-amber)', paths: ['M2 7h20v9H2z', 'M9 7v9', 'M15 7v9', 'M11 11.5h2', 'M5 19h3', 'M16 19h3'] },
  /** Local coach with a pantograph. */
  { tone: 'var(--tone-teal)', paths: ['M2 9h20v8H2z', 'M9 9l3-4 3 4', 'M5 12h3', 'M16 12h3', 'M5 20h3', 'M16 20h3'] },
  /** Express engine with a round lamp. */
  { tone: 'var(--tone-rose)', paths: ['M3 8h13l5 4v5H3z', 'M7 12a1.5 1.5 0 1 0 0.01 0', 'M16 8V5h3', 'M6 20h3', 'M15 20h3'] },
]

/** A hand lamp used beside the model name. */
export const lampArt = { tone: 'var(--tone-amber)', paths: ['M9 3h6', 'M10 3v2', 'M14 3v2', 'M8 9a4 4 0 0 1 8 0v8H8z', 'M7 17h10', 'M10 21h4'] } as const

/** A short stretch of track with sleepers, drawn above the side column. */
export const trackArt = { viewBox: '0 0 96 16', paths: ['M0 5h96', 'M0 11h96', 'M6 2v12', 'M18 2v12', 'M30 2v12', 'M42 2v12', 'M54 2v12', 'M66 2v12', 'M78 2v12', 'M90 2v12'] } as const
