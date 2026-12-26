'use client'
import { animate, motion, useMotionValue, useMotionValueEvent, useSpring, useTransform, useVelocity, type AnimationPlaybackControls } from 'motion/react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import styles from './drag-confirm.module.css'

const THUMB = 46
const PAD = 5
const TRACK = THUMB + PAD * 2
const CHEVRON = 'M9 6 L15 12 L9 18'
const CHECK = 'M5 12.5 L10 17.5 L19 7'

type Phase = 'idle' | 'pending' | 'done'

export interface DragConfirmProps {
  /** The instruction and the action, drawn in the track and used as the slider name. */
  label?: string
  /** Shown beside the check and announced once the action succeeds. */
  confirmedLabel?: string
  /** Alias of `confirmedLabel`, kept for existing callers. */
  doneLabel?: string
  /** Shown beside the spinner and announced while the promise from onConfirm is pending. */
  pendingLabel?: string
  /** Replaces the label in the danger color after the promise rejects, until the next slide. */
  errorLabel?: string
  /** Called once when the slide completes. Return a promise to show pending, success and error states. */
  onConfirm?: () => void | Promise<unknown>
  /** Fraction of the track the thumb must pass before letting go confirms. */
  threshold?: number
  /** Milliseconds after success before the control returns to idle. Leave out to stay confirmed. */
  resetAfter?: number
  /** Nudges the thumb every few seconds while idle and untouched. Off with reduced motion. */
  hint?: boolean
  /** Dims the control and ignores pointer and keyboard input. */
  disabled?: boolean
  /** Extra class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** Drag the thumb to the end to confirm. Arrow keys move it, End confirms, and holding Space or Enter glides it to the end. */
export function DragConfirm({
  label = 'Slide to send $240',
  confirmedLabel,
  doneLabel,
  pendingLabel = 'Processing',
  errorLabel = 'Payment failed, slide to retry',
  onConfirm,
  threshold = 0.9,
  resetAfter,
  hint = true,
  disabled = false,
  className,
  style,
}: DragConfirmProps) {
  const doneText = confirmedLabel ?? doneLabel ?? 'Paid'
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
  const [width, setWidth] = useState(0)
  const [percent, setPercent] = useState(0)
  const max = Math.max(0, width - TRACK)
  const instant = transitions.instant

  const x = useMotionValue(0)
  const fillX = useSpring(x, { stiffness: spring.gentle.stiffness, damping: spring.gentle.damping })
  const fillShift = useTransform(fillX, (v) => v - width + TRACK)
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
    const measure = () => setWidth(node.offsetWidth)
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
  const closed = `inset(0px 0px 0px ${Math.max(width - TRACK, 0)}px round 9999px)`
  const open = 'inset(0px 0px 0px 0px round 9999px)'
  const move = reduced ? instant : transitions.morph

  return (
    <div
      ref={rootRef}
      className={cx(styles.root, className)}
      style={style}
      data-phase={phase}
      data-disabled={disabled || undefined}
    >
      <motion.div className={styles.surface} initial={false} animate={{ clipPath: phase === 'done' ? closed : open }} transition={move}>
        <motion.div className={styles.fill} aria-hidden="true" style={{ x: fillShift }} />
      </motion.div>
      <motion.span className={styles.instruction} aria-hidden="true" data-error={failed || undefined} style={{ opacity: phase === 'idle' ? labelOpacity : 0 }}>
        {failed ? errorLabel : label}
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
        Drag right to confirm. Arrow keys move the thumb, End confirms, hold Space or Enter to slide to the end.
      </span>
      <motion.div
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
        dragElastic={0.12}
        dragMomentum={false}
        onPointerDown={() => setTouched(true)}
        onDragEnd={onDragEnd}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onBlur={cancelHold}
        whileTap={idle && !reduced ? { scale: 1.07 } : undefined}
        transition={transitions.press}
        style={{ x, scaleX: stretch }}
      >
        {phase === 'pending' ? (
          <span className={styles.spinner} aria-hidden="true" />
        ) : (
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <motion.path initial={false} animate={{ d: phase === 'done' ? CHECK : CHEVRON }} transition={reduced ? instant : transitions.morph} />
          </svg>
        )}
      </motion.div>
    </div>
  )
}

/** The reference preview: a payment card with the slider, send on a simulated delay and return to idle afterwards. */
export function DragConfirmDemo() {
  const later = useTimeout()
  const send = useCallback(() => new Promise<void>((resolve) => later(resolve, 1100)), [later])
  return (
    <div className={styles.card}>
      <div className={styles.person}>
        <img className={styles.avatar} src={v2Avatar('Emily Parker')} alt="" width={44} height={44} />
        <div className={styles.who}>
          <span className={styles.name}>Emily Parker</span>
          <span className={styles.note}>Concert tickets</span>
        </div>
        <span className={styles.amount}>$240.00</span>
      </div>
      <DragConfirm onConfirm={send} resetAfter={2600} />
      <p className={styles.caption}>Simulated transfer</p>
    </div>
  )
}
