'use client'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Pause, Play } from 'lucide-react'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './assistant-character.module.css'

export type MascotStatus = 'idle' | 'listening' | 'thinking' | 'writing' | 'done' | 'error'
/** Kept for existing imports. */
export type Mood = MascotStatus
const order: MascotStatus[] = ['idle', 'listening', 'thinking', 'writing', 'done', 'error']

export type AssistantCharacterProps = {
  /** What the assistant is doing. Leave unset to play through every state on a loop. */
  status?: MascotStatus
  /** Alias of status, kept for existing usage. */
  mood?: MascotStatus
  /** Width and height in px. Below 56 a compact drawing takes over. */
  size?: number
  /** Body color from the theme. */
  tone?: 'accent' | 'ink' | 'soft'
  /** Any CSS color for the body. Overrides tone. */
  color?: string
  /** Any CSS color for the eyes and brows. */
  eyeColor?: string
  /** Eyes follow the pointer over the mascot (true), anywhere on the page ("page") or never (false). */
  followPointer?: boolean | 'page'
  /** Show the companion dot. */
  companion?: boolean
  /** Show the soft contact shadow and the writing line. Drawn only at 56px and up. */
  ground?: boolean
  /** Freeze on the current frame. */
  paused?: boolean
  /** Used in the accessible label, for example "Atlas, thinking". */
  name?: string
  /** Overrides the whole accessible label. */
  label?: string
  /** Announce status changes in a polite live region. */
  announce?: boolean
  /** Called when the self playing loop moves to the next state. */
  onStatusChange?: (status: MascotStatus) => void
  /** Class on the root span. Set --mascot-body, --mascot-eye, --mascot-dot, --mascot-shade or --mascot-ground to restyle. */
  className?: string
  /** Inline style on the root span. */
  style?: CSSProperties
}

/* ---------- Pose maths: every state is a continuous function of time ---------- */
type Pose = {
  bx: number; by: number; rot: number; sy: number
  eh: number; ew: number; edx: number; edy: number; squint: number; brow: number
  dx: number; dy: number; dr: number; front: number; spark: number
  linex: number; lineop: number
}
const keys: Array<keyof Pose> = ['bx', 'by', 'rot', 'sy', 'eh', 'ew', 'edx', 'edy', 'squint', 'brow', 'dx', 'dy', 'dr', 'front', 'spark', 'linex', 'lineop']
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const smooth = (x: number) => x * x * (3 - 2 * x)
const BLEND = duration.considered * 1.5
const STILL: Record<MascotStatus, number> = { idle: 0, listening: 0, thinking: 1.96, writing: 1.6, done: 3, error: 3 }

/* Blink schedule: deterministic, every 2.4 to 5.2s, sometimes twice, 160ms each. */
const blinks: number[] = [1.2]
const rnd = seeded(11)
function blinkAt(t: number) {
  while (blinks[blinks.length - 1] < t + 10) {
    const last = blinks[blinks.length - 1]
    const next = last + 2.4 + rnd() * 2.8
    blinks.push(next)
    if (rnd() < 0.25) blinks.push(next + 0.3)
  }
  for (let i = Math.max(0, blinks.length - 60); i < blinks.length; i += 1) {
    const d = t - blinks[i]
    if (d >= 0 && d < 0.16) return 1 - Math.sin((Math.PI * d) / 0.16) * 0.92
  }
  return 1
}

