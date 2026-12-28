'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { Check, PencilLine, Shapes, Trash2, Undo2, WandSparkles } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx, seeded } from '../../../utilities/cx'
import s from './sketch-board.module.css'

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

export interface WhiteboardColor {
  id: string
  label: string
  /** Any CSS color or token. */
  value: string
}

export interface WhiteboardItem {
  id: number
  shape: string
  color: string
  /** Stroke width in board units (the board is 1000 units wide). */
  width: number
  /** Centerline points in board units. */
  points: Pt[]
}

export interface SketchBoardProps {
  /** Heading and accessible name of the board. */
  label?: string
  /** Ink colors in the tool rail. The first is selected first. */
  colors?: WhiteboardColor[]
  /** Tool selected first. */
  defaultTool?: 'pen' | 'laser'
  /** Whether rough shapes snap clean. */
  defaultSnap?: boolean
  /** Pen size in CSS pixels at full pressure. */
  size?: number
  /** How long the laser trail takes to fade, in milliseconds. */
  laserFade?: number
  /** Line shown on the empty board. Pass an empty string to hide it. */
  hint?: string
  /** Start with the sample sketch (a dial, a case and a pendulum). */
  sample?: boolean
  /** Called after a stroke lands, snaps, is kept as drawn, undone or cleared. */
  onChange?: (items: WhiteboardItem[]) => void
  /** Class on the root element. */
  className?: string
}

interface Item {
  id: number
  shape: string
  label: string
  color: string
  width: number
  drawn: Pt[]
  widths: number[]
  clean: Pt[] | null
  closed: boolean
  snapped: boolean
  fresh: boolean
}

const W = 1000
const H = 620
const N = 72
const defaultColors: WhiteboardColor[] = [
  { id: 'ink', label: 'Ink', value: 'var(--foreground)' },
  { id: 'accent', label: 'Signal', value: 'var(--link-accent)' },
  { id: 'rust', label: 'Rust', value: 'var(--danger)' },
]

/** Ruled lines every hundred board units, drawn as one path. */
const ruling = `${Array.from({ length: 9 }, (_, i) => `M${(i + 1) * 100} 0V${H}`).join('')}${Array.from({ length: 5 }, (_, i) => `M0 ${(i + 1) * 100}H${W}`).join('')}`

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
const pathLength = (pts: Pt[]) => pts.slice(1).reduce((n, p, i) => n + dist(p, pts[i]), 0)
const area = (pts: Pt[]) => pts.reduce((n, p, i) => { const q = pts[(i + 1) % pts.length]; return n + (p[0] * q[1] - q[0] * p[1]) / 2 }, 0)

/** Evenly spaced points along an open polyline. */
function resample(pts: Pt[], count = N): Pt[] {
  const total = pathLength(pts)
  if (pts.length < 2 || total === 0) return Array.from({ length: count }, () => pts[0] ?? [0, 0])
  const out: Pt[] = []
  let seg = 0
  let acc = 0
  for (let k = 0; k < count; k += 1) {
    const target = (total * k) / (count - 1)
    while (seg < pts.length - 2 && acc + dist(pts[seg], pts[seg + 1]) < target) { acc += dist(pts[seg], pts[seg + 1]); seg += 1 }
    const len = dist(pts[seg], pts[seg + 1]) || 1
    const f = clamp((target - acc) / len, 0, 1)
    out.push([pts[seg][0] + (pts[seg + 1][0] - pts[seg][0]) * f, pts[seg][1] + (pts[seg + 1][1] - pts[seg][1]) * f])
  }
  return out
}

/** Even points around a closed polygon, starting at the sample nearest `start`, travelling the way `sign` says. */
function perimeter(vertices: Pt[], start: Pt, sign: number): Pt[] {
  let v = vertices
  if (Math.sign(area(v)) !== sign) v = [...v].reverse()
  const loop = resample([...v, v[0]], N + 1).slice(0, N)
  let best = 0
  loop.forEach((p, i) => { if (dist(p, start) < dist(loop[best], start)) best = i })
  return [...loop.slice(best), ...loop.slice(0, best)]
}

interface Recognised { shape: string; label: string; clean: Pt[]; closed: boolean }

