'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Copy } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { duration, easing, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import s from './spin-wheel.module.css'

export interface PrizeSegment {
  /** Stable id. Defaults to the label. */
  id?: string
  /** Drawn on the wheel. Keep it to about 14 characters. */
  label: string
  /** Shown in the reward card. */
  detail?: string
  /** Copyable code shown in the reward card. */
  code?: string
  /** Relative chance. Defaults to 1. */
  weight?: number
  /** Marks the rare top prize with the accent. */
  featured?: boolean
}

export interface PrizeWheelLabels {
  /** The hub label. */
  spin?: string
  /** Spin again button. */
  again?: string
  /** The hub label once a single spin is used. */
  done?: string
  /** Copy button. */
  copy?: string
  /** Copy button after copying. */
  copied?: string
  /** Copy button when the clipboard is blocked. */
  copyFailed?: string
  /** Heading of the odds list. */
  odds?: string
  /** The gesture hint under the title. */
  hint?: string
  /** Shown after a flick that was too slow. */
  weak?: string
}

export interface SpinWheelProps {
  /** Prizes clockwise from the top, two to twelve. */
  segments?: PrizeSegment[]
  /** Heading under the wheel. */
  title?: string
  /** Optional line shown under the heading. */
  description?: string
  /** Visible words, for localisation. */
  labels?: PrizeWheelLabels
  /** Returns the winning index when a spin starts, such as a result your server already drew. Without it the wheel draws by weight in the browser. */
  pickWinner?: (segments: PrizeSegment[]) => number
  /** Called once when the wheel comes to rest on a prize. */
  onResult?: (segment: PrizeSegment, index: number) => void
  /** Allows a single spin. */
  once?: boolean
  /** Equal slices, or slice angles proportional to weight. */
  sizing?: 'equal' | 'weight'
  /** Shows the prizes with their chance under the wheel. */
  showOdds?: boolean
  /** Multiplies the slow idle drift before a spin. 0 holds the wheel still. */
  speed?: number
  /** Holds the idle drift. A spin the visitor starts still runs to the end. */
  paused?: boolean
  /** Colour of the pointer, the featured prize, the charge ring and the won slice. */
  accent?: string
  /** Accessible name of the component. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

const sample: PrizeSegment[] = [
  { label: 'Priority help', detail: 'Skip the support queue for a month', code: 'REF-PRIORITY', weight: 14 },
  { label: '10% off', detail: 'Off your first year', code: 'REF-10OFF', weight: 28 },
  { label: 'Free month', detail: 'One month on us', code: 'REF-MONTH', weight: 16 },
  { label: '20% off', detail: 'Off your first year', code: 'REF-20OFF', weight: 12 },
  { label: 'Lifetime Pro', detail: 'Pro for life', code: 'REF-LIFE', weight: 1, featured: true },
  { label: '15% off', detail: 'Off your first year', code: 'REF-15OFF', weight: 14 },
  { label: 'Extra seat', detail: 'One more teammate for a year', code: 'REF-SEAT', weight: 9 },
  { label: '2x credits', detail: 'Double usage credits this month', code: 'REF-CREDITS', weight: 6 },
]

const defaultLabels: Required<PrizeWheelLabels> = {
  spin: 'Spin',
  again: 'Spin again',
  done: 'Claimed',
  copy: 'Copy code',
  copied: 'Copied',
  copyFailed: 'Copy failed',
  odds: 'Chances',
  hint: 'Flick the wheel, or hold Spin to wind it up.',
  weak: 'That was too gentle. Flick a little harder.',
}

const SIZE = 440
const C = SIZE / 2
const FACE = 196
const CHARGE_R = 70
const CHARGE_LEN = 2 * Math.PI * CHARGE_R
const wrap180 = (a: number) => ((((a + 180) % 360) + 360) % 360) - 180
const mod360 = (a: number) => ((a % 360) + 360) % 360
const point = (deg: number, r: number) => ({ x: C + r * Math.sin((deg * Math.PI) / 180), y: C - r * Math.cos((deg * Math.PI) / 180) })

interface Plan {
  A0: number
  dir: number
  D: number
  T: number
  t: number
  table: Float32Array
  winner: number
}

function curveTable(ramp: number) {
  const n = 160
  const table = new Float32Array(n + 1)
  let sum = 0
  for (let i = 1; i <= n; i += 1) {
    const x = (i - 0.5) / n
    const build = ramp > 0 ? Math.min(1, x / ramp) : 1
    sum += 3 * (1 - x) ** 2 * (build * build * (3 - 2 * build))
    table[i] = sum
  }
  for (let i = 1; i <= n; i += 1) table[i] /= sum
  return table
}

const lookup = (table: Float32Array, x: number) => {
  const f = clamp(x, 0, 1) * (table.length - 1)
  const i = Math.min(table.length - 2, Math.floor(f))
  return table[i] + (table[i + 1] - table[i]) * (f - i)
}

/** A prize wheel you flick or wind up on the hub. The winner is drawn first, then the wheel settles on it. */
export function SpinWheel({
  segments = sample,
  title = 'Spin for a reward',
  description,
  labels,
  pickWinner,
  onResult,
  once = false,
  sizing = 'equal',
  showOdds = false,
  speed = 1,
  paused = false,
  accent,
  label = 'Prize wheel',
  className,
  style,
}: SpinWheelProps) {
  const reduced = useReducedMotion()
  const words = { ...defaultLabels, ...labels }
  const n = segments.length
  const [won, setWon] = useState<number | null>(null)
  const [spinning, setSpinning] = useState(false)
  const [winding, setWinding] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const [announce, setAnnounce] = useState('')
  const later = useTimeout()

  const stageRef = useRef<HTMLDivElement>(null)
  const wheelRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef<HTMLDivElement>(null)
  const chargeRef = useRef<SVGCircleElement>(null)
  const written = useRef(new WeakMap<Element, string>())
  const sim = useRef({
    A: 0,
    pa: 0,
    pv: 0,
    dir: 1,
    mode: 'idle' as 'idle' | 'drag' | 'wind' | 'spin',
    plan: null as Plan | null,
    charge: 0,
    windFrom: 0,
    raf: 0,
    last: 0,
    visible: true,
    locked: false,
    drag: null as null | { a0: number; A0: number; samples: Array<{ t: number; A: number }>; moved: boolean; lastAngle: number; total: number },
    handled: false,
    holding: false,
  })

  const spans = useMemo(() => {
    const weights = segments.map((g) => Math.max(0, g.weight ?? 1))
    const total = weights.reduce((a, b) => a + b, 0) || 1
    let at = 0
    return segments.map((_, i) => {
      const size = sizing === 'weight' ? (weights[i] / total) * 360 : 360 / n
      const span = { a0: at, a1: at + size }
      at += size
      return span
    })
  }, [segments, sizing, n])
  const chances = useMemo(() => {
    const weights = segments.map((g) => Math.max(0, g.weight ?? 1))
    const total = weights.reduce((a, b) => a + b, 0) || 1
    return weights.map((w) => w / total)
  }, [segments])
  const live = useRef({ segments, spans, speed, paused, reduced, once, pickWinner, onResult, words })

  const put = (el: Element | null, attr: string, value: string, apply: (e: Element) => void) => {
    if (!el) return
    const key = `${attr}=${value}`
    if (written.current.get(el) === key) return
    written.current.set(el, key)
    apply(el)
  }

  const paint = useCallback(() => {
    const m = sim.current
    const wheel = wheelRef.current
    if (wheel) {
      const v = `rotate(${m.A.toFixed(2)}deg)`
      put(wheel, 'transform', v, (e) => { (e as HTMLElement).style.transform = v })
    }
    const pointer = pointerRef.current
    if (pointer) {
      const v = `rotate(${(-m.pa).toFixed(2)}deg)`
      put(pointer, 'transform', v, (e) => { (e as HTMLElement).style.transform = v })
    }
    const ring = chargeRef.current
    if (ring) {
      const v = (CHARGE_LEN * (1 - m.charge)).toFixed(1)
      put(ring, 'stroke-dashoffset', v, (e) => e.setAttribute('stroke-dashoffset', v))
    }
  }, [])

  const stepPointer = (h: number, wv: number) => {
    const m = sim.current
    const K = 900
    const zeta = 0.16
    m.pv += (-K * m.pa - 2 * zeta * Math.sqrt(K) * m.pv) * h
    m.pa += m.pv * h
    if (Math.abs(wv) > 0.5) m.dir = wv > 0 ? 1 : -1
    const half = 2.4
    const max = 30
    for (const span of live.current.spans) {
      const phi = wrap180(span.a0 + m.A)
      if (m.dir > 0 && phi >= m.pa - half && phi <= m.pa + half) {
        const next = phi + half
        if (next <= max) {
          m.pv = Math.max(m.pv, (next - m.pa) / h)
          m.pa = next
        }
      } else if (m.dir < 0 && phi <= m.pa + half && phi >= m.pa - half) {
        const next = phi - half
        if (next >= -max) {
          m.pv = Math.min(m.pv, (next - m.pa) / h)
          m.pa = next
        }
      }
    }
    m.pa = clamp(m.pa, -max, max)
  }

  const finish = useCallback(() => {
    const m = sim.current
    const plan = m.plan
    if (!plan) return
    m.mode = 'idle'
    m.locked = true
    m.plan = null
    setSpinning(false)
    setWon(plan.winner)
    const g = live.current.segments[plan.winner]
    setAnnounce(`You won ${g.label}${g.code ? `. Code ${g.code.split('').join(' ')}` : ''}`)
    live.current.onResult?.(g, plan.winner)
  }, [])

  const frame = useCallback(
    (now: number) => {
      const m = sim.current
      const st = live.current
      const dt = Math.min(0.05, Math.max(0.001, (now - m.last) / 1000))
      m.last = now
      if (document.hidden || !m.visible) {
        m.raf = 0
        return
      }
      const sub = 4
      const h = dt / sub
      let busy = false
      for (let i = 0; i < sub; i += 1) {
        const prev = m.A
        if (m.mode === 'idle') {
          if (!m.locked && !st.paused && st.speed > 0) {
            m.A += 3 * st.speed * h
            busy = true
          }
        } else if (m.mode === 'drag') {
          busy = true
        } else if (m.mode === 'wind') {
          m.charge = Math.min(1, m.charge + h / 1.2)
          const e = m.charge * m.charge * (3 - 2 * m.charge)
          m.A = m.windFrom - 40 * e
          busy = true
        } else if (m.mode === 'spin' && m.plan) {
          const plan = m.plan
          plan.t += h
          const x = plan.t / plan.T
          m.A = plan.A0 + plan.dir * plan.D * lookup(plan.table, x)
          busy = true
          if (x >= 1) {
            m.A = plan.A0 + plan.dir * plan.D
            stepPointer(h, 0)
            paint()
            finish()
            m.raf = requestAnimationFrame(frame)
            return
          }
        }
        stepPointer(h, (m.A - prev) / h)
      }
      if (Math.abs(m.pa) > 0.01 || Math.abs(m.pv) > 0.05) busy = true
      paint()
      m.raf = busy ? requestAnimationFrame(frame) : 0
    },
    [finish, paint],
  )

  const wake = useCallback(() => {
    const m = sim.current
    if (live.current.reduced && m.mode !== 'drag' && m.mode !== 'wind') {
      paint()
      return
    }
    if (m.raf || document.hidden) return
    m.last = performance.now()
    m.raf = requestAnimationFrame(frame)
  }, [frame, paint])

  useEffect(() => {
    live.current = { segments, spans, speed, paused, reduced, once, pickWinner, onResult, words }
  })

  useEffect(() => {
    wake()
  }, [speed, paused, reduced, wake])

  useEffect(() => {
    const node = stageRef.current
    const m = sim.current
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
      m.visible = entries[entries.length - 1]?.isIntersecting ?? true
      if (m.visible) wake()
    })
    if (node) io?.observe(node)
    const onVisibility = () => {
      if (!document.hidden) wake()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      io?.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      cancelAnimationFrame(m.raf)
      m.raf = 0
    }
  }, [wake])

  const draw = (): number => {
    const st = live.current
    const chosen = st.pickWinner?.(st.segments)
    if (typeof chosen === 'number' && chosen >= 0 && chosen < st.segments.length) return chosen
    const total = st.segments.reduce((a, g) => a + Math.max(0, g.weight ?? 1), 0) || 1
    let roll = Math.random() * total
    const at = st.segments.findIndex((g) => (roll -= Math.max(0, g.weight ?? 1)) < 0)
    return at < 0 ? st.segments.length - 1 : at
  }

  const launch = (velocity: number, dir: number, ramp: number) => {
    const m = sim.current
    const st = live.current
    if (m.mode === 'spin') return
    const winner = draw()
    const span = st.spans[winner]
    const w = span.a0 + (span.a1 - span.a0) * (0.2 + 0.6 * Math.random())
    setMessage(null)
    setWon(null)
    setCopy('idle')
    setSpinning(true)
    setAnnounce('Spinning')
    const A0 = m.A % 360
    m.A = A0
    const target = mod360(-w)
    if (st.reduced) {
      m.A = A0 + dir * mod360(dir * (target - A0))
      m.plan = { A0, dir, D: 0, T: 1, t: 1, table: new Float32Array(2), winner }
      m.mode = 'idle'
      paint()
      finish()
      return
    }
    const delta0 = mod360(dir * (target - A0))
    const v0 = Math.max(120, velocity)
    const natural = (v0 * 5.2) / 3
    const turns = Math.max(2, Math.round((natural - delta0) / 360))
    const D = delta0 + 360 * turns
    const T = clamp((3 * D) / v0, 3.6, 7.5)
    m.plan = { A0, dir, D, T, t: 0, table: curveTable(ramp), winner }
    m.mode = 'spin'
    m.locked = false
    wake()
  }

  const locked = once && won !== null
  const blocked = spinning || locked

  const startWind = () => {
    const m = sim.current
    if (blocked || m.mode === 'spin' || m.mode === 'wind') return
    m.mode = 'wind'
    m.charge = 0
    m.windFrom = m.A
    m.handled = true
    setWinding(true)
    setMessage(null)
    wake()
  }

  const releaseWind = () => {
    const m = sim.current
    if (m.mode !== 'wind') return
    const charge = m.charge
    m.charge = 0
    m.mode = 'idle'
    setWinding(false)
    launch(charge < 0.06 ? 640 : 420 + 1100 * charge, 1, 0.05)
  }

  const onHubPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    startWind()
  }

  const onHubKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    if (!e.repeat) startWind()
  }

  const onHubKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    sim.current.handled = false
    releaseWind()
  }

  const onHubClick = () => {
    const m = sim.current
    if (m.handled) {
      m.handled = false
      return
    }
    if (blocked) return
    launch(640, 1, 0.05)
  }

  const angleAt = (clientX: number, clientY: number) => {
    const r = stageRef.current?.getBoundingClientRect()
    if (!r) return 0
    return (Math.atan2(clientX - (r.left + r.width / 2), -(clientY - (r.top + r.height / 2))) * 180) / Math.PI
  }

  const onWheelDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const m = sim.current
    if (blocked || m.mode !== 'idle' || (e.pointerType === 'mouse' && e.button !== 0)) return
    const a = angleAt(e.clientX, e.clientY)
    m.mode = 'drag'
    m.drag = { a0: a, A0: m.A, samples: [{ t: performance.now(), A: m.A }], moved: false, lastAngle: a, total: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
    setMessage(null)
    wake()
  }

  const onWheelMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const m = sim.current
    const d = m.drag
    if (m.mode !== 'drag' || !d) return
    const a = angleAt(e.clientX, e.clientY)
    d.total += wrap180(a - d.lastAngle)
    d.lastAngle = a
    if (Math.abs(d.total) > 2) d.moved = true
    m.A = d.A0 + d.total
    const now = performance.now()
    d.samples.push({ t: now, A: m.A })
    while (d.samples.length > 2 && now - d.samples[0].t > 100) d.samples.shift()
    paint()
  }

  const onWheelUp = () => {
    const m = sim.current
    const d = m.drag
    if (m.mode !== 'drag' || !d) return
    m.drag = null
    m.mode = 'idle'
    const first = d.samples[0]
    const last = d.samples[d.samples.length - 1]
    const omega = ((last.A - first.A) / Math.max(16, last.t - first.t)) * 1000
    if (!d.moved) return
    if (Math.abs(omega) < 150) {
      setMessage(words.weak)
      return
    }
    launch(Math.min(1800, Math.abs(omega)), omega >= 0 ? 1 : -1, 0)
  }

  const prize = won !== null ? segments[won] : null
  const copyCode = async () => {
    if (!prize?.code) return
    try {
      await navigator.clipboard.writeText(prize.code)
      setCopy('copied')
      setAnnounce('Code copied')
    } catch {
      setCopy('failed')
      setAnnounce('Copy failed')
    }
    later(() => setCopy('idle'), 1800)
  }

  const wheelLabel = `${label}. ${segments.map((g, i) => `${g.label}, ${Math.round(chances[i] * 100)} percent`).join('; ')}`
  const rootStyle = { ...(accent ? { '--accent': accent } : null), ...style } as CSSProperties
  const hubLabel = locked ? words.done : words.spin

  return (
    <div className={[s.root, className].filter(Boolean).join(' ')} style={rootStyle} role="group" aria-label={label}>
      <div ref={stageRef} className={s.stage}>
        <div ref={pointerRef} className={s.pointer} aria-hidden="true">
          <svg viewBox="0 0 28 40">
            <path d="M14 39C14 39 3 25 3 14a11 11 0 0 1 22 0c0 11-11 25-11 25Z" fill="currentColor" />
            <circle cx="14" cy="14" r="4" fill="var(--accent-foreground)" />
          </svg>
        </div>
        <div ref={wheelRef} className={s.wheel} role="img" aria-label={wheelLabel} onPointerDown={onWheelDown} onPointerMove={onWheelMove} onPointerUp={onWheelUp} onPointerCancel={onWheelUp}>
          <svg className={s.face} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
            <circle className={s.rim} cx={C} cy={C} r={C - 0.5} />
            <circle className={s.rimInner} cx={C} cy={C} r={FACE + 2} />
            {segments.map((g, i) => {
              const { a0, a1 } = spans[i]
              const p0 = point(a0, FACE)
              const p1 = point(a1, FACE)
              const mid = (a0 + a1) / 2
              const arc = ((a1 - a0) * Math.PI * 120) / 180
              const isWon = won === i && !spinning
              return (
                <g key={g.id ?? g.label}>
                  <path className={s.slice} data-tone={i % 2 ? 'odd' : 'even'} data-featured={!!g.featured} data-won={isWon} d={`M${C} ${C}L${p0.x.toFixed(2)} ${p0.y.toFixed(2)}A${FACE} ${FACE} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}Z`} />
                  {arc >= 18 && (
                    <text className={s.text} data-featured={!!g.featured} data-won={isWon} x={C + 178} y={C} textAnchor="end" transform={`rotate(${(mid - 90).toFixed(2)} ${C} ${C})`}>{g.label}</text>
                  )}
                </g>
              )
            })}
            {spans.map((span, i) => {
              const p = point(span.a0, FACE + 11)
              return <circle key={`peg${i}`} className={s.peg} cx={p.x.toFixed(2)} cy={p.y.toFixed(2)} r={5} />
            })}
          </svg>
        </div>
        <svg className={s.charge} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
          <circle className={s.chargeTrack} cx={C} cy={C} r={CHARGE_R} />
          <circle ref={chargeRef} className={s.chargeFill} cx={C} cy={C} r={CHARGE_R} strokeDasharray={CHARGE_LEN} strokeDashoffset={CHARGE_LEN} opacity={winding ? 1 : 0} />
        </svg>
        <button
          type="button"
          className={s.hub}
          aria-label={locked ? words.done : `${words.spin} the wheel`}
          aria-disabled={blocked}
          onPointerDown={onHubPointerDown}
          onPointerUp={releaseWind}
          onPointerCancel={releaseWind}
          onKeyDown={onHubKeyDown}
          onKeyUp={onHubKeyUp}
          onClick={onHubClick}
        >
          {hubLabel}
        </button>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {prize && !spinning ? (
          <motion.div
            key="reward"
            className={s.reward}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -160, scale: 0.5 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }}
            transition={reduced ? { duration: duration.standard, ease: easing.standard } : spring.playful}
          >
            <h3 className={s.prize}>{prize.label}</h3>
            {prize.detail && <p className={s.detail}>{prize.detail}</p>}
            {description && <p className={s.detail}>{description}</p>}
            {prize.code && (
              <div className={s.code}>
                <span>{prize.code}</span>
                <Button size="sm" variant="secondary" onClick={copyCode}>
                  {copy === 'copied' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                  {copy === 'copied' ? words.copied : copy === 'failed' ? words.copyFailed : words.copy}
                </Button>
              </div>
            )}
            {!once && (
              <div className={s.actions}>
                <Button size="sm" onClick={() => launch(640, 1, 0.05)}>{words.again}</Button>
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div key="copy" className={s.copy} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }} transition={{ duration: duration.standard, ease: easing.enter }}>
            <h3 className={s.title}>{title}</h3>
            <p className={s.hint}>{spinning ? 'Spinning' : (message ?? words.hint)}</p>
            {description && !spinning && <p className={s.hint}>{description}</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {showOdds && (
        <ul className={s.odds} aria-label={words.odds}>
          {segments.map((g, i) => (
            <li key={g.id ?? g.label} data-won={won === i && !spinning}>
              <span>{g.label}</span>
              <span>{Math.round(chances[i] * 100)}%</span>
            </li>
          ))}
        </ul>
      )}
      <span className={s.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}
