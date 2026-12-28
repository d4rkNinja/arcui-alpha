'use client'
import { motion } from 'motion/react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Pause, Play } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import { owlArt } from './assistant-character-art'
import s from './assistant-character.module.css'

export type MascotStatus = 'idle' | 'listening' | 'thinking' | 'writing' | 'done' | 'error'
/** Kept for existing imports. */
export type Mood = MascotStatus
const order: MascotStatus[] = ['idle', 'listening', 'thinking', 'writing', 'done', 'error']

export type AssistantCharacterProps = {
  /** What the helper is doing. Leave unset to play through every state on a loop. */
  status?: MascotStatus
  /** Alias of status, kept for existing usage. */
  mood?: MascotStatus
  /** Width and height in px. Below 56 a compact drawing takes over. */
  size?: number
  /** Body color from the theme. */
  tone?: 'accent' | 'ink' | 'soft'
  /** Any CSS color for the body. Overrides tone. */
  color?: string
  /** Any CSS color for the pupils and brows. */
  eyeColor?: string
  /** Pupils follow the pointer over the owl (true), anywhere on the page ("page") or never (false). */
  followPointer?: boolean | 'page'
  /** Show the quill that circles the owl and writes. */
  companion?: boolean
  /** Show the perch under the owl and the line it writes. Drawn only at 56px and up. */
  ground?: boolean
  /** Freeze on the current frame. */
  paused?: boolean
  /** Used in the accessible label, for example "Quill, searching". */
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
  linex: number; lineop: number; flap: number; sway: number
}
const keys: Array<keyof Pose> = ['bx', 'by', 'rot', 'sy', 'eh', 'ew', 'edx', 'edy', 'squint', 'brow', 'dx', 'dy', 'dr', 'front', 'spark', 'linex', 'lineop', 'flap', 'sway']
const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))
const smooth = (x: number) => x * x * (3 - 2 * x)
const BLEND = duration.considered * 1.5
const STILL: Record<MascotStatus, number> = { idle: 0, listening: 0, thinking: 1.96, writing: 1.6, done: 3, error: 3 }
const WRITE_Y = 117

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
  const p: Pose = { bx: 0, by: 0, rot: 0, sy: 1, eh: 12, ew: 6, edx: 0, edy: 0, squint: 0, brow: 0, dx: 100, dy: 36, dr: 5, front: 1, spark: 0, linex: 34, lineop: 0, flap: 0, sway: 0 }
  const blink = blinkAt(t)
  const bob = Math.sin(t * 1.1) * 1.8
  switch (status) {
    case 'idle':
      p.by = bob
      p.sy = 1 + Math.sin(t * 1.6) * 0.016
      p.edx = Math.sin(t * 0.45) * 2.5 + Math.sin(t * 1.1) * 0.8
      p.edy = Math.sin(t * 0.37) * 1.2
      p.dx = 100 + Math.sin(t * 1.2) * 2
      p.dy = 36 + Math.cos(t * 1.5) * 2
      p.eh *= blink
      p.flap = 1 + Math.sin(t * 1.4) * 1.5
      p.sway = Math.sin(t * 1.3) * 3
      break
    case 'listening':
      p.by = bob * 0.8 + 1
      p.rot = -5
      p.bx = -1.5
      p.eh = 15 * blink
      p.ew = 7
      p.dr = 5 + (0.5 + 0.5 * Math.sin(t * 7)) * Math.abs(Math.sin(t * 2.3)) * 2.2
      p.dx = 101
      p.flap = 1 + Math.sin(t * 3) * 1
      p.sway = 7 + Math.sin(t * 5) * 2
      break
    case 'thinking': {
      const a = t * 2.4
      p.by = bob * 0.8
      p.rot = 5 + Math.sin(t * 1.1) * 0.8
      p.eh = 11 * blink
      p.edx = 2.5 + Math.sin(t * 0.8) * 0.5
      p.edy = -4.5
      p.dx = 60 + Math.cos(a) * 42
      p.dy = 50 + Math.sin(a) * 15
      p.front = clamp(Math.sin(a) * 6 + 0.5)
      p.flap = 2 + Math.sin(t * 2) * 1.5
      p.sway = Math.sin(t * 2.6) * 6
      break
    }
    case 'writing': {
      const T = 3.2
      const ph = (t % T) / T
      const writeEnd = 0.78
      let x: number
      let y = WRITE_Y
      if (ph < writeEnd) {
        x = 34 + 52 * smooth(ph / writeEnd)
        p.lineop = 1
      } else {
        const u = (ph - writeEnd) / (1 - writeEnd)
        x = 86 - 52 * smooth(u)
        y = WRITE_Y - Math.sin(u * Math.PI) * 9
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
      p.flap = 2 + Math.sin(t * 9) * 2
      p.sway = Math.sin(t * 3) * 2
      break
    }
    case 'done': {
      const k = smooth(clamp(age / 0.42))
      p.by = bob * 0.8 - 2 * k
      p.squint = k
      p.spark = smooth(clamp((age - 0.1) / 0.5))
      p.dr = 5 * (1 - smooth(clamp(age / 0.3)))
      p.flap = (6 + Math.sin(t * 16) * 7) * (1 - 0.3 * k)
      p.sway = 5 * k
      break
    }
    case 'error': {
      const k = smooth(clamp(age / 0.3))
      p.bx = Math.sin(age * 38) * Math.exp(-age * 6) * 5
      p.brow = smooth(clamp(age / 0.2))
      p.eh = 11
      p.edy = 2
      p.dr = 4
      p.dy = 44
      p.flap = -5 * k
      p.sway = -9 * k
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

/** A small owl that shows what the helper is doing: pupils, ear tufts, wings and a quill follow the state. */
export function AssistantCharacter({
  status: statusProp, mood, size = 96, tone = 'accent', color, eyeColor, followPointer = true, companion = true, ground = true, paused = false, name = 'Lamp owl', label, announce = false, onStatusChange, className, style,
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
  const perchEl = useRef<SVGLineElement>(null)
  const lineEl = useRef<SVGLineElement>(null)
  const backEl = useRef<SVGPathElement>(null)
  const frontEl = useRef<SVGPathElement>(null)
  const bodyEl = useRef<SVGGElement>(null)
  const wingEls = useRef<Array<SVGPathElement | null>>([])
  const tuftEls = useRef<Array<SVGPathElement | null>>([])
  const pupilEls = useRef<Array<SVGEllipseElement | null>>([])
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
    bodyEl.current?.setAttribute('transform', `translate(${p.bx.toFixed(2)} ${p.by.toFixed(2)}) rotate(${p.rot.toFixed(2)} 60 100) translate(60 106) scale(1 ${p.sy.toFixed(4)}) translate(-60 -106)`)
    const wings = [owlArt.wingAnchors.left, owlArt.wingAnchors.right]
    const tufts = [owlArt.tuftAnchors.left, owlArt.tuftAnchors.right]
    const discs = [owlArt.discs.left, owlArt.discs.right]
    for (let i = 0; i < 2; i += 1) {
      const side = i ? -1 : 1
      const wing = wingEls.current[i]
      if (wing) wing.setAttribute('transform', `translate(${wings[i].x} ${wings[i].y}) scale(${side} 1) rotate(${(p.flap * 1.6).toFixed(2)})`)
      const tuft = tufts[i]
      tuftEls.current[i]?.setAttribute('transform', `translate(${tuft.x} ${tuft.y}) scale(${side} 1) rotate(${(-p.sway * 0.9).toFixed(2)})`)
      const cx = discs[i].x + clamp(p.edx * 0.8, -5, 5)
      const cy = 60 + clamp(p.edy * 0.8, -5, 5)
      const ry = Math.max(0.7, p.eh * k * 0.62 * (1 - p.squint))
      const rx = p.ew * 0.75 * (c ? 1.2 : 1.1)
      const pupil = pupilEls.current[i]
      if (pupil) {
        pupil.setAttribute('cx', cx.toFixed(2)); pupil.setAttribute('cy', cy.toFixed(2))
        pupil.setAttribute('rx', rx.toFixed(2)); pupil.setAttribute('ry', ry.toFixed(2))
        pupil.style.opacity = String(1 - clamp(p.squint * 1.6))
      }
      const arc = arcEls.current[i]
      if (arc) { arc.setAttribute('d', `M${(discs[i].x - 6.5).toFixed(2)} ${(60 + 3).toFixed(2)} Q${discs[i].x.toFixed(2)} ${(60 - 6.5).toFixed(2)} ${(discs[i].x + 6.5).toFixed(2)} ${(60 + 3).toFixed(2)}`); arc.style.opacity = String(clamp(p.squint * 1.4 - 0.4)) }
      const brow = browEls.current[i]
      if (brow) {
        const bx = discs[i].x + p.edx * 0.3
        const by = 42
        brow.setAttribute('x1', (bx - side * 7).toFixed(2)); brow.setAttribute('y1', (by - 3).toFixed(2))
        brow.setAttribute('x2', (bx + side * 6).toFixed(2)); brow.setAttribute('y2', (by + 3).toFixed(2))
        brow.style.opacity = String(p.brow)
      }
    }
    const scale = Math.max(0.001, p.dr / 5) * (c ? 1.35 : 1.1)
    const place = `translate(${p.dx.toFixed(2)} ${p.dy.toFixed(2)}) rotate(-24) scale(${scale.toFixed(3)})`
    const back = backEl.current
    const front = frontEl.current
    const over = p.dy > 41 && p.dy < 96 && p.dx > 34 && p.dx < 86
    for (const el of [back, front]) if (el) el.setAttribute('transform', place)
    if (back) back.style.opacity = comp ? String(1 - p.front) : '0'
    if (front) {
      front.style.opacity = comp ? String(p.front) : '0'
      const ink = over ? 'var(--mascot-eye)' : 'var(--mascot-dot)'
      front.setAttribute('fill', ink); front.setAttribute('stroke', ink)
    }
    const spark = sparkEl.current
    if (spark) { spark.setAttribute('transform', `translate(${p.dx.toFixed(2)} ${p.dy.toFixed(2)}) scale(${(p.spark * (c ? 1.5 : 1.1)).toFixed(3)})`); spark.style.opacity = comp ? String(clamp(p.spark * 3)) : '0' }
    const perch = perchEl.current
    if (perch) perch.style.opacity = g ? '0.35' : '0'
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
    ...(color ? { '--mascot-body': color, '--mascot-shade': owlArt.shade, '--mascot-eye': eyeColor ?? owlArt.eye } : eyeColor ? { '--mascot-eye': eyeColor } : null),
    ...style,
  } as CSSProperties
  const aria = label ?? `${name}, ${status}`
  const bodyStroke = tone === 'soft' && !color ? 'var(--border-strong)' : 'none'
  const viewBox = compact ? '20 14 80 104' : '0 0 120 120'
  const { perch, discs } = owlArt

  return (
    <span ref={rootRef} data-house="" className={cx(s.root, className)} data-tone={tone} style={rootStyle} role="img" aria-label={aria}>
      <svg className={s.svg} viewBox={viewBox} aria-hidden="true" focusable="false">
        <line ref={perchEl} x1={perch.x1} x2={perch.x2} y1={perch.y} y2={perch.y} stroke="var(--mascot-ground)" strokeWidth="3" strokeLinecap="round" style={{ opacity: showGround ? 0.35 : 0 }} />
        <line ref={lineEl} x1="34" x2={initial.linex} y1={WRITE_Y} y2={WRITE_Y} stroke="var(--mascot-ground)" strokeWidth="2.5" strokeLinecap="round" strokeDasharray="1 5" style={{ opacity: 0 }} />
        <path ref={backEl} d={owlArt.quill} fill="var(--mascot-dot)" stroke="var(--mascot-dot)" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" transform={`translate(${initial.dx} ${initial.dy}) rotate(-24)`} style={{ opacity: 0 }} />
        <g ref={bodyEl}>
          {[0, 1].map((i) => <path key={i} ref={(el) => { tuftEls.current[i] = el }} d={owlArt.tuft} fill="var(--mascot-shade)" />)}
          {owlArt.feet.map((f) => <rect key={f.x} x={f.x} y={f.y} width={f.width} height={f.height} rx={f.rx} fill="var(--mascot-shade)" />)}
          <path d={owlArt.body} fill="var(--mascot-body)" stroke={bodyStroke} />
          {owlArt.belly.map((d) => <path key={d} d={d} fill="none" stroke="var(--mascot-shade)" strokeWidth="2" strokeLinecap="round" />)}
          {[discs.left, discs.right].map((d) => <circle key={d.x} cx={d.x} cy="60" r={discs.r} fill="var(--surface)" stroke="var(--mascot-shade)" strokeWidth="1.4" />)}
          {[0, 1].map((i) => <ellipse key={i} ref={(el) => { pupilEls.current[i] = el }} cx={i ? discs.right.x : discs.left.x} cy="60" rx="5" ry="8" fill="var(--mascot-eye)" />)}
          {[0, 1].map((i) => <path key={i} ref={(el) => { arcEls.current[i] = el }} d="" fill="none" stroke="var(--mascot-eye)" strokeWidth="3" strokeLinecap="round" style={{ opacity: 0 }} />)}
          {[0, 1].map((i) => <line key={i} ref={(el) => { browEls.current[i] = el }} x1="0" y1="0" x2="0" y2="0" stroke="var(--mascot-eye)" strokeWidth="2.6" strokeLinecap="round" style={{ opacity: 0 }} />)}
          <path d={owlArt.beak} fill="var(--mascot-shade)" stroke="var(--mascot-shade)" strokeWidth="1.5" strokeLinejoin="round" />
          {[0, 1].map((i) => <path key={i} ref={(el) => { wingEls.current[i] = el }} d={owlArt.wing} fill="var(--mascot-shade)" />)}
        </g>
        <path ref={frontEl} d={owlArt.quill} fill="var(--mascot-dot)" stroke="var(--mascot-dot)" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" transform={`translate(${initial.dx} ${initial.dy}) rotate(-24)`} style={{ opacity: companion ? 1 : 0 }} />
        <path ref={sparkEl} d={owlArt.star} fill="var(--mascot-dot)" style={{ opacity: 0 }} transform="translate(100 36) scale(0)" /* motion-ok: invisible until the frame loop sizes it */ />
      </svg>
      {announce && <span className={s.sr} role="status" aria-live="polite">{`${name} is ${status}`}</span>}
    </span>
  )
}

const notes: Record<MascotStatus, { label: string; note: string }> = {
  idle: { label: 'Perched', note: 'Resting on the reading lamp' },
  listening: { label: 'Listening', note: 'Hearing a patron ask for a book' },
  thinking: { label: 'Searching', note: 'Walking the shelf index' },
  writing: { label: 'Writing', note: 'Filling in a loan slip' },
  done: { label: 'Filed', note: 'Slip placed on the front desk' },
  error: { label: 'Index closed', note: 'The shelf index would not open' },
}

/** The preview: a ledger with the owl in the margin column and one row per state. Rows are a radio group; the loop pauses when you pick one. */
export function AssistantCharacterDemo(props: AssistantCharacterProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [status, setStatus] = useState<MascotStatus>('listening')
  const [playing, setPlaying] = useState(false)
  const [awake, setAwake] = useState(false)
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const later = useTimeout()
  useInterval(() => setStatus((cur) => order[(order.indexOf(cur) + 1) % order.length]), playing && !reduced ? 3200 : null)
  const shown = props.status ?? status
  const wake = useCallback((ms = 1800) => {
    setAwake(true)
    later(() => setAwake(false), ms)
  }, [later])

  const pick = (next: MascotStatus, focus = false) => {
    setStatus(next)
    setPlaying(false)
    wake(2200)
    if (focus) rows.current[order.indexOf(next)]?.focus()
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const step = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (step) {
      e.preventDefault()
      pick(order[(index + step + order.length) % order.length], true)
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      pick(order[e.key === 'Home' ? 0 : order.length - 1], true)
    }
  }

  return (
    <section className={s.demo} data-house="" aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <h3 id={`${uid}-title`} className={s.heading}>Library owl</h3>
        <button type="button" className={s.playBtn} onClick={() => { setPlaying((p) => !p); wake(2200) }}>
          {playing ? <Pause size={iconSize.sm} aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
          {playing ? 'Pause states' : 'Play states'}
        </button>
      </header>
      <div className={s.body}>
        <div className={s.stage} onPointerEnter={() => wake(1400)} onPointerMove={() => wake(1400)}>
          <span className={s.owlFrame}>
            <AssistantCharacter size={144} followPointer="page" announce {...props} status={shown} paused={props.paused ?? (!playing && !awake)} />
          </span>
          <span className={s.stageNote}>{notes[shown].label}</span>
          <span className={s.stageHint}>Pointer wakes its gaze</span>
        </div>
        <div className={s.list} role="radiogroup" aria-label="Helper status">
          {order.map((value, i) => {
            const on = shown === value
            return (
              <button key={value} ref={(el) => { rows.current[i] = el }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={s.row} onClick={() => pick(value)} onKeyDown={(e) => onKey(e, i)}>
                {on && <motion.span layoutId={`${uid}-mark`} className={s.mark} transition={reduced ? transitions.instant : transitions.layout} aria-hidden="true" />}
                <span className={s.rowName}>{notes[value].label}</span>
                <span className={s.rowNote}>{notes[value].note}</span>
              </button>
            )
          })}
        </div>
      </div>
    </section>
  )
}
