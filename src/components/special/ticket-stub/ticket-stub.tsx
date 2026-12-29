'use client'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ChevronDown, Layers, RotateCcw } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import styles from './ticket-stub.module.css'

export interface TicketStubProps {
  /** The main ticket body. Defaults to a sample conference ticket. */
  children?: ReactNode
  /** The stub beside the body, past the perforation. Defaults to a sample row and seat. */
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

const STEPS = 20
/** Fixed ragged offsets so the torn edge looks the same on every render. */
const jag = Array.from({ length: STEPS + 1 }, (_, i) => (Math.abs(Math.sin((i + 1) * 12.9898) * 43758.5453) % 1) * 5)

/** The part above the tear has come away: its left edge is ragged and it can bend. */
function flapPath(progress: number): string {
  if (progress <= 0) return 'polygon(0% 0%, 0% 0%, 0% 0%)'
  const rows = Math.ceil(progress * STEPS)
  const edge = Array.from({ length: rows + 1 }, (_, i) => `${jag[rows - i].toFixed(1)}px ${(Math.min(progress, (rows - i) / STEPS) * 100).toFixed(1)}%`)
  return `polygon(100% 0%, 100% ${(progress * 100).toFixed(1)}%, ${edge.join(',')})`
}

/** The part below the tear is still attached. */
const heldPath = (progress: number) => (progress <= 0 ? 'none' : `inset(${(progress * 100).toFixed(1)}% 0 0 0)`)

function DefaultBody() {
  return (
    <div className={styles.sample}>
      <div className={styles.band}>
        <Layers className={styles.mark} size={iconSize.lg} aria-hidden="true" />
        <span className={styles.when}>May 12, 2027</span>
      </div>
      <div className={styles.heading}>
        <span className={styles.title}>Design Systems Day</span>
        <span className={styles.place}>Pier 4 Studio, Porto</span>
      </div>
      <dl className={styles.ledger}>
        <div><dt>Guest</dt><dd>Noor Haddad</dd></div>
        <div><dt>Doors</dt><dd>09:30</dd></div>
      </dl>
    </div>
  )
}

function DefaultStub() {
  return (
    <div className={styles.sampleStub}>
      <span className={styles.hint}>Pull down<ChevronDown size={iconSize.sm} aria-hidden="true" /></span>
      <span className={styles.seat}>Row C<br />Seat 8</span>
    </div>
  )
}

/** A ticket with a tear-off stub. Pull the stub down or away and it tears along the perforation, then drops. Enter or Space tears it too. */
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
  const flapClip = useTransform(tear, flapPath)
  const heldClip = useTransform(tear, heldPath)
  const pivot = useTransform(tear, (v) => v)
  const rot = useTransform([bend, spin], ([a, b]: number[]) => a + b)
  const busy = useRef(false)
  const drag = useRef<{ id: number; x: number; y: number; t: number; v: number } | null>(null)
  const stubRef = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLDivElement>(null)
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
        animate(bend, 14, { duration: duration.considered * rush, ease: easing.exit }),
      ])
      await Promise.all([
        animate(drop, 260, { duration: duration.considered * 2, ease: easing.exit }),
        animate(spin, 24, transitions.gesture),
        animate(fade, 0, { duration: duration.considered * 1.5, ease: easing.standard, delay: duration.standard }),
      ])
    }
    // The focused stub is about to leave, so the ticket takes focus instead of losing it to the page.
    if (document.activeElement === stubRef.current) root.current?.focus({ preventScroll: true })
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
    const height = stubRef.current?.offsetHeight || 200
    const dist = Math.max(0, e.clientY - d.y) + Math.max(0, e.clientX - d.x) * 0.6
    const next = clamp(floor.current + dist / (height * 0.9), floor.current, 1)
    const dt = Math.max(1, e.timeStamp - d.t)
    d.v = (next - tear.get()) / dt * 16
    d.t = e.timeStamp
    tear.set(next)
    if (!reduced) void animate(bend, next * 12, transitions.press)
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
    void animate(bend, reduced ? 0 : rest * 12, transitions.spring)
  }
  const onKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); void finish() }
  }

  useEffect(() => { if (!gone) floor.current = 0 }, [gone])

  const rootStyle = { '--stub-w': `${stubWidth}px`, ...style } as CSSProperties
  return (
    <div ref={root} tabIndex={-1} className={cx(styles.root, className)} style={rootStyle} data-torn={gone || undefined} data-house>
      <div className={styles.body}>{children}</div>
      <div className={styles.slot}>
        {!gone && (
          <>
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
              style={{ y: drop, opacity: fade, clipPath: reduced ? 'none' : heldClip }}
            >
              <div className={styles.stubContent}>{stub}</div>
              <span className={styles.visuallyHidden}>{`, ${label}`}</span>
            </motion.div>
            {!reduced && (
              <motion.div className={styles.flap} aria-hidden="true" style={{ originX: 0, originY: pivot, rotate: rot, y: drop, opacity: fade, clipPath: flapClip }}>
                <div className={styles.stubContent}>{stub}</div>
              </motion.div>
            )}
          </>
        )}
      </div>
      <span className={styles.visuallyHidden} role="status" aria-live="polite">{status}</span>
    </div>
  )
}

/** Sample ticket with the button that puts a fresh stub back on. */
export function TicketStubDemo(props: TicketStubProps) {
  const [torn, setTorn] = useState(props.torn ?? props.defaultTorn ?? false)
  return (
    <div className={styles.demo} data-house>
      <TicketStub {...props} torn={torn} onTornChange={(v) => { setTorn(v); props.onTornChange?.(v) }} />
      <div className={styles.foot}>
        <span>{torn ? 'Checked in. Sample ticket.' : 'Sample ticket'}</span>
        <Button size="sm" variant="ghost" disabled={!torn} onClick={() => setTorn(false)}>
          <RotateCcw size={iconSize.sm} aria-hidden="true" /> New ticket
        </Button>
      </div>
    </div>
  )
}
