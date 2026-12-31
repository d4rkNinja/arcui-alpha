'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Copy, RefreshCw, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { fade, press, pressIcon, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { Switch } from '../../inputs/switch/switch'
import { Collapse, Mark } from '../../kit/kit'
import { COMPASS_POINTS, COMPASS_RING, COMPASS_TICKS } from './answer-rating-art'
import styles from './answer-rating.module.css'

/** One panel replaces another in the same spot: the old one is gone before the new one is legible. */
const takeover = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0, transition: transitions.instant },
  transition: { ...transitions.enter, delay: duration.instant },
}

export type FeedbackRating = 'up' | 'down' | null
/** What is sent to onFeedback. "rating" fires on every mark press, "details" when reasons or a note are submitted. */
export interface FeedbackEvent {
  stage: 'rating' | 'details'
  rating: FeedbackRating
  reasons: string[]
  comment: string
  messageId?: string
}

export interface FeedbackActionsProps {
  /** Actions rendered before the two rating buttons, such as copy. Use 16px icons. */
  leading?: ReactNode
  /** Stores the feedback. Reject to show the inline error and Try again. The signal aborts when the panel closes or the rating changes. Without it, sends are simulated. */
  onFeedback?: (event: FeedbackEvent, context: { signal: AbortSignal }) => void | Promise<void>
  /** Passed back on every event so feedback can be filed against one reply. */
  messageId?: string
  /** Controlled rating. Leave undefined to let the control own it. */
  rating?: FeedbackRating
  /** Initial rating when uncontrolled. */
  defaultRating?: FeedbackRating
  /** Called on every rating change, including clearing it by pressing the active button again. */
  onRatingChange?: (rating: FeedbackRating) => void
  /** Reasons offered after an unhelpful mark. A reason labelled Other moves focus to the note. */
  negativeReasons?: string[]
  /** Reasons offered after a helpful mark. Pass an empty list to skip the follow up list. */
  positiveReasons?: string[]
  /** Shows the optional note field after an unhelpful mark. */
  allowComment?: boolean
  /** Placeholder for the note field. */
  commentPlaceholder?: string
  /** Maximum note length. */
  commentMaxLength?: number
  /** Quiet line beside the send button about what gets shared. */
  privacyNote?: ReactNode
  /** Second line of the confirmation. */
  thanksMessage?: ReactNode
  /** How long the confirmation holds before the panel folds away, in ms. */
  thanksDuration?: number
  /** Content pinned to the end of the row, such as a timestamp. */
  trailing?: ReactNode
  /** Disables the rating buttons, for example while the reply is still being drawn. */
  disabled?: boolean
  /** Older name for negativeReasons. */
  reasons?: string[]
  /** Called once details were sent. */
  onSubmit?: (result: { vote: string; reasons: string[] }) => void
  /** Class on the root element. */
  className?: string
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(id)
        reject(new DOMException('Aborted', 'AbortError'))
      },
      { once: true },
    )
  })

type Panel = 'closed' | 'open' | 'sending' | 'error' | 'thanks'
type FeedbackCore = Omit<FeedbackActionsProps, 'leading' | 'trailing' | 'className'>

