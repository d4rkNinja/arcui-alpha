import type { SVGAttributes } from 'react'

/** Drawn shapes for the workshop scene. The chair takes its wood colour from the --wood variable set by the viewer. */
export interface SceneShape {
  /** SVG element name. */
  tag: 'rect' | 'path' | 'ellipse' | 'circle' | 'polygon'
  /** Geometry attributes of the element. */
  attrs: SVGAttributes<SVGElement>
  /** Fill colour. */
  fill?: string
  /** Stroke colour. */
  stroke?: string
  /** Stroke width. */
  strokeWidth?: number
  /** Opacity of the whole shape. */
  opacity?: number
}

/** Finish swatches offered for the chair. */
export const FINISH_SWATCHES = {
  natural: 'oklch(0.74 0.09 78)',
  walnut: 'oklch(0.4 0.07 55)',
  ink: 'oklch(0.27 0.012 60)',
} as const

const wood = 'var(--wood)'
const woodHi = 'color-mix(in oklab, var(--wood) 78%, white)'
const woodLo = 'color-mix(in oklab, var(--wood) 78%, black)'
const steel = 'oklch(0.62 0.01 250)'
const steelLo = 'oklch(0.45 0.015 250)'
const redPaint = 'oklch(0.55 0.17 28)'

const rect = (x: number, y: number, width: number, height: number, fill: string, rx = 0, opacity?: number): SceneShape =>
  ({ tag: 'rect', attrs: { x, y, width, height, rx }, fill, opacity })
const path = (d: string, fill: string, extra: Partial<SceneShape> = {}): SceneShape => ({ tag: 'path', attrs: { d }, fill, ...extra })
const line = (d: string, stroke: string, strokeWidth: number, opacity?: number): SceneShape =>
  ({ tag: 'path', attrs: { d }, fill: 'none', stroke, strokeWidth, opacity })

/** The restoration bench: pegboard, window, a ladder back chair mid repair, a bar clamp and curled shavings. */
export const WORKSHOP_SCENE: SceneShape[] = [
  rect(0, 0, 400, 500, 'oklch(0.89 0.018 85)'),
  rect(0, 418, 400, 82, 'oklch(0.72 0.03 70)'),
  rect(18, 36, 176, 150, 'oklch(0.8 0.03 80)'),
  line('M30 58h152M30 96h152M30 134h152M30 172h152', 'oklch(0.7 0.03 80)', 2, 0.7),
  rect(48, 62, 8, 78, 'oklch(0.5 0.07 60)', 3),
  rect(34, 54, 36, 14, steelLo, 3),
  path('M100 70l54 6v38l-54 -6z', steel),
  rect(96, 104, 10, 34, 'oklch(0.5 0.07 60)', 3),
  line('M168 60v96M168 64h14M168 150h14', redPaint, 5),
  rect(276, 34, 96, 132, 'oklch(0.95 0.045 95)', 4),
  line('M324 34v132M276 100h96', 'oklch(0.82 0.03 85)', 3),
  path('M276 166l60 -72h36v72z', 'oklch(0.98 0.05 95)', { opacity: 0.45 }),
  { tag: 'ellipse', attrs: { cx: 200, cy: 468, rx: 112, ry: 11 }, fill: 'oklch(0.3 0.02 60)', opacity: 0.2 },
  rect(130, 150, 14, 316, wood, 3),
  rect(256, 150, 14, 316, wood, 3),
  path('M130 150h14v10h-14zM256 150h14v10h-14z', woodHi),
  rect(144, 176, 112, 15, woodHi, 3),
  rect(144, 214, 112, 15, woodHi, 3),
  rect(144, 252, 112, 15, woodHi, 3),
  rect(110, 316, 180, 28, woodLo, 5),
  rect(112, 344, 14, 122, wood, 3),
  rect(274, 344, 14, 122, wood, 3),
  rect(126, 396, 148, 8, woodLo, 2),
  rect(126, 428, 148, 6, woodLo, 2, 0.8),
  line('M286 306v50M286 306h26M286 356h26', redPaint, 7),
  rect(300, 300, 26, 12, steelLo, 3),
  rect(300, 350, 26, 12, steelLo, 3),
  line('M332 444c10 -10 22 -8 20 2s-14 8 -8 -4', 'oklch(0.84 0.05 85)', 3),
  line('M52 452c8 -10 20 -8 18 2s-12 8 -6 -4', 'oklch(0.84 0.05 85)', 3),
  line('M356 470c8 -8 16 -6 14 2', 'oklch(0.84 0.05 85)', 3),
]
