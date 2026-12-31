'use client'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { useActive } from '../../../hooks/use-active'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Button } from '../../actions/button/button'
import { motionTokens } from '../../../design-system/motion/motion-tokens'
import styles from './shape-loader.module.css'

export type LoaderState = 'loading' | 'done' | 'error'
export type ShapeLoaderVariant = 'dots' | 'bars' | 'ring' | 'square'

export type ShapeLoaderProps = {
  /** Which shape the four strokes draw while waiting. Changing it mid wait bends the strokes into the new shape. */
  variant?: ShapeLoaderVariant
  /** done folds the strokes into a tick, error into a cross, loading gathers them back into the wait shape. */
  state?: LoaderState
  /** Rendered size in px. The drawing sits on a 24 unit grid. */
  size?: number
  /** Stroke thickness in grid units for the ring, square, tick and cross. */
  strokeWidth?: number
  /** Paints the tick in the success colour and the cross in the danger colour. Off keeps the surrounding text colour. */
  tone?: boolean
  /** Spoken while the wait goes on. */
  label?: string
  /** Spoken when the wait ends well. */
  successLabel?: string
  /** Spoken when the wait ends badly. */
  errorLabel?: string
  /** Leaves out the status role and text, for loaders inside a control that already announces its own state. */
  decorative?: boolean
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

/* Each stroke: centre x, centre y, length, direction (deg), bend, width. All in a 24 unit grid. */
type Stroke = [number, number, number, number, number, number]
const TAU = Math.PI * 2
const RAD = Math.PI / 180
const MIN = 0.001
const STIFF = motionTokens.spring.jelly.stiffness
const DAMP_RATIO = motionTokens.spring.jelly.damping / (2 * Math.sqrt(STIFF))
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

function loadingShape(variant: ShapeLoaderVariant, t: number, sw: number): Stroke[] {
  return [0, 1, 2, 3].map((i): Stroke => {
    /* Buoys: three floats ride a swell that travels from right to left. */
    if (variant === 'dots') return i < 3 ? [6 + 6 * i, 12 + 4.5 * Math.sin(TAU * (t / 1.3 + i / 6)), MIN, 0, 0, 4.2] : [12, 12, MIN, 0, 0, 0]
    /* Tide bars: the water level climbs bar by bar from the left. */
    if (variant === 'bars') return [4.5 + 5 * i, 12, 4 + 10 * (0.5 + 0.5 * Math.sin(TAU * (t / 1.3 - i / 8))), 90, 0, 2.6]
    if (variant === 'ring') {
      const a = 45 + 90 * i - (t / 1.3) * 360
      const half = 36 * (1 + 0.3 * Math.sin(TAU * (t / 1.9) + i * 1.3))
      const R = 7.5
      const mid = R * Math.cos(half * RAD)
      return [12 + mid * Math.cos(a * RAD), 12 + mid * Math.sin(a * RAD), 2 * R * Math.sin(half * RAD), a + 90, 2 * R * (1 - Math.cos(half * RAD)), sw]
    }
    const k = Math.floor(t / 1.1), f = t / 1.1 - k
    const phi = -(k + f * f * (3 - 2 * f)) * 90
    const open = 0.5 + 0.5 * Math.sin(TAU * (t / 2.1))
    const off = 90 * i - 90 + phi
    return [12 + 6 * Math.cos(off * RAD), 12 + 6 * Math.sin(off * RAD), 12 - (2 + 3 * open), 90 * i + phi, 0, sw]
  })
}
const checkShape = (sw: number): Stroke[] => [[7.5, 14.5, 5.66, 45, 0, sw], [14, 12, 12.73, -45, 0, sw], [14, 12, MIN, -45, 0, 0], [7.5, 14.5, MIN, 45, 0, 0]]
const crossShape = (sw: number): Stroke[] => [[12, 12, 16.97, 45, 0, sw], [12, 12, 16.97, -45, 0, sw], [12, 12, MIN, 45, 0, 0], [12, 12, MIN, -45, 0, 0]]
const shapeFor = (variant: ShapeLoaderVariant, state: LoaderState, t: number, sw: number) => (state === 'loading' ? loadingShape(variant, t, sw) : state === 'done' ? checkShape(sw) : crossShape(sw))

function pathD(p: Stroke) {
  const [x, y, len, ang, bend] = p
  const r = ang * RAD
  const dx = (Math.cos(r) * Math.max(len, MIN)) / 2, dy = (Math.sin(r) * Math.max(len, MIN)) / 2
  const cx = x + Math.sin(r) * bend, cy = y - Math.cos(r) * bend
  return `M${(x - dx).toFixed(3)} ${(y - dy).toFixed(3)}Q${cx.toFixed(3)} ${cy.toFixed(3)} ${(x + dx).toFixed(3)} ${(y + dy).toFixed(3)}`
}

type Sim = { cur: number[][]; vel: number[][]; t: number }

/** A small wait indicator drawn from four strokes. They bob, rise, circle or turn while waiting, then fold into a tick or a cross. */
export function ShapeLoader({ variant = 'dots', state = 'loading', size = 24, strokeWidth = 2.5, tone = true, label = 'Reading gauge', successLabel = 'Reading stored', errorLabel = 'Gauge offline', decorative = false, className, style }: ShapeLoaderProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLSpanElement>(null)
  const active = useActive(root)
  const paths = useRef<(SVGPathElement | null)[]>([])
  const sim = useRef<Sim | null>(null)
  const [initial] = useState(() => shapeFor(variant, state, 0, strokeWidth))
  if (sim.current === null) sim.current = { cur: initial.map((s) => [...s]), vel: initial.map(() => [0, 0, 0, 0, 0, 0]), t: 0 }

  useEffect(() => {
    const s = sim.current
    if (!s) return
    const target = (t: number) => shapeFor(variant, state, t, strokeWidth)
    const draw = () => {
      s.cur.forEach((p, i) => {
        const el = paths.current[i]
        if (!el) return
        el.setAttribute('d', pathD(p as Stroke))
        el.setAttribute('stroke-width', String(Math.max(0, p[5]).toFixed(3)))
      })
    }
    if (reduced) {
      s.cur = target(0).map((p) => [...p]); s.vel = s.cur.map(() => [0, 0, 0, 0, 0, 0]); draw()
      return
    }
    // Off screen the strokes hold where they are and carry on from there.
    if (!active) return
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      s.t += dt
      const tg = target(s.t)
      const sub = Math.max(1, Math.ceil(dt * 120))
      for (let n = 0; n < sub; n++) {
        const h = dt / sub
        for (let i = 0; i < 4; i++) {
          const k = STIFF * (1 - 0.1 * i), c = 2 * Math.sqrt(k) * DAMP_RATIO
          s.cur[i][3] = tg[i][3] + wrap(s.cur[i][3] - tg[i][3])
          for (let j = 0; j < 6; j++) {
            s.vel[i][j] += (k * (tg[i][j] - s.cur[i][j]) - c * s.vel[i][j]) * h
            s.cur[i][j] += s.vel[i][j] * h
          }
        }
      }
      draw()
      if (state !== 'loading' && s.cur.every((p, i) => p.every((v, j) => Math.abs(v - tg[i][j]) < 0.01 && Math.abs(s.vel[i][j]) < 0.05))) {
        s.cur = tg.map((p) => [...p]); draw()
        return
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [variant, state, strokeWidth, reduced, active])

  const color = state === 'done' && tone ? 'var(--success)' : state === 'error' && tone ? 'var(--danger)' : 'currentColor'
  const text = state === 'loading' ? label : state === 'done' ? successLabel : errorLabel
  return (
    <span ref={root} className={[styles.root, className].filter(Boolean).join(' ')} data-house="" data-paused={!active || undefined} style={{ width: size, height: size, ...style }} role={decorative ? undefined : 'status'}>
      <span key={state} aria-hidden="true" className={styles.art} data-state={state} data-still={reduced || undefined}>
        <svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {initial.map((p, i) => (
            <path key={i} ref={(el) => { paths.current[i] = el }} className={styles.stroke} d={pathD(p)} strokeWidth={p[5]} style={{ stroke: color }} />
          ))}
        </svg>
      </span>
      {!decorative && <span className={styles.sr}>{text}</span>}
    </span>
  )
}

const shapes: { value: ShapeLoaderVariant; label: string }[] = [
  { value: 'dots', label: 'Dots' },
  { value: 'bars', label: 'Bars' },
  { value: 'ring', label: 'Ring' },
  { value: 'square', label: 'Square' },
]

/** One large loader on the open canvas, the same loader inline beside its status text, and a switch for shape and outcome. */
export function ShapeLoaderDemo() {
  const [variant, setVariant] = useState<ShapeLoaderVariant>('dots')
  const [state, setState] = useState<LoaderState>('loading')
  const later = useTimeout()
  const settle = (next: LoaderState) => {
    setState(next)
    later(() => setState('loading'), 2600)
  }
  const caption = state === 'loading' ? 'Publishing release notes' : state === 'done' ? 'Release notes published' : 'Publish failed'
  return (
    <section className={styles.demo} aria-label="Shape loader">
      <div className={styles.stage}>
        <ShapeLoader variant={variant} state={state} size={96} decorative />
      </div>
      <p className={styles.caption}>
        <ShapeLoader variant={variant} state={state} size={20} label="Publishing release notes" successLabel="Release notes published" errorLabel="Publish failed" />
        <span aria-hidden="true">{caption}</span>
      </p>
      <div className={styles.controls}>
        <SegmentedControl label="Wait shape" value={variant} onValueChange={(v) => { setVariant(v as ShapeLoaderVariant); setState('loading') }} options={shapes} />
        <div className={styles.actions}>
          <Button size="sm" onClick={() => settle('done')}>Succeed</Button>
          <Button size="sm" variant="secondary" onClick={() => settle('error')}>Fail</Button>
        </div>
      </div>
    </section>
  )
}
