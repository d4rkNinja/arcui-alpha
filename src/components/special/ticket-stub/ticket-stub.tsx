'use client'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import styles from './ticket-stub.module.css'

export interface TicketStubProps {
  /** The main ticket body. Defaults to a sample conference ticket. */
  children?: ReactNode
  /** The stub right of the perforation. Defaults to a sample seat. */
  stub?: ReactNode
  /** Controlled torn state. Setting it back to false puts a fresh stub on; setting it to true tears it off. */
  torn?: boolean
  /** Initial state when uncontrolled. */
  defaultTorn?: boolean
  /** Called once the stub comes off. */
  onTornChange?: (torn: boolean) => void
  /** Stub width in px. */
  stubWidth?: number
  /** Accessible name of the stub control. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. Set --ticket-paper to change the paper color. */
  style?: CSSProperties
}

const STEPS = 24
/** Fixed ragged offsets so the torn edge looks the same on every render. */
const jag = Array.from({ length: STEPS + 1 }, (_, i) => 1 + ((Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1) * 5))

function tornPath(progress: number): string {
  const points = ['100% 0%', '100% 100%', '0px 100%']
  for (let i = STEPS; i >= 0; i -= 1) {
    const y = (i / STEPS) * 100
    points.push(`${y / 100 < progress ? jag[i].toFixed(1) : 0}px ${y.toFixed(1)}%`)
  }
  return `polygon(${points.join(',')})`
}

function DefaultBody() {
  return (
    <div className={styles.sample}>
      <div className={styles.sampleTop}>
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path d="M3 17V10a7 7 0 0 1 14 0v7M6.5 17v-6.5a3.5 3.5 0 0 1 7 0V17" stroke="var(--accent)" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className={styles.date}>Oct 14, 2026</span>
      </div>
      <div className={styles.titleBlock}>
        <p className={styles.title}>Arc Conf</p>
        <p className={styles.venue}>Teatro Tivoli, Lisbon</p>
      </div>
      <dl className={styles.meta}>
        <div><dt>Guest</dt><dd>Emma Collins</dd></div>
        <div><dt>Doors</dt><dd>18:30</dd></div>
      </dl>
    </div>
  )
}

function DefaultStub() {
  return (
    <div className={styles.sampleStub}>
      <span className={styles.hint}>Pull down</span>
      <span className={styles.seat}>Row F</span>
      <span className={styles.seat}>Seat 12</span>
    </div>
  )
}

/** An event ticket with a perforated stub. Pull the stub down and it tears off along the dotted line, then falls away. */
export function TicketStub({
  children = <DefaultBody />, stub = <DefaultStub />, torn, defaultTorn = false, onTornChange,
  stubWidth = 104, label = 'Tear off stub', className, style,
}: TicketStubProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(defaultTorn)
  const isTorn = torn ?? inner
  const [gone, setGone] = useState(isTorn)
  const [status, setStatus] = useState('')
  const tear = useMotionValue(0)
  const bend = useMotionValue(0)
  const drop = useMotionValue(0)
  const spin = useMotionValue(0)
  const fade = useMotionValue(1)
  const clip = useTransform(tear, tornPath)
  const pivot = useTransform(tear, (v) => v)
  const rot = useTransform([bend, spin], ([a, b]: number[]) => a + b)
  const busy = useRef(false)
  const drag = useRef<{ id: number; x: number; y: number; t: number; v: number } | null>(null)
  const stubRef = useRef<HTMLDivElement>(null)
  const notify = useRef(onTornChange)
  notify.current = onTornChange

  const finish = useCallback(async (velocity = 0) => {
    if (busy.current) return
    busy.current = true
    if (reduced) {
      await animate(fade, 0, { duration: duration.fast })
    } else {
      const rush = velocity > 1.2 ? 0.6 : 1
      await Promise.all([
        animate(tear, 1, { duration: duration.considered * rush, ease: easing.exit }),
        animate(bend, 30, { duration: duration.considered * rush, ease: easing.exit }),
      ])
      await Promise.all([
        animate(drop, 260, { duration: duration.considered * 2, ease: easing.exit }),
        animate(spin, 46, transitions.gesture),
        animate(fade, 0, { duration: duration.considered * 1.5, ease: easing.standard, delay: duration.standard }),
      ])
    }
    setGone(true)
    setInner(true)
    setStatus('Stub torn off')
    notify.current?.(true)
    busy.current = false
  }, [reduced, tear, bend, drop, spin, fade])

  useEffect(() => {
    if (isTorn && !gone && !busy.current) void finish()
    if (!isTorn && gone) {
      tear.set(0); bend.set(0); drop.set(0); spin.set(0); fade.set(0)
      setGone(false)
      setStatus('New ticket ready')
      void animate(fade, 1, { duration: duration.standard, ease: easing.enter })
    }
  }, [isTorn, gone, finish, tear, bend, drop, spin, fade])

  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (busy.current || (e.pointerType === 'mouse' && e.button !== 0)) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, v: 0 }
  }
  const floor = useRef(0)
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || busy.current) return
    const height = stubRef.current?.offsetHeight ?? 160
    const dist = (e.clientY - d.y) + Math.max(0, e.clientX - d.x) * 0.5
    const next = clamp(floor.current + dist / (height * 0.9), floor.current, 1)
    const dt = Math.max(1, e.timeStamp - d.t)
    d.v = (next - tear.get()) / dt * 16
    d.t = e.timeStamp
    tear.set(next)
    if (!reduced) void animate(bend, next * 26, transitions.press)
    if (next >= 1) { drag.current = null; void finish(2) }
  }
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (busy.current) return
    const now = tear.get()
    if (now > 0.6 || d.v > 0.04) { void finish(d.v * 30); return }
    const rest = now * 0.3
    floor.current = rest
    void animate(tear, rest, transitions.spring)
    void animate(bend, rest * 26, transitions.spring)
  }
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void finish() }
  }

  useEffect(() => { if (!gone) floor.current = 0 }, [gone])

  const rootStyle = { '--stub-w': `${stubWidth}px`, ...style } as CSSProperties
  return (
    <div className={cx(styles.root, className)} style={rootStyle}>
      <div className={styles.body}>{children}</div>
      {!gone && (
        <motion.div
          ref={stubRef}
          className={styles.stub}
          role="button"
          tabIndex={0}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onKeyDown={onKey}
          style={{ originX: 0, originY: pivot, rotate: rot, y: drop, opacity: fade, clipPath: reduced ? undefined : clip }}
        >
          <span className={styles.perf} aria-hidden="true" />
          <div className={styles.stubContent}>{stub}</div>
          <span className={styles.visuallyHidden}>{`, ${label}`}</span>
        </motion.div>
      )}
      <span className={styles.visuallyHidden} role="status" aria-live="polite">{status}</span>
    </div>
  )
}

/** Preview with the New ticket control from the reference. */
export function TicketStubDemo(props: TicketStubProps) {
  const [torn, setTorn] = useState(props.torn ?? props.defaultTorn ?? false)
  return (
    <div className={styles.demo}>
      <TicketStub {...props} torn={torn} onTornChange={(v) => { setTorn(v); props.onTornChange?.(v) }} />
      <Button size="sm" variant="ghost" onClick={() => setTorn(false)}>
        <RotateCcw size={14} aria-hidden="true" /> New ticket
      </Button>
    </div>
  )
}