function pose(status: MascotStatus, t: number, age: number): Pose {
  const p: Pose = { bx: 0, by: 0, rot: 0, sy: 1, eh: 12, ew: 6, edx: 0, edy: 0, squint: 0, brow: 0, dx: 88, dy: 28, dr: 5, front: 1, spark: 0, linex: 34, lineop: 0 }
  const blink = blinkAt(t)
  const bob = Math.sin(t * 1.1) * 1.8
  switch (status) {
    case 'idle':
      p.by = bob
      p.sy = 1 + Math.sin(t * 1.6) * 0.016
      p.edx = Math.sin(t * 0.45) * 2.5 + Math.sin(t * 1.1) * 0.8
      p.edy = Math.sin(t * 0.37) * 1.2
      p.dx = 88 + Math.sin(t * 1.2) * 2
      p.dy = 28 + Math.cos(t * 1.5) * 2
      p.eh *= blink
      break
    case 'listening':
      p.by = bob * 0.8 + 1
      p.rot = -5
      p.bx = -1.5
      p.eh = 15 * blink
      p.ew = 7
      p.dr = 5 + (0.5 + 0.5 * Math.sin(t * 7)) * Math.abs(Math.sin(t * 2.3)) * 2.2
      p.dx = 89
      break
    case 'thinking': {
      const a = t * 2.4
      p.by = bob * 0.8
      p.rot = 5 + Math.sin(t * 1.1) * 0.8
      p.eh = 11 * blink
      p.edx = 2.5 + Math.sin(t * 0.8) * 0.5
      p.edy = -4.5
      p.dx = 60 + Math.cos(a) * 36
      p.dy = 36 + Math.sin(a) * 13
      p.front = clamp(Math.sin(a) * 6 + 0.5)
      break
    }
    case 'writing': {
      const T = 3.2
      const ph = (t % T) / T
      const writeEnd = 0.78
      let x: number
      let y = 98
      if (ph < writeEnd) {
        x = 34 + 52 * smooth(ph / writeEnd)
        p.lineop = 1
      } else {
        const u = (ph - writeEnd) / (1 - writeEnd)
        x = 86 - 52 * smooth(u)
        y = 98 - Math.sin(u * Math.PI) * 9
        p.lineop = 1 - smooth(u)
      }
      p.linex = ph < writeEnd ? x : 86
      p.dx = x
      p.dy = y
      p.dr = 4.5
      p.by = 1.5 + bob * 0.4
      p.eh = 9 * blink
      p.edy = 5
      p.edx = clamp((x - 60) / 14, -1, 1) * 3
      break
    }
    case 'done': {
      const k = smooth(clamp(age / 0.42))
      p.by = bob * 0.8 - 2 * k
      p.squint = k
      p.spark = smooth(clamp((age - 0.1) / 0.5))
      p.dr = 5 * (1 - smooth(clamp(age / 0.3)))
      break
    }
    case 'error': {
      p.bx = Math.sin(age * 38) * Math.exp(-age * 6) * 5
      p.brow = smooth(clamp(age / 0.2))
      p.eh = 11
      p.edy = 2
      p.dr = 4
      p.dy = 36
      break
    }
  }
  return p
}
const mix = (a: Pose, b: Pose, k: number): Pose => {
  const out = { ...b }
  for (const key of keys) out[key] = a[key] + (b[key] - a[key]) * k
  return out
}

