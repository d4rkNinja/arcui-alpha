'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { animate, AnimatePresence, motion, useAnimate, useMotionValue } from 'motion/react'
import { Check, PenLine, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { morphFade } from '../../../design-system/motion/motion-tokens'
import { draw, shake, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { potPath } from './feedback-widget-art'
import styles from './feedback-widget.module.css'

/** One option on the class rating list. */
export interface FeedbackMood {
  /** Value reported to onSubmit. */
  value: string
  /** Accessible name and the text printed on the row. */
  label: string
  /** The drawing beside the label. */
  icon: ReactNode
  /** Replaces the empty note's placeholder once this option is picked. */
  prompt: string
}

function Pot({ value }: { value: string }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={potPath(value)} />
    </svg>
  )
}

export const defaultFeedbackMoods: FeedbackMood[] = [
  { value: 'cracked', label: 'It fell apart', icon: <Pot value="cracked" />, prompt: 'What went wrong in the session?' },
  { value: 'lopsided', label: 'Wobbly start', icon: <Pot value="lopsided" />, prompt: 'Where did you get stuck?' },
  { value: 'plain', label: 'Solid enough', icon: <Pot value="plain" />, prompt: 'What would round it out?' },
  { value: 'glazed', label: 'Nicely glazed', icon: <Pot value="glazed" />, prompt: 'What worked for you?' },
  { value: 'gleaming', label: 'Fresh from the kiln', icon: <Pot value="gleaming" />, prompt: 'What should we keep exactly as it is?' },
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
  /** Rating rows, listed top to bottom. Five read best, three or more work. */
  moods?: FeedbackMood[]
  /** Prompt in the empty note before a rating is picked. */
  placeholder?: string
  /** Line above the list before a rating is picked. */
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
  return (
    <motion.div className={styles.face} {...morphFade(reduced)}>
      <div ref={inner} className={cx(styles.measure, className)}>
        {children}
      </div>
    </motion.div>
  )
}

function Counter({ value, max, reduced }: { value: number; max: number; reduced: boolean }) {
  return (
    <span className={styles.counter} aria-hidden="true">
      <span className={styles.counterSlot}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={value}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={transitions.enter}
          >
            {value}
          </motion.span>
        </AnimatePresence>
      </span>
      {' '}of {max}
    </span>
  )
}

/** A "Rate your class" button that grows into a panel with a list of ratings and a note, folds into a thank-you strip once sent, then back into the button. */
export function FeedbackWidget({
  label = 'Rate your class',
  title = 'How was tonight’s class?',
  moods = defaultFeedbackMoods,
  placeholder = 'Tell the studio what you think',
  hint = 'Choose the line that fits best',
  maxLength = 500,
  successLabel = 'Thank you, the teachers read every note',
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
    setStatus('Sending your note to the studio')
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
      setStatus('The note did not go through. Your words are still in the box.')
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
    <div className={cx(styles.root, className)} data-house data-side={side} data-align={align}>
      <div className={styles.anchor}>
        <motion.div className={styles.shape} data-phase={phase} style={{ width, height }}>
          <AnimatePresence initial={false}>
            {phase === 'idle' && (
              <Face key="idle" id="idle" onSize={onSize} reduced={reduced}>
                <button ref={pill} type="button" className={styles.pill} aria-haspopup="dialog" aria-expanded="false" onClick={() => setPhase('open')}>
                  <PenLine size={iconSize.md} className={styles.pillIcon} aria-hidden="true" />
                  {label}
                </button>
              </Face>
            )}
            {phase === 'open' && (
              <Face key="open" id="open" onSize={onSize} reduced={reduced} className={styles.panel}>
                <div role="dialog" aria-labelledby={titleId} className={styles.dialog} onKeyDown={onPanelKey}>
                  <div className={styles.head}>
                    <h2 id={titleId} className={styles.title}>{title}</h2>
                    <button type="button" className={styles.close} aria-label="Close the rating panel" onClick={close}>
                      <X size={iconSize.md} aria-hidden="true" />
                    </button>
                  </div>
                  <div className={styles.body}>
                    <p className={styles.caption}>{active ? `You chose: ${active.label}` : hint}</p>
                    <div role="radiogroup" aria-label="Rating" className={styles.moods} onKeyDown={onMoodKey}>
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
                            tabIndex={stop ? 0 : -1}
                            className={styles.mood}
                            onClick={() => setMood(m.value)}
                          >
                            {selected && <motion.span layoutId={`${titleId}-mood`} className={styles.moodBg} transition={reduced ? { duration: 0 } : transitions.layout} />}
                            <span className={styles.moodIcon}>{m.icon}</span>
                            <span className={styles.moodLabel}>{m.label}</span>
                            <span className={styles.moodCheck} aria-hidden="true">{selected && <Check size={iconSize.md} />}</span>
                          </button>
                        )
                      })}
                    </div>
                    <textarea
                      ref={area}
                      className={styles.note}
                      aria-label="Your note"
                      rows={3}
                      maxLength={maxLength}
                      value={message}
                      placeholder={active?.prompt ?? placeholder}
                      onChange={(e) => setMessage(e.target.value)}
                    />
                    {error && <p className={styles.error}>The note did not go through. Your words are still here.</p>}
                  </div>
                  <div className={styles.foot}>
                    {message.length > 0 ? <Counter value={message.length} max={maxLength} reduced={reduced} /> : <span />}
                    <button ref={sendScope} type="button" className={styles.send} aria-disabled={!canSend || sending} aria-keyshortcuts="Control+Enter Meta+Enter" onClick={() => void send()}>
                      {sending ? 'Sending' : 'Send note'}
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

/** A class summary page with the feedback widget resting in its footer. The small options disclosure controls the growth direction and the simulated result. */
export function FeedbackWidgetDemo() {
  const [up, setUp] = useState(false)
  const [fails, setFails] = useState(false)
  const submit = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        window.setTimeout(() => (fails ? reject(new Error('Simulated failure')) : resolve()), 900)
      }),
    [fails],
  )
  const side = up ? 'top' : 'bottom'
  const uid = useId()
  return (
    <div className={styles.demo} data-house>
      <details className={styles.options} data-side={side}>
        <summary className={styles.optionsSummary}>Preview options</summary>
        <div className={styles.optionsBody}>
          <div className={styles.optionRow}>
            <span id={`${uid}-up`}>Open the panel upward</span>
            <button type="button" role="switch" aria-checked={up} aria-labelledby={`${uid}-up`} className={styles.toggle} onClick={() => setUp(!up)} />
          </div>
          <div className={styles.optionRow}>
            <span id={`${uid}-fail`}>Make sending fail</span>
            <button type="button" role="switch" aria-checked={fails} aria-labelledby={`${uid}-fail`} className={styles.toggle} onClick={() => setFails(!fails)} />
          </div>
        </div>
      </details>
      <section className={styles.classCard} aria-label="Thursday throwing class">
        <header className={styles.classHead}>
          <div className={styles.classTitle}>
            <h3>Thursday throwing class</h3>
            <p>Sample class. Feedback goes nowhere.</p>
          </div>
          <span className={styles.classChip}>Attended</span>
        </header>
        <div className={styles.classBody}>
          <dl className={styles.classFacts}>
            <div><dt>Studio</dt><dd>Wheel room 2</dd></div>
            <div><dt>Teacher</dt><dd>Mirela Dunsmore</dd></div>
            <div><dt>Time</dt><dd>18:30 to 20:30</dd></div>
          </dl>
          <div className={styles.classNotes} aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>
        <footer className={styles.classFoot}>
          <span className={styles.classFootNote}>Finished 40 minutes ago</span>
          <div className={styles.widgetDock}>
            <FeedbackWidget side={side} align="end" onSubmit={submit} />
          </div>
        </footer>
      </section>
    </div>
  )
}