function recognise(points: Pt[]): Recognised | null {
  if (points.length < 6) return null
  const total = pathLength(points)
  if (total < 40) return null
  const a = points[0]
  const b = points[points.length - 1]
  const gap = dist(a, b)
  if (gap > total * 0.92) {
    let [x1, y1, x2, y2] = [a[0], a[1], b[0], b[1]]
    if (Math.abs(y2 - y1) < Math.abs(x2 - x1) * 0.1) { y1 = y2 = (y1 + y2) / 2 }
    else if (Math.abs(x2 - x1) < Math.abs(y2 - y1) * 0.1) { x1 = x2 = (x1 + x2) / 2 }
    return { shape: 'line', label: 'Line', clean: resample([[x1, y1], [x2, y2]]), closed: false }
  }
  if (gap > total * 0.25) return null
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const [w, h] = [x1 - x0, y1 - y0]
  if (w < 30 || h < 30) return null
  const [cx, cy, rx, ry] = [(x0 + x1) / 2, (y0 + y1) / 2, w / 2, h / 2]
  const sign = Math.sign(area(points)) || 1
  const spread = points.map((p) => Math.hypot((p[0] - cx) / rx, (p[1] - cy) / ry))
  if (spread.reduce((n, v) => n + Math.abs(v - 1), 0) / spread.length < 0.13) {
    const round = Math.abs(w / h - 1) < 0.12
    const r = (rx + ry) / 2
    const [ex, ey] = round ? [r, r] : [rx, ry]
    const theta = Math.atan2((a[1] - cy) / ey, (a[0] - cx) / ex)
    const clean: Pt[] = Array.from({ length: N }, (_, k) => {
      const t = theta + (sign * Math.PI * 2 * k) / N
      return [cx + ex * Math.cos(t), cy + ey * Math.sin(t)]
    })
    return { shape: round ? 'circle' : 'ellipse', label: round ? 'Circle' : 'Ellipse', clean, closed: true }
  }
  const ratio = Math.abs(area(points)) / (w * h)
  if (ratio < 0.62) return { shape: 'triangle', label: 'Triangle', clean: perimeter([[cx, y0], [x1, y1], [x0, y1]], a, sign), closed: true }
  return { shape: 'box', label: 'Box', clean: perimeter([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], a, sign), closed: true }
}

const poly = (pts: Pt[], closed: boolean) => `${pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('')}${closed ? 'Z' : ''}`

/** A filled outline of the stroke whose width follows `widths`. */
function ribbon(pts: Pt[], widths: number[]): string {
  if (pts.length === 0) return ''
  if (pts.length === 1) { const [x, y] = pts[0]; const r = (widths[0] ?? 2) / 2; return `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z` }
  const left: Pt[] = []
  const right: Pt[] = []
  pts.forEach((p, i) => {
    const prev = pts[Math.max(0, i - 1)]
    const next = pts[Math.min(pts.length - 1, i + 1)]
    const len = Math.hypot(next[0] - prev[0], next[1] - prev[1]) || 1
    const nx = -(next[1] - prev[1]) / len
    const ny = (next[0] - prev[0]) / len
    const edge = Math.min(1, i / 4, (pts.length - 1 - i) / 4)
    const half = ((widths[i] ?? widths[widths.length - 1] ?? 2) * (0.25 + 0.75 * edge)) / 2
    left.push([p[0] + nx * half, p[1] + ny * half])
    right.push([p[0] - nx * half, p[1] - ny * half])
  })
  return `${poly([...left, ...right.reverse()], true)}`
}

function wobble(pts: Pt[], amount: number, seed: number): Pt[] {
  const rnd = seeded(seed)
  return pts.map(([x, y]) => [x + (rnd() - 0.5) * amount, y + (rnd() - 0.5) * amount])
}

function build(id: number, drawn: Pt[], widths: number[], color: string, width: number, snap: boolean, fresh: boolean): Item {
  const hit = snap ? recognise(drawn) : null
  return { id, shape: hit?.shape ?? 'stroke', label: hit?.label ?? 'Stroke', color, width, drawn, widths, clean: hit?.clean ?? null, closed: hit?.closed ?? false, snapped: Boolean(hit), fresh }
}

/** A clock dial on the right, a case on the left and a pendulum hanging from the dial. */
function sampleItems(): Item[] {
  const dial: Pt[] = Array.from({ length: 64 }, (_, k) => { const t = -0.9 + (Math.PI * 2.04 * k) / 63; return [702 + 118 * Math.cos(t), 236 + 114 * Math.sin(t)] as Pt })
  const box: Pt[] = [...Array.from({ length: 20 }, (_, k): Pt => [150 + (250 * k) / 19, 110]), ...Array.from({ length: 14 }, (_, k): Pt => [400, 110 + (400 * (k + 1)) / 14]), ...Array.from({ length: 20 }, (_, k): Pt => [400 - (250 * (k + 1)) / 20, 510]), ...Array.from({ length: 14 }, (_, k): Pt => [150, 510 - (400 * (k + 1)) / 14])]
  const pendulum: Pt[] = Array.from({ length: 24 }, (_, k): Pt => [702 + Math.sin(k / 3) * 2, 380 + (160 * k) / 23])
  const flat = (n: number) => Array.from({ length: n }, () => 4.6)
  return [
    build(1, wobble(dial, 6, 3), flat(64), 'ink', 4.6, true, false),
    build(2, pendulum, flat(24), 'accent', 4.6, true, false),
    build(3, wobble(box, 5, 9), flat(68), 'ink', 4.6, true, false),
  ]
}

