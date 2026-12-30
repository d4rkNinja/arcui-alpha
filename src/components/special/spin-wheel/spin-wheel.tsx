'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Copy } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { iconSize, duration, easing, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp } from '../../../utilities/cx'
import { collapse, defocus } from '../../../design-system/motion/presets'
import { Button } from '../../actions/button/button'
import { POINTER_PATH } from './spin-wheel-art'
import s from './spin-wheel.module.css'

export interface PrizeSegment {
  /** Stable id. Falls back to the label. */
  id?: string
  /** Text printed on the slice. About 14 characters fit. */
  label: string
  /** Sentence shown in the result row. */
  detail?: string
  /** Code the winner can copy from the result row. */
  code?: string
  /** Relative chance of winning. Counts as 1 when left out. */
  weight?: number
  /** Marks the rarest prize, which takes the accent colour. */
  featured?: boolean
}

export interface PrizeWheelLabels {
  /** Text on the draw button. */
  spin?: string
  /** Button that draws again from the result row. */
  again?: string
  /** Draw button text after the single allowed draw has been used. */
  done?: string
  /** Copy button text. */
  copy?: string
  /** Copy button text just after a successful copy. */
  copied?: string
  /** Copy button text when the clipboard refuses. */
  copyFailed?: string
  /** Name of the chances list. */
  odds?: string
  /** How-to line shown before the first spin. */
  hint?: string
  /** Line shown after a flick that was too slow to count. */
  weak?: string
}