/** A small assistant character: a soft pebble with pill eyes and a companion dot that shows what the AI is doing. */
export function AssistantCharacter({
  status: statusProp, mood, size = 96, tone = 'accent', color, eyeColor, followPointer = true, companion = true, ground = true, paused = false, name = 'Assistant', label, announce = false, onStatusChange, className, style,
}: AssistantCharacterProps) {
  const reduced = useReducedMotion()
  const given = statusProp ?? mood
  const [auto, setAuto] = useState<MascotStatus>('idle')
  const status = given ?? auto
  const [visible, setVisible] = useState(true)
  const [hidden, setHidden] = useState(false)
  const rootRef = useRef<HTMLSpanElement>(null)
  const compact = size < 56
  const showGround = ground && !compact

  /* Self playing loop when no status is given. */
  useInterval(() => {
    const next = order[(order.indexOf(auto) + 1) % order.length]
    setAuto(next)
    onStatusChange?.(next)
  }, given === undefined && !paused && !reduced && visible && !hidden ? 3200 : null)

  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    const on = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])

  /* Elements are written straight through refs on animation frames. */
  const groundEl = useRef<SVGEllipseElement>(null)
  const lineEl = useRef<SVGLineElement>(null)
  const backEl = useRef<SVGCircleElement>(null)
  const frontEl = useRef<SVGCircleElement>(null)
  const bodyEl = useRef<SVGGElement>(null)
  const eyeEls = useRef<Array<SVGRectElement | null>>([])
  const arcEls = useRef<Array<SVGPathElement | null>>([])
  const browEls = useRef<Array<SVGLineElement | null>>([])
  const sparkEl = useRef<SVGPathElement>(null)

  const clock = useRef(0)
  const startedAt = useRef(0)
  const shown = useRef<Pose | null>(null)
  const from = useRef<Pose | null>(null)
  const prev = useRef<MascotStatus | null>(null)
  const gaze = useRef({ x: 0, y: 0 })
  const target = useRef({ x: 0, y: 0 })
  const live = useRef({ compact, companion, showGround })
  useEffect(() => { live.current = { compact, companion, showGround } })

  const draw = useCallback((p: Pose) => {
    const { compact: c, companion: comp, showGround: g } = live.current
    const k = c ? 1.25 : 1.4
    bodyEl.current?.setAttribute('transform', `translate(${p.bx.toFixed(2)} ${p.by.toFixed(2)}) rotate(${p.rot.toFixed(2)} 60 86) translate(60 88) scale(1 ${p.sy.toFixed(4)}) translate(-60 -88)`)
    for (let i = 0; i < 2; i += 1) {
      const cx = (i ? 72 : 48) + p.edx
      const cy = 63 + p.edy
      const h = Math.max(0.6, p.eh * k * (1 - p.squint))
      const w = p.ew * (c ? 1.2 : 1.17)
      const eye = eyeEls.current[i]
      if (eye) {
        eye.setAttribute('x', (cx - w / 2).toFixed(2)); eye.setAttribute('y', (cy - h / 2).toFixed(2))
        eye.setAttribute('width', w.toFixed(2)); eye.setAttribute('height', h.toFixed(2)); eye.setAttribute('rx', (w / 2).toFixed(2))
        eye.style.opacity = String(1 - clamp(p.squint * 1.6))
      }
      const arc = arcEls.current[i]
      if (arc) { arc.setAttribute('d', `M${(cx - 5).toFixed(2)} ${(cy + 2.5).toFixed(2)} Q${cx.toFixed(2)} ${(cy - 5.5).toFixed(2)} ${(cx + 5).toFixed(2)} ${(cy + 2.5).toFixed(2)}`); arc.style.opacity = String(clamp(p.squint * 1.4 - 0.4)) }
      const brow = browEls.current[i]
      if (brow) {
        const bx = i ? 71 + p.edx : 49 + p.edx
        const by = 49 + p.edy * 0.5
        const inner = i ? -1 : 1
        brow.setAttribute('x1', (bx - inner * 5).toFixed(2)); brow.setAttribute('y1', (by + 2).toFixed(2))
        brow.setAttribute('x2', (bx + inner * 4).toFixed(2)); brow.setAttribute('y2', (by - 3).toFixed(2))
        brow.style.opacity = String(p.brow)
      }
    }
    const r = Math.max(0, p.dr * (c ? 1.35 : 1))
    const back = backEl.current
    const front = frontEl.current
    const over = p.dy > 41 && p.dy < 86 && p.dx > 36 && p.dx < 84
    for (const el of [back, front]) if (el) { el.setAttribute('cx', p.dx.toFixed(2)); el.setAttribute('cy', p.dy.toFixed(2)); el.setAttribute('r', r.toFixed(2)) }
    if (back) back.style.opacity = comp ? String(1 - p.front) : '0'
    if (front) { front.style.opacity = comp ? String(p.front) : '0'; front.setAttribute('fill', over ? 'var(--mascot-eye)' : 'var(--mascot-dot)') }
    const spark = sparkEl.current
    if (spark) { spark.setAttribute('transform', `translate(${p.dx.toFixed(2)} ${p.dy.toFixed(2)}) scale(${(p.spark * (c ? 1.5 : 1.1)).toFixed(3)})`); spark.style.opacity = comp ? String(clamp(p.spark * 3)) : '0' }
    const gr = groundEl.current
    if (gr) { gr.setAttribute('rx', (24 - p.by * 0.8).toFixed(2)); gr.style.opacity = g ? String(0.14 - p.by * 0.012) : '0' }
    const ln = lineEl.current
    if (ln) { ln.setAttribute('x2', p.linex.toFixed(2)); ln.style.opacity = g && comp ? String(p.lineop * 0.55) : '0' }
  }, [])

  const running = visible && !hidden && !paused && !reduced
  useLayoutEffect(() => {
    if (prev.current !== status) {
      from.current = prev.current === null ? null : shown.current
      prev.current = status
      startedAt.current = clock.current
    }
    if (!running) {
      const still = pose(status, reduced ? STILL[status] : clock.current, 10)
      shown.current = still
      draw(still)
      return
    }
    let raf = 0
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      clock.current += dt
      const age = clock.current - startedAt.current
      let p = pose(status, clock.current, age)
      if (from.current && age < BLEND) p = mix(from.current, p, smooth(clamp(age / BLEND)))
      const free = status === 'idle' || status === 'listening' || status === 'done' || status === 'error'
      const lam = 0.09
      const w = free ? 1 : 0
      gaze.current.x += (target.current.x * 3 * w - gaze.current.x) * (1 - Math.exp(-dt / lam))
      gaze.current.y += (target.current.y * 2.2 * w - gaze.current.y) * (1 - Math.exp(-dt / lam))
      p = { ...p, edx: p.edx + gaze.current.x, edy: p.edy + gaze.current.y }
      shown.current = p
      draw(p)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [status, running, reduced, draw, compact, companion, showGround])

  /* Pointer following: mouse only, never under reduced motion. */
  useEffect(() => {
    if (!followPointer || reduced) return
    const node = rootRef.current
    if (!node) return
    const aim = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      const r = node.getBoundingClientRect()
      const reach = followPointer === 'page' ? Math.max(window.innerWidth, 400) / 2 : Math.max(r.width, 80)
      target.current = { x: clamp((e.clientX - (r.left + r.width / 2)) / reach, -1, 1), y: clamp((e.clientY - (r.top + r.height / 2)) / reach, -1, 1) }
    }
    const leave = () => { target.current = { x: 0, y: 0 } }
    if (followPointer === 'page') {
      window.addEventListener('pointermove', aim)
      document.addEventListener('pointerleave', leave)
      return () => { window.removeEventListener('pointermove', aim); document.removeEventListener('pointerleave', leave); leave() }
    }
    node.addEventListener('pointermove', aim)
    node.addEventListener('pointerleave', leave)
    return () => { node.removeEventListener('pointermove', aim); node.removeEventListener('pointerleave', leave); leave() }
  }, [followPointer, reduced])

  const initial = useRef(pose(status, 0, 10)).current
  const rootStyle = {
    width: size,
    height: size,
    ...(color ? { '--mascot-body': color, '--mascot-shade': 'color-mix(in oklab, var(--mascot-body) 78%, black)', '--mascot-eye': eyeColor ?? 'color-mix(in oklab, var(--mascot-body) 25%, black)' } : eyeColor ? { '--mascot-eye': eyeColor } : null),
    ...style,
  } as CSSProperties
  const aria = label ?? `${name}, ${status}`
  const bodyStroke = tone === 'soft' && !color ? 'var(--border-strong)' : 'none'
  const viewBox = compact ? '26 22 72 72' : '0 0 120 120'

  return (
    <span ref={rootRef} className={cx(s.root, className)} data-tone={tone} style={rootStyle} role="img" aria-label={aria}>
      <svg className={s.svg} viewBox={viewBox} aria-hidden="true" focusable="false">
        <ellipse ref={groundEl} cx="60" cy="103" rx="24" ry="3" fill="var(--mascot-ground)" style={{ opacity: showGround ? 0.14 : 0 }} />
        <line ref={lineEl} x1="34" x2={initial.linex} y1="98" y2="98" stroke="var(--mascot-ground)" strokeWidth="2.5" strokeLinecap="round" style={{ opacity: 0 }} />
        <circle ref={backEl} cx={initial.dx} cy={initial.dy} r={initial.dr} fill="var(--mascot-dot)" style={{ opacity: 0 }} />
        <g ref={bodyEl}>
          <rect x="27" y="35" width="66" height="62" rx="28" fill="var(--mascot-shade)" />
          <rect x="27" y="32" width="66" height="62" rx="28" fill="var(--mascot-body)" stroke={bodyStroke} />
          {[0, 1].map((i) => <rect key={i} ref={(el) => { eyeEls.current[i] = el }} x={(i ? 71 : 49) - 3} y="56" width="6" height="12" rx="3" fill="var(--mascot-eye)" />)}
          {[0, 1].map((i) => <path key={i} ref={(el) => { arcEls.current[i] = el }} d="" fill="none" stroke="var(--mascot-eye)" strokeWidth="3" strokeLinecap="round" style={{ opacity: 0 }} />)}
          {[0, 1].map((i) => <line key={i} ref={(el) => { browEls.current[i] = el }} x1="0" y1="0" x2="0" y2="0" stroke="var(--mascot-eye)" strokeWidth="2.6" strokeLinecap="round" style={{ opacity: 0 }} />)}
        </g>
        <circle ref={frontEl} cx={initial.dx} cy={initial.dy} r={initial.dr} fill="var(--mascot-dot)" style={{ opacity: companion ? 1 : 0 }} />
        <path ref={sparkEl} d="M0 -7C1 -2 2 -1 7 0C2 1 1 2 0 7C-1 2 -2 1 -7 0C-2 -1 -1 -2 0 -7Z" fill="var(--mascot-dot)" style={{ opacity: 0 }} transform="translate(88 34) scale(0)" />
      </svg>
      {announce && <span className={s.sr} role="status" aria-live="polite">{`${name} is ${status}`}</span>}
    </span>
  )
}

