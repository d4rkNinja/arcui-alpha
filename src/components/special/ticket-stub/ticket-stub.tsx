'use client'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import styles from './ticket-stub.module.css'

export interface TicketStubProps {
  /** The main ticket body. Defaults to a sample seed swap ticket. */
  children?: ReactNode
  /** The stub under the body, separated by a dashed line. Defaults to a sample raffle number. */
  stub?: ReactNode
  /** Controlled torn state. Setting it back to false puts a fresh stub on; setting it to true tears it off. */
  torn?: boolean
  /** Initial state when uncontrolled. */
  defaultTorn?: boolean
  /** Called once the stub comes off. */
  onTornChange?: (torn: boolean) => void
  /** Stub height in px. */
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
  const points = ['0% 100%', '100% 100%', '100% 0px']
  for (let i = STEPS; i >= 0; i -= 1) {
    const x = (i / STEPS) * 100
    points.push(`${x.toFixed(1)}% ${x / 100 < progress ? jag[i].toFixed(1) : 0}px`)
  }
  return `polygon(${points.join(',')})`
}

function DefaultBody({ action }: { action?: ReactNode }) {
  return (
    <div className={styles.sample}>
      <div className={styles.band}>
        <span className={styles.title}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 3h12v14H4Z" />
            <path d="M4 7h12" />
            <path d="M10 15v-4" />
            <path d="M10 12c0-2 1.2-3 3.4-3 0 2-1.2 3-3.4 3Z" />
          </svg>
          Autumn seed swap
        </span>
        {action}
      </div>
      <dl className={styles.ledger}>
        <div><dt>Holder</dt><dd>Odalys Fenwick</dd></div>
        <div><dt>Date</dt><dd>Sat 10 Oct 2026, doors 10:00</dd></div>
        <div><dt>Place</dt><dd>Long Meadow hall, gate 3</dd></div>
        <div><dt>Bring</dt><dd>Three labelled packets</dd></div>
      </dl>
    </div>
  )
}

function DefaultStub() {
  return (
    <div className={styles.sampleStub}>
      <span className={styles.seat}>Raffle entry</span>
      <span className={styles.number}>0418</span>
      <span className={styles.hint}>Detach to enter the 15:30 draw</span>
    </div>
  )
}

/** A swap day ticket with a raffle stub under the body. Drag along the stub, to the right and down, and it tears off along the dashed line, then drops away. Enter or Space tears it too. */
export function TicketStub({
  children = <DefaultBody />, stub = <DefaultStub />, torn, defaultTorn = false, onTornChange,
  stubWidth = 88, label = 'Tear off stub', className, style,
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
  const rot = useTransform([bend, spin], ([a, b]: number[]) => -(a + b))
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
    setStatus('Raffle stub torn off')
    notify.current?.(true)
    busy.current = false
  }, [reduced, tear, bend, drop, spin, fade])

  useEffect(() => {
    if (isTorn && !gone && !busy.current) void finish()
    if (!isTorn && gone) {
      tear.set(0); bend.set(0); drop.set(0); spin.set(0); fade.set(0)
      setGone(false)
      setStatus('Fresh ticket attached')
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
    const width = stubRef.current?.offsetWidth ?? 320
    const dist = (e.clientX - d.x) + Math.max(0, e.clientY - d.y) * 0.5
    const next = clamp(floor.current + dist / (width * 0.8), floor.current, 1)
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

  const rootStyle = { '--stub-h': `${stubWidth}px`, ...style } as CSSProperties
  return (
    <div className={cx(styles.root, className)} style={rootStyle} data-torn={gone || undefined} data-house>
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
          style={{ originX: pivot, originY: 0, rotate: rot, y: drop, opacity: fade, clipPath: reduced ? undefined : clip }}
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

/** Ticket with the button that puts a fresh stub back on in the ticket header. */
export function TicketStubDemo(props: TicketStubProps) {
  const [torn, setTorn] = useState(props.torn ?? props.defaultTorn ?? false)
  const action = (
    <Button size="sm" variant="ghost" onClick={() => setTorn(false)}>
      <RotateCcw size={iconSize.sm} aria-hidden="true" /> New ticket
    </Button>
  )
  return (
    <div className={styles.demo} data-house>
      <TicketStub {...props} torn={torn} onTornChange={(v) => { setTorn(v); props.onTornChange?.(v) }}>
        {props.children ?? <DefaultBody action={action} />}
      </TicketStub>
    </div>
  )
}