export interface SpinWheelProps {
  /** Prizes in clockwise order from the pointer, two to twelve. */
  segments?: PrizeSegment[]
  /** Heading under the wheel before a spin. */
  title?: string
  /** Extra line under the hint or the result. */
  description?: string
  /** Visible words, for translation. */
  labels?: PrizeWheelLabels
  /** Returns the winning index at the start of a spin, for a result your server already drew. Without it the browser draws by weight. */
  pickWinner?: (segments: PrizeSegment[]) => number
  /** Called once when the wheel stops on a prize. */
  onResult?: (segment: PrizeSegment, index: number) => void
  /** Allows only one draw. */
  once?: boolean
  /** Equal slices, or slices sized by weight. */
  sizing?: 'equal' | 'weight'
  /** Lists every prize with its chance beside the wheel. */
  showOdds?: boolean
  /** Scales the slow drift before a spin. 0 keeps the wheel still. */
  speed?: number
  /** Stops the drift. A spin the visitor starts still runs to the end. */
  paused?: boolean
  /** Colour of the pointer, the featured prize, the wind-up ring and the winning slice. */
  accent?: string
  /** Accessible name of the whole component. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

const sample: PrizeSegment[] = [
  { label: '10% off', detail: 'Ten percent off your next invoice', code: 'REF-10OFF', weight: 24 },
  { label: 'Free month', detail: 'One month of your current plan', code: 'REF-MONTH', weight: 14 },
  { label: '5 extra seats', detail: 'Five more seats until your renewal', code: 'REF-SEATS', weight: 16 },
  { label: 'Double storage', detail: 'Twice the storage for three months', code: 'REF-STORE', weight: 16 },
  { label: '25% off', detail: 'A quarter off your next invoice', code: 'REF-25OFF', weight: 8 },
  { label: 'Setup call', detail: 'A 45 minute onboarding call for your team', code: 'REF-CALL', weight: 12 },
  { label: '15% off', detail: 'Fifteen percent off your next invoice', code: 'REF-15OFF', weight: 18 },
  { label: 'A year free', detail: 'Twelve months of your current plan', code: 'REF-YEAR', weight: 1, featured: true },
]

const defaultLabels: Required<PrizeWheelLabels> = {
  spin: 'Spin',
  again: 'Spin again',
  done: 'Spun',
  copy: 'Copy code',
  copied: 'Copied',
  copyFailed: 'Copy failed',
  odds: 'Chances',
  hint: 'Flick the wheel, or hold Spin and let go.',
  weak: 'That swipe was too soft to count. Try a quicker one.',
}

const SIZE = 440
const C = SIZE / 2
const FACE = 196
/** Where the pointer sits, in degrees clockwise from the top. */
const TAG_DEG = 0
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

/** A prize wheel with a hub button and a flexing pointer. Flick the wheel or hold the hub to charge a throw. The winner is picked first, then the wheel settles on that slice and the result appears underneath. */
export function SpinWheel({
  segments = sample,
  title = 'Referral reward',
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
  label = 'Referral prize wheel',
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
  const [oddsOpen, setOddsOpen] = useState(false)
  const oddsId = useId()

  const stageRef = useRef<HTMLDivElement>(null)
  const wheelRef = useRef<HTMLDivElement>(null)
  const pointerRef = useRef<HTMLDivElement>(null)
  const chargeRef = useRef<HTMLSpanElement>(null)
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
    const bar = chargeRef.current
    if (bar) {
      const v = `scale(${(0.001 + m.charge * 0.999).toFixed(3)})`
      put(bar, 'transform', v, (e) => { (e as HTMLElement).style.transform = v })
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
      const phi = wrap180(span.a0 + m.A - TAG_DEG)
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
    setAnnounce(`The wheel stopped on ${g.label}${g.code ? `. Code ${g.code.split('').join(' ')}` : ''}`)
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
    setAnnounce('The wheel is turning')
    const A0 = m.A % 360
    m.A = A0
    const target = mod360(TAG_DEG - w)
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
      setAnnounce('Code copied to the clipboard')
    } catch {
      setCopy('failed')
      setAnnounce('The clipboard refused the code')
    }
    later(() => setCopy('idle'), 1800)
  }

  const wheelLabel = `${label}. ${segments.map((g, i) => `${g.label}, ${Math.round(chances[i] * 100)} percent`).join('; ')}`
  const rootStyle = { ...(accent ? { '--accent': accent } : null), ...style } as CSSProperties
  const hubLabel = locked ? words.done : words.spin

  return (
    <div data-house className={[s.root, className].filter(Boolean).join(' ')} style={rootStyle} role="group" aria-label={label}>
      <div className={s.layout}>
        <div ref={stageRef} className={s.stage}>
          <div ref={pointerRef} className={s.pointer} aria-hidden="true">
            <svg viewBox="0 0 24 36">
              <path d={POINTER_PATH} fill="currentColor" />
            </svg>
          </div>
          <div ref={wheelRef} className={s.wheel} role="img" aria-label={wheelLabel} onPointerDown={onWheelDown} onPointerMove={onWheelMove} onPointerUp={onWheelUp} onPointerCancel={onWheelUp}>
            <svg className={s.face} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
              <circle className={s.rim} cx={C} cy={C} r={C - 1} />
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
                      <text className={s.text} data-featured={!!g.featured} data-won={isWon} x={C + 182} y={C} textAnchor="end" transform={`rotate(${(mid - 90).toFixed(2)} ${C} ${C})`}>{g.label}</text>
                    )}
                  </g>
                )
              })}
              {spans.map((span, i) => {
                const p = point(span.a0, (C + FACE) / 2)
                return <circle key={`peg${i}`} className={s.peg} cx={p.x.toFixed(2)} cy={p.y.toFixed(2)} r={5} />
              })}
            </svg>
          </div>
          <button
            type="button"
            className={s.draw}
            data-winding={winding}
            aria-label={locked ? words.done : `${words.spin} for a prize`}
            aria-disabled={blocked}
            onPointerDown={onHubPointerDown}
            onPointerUp={releaseWind}
            onPointerCancel={releaseWind}
            onKeyDown={onHubKeyDown}
            onKeyUp={onHubKeyUp}
            onClick={onHubClick}
          >
            <span ref={chargeRef} className={s.drawFill} aria-hidden="true" />
            <span className={s.drawText}>{hubLabel}</span>
          </button>
        </div>
        <section className={s.result} aria-label={title}>
          <AnimatePresence mode="wait" initial={false}>
            {prize && !spinning ? (
              <motion.div
                key="reward"
                className={s.reward}
                data-card
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: -28, scale: 0.94, filter: defocus() }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
                exit={{ opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }}
                transition={reduced ? { duration: duration.standard, ease: easing.standard } : spring.playful}
              >
                <h4 className={s.prize}>{prize.label}</h4>
                {prize.detail && <p className={s.hint}>{prize.detail}</p>}
                {description && <p className={s.hint}>{description}</p>}
                <div className={s.actions}>
                  {prize.code && (
                    <Button onClick={copyCode} aria-label={copy === 'idle' ? `${words.copy} ${prize.code}` : undefined}>
                      {copy === 'copied' ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}
                      {copy === 'copied' ? words.copied : copy === 'failed' ? words.copyFailed : <span className={s.code}>{prize.code}</span>}
                    </Button>
                  )}
                  {!once && <Button variant="ghost" onClick={() => launch(640, 1, 0.05)}>{words.again}</Button>}
                </div>
              </motion.div>
            ) : (
              <motion.div key="copy" className={s.reward} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }} transition={{ duration: duration.standard, ease: easing.enter }}>
                <h3 className={s.heading}>{spinning ? 'Spinning' : title}</h3>
                <p className={s.hint}>{spinning ? 'The wheel is turning' : (message ?? words.hint)}</p>
                {description && !spinning && <p className={s.hint}>{description}</p>}
              </motion.div>
            )}
          </AnimatePresence>
        </section>
        {showOdds && (
          <div className={s.details}>
            <button type="button" className={s.summary} aria-expanded={oddsOpen} aria-controls={oddsId} onClick={() => setOddsOpen((v) => !v)}>
              {words.odds}<ChevronDown size={iconSize.sm} aria-hidden="true" />
            </button>
            <AnimatePresence initial={false}>
              {oddsOpen && (
                <motion.div key="odds" id={oddsId} className={s.oddsClip} {...collapse}>
                  <ul className={s.odds} aria-label={words.odds}>
                    {segments.map((g, i) => (
                      <li key={g.id ?? g.label} data-won={won === i && !spinning} style={{ '--share': Math.round(chances[i] * 100) } as CSSProperties}>
                        <span className={s.oddsName}>{g.label}</span>
                        <span className={s.track} aria-hidden="true"><span className={s.bar} /></span>
                        <span className={s.oddsValue}>{Math.round(chances[i] * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
      <span className={s.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}

/** A referral reward draw. The wheel is parked until someone flicks it or holds Spin. */
export function SpinWheelDemo() {
  return (
    <div data-house className={s.demo}>
      <SpinWheel speed={0} showOdds />
      <p className={s.demoNote}>Sample draw. Codes are not redeemable.</p>
    </div>
  )
}