/** Holds the feedback state and returns the rating buttons and the follow up panel as two pieces, so a layout can place them apart. */
function useFeedback({
  onFeedback,
  messageId,
  rating,
  defaultRating = null,
  onRatingChange,
  negativeReasons,
  positiveReasons = ['Accurate', 'Clear', 'Complete', 'Good example'],
  allowComment = true,
  commentPlaceholder = 'Add details (optional)',
  commentMaxLength = 1000,
  privacyNote = 'Includes this reply in your report',
  thanksMessage,
  thanksDuration = 1600,
  disabled = false,
  reasons,
  onSubmit,
}: FeedbackCore) {
  const reduced = useReducedMotion()
  const negative = negativeReasons ?? reasons ?? ['Incorrect', 'Off topic', 'Too long', 'Out of date', 'Other']
  const [inner, setInner] = useState<FeedbackRating>(defaultRating)
  const value = rating === undefined ? inner : rating
  const [panel, setPanel] = useState<Panel>('closed')
  const [picked, setPicked] = useState<string[]>([])
  const [comment, setComment] = useState('')
  const [error, setError] = useState('')
  const control = useRef<AbortController | null>(null)
  const note = useRef<HTMLTextAreaElement>(null)
  const fold = useTimeout()
  const panelId = useId()
  const simulated = !onFeedback

  useEffect(() => () => control.current?.abort(), [])

  const deliver = useCallback(
    async (event: FeedbackEvent, ac: AbortController) => {
      if (onFeedback) await onFeedback(event, { signal: ac.signal })
      else await sleep(event.stage === 'rating' ? 200 : 700, ac.signal)
    },
    [onFeedback],
  )

  const rateRefs = useRef<Partial<Record<'up' | 'down', HTMLButtonElement | null>>>({})
  const panelRef = useRef<HTMLDivElement>(null)

  /** Hands focus back to the mark that opened the panel, but only if the panel still holds it. */
  const restoreFocus = () => {
    if (value && panelRef.current?.contains(document.activeElement)) rateRefs.current[value]?.focus()
  }

  const close = () => {
    control.current?.abort()
    restoreFocus()
    setPanel('closed')
  }

  const choose = (next: 'up' | 'down') => {
    control.current?.abort()
    const ac = new AbortController()
    control.current = ac
    const target: FeedbackRating = value === next ? null : next
    if (rating === undefined) setInner(target)
    onRatingChange?.(target)
    setPicked([])
    setComment('')
    setError('')
    const follow = target === 'down' || (target === 'up' && positiveReasons.length > 0)
    setPanel(follow ? 'open' : 'closed')
    deliver({ stage: 'rating', rating: target, reasons: [], comment: '', messageId }, ac).catch((err: unknown) => {
      if (ac.signal.aborted) return
      setError(err instanceof Error ? err.message : 'Could not save your rating')
      setPanel('error')
    })
  }

  const submit = () => {
    if (!value || panel === 'sending') return
    control.current?.abort()
    const ac = new AbortController()
    control.current = ac
    setPanel('sending')
    setError('')
    deliver({ stage: 'details', rating: value, reasons: picked, comment: comment.trim(), messageId }, ac).then(
      () => {
        if (ac.signal.aborted) return
        restoreFocus()
        setPanel('thanks')
        onSubmit?.({ vote: value, reasons: picked })
        fold(() => setPanel('closed'), thanksDuration)
      },
      (err: unknown) => {
        if (ac.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Could not send your feedback')
        setPanel('error')
      },
    )
  }

  const toggle = (reason: string) => {
    const on = picked.includes(reason)
    setPicked(on ? picked.filter((r) => r !== reason) : [...picked, reason])
    if (!on && reason === 'Other') requestAnimationFrame(() => note.current?.focus())
  }

  const showForm = panel === 'open' || panel === 'sending' || panel === 'error'
  const chips = value === 'down' ? negative : positiveReasons
  const sending = panel === 'sending'
  const question = value === 'down' ? 'What should be better?' : 'What did it get right?'

  const buttons = (
    [
      ['up', ThumbsUp, 'Helpful reply'],
      ['down', ThumbsDown, 'Unhelpful reply'],
    ] as const
  ).map(([key, Icon, label]) => {
    const on = value === key
    return (
      <motion.button
        key={key}
        ref={(node) => { rateRefs.current[key] = node }}
        type="button"
        className={styles.tool}
        aria-label={label}
        aria-pressed={on}
        aria-expanded={panel !== 'closed' && on ? true : undefined}
        aria-controls={on && panel !== 'closed' ? panelId : undefined}
        disabled={disabled}
        {...(reduced ? {} : pressIcon)}
        onClick={() => choose(key)}
      >
        <motion.span className={styles.icon} initial={false} animate={{ scale: on && !reduced ? 1.12 : 1, rotate: on && !reduced ? (key === 'up' ? -8 : 8) : 0 }} transition={reduced ? transitions.instant : transitions.gesture}>
          <Icon size={iconSize.md} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />
        </motion.span>
      </motion.button>
    )
  })

  const details = (
    <Collapse open={panel !== 'closed' && !!value} id={panelId}>
      <div className={styles.inset}>
        <AutoHeight>
          <div
            ref={panelRef}
            className={styles.panel}
            role="group"
            aria-label="Reply feedback"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !sending) {
                event.stopPropagation()
                close()
              }
            }}
          >
            <AnimatePresence mode="popLayout" initial={false}>
              {panel === 'thanks' ? (
                <motion.div key="thanks" className={styles.thanks} {...takeover}>
                  <Mark />
                  <div>
                    <p className={styles.thanksTitle} role="status">Thanks for the feedback</p>
                    <p className={styles.muted}>{thanksMessage ?? (simulated ? 'Sample mode, nothing was sent.' : 'It goes to the team with this reply.')}</p>
                  </div>
                </motion.div>
              ) : (
                showForm && (
                  <motion.div key={`form-${value}`} className={styles.form} {...takeover}>
                    <div className={styles.formHead}>
                      <p className={styles.question} id={`${panelId}-q`}>{question}</p>
                      <button type="button" className={styles.close} aria-label="Close feedback" disabled={sending} onClick={close}>
                        <X size={iconSize.sm} aria-hidden="true" />
                      </button>
                    </div>
                    {chips.length > 0 && (
                      <div className={styles.reasons} role="group" aria-labelledby={`${panelId}-q`}>
                        {chips.map((reason) => {
                          const on = picked.includes(reason)
                          return (
                            <motion.button key={reason} type="button" className={styles.reason} aria-pressed={on} disabled={sending} {...(reduced ? {} : press)} onClick={() => toggle(reason)}>
                              <AnimatePresence initial={false}>
                                {on && (
                                  <motion.span key="tick" className={styles.tick} aria-hidden="true" initial={{ width: 0, opacity: 0 }} animate={{ width: 'auto', opacity: 1 }} exit={{ width: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.morph}>
                                    <Check size={iconSize.xs} />
                                  </motion.span>
                                )}
                              </AnimatePresence>
                              <span>{reason}</span>
                            </motion.button>
                          )
                        })}
                      </div>
                    )}
                    {value === 'down' && allowComment && (
                      <textarea ref={note} className={styles.note} aria-label="Feedback details" rows={3} maxLength={commentMaxLength} placeholder={commentPlaceholder} value={comment} disabled={sending} onChange={(event) => setComment(event.target.value)} />
                    )}
                    {panel === 'error' && (
                      <p className={styles.error} role="alert">
                        <AlertCircle size={iconSize.sm} aria-hidden="true" />
                        <span>{error || 'Could not send your feedback'}</span>
                      </p>
                    )}
                    <div className={styles.submitRow}>
                      <span className={styles.privacy}>{privacyNote}</span>
                      <span className={styles.submitActions}>
                        <Button variant="ghost" size="sm" disabled={sending} onClick={close}>Cancel</Button>
                        <Button size="sm" status={sending ? 'loading' : 'idle'} onClick={submit}>{panel === 'error' ? 'Try again' : 'Submit'}</Button>
                      </span>
                    </div>
                  </motion.div>
                )
              )}
            </AnimatePresence>
          </div>
        </AutoHeight>
      </div>
    </Collapse>
  )

  return { buttons, details }
}