/** The preview: a card that cycles through the states, with a switch for each and a pause button. */
export function AssistantCharacterDemo(props: AssistantCharacterProps) {
  const [status, setStatus] = useState<MascotStatus>('listening')
  const [playing, setPlaying] = useState(true)
  const reduced = useReducedMotion()
  useInterval(() => setStatus((cur) => order[(order.indexOf(cur) + 1) % order.length]), playing && !reduced ? 3200 : null)
  const labels: Record<MascotStatus, string> = { idle: 'Idle', listening: 'Listening', thinking: 'Thinking', writing: 'Writing', done: 'Done', error: 'Something went wrong' }
  return (
    <div className={s.demo}>
      <div className={s.stage}><AssistantCharacter size={176} followPointer="page" announce {...props} status={props.status ?? status} /></div>
      <div className={s.caption}>{labels[props.status ?? status]}</div>
      <div className={s.controls}>
        <div className={s.scroll} tabIndex={0} role="group" aria-label="Status options">
          <SegmentedControl label="Status" value={status} onValueChange={(v) => { setStatus(v as MascotStatus); setPlaying(false) }} options={order.map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) }))} />
        </div>
        <button type="button" className={s.playBtn} aria-label={playing ? 'Pause the demo loop' : 'Play the demo loop'} onClick={() => setPlaying((p) => !p)}>{playing ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}</button>
      </div>
    </div>
  )
}