function SnapInk({ item, color, reduced }: { item: Item; color: string; reduced: boolean }) {
  const from = useRef(resample(item.drawn)).current
  const to = item.clean as Pt[]
  const t = useMotionValue(item.fresh ? 0 : item.snapped ? 1 : 0)
  useEffect(() => {
    const target = item.snapped ? 1 : 0
    if (reduced) { t.set(target); return }
    const controls = animate(t, target, transitions.gesture)
    return () => controls.stop()
  }, [item.snapped, reduced, t])
  const d = useTransform(t, (v) => poly(from.map((p, i) => [p[0] + (to[i][0] - p[0]) * v, p[1] + (to[i][1] - p[1]) * v] as Pt), item.closed))
  return <motion.path d={d} fill="none" stroke={color} strokeWidth={item.width} strokeLinecap="round" strokeLinejoin="round" />
}

interface Trail { x: number; y: number; t: number }

/** A whiteboard with a tool rail on the left. Rough shapes snap clean on a small spring and a laser leaves a fading trail. */
export function SketchBoard({
  label = 'Clock hall floor sketch',
  colors = defaultColors,
  defaultTool = 'pen',
  defaultSnap = true,
  size = 4,
  laserFade = 700,
  hint = 'Sketch a dial, a case or a pendulum swing. Rough shapes snap clean.',
  sample = true,
  onChange,
  className,
}: SketchBoardProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const board = useRef<HTMLDivElement>(null)
  const counter = useRef(sample ? 3 : 0)
  const stroke = useRef<{ pts: Pt[]; widths: number[]; times: number[] } | null>(null)
  const keyDown = useRef(false)
  const [items, setItems] = useState<Item[]>(() => (sample ? sampleItems() : []))
  const [tool, setTool] = useState<'pen' | 'laser'>(defaultTool)
  const [colorId, setColorId] = useState(colors[0]?.id ?? 'ink')
  const [snap, setSnap] = useState(defaultSnap)
  const [live, setLive] = useState<{ pts: Pt[]; widths: number[] } | null>(null)
  const [cursor, setCursor] = useState<Pt>([597, 390])
  const [toast, setToast] = useState<{ id: number; label: string } | null>(null)
  const [trail, setTrail] = useState<Trail[]>([])
  const [now, setNow] = useState(0)
  const [announce, setAnnounce] = useState('')
  const hasTrail = trail.length > 0

  const colorOf = (id: string) => (colors.find((c) => c.id === id) ?? colors[0] ?? defaultColors[0]).value
  const emit = (next: Item[]) => onChange?.(next.map((i) => ({ id: i.id, shape: i.shape, color: i.color, width: i.width, points: i.snapped && i.clean ? i.clean : i.drawn })))
  const commit = (next: Item[]) => { setItems(next); emit(next) }

  useEffect(() => {
    if (!hasTrail || reduced) return
    let raf = 0
    const tick = () => {
      const n = performance.now()
      setNow(n)
      setTrail((tr) => { const kept = tr.filter((p) => n - p.t < laserFade); return kept.length === tr.length ? tr : kept })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [hasTrail, reduced, laserFade])

  const scale = () => W / (board.current?.getBoundingClientRect().width || W)
  const toBoard = (e: PointerEvent): Pt => {
    const r = board.current?.getBoundingClientRect()
    if (!r || !r.width) return [0, 0]
    return [clamp(((e.clientX - r.left) / r.width) * W, 0, W), clamp(((e.clientY - r.top) / r.height) * H, 0, H)]
  }

  const pointTo = (p: Pt, time: number, pressure?: number) => {
    setCursor(p)
    if (tool === 'laser') {
      setTrail((tr) => [...tr.slice(-80), { x: p[0], y: p[1], t: time }])
      if (!reduced) setNow(time)
      return
    }
    const cur = stroke.current
    if (!cur) return
    const last = cur.pts[cur.pts.length - 1]
    const lastT = cur.times[cur.times.length - 1]
    const eased: Pt = last ? [last[0] + (p[0] - last[0]) * 0.72, last[1] + (p[1] - last[1]) * 0.72] : p
    const speed = last ? dist(last, p) / Math.max(1, time - lastT) : 0
    const f = pressure && pressure > 0 && pressure !== 0.5 ? clamp(0.55 + pressure * 0.7, 0.55, 1.2) : clamp(1.1 - speed * 0.35, 0.6, 1.1)
    cur.pts.push(eased)
    cur.times.push(time)
    cur.widths.push(size * 0.75 * scale() * f)
    setLive({ pts: [...cur.pts], widths: [...cur.widths] })
  }

  const begin = (p: Pt, time: number) => {
    if (tool === 'laser') { pointTo(p, time); return }
    setToast(null)
    stroke.current = { pts: [p], widths: [size * 0.75 * scale()], times: [time] }
    setCursor(p)
    setLive({ pts: [p], widths: [size * 0.75 * scale()] })
  }

  const finish = () => {
    const cur = stroke.current
    stroke.current = null
    setLive(null)
    if (!cur || cur.pts.length < 2) return
    counter.current += 1
    const item = build(counter.current, cur.pts, cur.widths, colorId, Math.max(...cur.widths), snap, true)
    commit([...items, item])
    if (item.snapped) {
      setToast({ id: item.id, label: item.label })
      setAnnounce(`${item.label} snapped clean. Keep my line is available.`)
    } else setAnnounce('Stroke added')
  }

  const cancel = () => {
    stroke.current = null
    keyDown.current = false
    setLive(null)
    setAnnounce('Stroke cancelled')
  }

  const undo = () => {
    if (!items.length) return
    commit(items.slice(0, -1))
    setToast(null)
    setAnnounce('Undid the last stroke')
  }

  const clearAll = () => {
    if (!items.length) return
    commit([])
    setToast(null)
    setAnnounce('Board cleared')
  }

  const keep = () => {
    if (!toast) return
    commit(items.map((i) => (i.id === toast.id ? { ...i, snapped: false, fresh: false } : i)))
    setToast(null)
    setAnnounce('Kept as drawn')
  }

  const pickTool = (next: 'pen' | 'laser') => {
    setTool(next)
    stroke.current = null
    setLive(null)
    setAnnounce(next === 'pen' ? 'Pen selected' : 'Fading pointer selected')
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId)
    begin(toBoard(e), e.timeStamp)
  }
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = toBoard(e)
    if (stroke.current || tool === 'laser') pointTo(p, e.timeStamp, e.pointerType === 'pen' ? e.pressure : undefined)
    else setCursor(p)
  }
  const onPointerUp = () => { if (stroke.current) finish() }

  const onBoardKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = (e.shiftKey ? 3 : 14)
    const arrows: Record<string, Pt> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (arrows[e.key]) {
      e.preventDefault()
      const p: Pt = [clamp(cursor[0] + arrows[e.key][0], 0, W), clamp(cursor[1] + arrows[e.key][1], 0, H)]
      pointTo(p, e.timeStamp)
    } else if (key === ' ' || key === 'Enter') {
      e.preventDefault()
      if (tool === 'laser') return
      if (keyDown.current) { keyDown.current = false; finish(); setAnnounce('Pen up') } else { keyDown.current = true; begin(cursor, e.timeStamp); setAnnounce('Pen down') }
    } else if (key === 'Escape') cancel()
    else if (key === 'p') pickTool('pen')
    else if (key === 'l') pickTool('laser')
    else if (key === 's') { setSnap((v) => !v); setAnnounce(snap ? 'Snapping off' : 'Snapping on') }
    else if (key === 'z' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); undo() }
  }

  const onRailKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
    const next = forward ? at + 1 : back ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : null
    if (next === null || at < 0) return
    e.preventDefault()
    buttons[(next + buttons.length) % buttons.length]?.focus()
  }

  const summary = items.length ? items.map((i) => `${i.label} in ${colors.find((c) => c.id === i.color)?.label ?? i.color}`).join(', ') : 'The board is empty.'
  const inkColor = colorOf(colorId)
  const laserColor = 'var(--link-accent)'
  const hintShown = hint && items.length === 0 && !live
  const fade = reduced ? 0 : laserFade
  const status = toast ? `${toast.label} snapped clean` : snap ? 'Snapping is on. Rough shapes tidy themselves.' : 'Snapping is off. Strokes stay as drawn.'

  return (
    <section data-house className={cx(s.root, className)} aria-label={label}>
      <header className={s.head}>
        <h3 className={s.title}>{label}</h3>
        <span className={s.count}>{items.length} {items.length === 1 ? 'mark' : 'marks'}</span>
        <button type="button" className={s.action} disabled={!items.length} onClick={undo}><Undo2 aria-hidden="true" />Undo</button>
        <button type="button" className={s.action} disabled={!items.length} onClick={clearAll}><Trash2 aria-hidden="true" />Wipe the board</button>
      </header>

      <div className={s.work}>
        <div className={s.rail} role="toolbar" aria-orientation="vertical" aria-label="Pen and ink tools" onKeyDown={onRailKey}>
          <button type="button" className={s.tool} aria-pressed={tool === 'pen'} aria-label="Pen" onClick={() => pickTool('pen')}><PencilLine aria-hidden="true" /></button>
          <button type="button" className={s.tool} aria-pressed={tool === 'laser'} aria-label="Fading pointer" onClick={() => pickTool('laser')}><WandSparkles aria-hidden="true" /></button>
          <span className={s.sep} aria-hidden="true" />
          {colors.map((c) => (
            <button key={c.id} type="button" className={s.swatch} aria-pressed={colorId === c.id} aria-label={`${c.label} ink`} style={{ '--ink': c.value } as CSSProperties} onClick={() => { setColorId(c.id); setAnnounce(`${c.label} ink`) }}>
              <span className={s.dot} />
            </button>
          ))}
          <span className={s.sep} aria-hidden="true" />
          <button type="button" className={s.tool} aria-pressed={snap} aria-label="Tidy shapes" onClick={() => { setSnap(!snap); setAnnounce(snap ? 'Snapping off' : 'Snapping on') }}><Shapes aria-hidden="true" /></button>
        </div>

        <div
          ref={board}
          className={s.board}
          data-tool={tool}
          role="application"
          aria-roledescription="whiteboard"
          aria-label={`${label} drawing surface`}
          aria-describedby={`${uid}-help ${uid}-summary`}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={cancel}
          onKeyDown={onBoardKey}
        >
          <svg className={s.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
            <path className={s.ruling} d={ruling} fill="none" vectorEffect="non-scaling-stroke" />
            {items.map((item) =>
              item.clean ? (
                <SnapInk key={item.id} item={item} color={colorOf(item.color)} reduced={reduced} />
              ) : (
                <motion.path key={item.id} d={ribbon(item.drawn, item.widths)} fill={colorOf(item.color)} initial={false} />
              ),
            )}
            {live && <path d={ribbon(live.pts, live.widths)} fill={inkColor} />}
            {tool === 'laser' && trail.slice(1).map((p, i) => {
              const prev = trail[i]
              const age = fade ? clamp(1 - (now - p.t) / fade, 0, 1) : 0
              return <line key={`${p.t}-${i}`} x1={prev.x} y1={prev.y} x2={p.x} y2={p.y} stroke={laserColor} strokeWidth={4 + 8 * age} strokeLinecap="round" opacity={age} />
            })}
            <g className={s.cursor} style={{ transform: `translate(${cursor[0]}px, ${cursor[1]}px)` }}>
              <circle r="14" fill="none" stroke={laserColor} strokeWidth="1.5" opacity="0.55" />
              <circle r="3.5" fill={laserColor} />
            </g>
          </svg>

          {hintShown && <p className={s.hint}>{hint}</p>}
        </div>
      </div>

      <div className={s.foot}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={toast ? `snap-${toast.id}` : snap ? 'on' : 'off'}
            className={s.status}
            initial={reduced ? false : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}
            transition={reduced ? transitions.instant : transitions.press}
          >
            {toast && <Check className={s.statusCheck} aria-hidden="true" />}
            <span className={s.statusText}>{status}</span>
            {toast && <button type="button" className={s.keep} onClick={keep}>Keep my line</button>}
          </motion.div>
        </AnimatePresence>
      </div>

      <span id={`${uid}-help`} className={s.srOnly}>Arrow keys move the cursor, Shift for fine steps. Space or Enter puts the pen down and lifts it. Escape cancels a stroke. P picks the pen, L the laser, S toggles snapping, Control Z undoes.</span>
      <span id={`${uid}-summary`} className={s.srOnly}>{summary}</span>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}

/** A museum workshop planning moment. The sketch is still until someone draws, points or uses the tools. */
export function SketchBoardDemo() {
  return (
    <div data-house className={s.demo}>
      <div className={s.demoContext}>
        <p className={s.demoPlace}>Museum workshop</p>
        <p className={s.demoMetaText}>Clock hall conservation · sample sketch</p>
      </div>
      <SketchBoard />
      <p className={s.demoNote}>Sample sketch. Marks stay in this preview.</p>
    </div>
  )
}

export default SketchBoard
