'use client'
import { animate, AnimatePresence, motion, useAnimate, useMotionValue } from 'motion/react'
import { ArrowUp, MessageSquare, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { defocus, draw, fade, press, pressIcon, shake, swap, transitions } from '../../../design-system/motion/presets'
import { blur, delay, duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { facePaths } from './feedback-widget-art'
import styles from './feedback-widget.module.css'

/** One face in the rating row. */
export interface FeedbackMood {
  /** Value reported to onSubmit. */
  value: string
  /** Accessible name, also shown under the row once picked. */
  label: string
  /** The drawing on the button. */
  icon: ReactNode
  /** Replaces the empty note's placeholder once this option is picked. */
  prompt: string
}

function Face24({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  )
}

export const defaultFeedbackMoods: FeedbackMood[] = [
  { value: 'awful', label: 'Broken', icon: <Face24 d={facePaths.awful} />, prompt: 'What stopped you?' },
  { value: 'poor', label: 'Frustrating', icon: <Face24 d={facePaths.poor} />, prompt: 'Where did you get stuck?' },
  { value: 'okay', label: 'It works', icon: <Face24 d={facePaths.okay} />, prompt: 'What would make it better?' },
  { value: 'good', label: 'Good', icon: <Face24 d={facePaths.good} />, prompt: 'What worked well?' },
  { value: 'great', label: 'Excellent', icon: <Face24 d={facePaths.great} />, prompt: 'What should we keep?' },
]

/** What the panel hands to onSubmit. */
export interface FeedbackSubmission {
  mood: string | null
  message: string
}

export interface FeedbackWidgetProps {
  /** The closed button's label. */
  label?: string
  /** Question in the panel header. */
  title?: string
  /** Faces, listed left to right. Five read best, three or more work. */
  moods?: FeedbackMood[]
  /** Prompt in the empty note before a face is picked. */
  placeholder?: string
  /** Line under the faces before one is picked. */
  hint?: string
  /** Character limit of the note. */
  maxLength?: number
  /** Text in the thank-you strip. */
  successLabel?: string
  /** Receives the note. Return a promise to hold the sending state. A rejection keeps the panel open with an error and the draft intact. Without it a short simulated delay is used. */
  onSubmit?: (feedback: FeedbackSubmission) => void | Promise<unknown>
  /** Milliseconds the thank-you strip stays before folding back into the button. */
  resetAfter?: number
  /** Whether the panel grows down from the button or up from it. Up suits a button in a lower corner. */
  side?: 'bottom' | 'top'
  /** Horizontal anchor of the growing panel. Defaults to the trailing edge. */
  align?: 'start' | 'center' | 'end'
  /** Class on the root element. */
  className?: string
}

type Phase = 'idle' | 'open' | 'success'
type Size = { w: number; h: number }

function Face({ id, onSize, className, children, reduced }: { id: Phase; onSize: (id: Phase, size: Size) => void; className?: string; children: ReactNode; reduced: boolean }) {
  const inner = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const read = () => onSize(id, { w: el.offsetWidth, h: el.offsetHeight })
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [id, onSize])
  // A short crossfade with no empty frame: the new face starts before the old one has gone, soft, so two lines of text are never readable together.
  return (
    <motion.div
      className={styles.face}
      initial={reduced ? false : { opacity: 0, filter: defocus(blur.soft) }}
      animate={{ opacity: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' }, transition: { duration: reduced ? 0 : duration.fast, delay: reduced ? 0 : delay.follow, ease: 'linear' } }}
      exit={{ opacity: 0, filter: reduced ? 'blur(0px)' : defocus(blur.exit), transition: { duration: reduced ? 0 : duration.instant, ease: 'linear' } }}
    >
      <div ref={inner} className={cx(styles.measure, className)}>
        {children}
      </div>
    </motion.div>
  )
}

/** A feedback button that grows into a panel with five faces and a note, becomes a thank you once sent, then folds back into the button. */
/** The old words leave before the new ones arrive, so two lines are never printed on top of each other. */
const textSwap = () => {
  const base = swap()
  return { ...base, exit: { ...base.exit, transition: { duration: duration.instant } }, transition: { ...base.transition, delay: duration.instant } }
}

export function FeedbackWidget({
  label = 'Share feedback',
  title = 'How is this page working?',
  moods = defaultFeedbackMoods,
  placeholder = 'Tell us more (optional)',
  hint = 'Choose a face',
  maxLength = 500,
  successLabel = 'Thanks, your feedback was sent',
  onSubmit,
  resetAfter = 3200,
  side = 'top',
  align = 'end',
  className,
}: FeedbackWidgetProps) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const [phase, setPhase] = useState<Phase>('idle')
  const [mood, setMood] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(false)
  const [status, setStatus] = useState('')
  const [keyed, setKeyed] = useState(false)
  const [sizes, setSizes] = useState<Partial<Record<Phase, Size>>>({})
  const later = useTimeout()
  const root = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLButtonElement>(null)
  const radios = useRef<(HTMLButtonElement | null)[]>([])
  const refocus = useRef(false)
  const aliveRef = useRef(true)
  const [actions, animateActions] = useAnimate<HTMLSpanElement>()
  const width = useMotionValue<number | string>('auto')
  const height = useMotionValue<number | string>('auto')
  const placed = useRef(false)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const onSize = useCallback((id: Phase, size: Size) => {
    setSizes((cur) => (cur[id]?.w === size.w && cur[id]?.h === size.h ? cur : { ...cur, [id]: size }))
  }, [])

  const target = sizes[phase]
  // While the surface is between sizes the faces sit on its centre, so it always has their content in view.
  const shape = useRef<HTMLDivElement>(null)
  const shownPhase = useRef(phase)
  useLayoutEffect(() => {
    if (shownPhase.current === phase) return
    shownPhase.current = phase
    shape.current?.setAttribute('data-morphing', '')
  }, [phase])
  useEffect(() => {
    if (!target) return
    const settle = () => shape.current?.removeAttribute('data-morphing')
    if (!placed.current || reduced) {
      placed.current = true
      width.set(target.w)
      height.set(target.h)
      settle()
      return
    }
    const a = animate(width, target.w, transitions.morph)
    const b = animate(height, target.h, transitions.morph)
    void Promise.all([a.then(() => {}), b.then(() => {})]).then(settle)
    return () => {
      a.stop()
      b.stop()
    }
  }, [target, reduced, width, height])

  useEffect(() => {
    if (phase === 'open') {
      const at = Math.max(0, moods.findIndex((m) => m.value === mood))
      radios.current[at]?.focus({ preventScroll: true })
    }
    if (phase === 'idle' && refocus.current) {
      refocus.current = false
      pill.current?.focus({ preventScroll: true })
    }
    // Focus follows the phase only; a new pick must not move it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // A click elsewhere closes the panel and keeps the draft for next time.
  useEffect(() => {
    if (phase !== 'open') return
    const away = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setPhase('idle')
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [phase])

  const active = moods.find((m) => m.value === mood)
  const canSend = mood !== null || message.trim().length > 0

  const close = () => {
    refocus.current = true
    setError(false)
    setPhase('idle')
  }

  const send = async () => {
    if (sending) return
    if (!canSend) {
      if (!reduced && actions.current) void animateActions(actions.current, { x: [...shake.animate.x] }, shake.transition)
      setStatus('Choose a face or write a note first')
      return
    }
    setSending(true)
    setError(false)
    setStatus('Sending your feedback')
    try {
      if (onSubmit) await onSubmit({ mood, message: message.trim() })
      else await new Promise<void>((resolve) => window.setTimeout(resolve, 800))
      if (!aliveRef.current) return
      setSending(false)
      setStatus(successLabel)
      refocus.current = root.current?.contains(document.activeElement) ?? false
      setPhase('success')
      later(() => {
        setMood(null)
        setMessage('')
        setPhase('idle')
      }, resetAfter)
    } catch {
      if (!aliveRef.current) return
      setSending(false)
      setError(true)
      setStatus('Your feedback did not send. The note is still here.')
    }
  }

  const onPanelKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
      return
    }
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void send()
    }
  }
  const onMoodKey = (e: KeyboardEvent) => {
    const i = Math.max(0, radios.current.indexOf(document.activeElement as HTMLButtonElement))
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % moods.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + moods.length) % moods.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = moods.length - 1
    if (next < 0) return
    e.preventDefault()
    setKeyed(true)
    setMood(moods[next]?.value ?? null)
    radios.current[next]?.focus()
  }

  return (
    <div ref={root} className={cx(styles.root, className)} data-house data-side={side} data-align={align}>
      <div className={styles.anchor}>
        <motion.div ref={shape} className={styles.shape} data-phase={phase} style={{ width, height }}>
          <AnimatePresence initial={false}>
            {phase === 'idle' && (
              <Face key="idle" id="idle" onSize={onSize} reduced={reduced}>
                <button ref={pill} type="button" className={styles.pill} aria-haspopup="dialog" aria-expanded="false" onClick={() => setPhase('open')}>
                  <MessageSquare size={iconSize.md} className={styles.pillIcon} aria-hidden="true" />
                  {label}
                </button>
              </Face>
            )}
            {phase === 'open' && (
              <Face key="open" id="open" onSize={onSize} reduced={reduced} className={styles.panel}>
                <div role="dialog" aria-labelledby={titleId} className={styles.dialog} onKeyDown={onPanelKey}>
                  <div className={styles.head}>
                    <h2 id={titleId} className={styles.title}>{title}</h2>
                    <motion.button type="button" className={styles.close} aria-label="Close feedback" {...(reduced ? {} : pressIcon)} onClick={close}>
                      <X size={iconSize.md} aria-hidden="true" />
                    </motion.button>
                  </div>
                  <div role="radiogroup" aria-label="Rating" className={styles.moods} onKeyDown={onMoodKey}>
                    <ElasticIndicator selector='[aria-checked="true"]' className={styles.marker} instant={keyed} />
                    {moods.map((m, i) => {
                      const selected = m.value === mood
                      const stop = mood === null ? i === 0 : selected
                      return (
                        <motion.button
                          key={m.value}
                          ref={(el) => {
                            radios.current[i] = el
                          }}
                          type="button"
                          role="radio"
                          aria-checked={selected}
                          aria-label={m.label}
                          tabIndex={stop ? 0 : -1}
                          className={styles.mood}
                          {...(reduced ? {} : press)}
                          onClick={(e) => {
                            setKeyed(e.detail === 0)
                            setMood(m.value)
                          }}
                        >
                          <motion.span className={styles.moodIcon} initial={false} animate={{ scale: selected && !reduced ? 1.15 : 1 }} transition={reduced ? transitions.instant : transitions.gesture}>
                            {m.icon}
                          </motion.span>
                        </motion.button>
                      )
                    })}
                  </div>
                  <p className={styles.caption} aria-hidden="true">
                    <AnimatePresence initial={false} mode="popLayout">
                      <motion.span key={active?.value ?? 'hint'} className={active ? styles.chosen : undefined} {...(reduced ? fade : textSwap())}>
                        {active?.label ?? hint}
                      </motion.span>
                    </AnimatePresence>
                  </p>
                  <textarea
                    className={styles.note}
                    aria-label="Your note"
                    rows={3}
                    maxLength={maxLength}
                    value={message}
                    placeholder={active?.prompt ?? placeholder}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                  <AnimatePresence initial={false}>
                    {error && (
                      <motion.p key="error" className={styles.error} {...fade}>
                        Your feedback did not send. The note is still here.
                      </motion.p>
                    )}
                  </AnimatePresence>
                  <div className={styles.foot}>
                    <span className={styles.counter} aria-hidden="true">
                      <AnimatedCounter value={maxLength - message.length} transition={reduced ? { duration: 0 } : transitions.number} /> left
                    </span>
                    <span ref={actions} className={styles.actions}>
                      <Button
                        className={styles.send}
                        status={sending ? 'loading' : 'idle'}
                        aria-disabled={!canSend || undefined}
                        data-empty={!canSend || undefined}
                        aria-keyshortcuts="Control+Enter Meta+Enter"
                        onClick={() => void send()}
                      >
                        {error ? 'Try again' : 'Send'}
                        <ArrowUp size={iconSize.sm} aria-hidden="true" />
                      </Button>
                    </span>
                  </div>
                </div>
              </Face>
            )}
            {phase === 'success' && (
              <Face key="success" id="success" onSize={onSize} reduced={reduced}>
                <div className={styles.thanks}>
                  <span className={styles.badge} aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={reduced ? false : draw.initial} animate={draw.animate} transition={draw.transition} />
                    </svg>
                  </span>
                  <span>{successLabel}</span>
                </div>
              </Face>
            )}
          </AnimatePresence>
        </motion.div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{status}</p>
    </div>
  )
}

/** The button on its own, with a choice of growth direction and whether the simulated send succeeds. */
export function FeedbackWidgetDemo() {
  const [side, setSide] = useState<'top' | 'bottom'>('top')
  const [result, setResult] = useState('success')
  const submit = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        window.setTimeout(() => (result === 'failure' ? reject(new Error('Simulated failure')) : resolve()), 900)
      }),
    [result],
  )
  return (
    <div className={styles.demo} data-house>
      <div className={styles.stage} data-side={side}>
        <FeedbackWidget side={side} align="center" onSubmit={submit} />
      </div>
      <div className={styles.controls}>
        <SegmentedControl label="Panel direction" value={side} onValueChange={(value) => setSide(value as 'top' | 'bottom')} options={[{ value: 'top', label: 'Opens up' }, { value: 'bottom', label: 'Opens down' }]} />
        <SegmentedControl label="Send result" value={result} onValueChange={setResult} options={[{ value: 'success', label: 'Success' }, { value: 'failure', label: 'Failure' }]} />
      </div>
      <p className={styles.demoNote}>Sending is simulated.</p>
    </div>
  )
}