/** Follows the height of what it holds, so the form, an error line and the thank you grow and shrink instead of snapping. */
function AutoHeight({ children }: { children: ReactNode }) {
  const reduced = useReducedMotion()
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  useLayoutEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setHeight(node.offsetHeight))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <motion.div className={styles.auto} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.morph}>
      <div ref={inner}>{children}</div>
    </motion.div>
  )
}

/** The feedback control on its own: helpful and unhelpful buttons, reasons that open below them, and a short confirmation. */
export function FeedbackActions({ leading, trailing, className, ...core }: FeedbackActionsProps) {
  const { buttons, details } = useFeedback(core)
  return (
    <div className={[styles.actions, className].filter(Boolean).join(' ')} data-house="">
      <div className={styles.row}>
        {leading}
        {buttons}
        {trailing && <span className={styles.trailing}>{trailing}</span>}
      </div>
      {details}
    </div>
  )
}

function CompassMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true" className={styles.compass}>
      <circle {...COMPASS_RING} />
      <path d={COMPASS_POINTS} />
      <path d={COMPASS_TICKS} />
    </svg>
  )
}

const SAMPLE_PROMPT = 'Why did last night’s deploy take 14 minutes?'
const SAMPLE_REPLY = 'The lockfile changed, so the build cache was skipped and every package was installed again. Restoring the previous cache as a fallback should bring the build back to about 4 minutes.'
const SAMPLE_RETRY = 'The install step did most of the damage: 9 of the 14 minutes. A changed lockfile invalidated the cache. Add a fallback cache key and only changed packages are fetched.'

