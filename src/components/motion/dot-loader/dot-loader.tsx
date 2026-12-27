'use client'
import { RotateCw } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './dot-loader.module.css'

export type DotVariant = 'wave' | 'spiral' | 'rain' | 'ripple' | 'snake' | 'scan' | 'bars' | 'spin'
/** Older names still work: rows is scan, columns is bars, pulse is ripple and checker is spin. */
export type DotPattern = DotVariant | 'rows' | 'columns' | 'pulse' | 'checker'
export type DotState = 'loading' | 'success' | 'error'

export interface DotLoaderProps {
  /** Pattern the dots play while loading, and the order they fill in once progress arrives. */
  variant?: DotVariant
  /** Older name for variant. */
  pattern?: DotPattern
  /** "success" draws a check in dots, "error" draws a cross and shakes the grid. */
  state?: DotState
  /** Progress from 0 to 1. Leave undefined while the amount of work is unknown. */
  progress?: number
  /** Rendered width and height in px. */
  size?: number
  /** Any CSS color for the dots while loading. */
  accent?: string
  /** Accessible name of the progress bar while loading. */
  label?: string
  /** Announced politely, and the accessible name, when the state becomes success. */
  successLabel?: string
  /** Announced politely, and the accessible name, when the state becomes error. */
  errorLabel?: string
  /** Hides the loader from assistive technology, for loaders inside a control that has its own label. */
  decorative?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

const legacy: Record<string, DotVariant> = { rows: 'scan', columns: 'bars', pulse: 'ripple', checker: 'spin' }
const SIZE = 5
const R = 3.1
const TAU = Math.PI * 2
const fract = (v: number) => v - Math.floor(v)
const key = (x: number, y: number) => `${x},${y}`
const orderOf = (cells: [number, number][]) => new Map<string, number>(cells.map(([x, y], i) => [key(x, y), i]))
const check = orderOf([[0, 3], [1, 4], [2, 3], [3, 2], [4, 1]])
const cross = orderOf([[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [4, 0], [3, 1], [1, 3], [0, 4]])

/** Pattern brightness (0 to 1) and fill order (0 to 1) of one dot. */
function pattern(variant: DotVariant, x: number, y: number, t: number): [number, number] {
  const dx = x - 2
  const dy = y - 2
  const r = Math.hypot(dx, dy)
  const theta = Math.atan2(dy, dx)
  switch (variant) {
    case 'wave':
      return [0.5 + 0.5 * Math.sin(TAU * (t * 0.9 - (x + y) / 8)), (x + y * 0.15) / 4.6]
    case 'spiral': {
      const arms = 0.5 + 0.5 * Math.cos(theta * 2 - t * TAU * 0.8 + r * 0.7)
      return [arms * arms, r === 0 ? 0 : fract((theta + Math.PI / 2) / TAU) * 0.96 + 0.04]
    }
    case 'rain': {
      const head = fract(t * (0.5 + 0.09 * ((x * 3) % 5)) + x * 0.37) * 8 - 1.5
      const behind = head - y
      return [behind >= 0 ? Math.exp(-behind / 1.4) : Math.max(0, 1 - -behind * 1.2) * 0.6, (4 - y) / 4]
    }
    case 'ripple':
      return [Math.pow(0.5 + 0.5 * Math.cos(TAU * (r * 0.28 - t * 0.7)), 3), r / 2.83]
    case 'snake': {
      const ring = Math.max(Math.abs(dx), Math.abs(dy))
      if (ring === 0) return [0.5 + 0.5 * Math.sin(t * 4), 1]
      const dir = ring === 1 ? 1 : -1
      const head = fract(t * (0.5 + ring * 0.1) * dir)
      const here = fract(theta / TAU + 1)
      const d = dir > 0 ? fract(head - here) : fract(here - head)
      return [d < 0.34 ? 1 - d / 0.34 : 0, (2 - ring) / 2 * 0.85 + fract(theta / TAU + 1) * 0.15]
    }
    case 'scan': {
      const at = (time: number) => 2 + 2 * Math.sin(time * 1.8)
      let best = 0
      for (let k = 0; k < 4; k += 1) best = Math.max(best, Math.exp(-((y - at(t - k * 0.12)) ** 2) * 1.6) * (1 - k * 0.22))
      return [best, y / 4]
    }
    case 'bars': {
      const h = 0.45 + 0.45 * Math.sin(t * (2 + x * 0.7) + x * 1.3)
      return [clamp(h * 5 - (4 - y), 0, 1), x / 4]
    }
    case 'spin': {
      const plus = x === 2 || y === 2
      const diag = x === y || x + y === 4
      const mix = 0.5 + 0.5 * Math.sin(t * TAU * 0.5)
      const base = (plus ? 1 - mix : 0) + (diag ? mix : 0)
      return [x === 2 && y === 2 ? 1 : clamp(base, 0, 1), plus ? (Math.abs(dx) + Math.abs(dy)) / 4 : 0.6 + r * 0.1]
    }
  }
}

interface Engine {
  wake: () => void
  stop: () => void
}

/** A 5 by 5 dot grid that plays a pattern while a job runs, fills in as progress arrives, and settles into a check or a cross made of dots. */
export function DotLoader({
  variant,
  pattern: legacyPattern = 'wave',
  state = 'loading',
  progress,
  size = 48,
  accent,
  label = 'Loading',
  successLabel = 'Done',
  errorLabel = 'Failed',
  decorative = false,
  className,
  style,
}: DotLoaderProps) {
  const reduced = useReducedMotion()
  const kind: DotVariant = variant ?? legacy[legacyPattern] ?? (legacyPattern as DotVariant)
  const root = useRef<SVGSVGElement>(null)
  const circles = useRef<(SVGCircleElement | null)[]>([])
  const live = useRef({ kind, state, progress, reduced, size })
  const engine = useRef<Engine | null>(null)
  const [announce, setAnnounce] = useState('')
  const first = useRef(true)
  live.current = { kind, state, progress, reduced, size }

  useLayoutEffect(() => {
    const cells = Array.from({ length: SIZE * SIZE }, (_, i) => ({ x: i % SIZE, y: Math.floor(i / SIZE) }))
    const op = cells.map(() => 0.2)
    const rad = cells.map(() => R * 0.85)
    const g = cells.map(() => 0)
    const gv = cells.map(() => 0)
    let raf = 0
    let last = 0
    let t = 0
    let shown = 0
    let shownV = 0
    let mix = 0
    let since = 0
    let lastState: DotState = live.current.state
    let inView = true
    let running = false

    const frame = (dt: number, instant: boolean) => {
      const L = live.current
      const hasP = L.progress !== undefined
      const goalP = clamp(L.progress ?? 0, 0, 1)
      if (instant) { shown = goalP; shownV = 0; mix = hasP ? 1 : 0 }
      else {
        shownV += ((goalP - shown) * 60 - shownV * 15.5) * dt
        shown += shownV * dt
        mix += ((hasP ? 1 : 0) - mix) * (1 - Math.exp(-dt * 8))
      }
      if (L.state !== lastState) { lastState = L.state; since = t }
      const sinceT = t - since
      const glyph = L.state === 'success' ? check : L.state === 'error' ? cross : null
      let moving = false
      cells.forEach((c, i) => {
        const [p, f] = pattern(L.kind, c.x, c.y, instant ? 1.3 : t)
        const lead = clamp(shown * 1.25 - f, 0, 0.25) / 0.25
        const filled = lead
        const edge = filled > 0 && filled < 1 ? 1 - Math.abs(filled - 0.5) * 2 : 0
        const fillOp = 0.16 + 0.1 * p + filled * 0.62 + edge * 0.22
        const loadOp = 0.16 + 0.84 * p
        const base = loadOp + (fillOp - loadOp) * mix
        const order = glyph?.get(key(c.x, c.y))
        const dist = Math.hypot(c.x - 2, c.y - 2)
        const delay = glyph ? (order !== undefined ? order * 0.045 : dist * 0.04) : dist * 0.02
        const goal = glyph && (instant || sinceT >= delay) ? 1 : 0
        if (instant) { g[i] = goal; gv[i] = 0 }
        else {
          gv[i] += ((goal - g[i]) * 300 - gv[i] * 20) * dt
          g[i] += gv[i] * dt
          if (Math.abs(goal - g[i]) > 0.002 || Math.abs(gv[i]) > 0.002) moving = true
        }
        const gm = clamp(g[i], 0, 1)
        const o = order !== undefined && glyph ? base + (1 - base) * gm : glyph ? base * (1 - gm) : base * (1 - gm)
        const over = order !== undefined && glyph ? Math.max(0, g[i] - 1) * 0.6 : 0
        const r = R * (0.8 + 0.2 * clamp(o, 0, 1)) * (1 + over)
        if (Math.abs(o - op[i]) > 0.002) { op[i] = o; circles.current[i]?.setAttribute('opacity', o.toFixed(3)) }
        if (Math.abs(r - rad[i]) > 0.005) { rad[i] = r; circles.current[i]?.setAttribute('r', r.toFixed(3)) }
      })
      if (root.current) {
        const sx = L.state === 'error' && !instant && sinceT < 0.7 ? Math.exp(-sinceT * 9) * Math.sin(sinceT * 38) * L.size * 0.07 : 0
        root.current.style.transform = sx ? `translateX(${sx.toFixed(2)}px)` : ''
      }
      return moving || (L.state === 'error' && sinceT < 0.7)
    }

    const tick = (now: number) => {
      raf = 0
      const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016)
      last = now
      if (document.hidden || !inView) { raf = requestAnimationFrame(tick); return }
      t += dt
      const moving = frame(dt, false)
      const L = live.current
      const idle = L.state !== 'loading' && !moving && Math.abs(shownV) < 0.001
      if (idle) { running = false; return }
      raf = requestAnimationFrame(tick)
    }

    const wake = () => {
      if (live.current.reduced) {
        if (raf) cancelAnimationFrame(raf)
        raf = 0
        running = false
        frame(0, true)
        return
      }
      if (running) return
      running = true
      last = 0
      raf = requestAnimationFrame(tick)
    }
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; running = false }
    const observer = typeof IntersectionObserver === 'undefined' || !root.current ? null : new IntersectionObserver(([entry]) => { inView = entry.isIntersecting })
    if (root.current) observer?.observe(root.current)
    frame(0, true)
    engine.current = { wake, stop }
    wake()
    return () => { stop(); observer?.disconnect(); engine.current = null }
  }, [])

