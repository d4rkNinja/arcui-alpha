'use client'
import { animate, motion, useMotionValue, useMotionValueEvent, useSpring, useTransform, useVelocity, type AnimationPlaybackControls } from 'motion/react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { shake, transitions } from '../../../design-system/motion/presets'
import { delay, duration, easing, iconSize, scale, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Avatar } from '../../data-display/avatar/avatar'
import { sampleInvoice } from './drag-confirm-art'
import styles from './drag-confirm.module.css'

const CHEVRON = 'M6 6 L12 12 L6 18 M12 6 L18 12 L12 18'
const CHECK = 'M5 12.5 L7.5 15 L10 17.5 M10 17.5 L14.5 12.25 L19 7'

type Phase = 'idle' | 'pending' | 'done'

export interface DragConfirmProps {
  /** Instruction printed in the track. Also the accessible name of the slider. */
  label?: string
  /** Text beside the check once the action succeeds. It is also announced. */
  confirmedLabel?: string
  /** Replaces the instruction once the key is past the mark, so people know that letting go now confirms. */
  releaseLabel?: string
  /** Older name for `confirmedLabel`, kept so existing callers still work. */
  doneLabel?: string
  /** Text beside the spinner while the promise from onConfirm is pending. It is also announced. */
  pendingLabel?: string
  /** Replaces the instruction in the danger colour after the promise rejects, until the next slide. */
  errorLabel?: string
  /** Called once when a slide completes. Return a promise to get pending, success and error states. */
  onConfirm?: () => void | Promise<unknown>
  /** Share of the track the key must pass for a release to confirm. A slot at the end of the track shows where it goes. */
  threshold?: number
  /** Milliseconds after success before the control goes back to idle. Leave out to stay confirmed. */
  resetAfter?: number
  /** Nudges the key once after it appears, to show that it slides. Off with reduced motion. */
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
  label = 'Slide to pay $1,280',
  confirmedLabel,
  releaseLabel = 'Release to confirm',
  doneLabel,
  pendingLabel = 'Sending payment',
  errorLabel = 'Payment failed, slide again',
  onConfirm,
  threshold = 0.9,
  resetAfter,
  hint = true,
  disabled = false,
  className,
  style,
}: DragConfirmProps) {
  const doneText = confirmedLabel ?? doneLabel ?? 'Payment sent'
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
  const [held, setHeld] = useState(false)
  const [failures, setFailures] = useState(0)
  const message = useRef<HTMLSpanElement>(null)
  const [messageWidth, setMessageWidth] = useState(0)
  const max = Math.max(0, width - track)
  const instant = transitions.instant

  const x = useMotionValue(0)
  const fillX = useSpring(x, { stiffness: spring.gentle.stiffness, damping: spring.gentle.damping })
  const fillShift = useTransform(fillX, (v) => v - width + track)
  const speed = useSpring(useVelocity(x), { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })
  const stretch = useTransform(speed, (v) => (reduced ? 1 : 1 + Math.min(Math.abs(v) / 5000, 0.16)))
  const fillOpacity = useTransform(x, [0, 12], [0, 1])
  /** The instruction gets out of the key's way as it travels, and returns as the release hint once past the mark. */
  const legible = useTransform(x, (v) => {
    const travelled = max > 0 ? v / max : 0
    return travelled >= threshold ? 1 : Math.max(0, 1 - travelled / 0.55)
  })
  /** The white copy of the label shows only where the fill already covers it. */
  const covered = useTransform(fillX, (v) => `inset(0px ${Math.max(0, width - v - track)}px 0px 0px)`)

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

  const statusText = phase === 'pending' ? pendingLabel : phase === 'done' ? doneText : ''
  useLayoutEffect(() => {
    setMessageWidth(message.current?.offsetWidth ?? 0)
  }, [statusText])

  /** Width of the finished pill: the key, its insets and the message with room around it. */
  const pill = Math.min(width, track + messageWidth * 1 + 24)
  const rest = Math.max(0, (width - pill) / 2)

  useEffect(() => {
    if (phaseRef.current === 'idle' || !width) return
    const move = animate(x, rest, reduced ? { duration: 0 } : transitions.morph)
    return () => move.stop()
  }, [phase, rest, width, x, reduced])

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
    try {
      await onConfirm?.()
      if (!alive.current) return
      setPhase('done')
      if (resetAfter !== undefined) later(reset, resetAfter)
    } catch {
      if (!alive.current) return
      setFailed(true)
      setFailures((n) => n + 1)
      setPhase('idle')
      settle(0)
    }
  }, [disabled, setPhase, onConfirm, resetAfter, later, reset, settle])

  const idle = phase === 'idle' && !disabled

  const canNudge = hint && idle && !touched && !reduced
  const nudged = useRef(false)
  useEffect(() => {
    if (!canNudge || nudged.current) return
    const timer = window.setTimeout(() => {
      nudged.current = true
      if (phaseRef.current === 'idle' && x.get() === 0) animate(x, [0, 16, 0], { duration: duration.deliberate * 2, ease: easing.standard })
    }, delay.tooltip * 3000)
    return () => window.clearTimeout(timer)
  }, [canNudge, x])

  const onDragEnd = () => {
    setHeld(false)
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

  const status = statusText || (failed ? errorLabel : '')
  const closed = `inset(0px ${rest}px 0px ${rest}px round var(--radius-control))`
  const open = 'inset(0px 0px 0px 0px round var(--radius-control))'
  const move = reduced ? instant : transitions.morph
  const instruction = armed ? releaseLabel : failed ? errorLabel : label

  return (
    <motion.div
      ref={rootRef}
      data-house
      className={cx(styles.root, className)}
      style={style}
      data-phase={phase}
      data-disabled={disabled || undefined}
      data-failed={failed || undefined}
      data-armed={(armed && phase === 'idle') || undefined}
    >
      <motion.div
        className={styles.surface}
        initial={false}
        animate={{ clipPath: phase === 'idle' ? open : closed, scaleY: held && !reduced ? 1.05 : 1 }}
        transition={move}
      >
        <motion.div className={styles.fill} aria-hidden="true" style={{ x: fillShift, opacity: phase === 'idle' ? fillOpacity : 0 }} />
        {/* Where the key goes: an empty seat at the far end that lights up when letting go will confirm. */}
        <span className={styles.slot} aria-hidden="true">
          <svg viewBox="0 0 24 24" width={iconSize.lg} height={iconSize.lg} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={CHECK} /></svg>
        </span>
      </motion.div>
      <motion.span key={`label-${failures}`} className={styles.instruction} aria-hidden="true" data-error={failed || undefined} animate={{ opacity: phase === 'idle' ? 1 : 0, x: failed && !reduced ? shake.animate.x : 0 }} transition={{ ...shake.transition, opacity: reduced ? instant : transitions.instant }}>
        <motion.span style={{ opacity: legible }}>{instruction}</motion.span>
      </motion.span>
      {phase === 'idle' && (
        <motion.span className={cx(styles.instruction, styles.covered)} aria-hidden="true" style={{ clipPath: covered, opacity: fillOpacity }}>
          <motion.span style={{ opacity: legible }}>{instruction}</motion.span>
        </motion.span>
      )}
      <motion.span
        className={styles.status}
        aria-hidden="true"
        initial={false}
        style={{ left: rest + track }}
        animate={{ opacity: phase === 'idle' ? 0 : 1 }}
        // The key is home before the status shows, so it never slides across the words.
        transition={reduced ? instant : phase === 'idle' ? transitions.instant : { ...transitions.enter, delay: duration.considered }}
      >
        <span ref={message}>{statusText}</span>
      </motion.span>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {status}
      </span>
      <span id={describedBy} className={styles.srOnly}>
        Drag right to confirm. Arrow keys move it, End confirms, and holding Space or Enter slides it to the end.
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
        onPointerDown={() => { x.stop(); setTouched(true); if (idle) setHeld(true) }}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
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
    </motion.div>
  )
}

/** An invoice payment: who is paid, how much and the slider. The transfer is simulated, and it can be made to fail. */
export function DragConfirmDemo() {
  const later = useTimeout()
  const [result, setResult] = useState('success')
  const pay = useCallback(
    () => new Promise<void>((resolve, reject) => later(() => (result === 'success' ? resolve() : reject(new Error('Simulated failure'))), 1200)),
    [later, result],
  )
  return (
    <div className={styles.demo}>
      <section className={styles.card} data-house aria-label="Invoice payment">
        <div className={styles.head}>
          <Avatar name={sampleInvoice.payee} size="lg" />
          <div className={styles.what}>
            <h3 className={styles.heading}>{sampleInvoice.payee}</h3>
            <p>{sampleInvoice.detail}</p>
          </div>
          <span className={styles.amount}>{sampleInvoice.amount}</span>
        </div>
        <DragConfirm key={result} onConfirm={pay} resetAfter={2600} />
        <p className={styles.note}>Simulated transfer, nothing is charged</p>
      </section>
      <SegmentedControl label="Simulated result" options={[{ value: 'success', label: 'Succeeds' }, { value: 'failure', label: 'Fails' }]} value={result} onValueChange={setResult} />
    </div>
  )
}
