'use client'
import { motion } from 'motion/react'
import { useRef, useState, type PointerEvent } from 'react'
import { draw } from '../../../design-system/motion/presets'
import { kit, Row, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'

type Pt = [number, number]
export function snapShape(points: Pt[]): string {
  if (points.length < 2) return ''
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const [a, b] = [points[0], points[points.length - 1]]
  const length = points.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - points[i][0], p[1] - points[i][1]), 0)
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) > length * 0.92) return `M${a} L${b}`
  if (Math.hypot(b[0] - a[0], b[1] - a[1]) < length * 0.2) {
    const [cx, cy, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2]
    const spread = points.map((p) => Math.hypot((p[0] - cx) / (rx || 1), (p[1] - cy) / (ry || 1)))
    return spread.reduce((s, v) => s + Math.abs(v - 1), 0) / spread.length < 0.13 ? `M${cx - rx},${cy} a${rx},${ry} 0 1,0 ${rx * 2},0 a${rx},${ry} 0 1,0 ${-rx * 2},0` : `M${x0},${y0}H${x1}V${y1}H${x0}Z`
  }
  return points.map((p, i) => `${i ? 'L' : 'M'}${p}`).join('')
}

/** Draw freely or let rough lines, boxes and ellipses snap clean. */
export function SketchBoard() {
  const [strokes, setStrokes] = useState<{ id: number; d: string }[]>([])
  const [live, setLive] = useState<Pt[]>([])
  const [mode, setMode] = useState('snap')
  const id = useRef(0)
  const at = (e: PointerEvent<SVGSVGElement>): Pt => { const r = e.currentTarget.getBoundingClientRect(); return [Math.round(e.clientX - r.left), Math.round(e.clientY - r.top)] }
  const end = () => {
    if (live.length > 1) setStrokes((s) => [...s, { id: id.current++, d: mode === 'snap' ? snapShape(live) : live.map((p, i) => `${i ? 'L' : 'M'}${p}`).join('') }])
    setLive([])
  }
  const addSample = () => setStrokes((s) => [...s, { id: id.current++, d: `M${30 + s.length * 18},40h80v60h-80Z` }])
  return (
    <Stack>
      <Row wrap><SegmentedControl label="Pen mode" value={mode} onValueChange={setMode} options={[{ value: 'snap', label: 'Snap shapes' }, { value: 'free', label: 'Freehand' }]} /><Button size="sm" variant="secondary" onClick={addSample}>Add box</Button><Button size="sm" variant="ghost" onClick={() => setStrokes(strokes.slice(0, -1))} disabled={!strokes.length}>Undo</Button><Button size="sm" variant="ghost" onClick={() => setStrokes([])}>Clear</Button></Row>
      <svg className={kit.stage} width="100%" height="220" role="img" aria-label={`Sketch board with ${strokes.length} strokes`} onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); setLive([at(e)]) }} onPointerMove={(e) => live.length && setLive([...live, at(e)])} onPointerUp={end} style={{ cursor: 'crosshair' }}>
        {strokes.map((s) => <motion.path key={s.id} d={s.d} fill="none" stroke="var(--foreground)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...draw} />)}
        <polyline points={live.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </Stack>
  )
}