  useEffect(() => {
    engine.current?.wake()
  }, [kind, state, progress, reduced])

  useEffect(() => {
    if (first.current) { first.current = false; return }
    if (state === 'success') setAnnounce(successLabel)
    else if (state === 'error') setAnnounce(errorLabel)
    else setAnnounce('')
    // Announce only when the state changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state])

  const resolved = state !== 'loading'
  const name = state === 'success' ? successLabel : state === 'error' ? errorLabel : label
  const rootStyle = { width: size, height: size, ...(accent ? { '--dot-accent': accent } : null), ...style } as CSSProperties

  return (
    <span className={cx(s.root, className)} style={rootStyle} data-house aria-hidden={decorative || undefined}>
      <svg
        ref={root}
        className={s.svg}
        viewBox="0 0 50 50"
        data-state={state}
        data-reduced={reduced || undefined}
        role={resolved ? 'img' : 'progressbar'}
        aria-label={name}
        aria-valuemin={resolved ? undefined : 0}
        aria-valuemax={resolved ? undefined : 100}
        aria-valuenow={resolved || progress === undefined ? undefined : Math.round(clamp(progress, 0, 1) * 100)}
      >
        {Array.from({ length: SIZE * SIZE }, (_, i) => (
          <circle key={i} ref={(node) => { circles.current[i] = node }} cx={5 + (i % SIZE) * 10} cy={5 + Math.floor(i / SIZE) * 10} r={R * 0.85} opacity={0.2} fill="currentColor" />
        ))}
      </svg>
      {!decorative && <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>}
    </span>
  )
}

const demoVariants: { variant: DotVariant; name: string }[] = [
  { variant: 'wave', name: 'Warming the milk' },
  { variant: 'ripple', name: 'Setting the curd' },
  { variant: 'snake', name: 'Stirring the vat' },
  { variant: 'bars', name: 'Cutting the curd' },
  { variant: 'spin', name: 'Turning the wheels' },
]

/** A dairy batch ledger: one row per stage with its own loader, a mode switch under a header band, and a replay button in the band. */
export function DotLoaderDemo() {
  const reduced = useReducedMotion()
  const [mode, setMode] = useState('loading')
  const [pct, setPct] = useState(0)
  const [armed, setArmed] = useState(true)
  const later = useTimeout()

  useInterval(() => setPct((p) => Math.min(1, p + (reduced ? 0.25 : 0.018))), mode === 'progress' && pct < 1 ? 60 : null)

  const pick = (next: string) => {
    setMode(next)
    setPct(0)
    setArmed(true)
  }
  const replay = () => {
    setPct(0)
    if (mode === 'success' || mode === 'error') { setArmed(false); later(() => setArmed(true), reduced ? 100 : 900) }
  }
  const state: DotState = armed && mode === 'success' ? 'success' : armed && mode === 'error' ? 'error' : 'loading'
  const progress = mode === 'progress' ? pct : undefined
  const caption = mode === 'progress' ? `Batch 41 is ${Math.round(pct * 100)}% through` : state === 'success' ? 'Batch 41 is ready for the press' : state === 'error' ? 'Batch 41 stopped, check the vat' : 'Batch 41 is in the vat'
  const status = mode === 'progress' ? `${Math.round(pct * 100)}%` : state === 'success' ? 'Done' : state === 'error' ? 'Needs a check' : 'Working'

  return (
    <section className={s.demo} data-house aria-label="Vat 2 batch progress">
      <header className={s.head}>
        <h3 className={s.title}>Vat 2, batch 41</h3>
        <button type="button" className={s.replay} onClick={replay}><RotateCw aria-hidden="true" />Replay</button>
      </header>
      <div className={s.controls}>
        <SegmentedControl label="Batch state" value={mode} onValueChange={pick} options={[{ value: 'loading', label: 'Loading' }, { value: 'progress', label: 'Progress' }, { value: 'success', label: 'Success' }, { value: 'error', label: 'Error' }]} />
      </div>
      <ul className={s.list}>
        {demoVariants.map((d, i) => (
          <li key={d.variant} className={s.row}>
            <DotLoader variant={d.variant} state={state} progress={progress} size={40} label={d.name} successLabel={`${d.name}, done`} errorLabel={`${d.name}, needs a check`} decorative={i > 0} />
            <span className={s.name}>{d.name}</span>
            <span className={s.status}>{status}</span>
          </li>
        ))}
      </ul>
      <p className={s.caption} role="status">{caption}</p>
    </section>
  )
}

export default DotLoader
