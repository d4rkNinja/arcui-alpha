import type { SVGAttributes } from 'react'

/** Drawn shapes for the sample product: a dome table lamp on a sideboard. The lamp takes its colour from the --wood variable set by the viewer. */
export interface SceneShape {
  /** SVG element name. */
  tag: 'rect' | 'path' | 'ellipse' | 'circle' | 'polygon'
  /** Geometry attributes of the element. */
  attrs: SVGAttributes<SVGElement>
  /** Fill colour. `shade` paints the side light that rounds a surface, `glow` the pool of lamp light. */
  fill?: string
  /** Stroke colour. */
  stroke?: string
  /** Stroke width. */
  strokeWidth?: number
  /** Opacity of the whole shape. */
  opacity?: number
}

/** Finish swatches offered for the lamp. */
export const FINISH_SWATCHES = {
  pine: 'oklch(0.48 0.09 180)',
  clay: 'oklch(0.63 0.13 42)',
  graphite: 'oklch(0.34 0.012 250)',
} as const

const body = 'var(--wood)'

const rect = (x: number, y: number, width: number, height: number, fill: string, rx = 0, opacity?: number): SceneShape =>
  ({ tag: 'rect', attrs: { x, y, width, height, rx }, fill, opacity })
const path = (d: string, fill: string, opacity?: number): SceneShape => ({ tag: 'path', attrs: { d }, fill, opacity })
const oval = (cx: number, cy: number, rx: number, ry: number, fill: string, opacity?: number): SceneShape =>
  ({ tag: 'ellipse', attrs: { cx, cy, rx, ry }, fill, opacity })

const dome = 'M92 262C92 172 140 118 200 118s108 54 108 144c0 12-10 18-22 18H114c-12 0-22-6-22-18z'
const stem = 'M184 278h32l8 118h-48z'
const base = 'M136 396h128c8 0 14 6 14 14v8c0 6-4 10-10 10H132c-6 0-10-4-10-10v-8c0-8 6-14 14-14z'

export const LAMP_SCENE: SceneShape[] = [
  rect(0, 0, 400, 500, 'oklch(0.92 0.014 80)'),
  path('M0 0h150L60 420H0z', 'oklch(0.97 0.02 85)', 0.7),
  path('M178 0h62L150 420h-62z', 'oklch(0.97 0.02 85)', 0.5),
  oval(200, 300, 170, 140, 'glow'),
  rect(0, 418, 400, 82, 'oklch(0.66 0.055 62)'),
  rect(0, 418, 400, 8, 'oklch(0.76 0.05 68)'),
  oval(214, 430, 118, 10, 'oklch(0.25 0.03 60)', 0.28),
  path(stem, body),
  path(stem, 'shade'),
  path(base, body),
  path(base, 'shade'),
  oval(200, 279, 92, 9, 'oklch(0.97 0.07 90)'),
  path(dome, body),
  path(dome, 'shade'),
  path('M122 232c6-48 34-82 68-92', 'none'),
  { tag: 'path', attrs: { d: 'M120 236c6-50 32-82 66-94' }, fill: 'none', stroke: 'oklch(1 0 0 / .45)', strokeWidth: 7 },
  { tag: 'path', attrs: { d: 'M236 290v54' }, fill: 'none', stroke: 'oklch(0.55 0.06 80)', strokeWidth: 2 },
  { tag: 'circle', attrs: { cx: 236, cy: 349, r: 6 }, fill: 'oklch(0.74 0.09 82)' },
  rect(306, 392, 66, 12, 'oklch(0.42 0.05 250)', 2),
  rect(312, 404, 66, 14, 'oklch(0.86 0.03 85)', 2),
  oval(62, 418, 26, 5, 'oklch(0.25 0.03 60)', 0.25),
  path('M46 372h32l-5 46H51z', 'oklch(0.8 0.04 75)'),
  { tag: 'path', attrs: { d: 'M62 372c-4-34-18-52-34-60M62 372c2-44 14-70 30-84M62 372c0-30 0-60-6-86' }, fill: 'none', stroke: 'oklch(0.48 0.07 150)', strokeWidth: 3 },
  oval(28, 311, 11, 6, 'oklch(0.55 0.08 150)'),
  oval(93, 287, 11, 6, 'oklch(0.55 0.08 150)'),
  oval(55, 283, 9, 7, 'oklch(0.55 0.08 150)'),
]

/** Colour of the light the lamp throws. */
export const LAMP_GLOW = 'oklch(0.95 0.11 85)'
