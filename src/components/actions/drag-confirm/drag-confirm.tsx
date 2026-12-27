'use client'
import { animate, motion, useMotionValue, useMotionValueEvent, useSpring, useTransform, useVelocity, type AnimationPlaybackControls } from 'motion/react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing, iconSize, scale, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { HOUSE_ROWS, PERFORATION_PATH, TICKET_PATH } from './drag-confirm-art'
import styles from './drag-confirm.module.css'

const CHEVRON = 'M6 6 L12 12 L6 18 M12 6 L18 12 L12 18'
const CHECK = 'M5 12.5 L7.5 15 L10 17.5 M10 17.5 L14.5 12.25 L19 7'

type Phase = 'idle' | 'pending' | 'done'

export interface DragConfirmProps {
  /** Instruction printed in the track. Also the accessible name of the slider. */
  label?: string
  /** Text beside the check once the action succeeds. It is also announced. */
  confirmedLabel?: string
  /** Replaces the instruction once the stub is past the tear line, so people know that letting go now confirms. */
  releaseLabel?: string
  /** Older name for `confirmedLabel`, kept so existing callers still work. */
  doneLabel?: string
  /** Text beside the spinner while the promise from onConfirm is pending. It is also announced. */
  pendingLabel?: string
  /** Replaces the instruction in the danger colour after the promise rejects, until the next slide. */
  errorLabel?: string
  /** Called once when a slide completes. Return a promise to get pending, success and error states. */
  onConfirm?: () => void | Promise<unknown>
  /** Share of the track the stub must pass for a release to confirm. The tear line marks it. */
  threshold?: number
  /** Milliseconds after success before the control goes back to idle. Leave out to stay confirmed. */
  resetAfter?: number
  /** Nudges the stub every few seconds while it is idle and untouched. Off with reduced motion. */
  hint?: boolean
  /** Dims the control and ignores pointer and keyboard input. */
  disabled?: boolean
  /** Extra class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** A key you drag along a track to confirm. Arrow keys move it, End confirms, and holding Space or Enter glides it to the end. */
export function DragConfirm({
  label = 'Slide to hold 2 seats',
  confirmedLabel,
  releaseLabel = 'Release to confirm',
  doneLabel,
  pendingLabel = 'Holding your seats',
  errorLabel = 'Seats not held, slide to retry',
  onConfirm,
  threshold = 0.9,
  resetAfter,
  hint = true,
  disabled = false,
  className,
  style,
}: DragConfirmProps) {
  const doneText = confirmedLabel ?? doneLabel ?? 'Seats held'
  const reduced = useReducedMotion()
  const describedBy = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const alive = useRef(true)
  const hold = useRef<AnimationPlaybackControls | null>(null)
  const phaseRef = useRef<Phase>('idle')
  const later = useTimeout()
  const [phase, setPhaseState] = useState<Phase>('idle')
  const [failed, setFailed] = useState(false)
  const [touched, setTouched] = useState(false)
  const thumbRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  /** The key's width plus the inset on both sides, measured so density and touch sizes work. */
  const [track, setTrack] = useState(0)
  const [percent, setPercent] = useState(0)
  const [armed, setArmed] = useState(false)
  const max = Math.max(0, width - track)
  const instant = transitions.instant

  const x = useMotionValue(0)
  const fillX = useSpring(x, { stiffness: spring.gentle.stiffness, damping: spring.gentle.damping })
  const fillShift = useTransform(fillX, (v) => v - width + track)
  const speed = useSpring(useVelocity(x), { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })
  const stretch = useTransform(speed, (v) => (reduced ? 1 : 1 + Math.min(Math.abs(v) / 5000, 0.16)))
  const labelOpacity = useTransform(x, (v) => 1 - Math.min(v / Math.max(max, 1), 1) * 0.75)

  const setPhase = useCallback((next: Phase) => {
    phaseRef.current = next
    setPhaseState(next)
  }, [])

  useLayoutEffect(() => {
    const node = rootRef.current
    if (!node) return
    const measure = () => {
      setWidth(node.offsetWidth)
      const thumb = thumbRef.current
      if (thumb) setTrack(thumb.offsetWidth + thumb.offsetLeft * 2)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  useMotionValueEvent(x, 'change', (v) => {
    const next = max > 0 ? Math.round(Math.min(Math.max(v / max, 0), 1) * 10) * 10 : 0
    setPercent((prev) => (prev === next ? prev : next))
    setArmed(max > 0 && v / max >= threshold)
  })

  const settle = useCallback(
    (to: number) => animate(x, to, reduced ? instant : transitions.gesture),
    [x, reduced, instant],
  )

  const reset = useCallback(() => {
    setPhase('idle')
    setFailed(false)
    settle(0)
  }, [setPhase, settle])

  const confirm = useCallback(async () => {
    if (phaseRef.current !== 'idle' || disabled) return
    setPhase('pending')
    setFailed(false)
    animate(x, max, reduced ? instant : transitions.spring)
    try {
      await onConfirm?.()
      if (!alive.current) return
      setPhase('done')
      if (resetAfter !== undefined) later(reset, resetAfter)
    } catch {
      if (!alive.current) return
      setFailed(true)
      setPhase('idle')
      settle(0)
    }
  }, [disabled, setPhase, x, max, reduced, instant, onConfirm, resetAfter, later, reset, settle])

  const idle = phase === 'idle' && !disabled

  useInterval(
    () => {
      if (phaseRef.current !== 'idle' || x.get() > 0) return
      animate(x, [0, 14, 0], { duration: duration.considered * 2, ease: easing.standard })
    },
    hint && idle && !touched && !reduced ? 4000 : null,
  )

  const onDragEnd = () => {
    if (!idle) return
    if (max > 0 && x.get() / max >= threshold) void confirm()
    else settle(0)
  }

  const cancelHold = () => {
    const current = hold.current
    if (!current) return
    hold.current = null
    current.stop()
    settle(0)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!idle) return
    setTouched(true)
    const step = (delta: number) => {
      const next = Math.min(Math.max(x.get() / Math.max(max, 1) + delta, 0), 1)
      if (next >= 1) void confirm()
      else animate(x, next * max, reduced ? instant : transitions.press)
    }
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        event.preventDefault()
        step(0.1)
        break
      case 'ArrowLeft':
      case 'ArrowDown':
        event.preventDefault()
        step(-0.1)
        break
      case 'PageUp':
        event.preventDefault()
        step(0.25)
        break
      case 'PageDown':
        event.preventDefault()
        step(-0.25)
        break
      case 'Home':
        event.preventDefault()
        settle(0)
        break
      case 'End':
        event.preventDefault()
        void confirm()
        break
      case 'Enter':
      case ' ': {
        event.preventDefault()
        if (event.repeat || hold.current) return
        if (reduced) {
          void confirm()
          return
        }
        const glide = animate(x, max, { duration: duration.considered * 4, ease: easing.inOut })
        hold.current = glide
        void glide.then(() => {
          if (hold.current !== glide) return
          hold.current = null
          void confirm()
        })
        break
      }
      default:
    }
  }

  const onKeyUp = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') cancelHold()
  }

  const status = phase === 'pending' ? pendingLabel : phase === 'done' ? doneText : failed ? errorLabel : ''
  const closed = `inset(0px 0px 0px ${Math.max(width - track, 0)}px round var(--radius-control))`
  const open = 'inset(0px 0px 0px 0px round var(--radius-control))'
  const move = reduced ? instant : transitions.morph
  const tear = track / 2 + Math.min(Math.max(threshold, 0), 1) * max

  return (
    <div
      ref={rootRef}
      data-house
      className={cx(styles.root, className)}
      style={style}
      data-phase={phase}
      data-disabled={disabled || undefined}
      data-armed={(armed && phase === 'idle') || undefined}
    >
      <motion.div className={styles.surface} initial={false} animate={{ clipPath: phase === 'done' ? closed : open }} transition={move}>
        <motion.div className={styles.fill} aria-hidden="true" style={{ x: fillShift }} />
        {max > 0 && <span className={styles.tear} aria-hidden="true" style={{ left: tear }} />}
      </motion.div>
      <motion.span className={styles.instruction} aria-hidden="true" data-error={failed || undefined} style={{ opacity: phase !== 'idle' ? 0 : armed ? 1 : labelOpacity }}>
        {armed ? releaseLabel : failed ? errorLabel : label}
      </motion.span>
      <motion.span
        className={styles.status}
        aria-hidden="true"
        initial={false}
        animate={{ opacity: phase === 'idle' ? 0 : 1 }}
        transition={reduced ? instant : transitions.enter}
      >
        {phase === 'idle' ? '' : status}
      </motion.span>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {status}
      </span>
      <span id={describedBy} className={styles.srOnly}>
        Drag the stub right to confirm. Arrow keys move it, End confirms, and holding Space or Enter slides it to the end.
      </span>
      <motion.div
        ref={thumbRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-describedby={describedBy}
        aria-orientation="horizontal"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={phase === 'idle' ? percent : 100}
        aria-valuetext={phase === 'done' ? doneText : phase === 'pending' ? pendingLabel : `${percent}%`}
        aria-disabled={!idle}
        className={styles.thumb}
        data-phase={phase}
        drag={idle ? 'x' : false}
        dragConstraints={{ left: 0, right: max }}
        dragElastic={0}
        dragMomentum={false}
        onPointerDown={() => setTouched(true)}
        onDragEnd={onDragEnd}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={cancelHold}
        whileTap={idle && !reduced ? { scale: scale.drag } : undefined}
        transition={transitions.press}
        style={{ x, scaleX: stretch }}
      >
        {phase === 'pending' ? (
          <span className={styles.spinner} aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" width={iconSize.lg} height={iconSize.lg} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <motion.path initial={false} animate={{ d: phase === 'done' ? CHECK : CHEVRON }} transition={reduced ? instant : transitions.morph} />
          </svg>
        )}
      </motion.div>
    </div>
  )
}

/** A seat hold for a stage show: a house plan beside the booking terms, with the slider as a full width bar at the foot. The hold is simulated and nothing is charged. */
export function DragConfirmDemo() {
  const later = useTimeout()
  const hold = useCallback(() => new Promise<void>((resolve) => later(resolve, 1100)), [later])
  return (
    <section className={styles.card} data-house aria-label="Seat hold">
      <div className={styles.head}>
        <h3 className={styles.heading}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <path d={TICKET_PATH} />
            <path d={PERFORATION_PATH} strokeDasharray="2 2" />
          </svg>
          Seat hold
        </h3>
        <span className={styles.chip}>Simulated, nothing charged</span>
      </div>
      <div className={styles.body}>
        <div className={styles.plan} role="img" aria-label="House plan. Row C, seats 4 and 5 are the pair being held.">
          <span className={styles.stage} aria-hidden="true">Stage</span>
          {HOUSE_ROWS.map(({ row, seats }) => (
            <div key={row} className={styles.seatRow} aria-hidden="true">
              <span className={styles.rowName}>{row}</span>
              {seats.map((state, index) => (
                <span key={index} className={styles.seat} data-state={state} />
              ))}
            </div>
          ))}
        </div>
        <dl className={styles.ledger}>
          <div>
            <dt>Held for</dt>
            <dd className={styles.holder}>
              <span className={styles.initials} aria-hidden="true">TA</span>
              Tobias Adeyemi
            </dd>
          </div>
          <div><dt>Show</dt><dd>Salt and Lantern, matinee</dd></div>
          <div><dt>Date</dt><dd>Sunday, 2:00 pm</dd></div>
          <div><dt>Seats</dt><dd>Row C, 4 and 5</dd></div>
          <div><dt>Total</dt><dd className={styles.amount}>$42.00</dd></div>
        </dl>
      </div>
      <div className={styles.foot}>
        <DragConfirm onConfirm={hold} resetAfter={2600} />
      </div>
    </section>
  )
}
