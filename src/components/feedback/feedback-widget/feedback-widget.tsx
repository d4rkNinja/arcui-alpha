'use client'
import { animate, AnimatePresence, motion, useAnimate, useMotionValue, useTransform } from 'motion/react'
import { ArrowUp, Angry, Frown, Laugh, Meh, MessageCircle, Smile, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { morphFade } from '../../../design-system/motion/motion-tokens'
import { draw, shake, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import styles from './feedback-widget.module.css'

/** One face on the mood scale. */
export interface FeedbackMood {
  /** Value reported to onSubmit. */
  value: string
  /** Accessible name and the caption under the faces. */
  label: string
  /** The face. */
  icon: ReactNode
  /** Replaces the empty note's placeholder once this mood is picked. */
  prompt: string
}

export const defaultFeedbackMoods: FeedbackMood[] = [
  { value: 'angry', label: 'Frustrated', icon: <Angry size={20} />, prompt: 'What went wrong?' },
  { value: 'sad', label: 'Disappointed', icon: <Frown size={20} />, prompt: 'What could we fix?' },
  { value: 'neutral', label: 'Okay', icon: <Meh size={20} />, prompt: 'What would make it better?' },
  { value: 'happy', label: 'Good', icon: <Smile size={20} />, prompt: 'What worked well?' },
  { value: 'delighted', label: 'Loved it', icon: <Laugh size={20} />, prompt: 'What did you love?' },
]

/** What the panel hands to onSubmit. */
export interface FeedbackSubmission {
  mood: string | null
  message: string
}

export interface FeedbackWidgetProps {
  /** The pill's label. */
  label?: string
  /** Question at the top of the panel. */
  title?: string
  /** Mood faces. Five read best, three or more work. */
  moods?: FeedbackMood[]
  /** Prompt in the empty note before a mood is picked. */
  placeholder?: string
  /** Caption under the faces before a mood is picked. */
  hint?: string
  /** Character limit of the note. */
  maxLength?: number
  /** Text in the success pill. */
  successLabel?: string
  /** Receives the note. Return a promise to hold the sending state. A rejection keeps the panel open with an error and the draft intact. Without it a short simulated delay is used. */
  onSubmit?: (feedback: FeedbackSubmission) => void | Promise<unknown>
  /** Milliseconds the success pill stays before folding back into the button. */
  resetAfter?: number
  /** Whether the panel grows down from the pill or up from it. */
  side?: 'bottom' | 'top'
  /** Horizontal anchor of the growing panel. */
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
  return (
    <motion.div className={styles.face} {...morphFade(reduced)}>
      <div ref={inner} className={cx(styles.measure, className)}>
        {children}
      </div>
    </motion.div>
  )
}

function Counter({ value, max }: { value: number; max: number }) {
  return (
    <span className={styles.counter} aria-hidden="true">
      <span className={styles.counterSlot}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={value} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={transitions.enter}>
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      /{max}
    </span>
  )
}

/** A "Send feedback" pill that springs open into a panel with mood faces and a note, folds into a thank-you pill once sent, then back into the button. */
export function FeedbackWidget({
  label = 'Send feedback',
  title = 'How was your visit?',
  moods = defaultFeedbackMoods,
  placeholder = 'Tell us what you think',
  hint = 'Pick the face that fits',
  maxLength = 500,
  successLabel = 'Thanks, we read every note',
  onSubmit,
  resetAfter = 3200,
  side = 'bottom',
  align = 'center',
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
  const [sizes, setSizes] = useState<Partial<Record<Phase, Size>>>({})
  const later = useTimeout()
  const pill = useRef<HTMLButtonElement>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const radios = useRef<(HTMLButtonElement | null)[]>([])
  const refocus = useRef(false)
  const aliveRef = useRef(true)
  const [sendScope, animateSend] = useAnimate<HTMLButtonElement>()
  const width = useMotionValue(0)
  const height = useMotionValue(0)
  const radius = useTransform(height, (h) => Math.min(22, h / 2))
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
  useEffect(() => {
    if (!target) return
    if (!placed.current || reduced) {
      placed.current = true
      width.set(target.w)
      height.set(target.h)
      return
    }
    const a = animate(width, target.w, transitions.morph)
    const b = animate(height, target.h, transitions.morph)
    return () => {
      a.stop()
      b.stop()
    }
  }, [target, reduced, width, height])

  useEffect(() => {
    if (phase === 'open') area.current?.focus({ preventScroll: true })
    if (phase === 'idle' && refocus.current) {
      refocus.current = false
      pill.current?.focus({ preventScroll: true })
    }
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
      if (!reduced && sendScope.current) void animateSend(sendScope.current, { x: [...shake.animate.x] }, shake.transition)
      return
    }
    setSending(true)
    setError(false)
    setStatus('Sending feedback')
    try {
      if (onSubmit) await onSubmit({ mood, message: message.trim() })
      else await new Promise<void>((resolve) => window.setTimeout(resolve, 800))
      if (!aliveRef.current) return
      setSending(false)
      setStatus(successLabel)
      refocus.current = true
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
      setStatus('Couldn’t send your feedback. Your note is still here.')
    }
  }

  const onPanelKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }
  const onAreaKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      void send()
    }
  }
  const onMoodKey = (e: KeyboardEvent) => {
    const i = moods.findIndex((m) => m.value === (mood ?? moods[0]?.value))
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (i + 1) % moods.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (i - 1 + moods.length) % moods.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = moods.length - 1
    if (next < 0) return
    e.preventDefault()
    setMood(moods[next]?.value ?? null)
    radios.current[next]?.focus()
  }

  return (
    <div className={cx(styles.root, className)} data-side={side} data-align={align}>
      <div className={styles.anchor}>
        <motion.div className={styles.shape} data-phase={phase} style={{ width, height, borderRadius: radius }}>
          <AnimatePresence initial={false}>
            {phase === 'idle' && (
              <Face key="idle" id="idle" onSize={onSize} reduced={reduced}>
                <button ref={pill} type="button" className={styles.pill} aria-haspopup="dialog" aria-expanded="false" onClick={() => setPhase('open')}>
                  <MessageCircle size={16} className={styles.pillIcon} aria-hidden="true" />
                  {label}
                </button>
              </Face>
            )}
            {phase === 'open' && (
              <Face key="open" id="open" onSize={onSize} reduced={reduced} className={styles.panel}>
                <div role="dialog" aria-labelledby={titleId} className={styles.dialog} onKeyDown={onPanelKey}>
                  <div className={styles.head}>
                    <h2 id={titleId} className={styles.title}>{title}</h2>
                    <button type="button" className={styles.close} aria-label="Close feedback" onClick={close}>
                      <X size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <div role="radiogroup" aria-label="Mood" className={styles.moods} onKeyDown={onMoodKey}>
                    {moods.map((m, i) => {
                      const selected = m.value === mood
                      const stop = mood === null ? i === 0 : selected
                      return (
                        <button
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
                          onClick={() => setMood(m.value)}
                        >
                          {selected && <motion.span layoutId={`${titleId}-mood`} className={styles.moodBg} transition={reduced ? { duration: 0 } : transitions.layout} />}
                          <span className={styles.moodIcon}>{m.icon}</span>
                        </button>
                      )
                    })}
                  </div>
                  <p className={styles.caption}>{active?.label ?? hint}</p>
                  <textarea
                    ref={area}
                    className={styles.note}
                    aria-label="Your feedback"
                    rows={3}
                    maxLength={maxLength}
                    value={message}
                    placeholder={active?.prompt ?? placeholder}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyDown={onAreaKey}
                  />
                  {error && <p className={styles.error}>Couldn’t send. Your note is still here.</p>}
                  <div className={styles.foot}>
                    {message.length > 0 ? <Counter value={message.length} max={maxLength} /> : <span />}
                    <button ref={sendScope} type="button" className={styles.send} aria-disabled={!canSend || sending} aria-keyshortcuts="Control+Enter Meta+Enter" onClick={() => void send()}>
                      {sending ? 'Sending' : 'Send'}
                      <ArrowUp size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </Face>
            )}
            {phase === 'success' && (
              <Face key="success" id="success" onSize={onSize} reduced={reduced}>
                <div className={styles.thanks}>
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.check} aria-hidden="true">
                    <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={reduced ? false : draw.initial} animate={draw.animate} transition={draw.transition} />
                  </svg>
                  {successLabel}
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

/** Preview with the side and result switches shown in the reference. */
export function FeedbackWidgetDemo() {
  const [side, setSide] = useState<'bottom' | 'top'>('bottom')
  const [outcome, setOutcome] = useState<'success' | 'failure'>('success')
  const submit = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        window.setTimeout(() => (outcome === 'success' ? resolve() : reject(new Error('Simulated failure'))), 900)
      }),
    [outcome],
  )
  return (
    <div className={styles.demo}>
      <div className={styles.stage} data-side={side}>
        <FeedbackWidget side={side} onSubmit={submit} />
      </div>
      <div className={styles.switches}>
        <div role="radiogroup" aria-label="Panel direction" className={styles.switch}>
          {([['bottom', 'Opens down'], ['top', 'Opens up']] as const).map(([v, text]) => (
            <button key={v} type="button" role="radio" aria-checked={side === v} className={styles.seg} onClick={() => setSide(v)}>{text}</button>
          ))}
        </div>
        <div role="radiogroup" aria-label="Simulated result" className={styles.switch}>
          {([['success', 'Success'], ['failure', 'Failure']] as const).map(([v, text]) => (
            <button key={v} type="button" role="radio" aria-checked={outcome === v} className={styles.seg} onClick={() => setOutcome(v)}>{text}</button>
          ))}
        </div>
      </div>
    </div>
  )
}