export interface AnswerRatingProps extends Omit<FeedbackActionsProps, 'leading'> {
  /** The assistant that wrote the reply. The mark draws at 16px and defaults to a compass rose. */
  model?: { name: string; mark?: ReactNode }
  /** The question shown above the reply. Pass null to hide it. */
  prompt?: ReactNode | null
  /** The reply body. Defaults to a sample answer about a slow deploy. */
  children?: ReactNode
  /** Plain text for the copy action. Pass null to hide copy. */
  copyText?: string | null
  /** Shows an ask again action in the message row. */
  onRegenerate?: () => void
}

/**
 * An assistant reply with its action row: copy, ask again and two rating buttons. An unhelpful rating opens reasons and a note,
 * a helpful one asks what worked, and sending shows a short thank you before the panel folds back into the row.
 */
export function AnswerRating({ model = { name: 'Workspace assistant' }, prompt = SAMPLE_PROMPT, children, copyText, onRegenerate, className, trailing, ...feedback }: AnswerRatingProps) {
  const reduced = useReducedMotion()
  const [copied, setCopied] = useState(false)
  const [turns, setTurns] = useState(0)
  const later = useTimeout()
  const { buttons, details } = useFeedback(feedback)
  const text = copyText === undefined ? (children === undefined ? SAMPLE_REPLY : null) : copyText
  const copy = () => {
    if (!text) return
    void navigator.clipboard?.writeText(text).catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1400)
  }
  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-label="Assistant reply" data-house="">
      {prompt !== null && <p className={styles.prompt}>{prompt}</p>}
      <div className={styles.who}>
        {model.mark ?? <CompassMark />}
        <span>{model.name}</span>
      </div>
      <div className={styles.body}>{children ?? <p>{SAMPLE_REPLY}</p>}</div>
      <div className={styles.row}>
        {text && (
          <motion.button type="button" className={styles.tool} aria-label={copied ? 'Copied' : 'Copy reply'} {...(reduced ? {} : pressIcon)} onClick={copy}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={copied ? 'done' : 'copy'} className={styles.icon} {...fade}>
                {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        )}
        {onRegenerate && (
          <motion.button type="button" className={styles.tool} aria-label="Ask again" {...(reduced ? {} : pressIcon)} onClick={() => { setTurns((n) => n + 1); onRegenerate() }}>
            <motion.span className={styles.icon} initial={false} animate={{ rotate: reduced ? 0 : turns * 360 }} transition={reduced ? transitions.instant : transitions.layout}>
              <RefreshCw size={iconSize.md} aria-hidden="true" />
            </motion.span>
          </motion.button>
        )}
        {buttons}
        {trailing && <span className={styles.trailing}>{trailing}</span>}
      </div>
      {details}
    </section>
  )
}

/** A sample reply where Ask again swaps the answer and a switch makes the next send fail, so the retry can be seen. */
export function AnswerRatingDemo(props: AnswerRatingProps) {
  const [fail, setFail] = useState(false)
  const [retry, setRetry] = useState(false)
  const failRef = useRef(fail)
  useEffect(() => {
    failRef.current = fail
  }, [fail])
  const onFeedback = useCallback(async (event: FeedbackEvent, { signal }: { signal: AbortSignal }) => {
    await sleep(event.stage === 'rating' ? 150 : 800, signal)
    if (event.stage === 'details' && failRef.current) throw new Error('Your feedback did not send. Check the connection and try again.')
  }, [])
  const reply = retry ? SAMPLE_RETRY : SAMPLE_REPLY
  return (
    <div className={styles.demo} data-house="">
      <AnswerRating
        onFeedback={onFeedback}
        onRegenerate={() => setRetry((value) => !value)}
        copyText={reply}
        {...props}
      >
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={reply} {...fade}>{reply}</motion.p>
        </AnimatePresence>
      </AnswerRating>
      <div className={styles.demoControls}>
        <Switch label="Fail the next send" checked={fail} onCheckedChange={setFail} />
        <p>Sample answer. Feedback is simulated.</p>
      </div>
    </div>
  )
}
