'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Copy, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { Switch } from '../../inputs/switch/switch'
import { Collapse, Mark } from '../../kit/kit'
import styles from './answer-rating.module.css'

export type FeedbackRating = 'up' | 'down' | null
/** What is sent to onFeedback. "rating" fires on every thumb press, "details" when reasons or a note are submitted. */
export interface FeedbackEvent {
  stage: 'rating' | 'details'
  rating: FeedbackRating
  reasons: string[]
  comment: string
  messageId?: string
}

export interface FeedbackActionsProps {
  /** Actions rendered before the thumbs, such as copy. Use 16px icons. */
  leading?: ReactNode
  /** Persists feedback. Reject to show the inline error and Try again. The signal aborts when the panel closes or the rating changes. Without it, sends are simulated. */
  onFeedback?: (event: FeedbackEvent, context: { signal: AbortSignal }) => void | Promise<void>
  /** Passed back on every event so feedback can be stored against a message. */
  messageId?: string
  /** Controlled rating. Leave undefined to let the control own it. */
  rating?: FeedbackRating
  /** Initial rating when uncontrolled. */
  defaultRating?: FeedbackRating
  /** Called on every rating change, including clearing it by pressing the active thumb again. */
  onRatingChange?: (rating: FeedbackRating) => void
  /** Reason chips offered after a thumbs down. A chip labelled Other moves focus to the note. */
  negativeReasons?: string[]
  /** Chips offered after a thumbs up. Pass an empty list to skip the follow up row. */
  positiveReasons?: string[]
  /** Shows the optional note field after a thumbs down. */
  allowComment?: boolean
  /** Placeholder for the note field. */
  commentPlaceholder?: string
  /** Maximum note length. */
  commentMaxLength?: number
  /** Quiet line next to Submit about what gets shared. */
  privacyNote?: ReactNode
  /** Second line of the thank you state. */
  thanksMessage?: ReactNode
  /** How long the thank you state holds before the panel folds away, in ms. */
  thanksDuration?: number
  /** Content pinned to the end of the row, such as a timestamp. */
  trailing?: ReactNode
  /** Disables the thumbs, for example while the reply is still streaming. */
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

/** The feedback control on its own: thumbs up and down, the reasons panel, the thank you state. */
export function FeedbackActions({
  leading,
  onFeedback,
  messageId,
  rating,
  defaultRating = null,
  onRatingChange,
  negativeReasons,
  positiveReasons = ['Accurate', 'Easy to follow', 'Good examples', 'Saved me time'],
  allowComment = true,
  commentPlaceholder = 'Add details (optional)',
  commentMaxLength = 1000,
  privacyNote = 'Shares this reply for review',
  thanksMessage,
  thanksDuration = 1600,
  trailing,
  disabled = false,
  reasons,
  onSubmit,
  className,
}: FeedbackActionsProps) {
  const reduced = useReducedMotion()
  const negative = negativeReasons ?? reasons ?? ['Inaccurate', 'Not helpful', 'Too long', 'Unsafe', 'Other']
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

  const close = useCallback(() => {
    control.current?.abort()
    setPanel('closed')
  }, [])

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
    if (!value) return
    control.current?.abort()
    const ac = new AbortController()
    control.current = ac
    setPanel('sending')
    setError('')
    deliver({ stage: 'details', rating: value, reasons: picked, comment: comment.trim(), messageId }, ac).then(
      () => {
        if (ac.signal.aborted) return
        setPanel('thanks')
        onSubmit?.({ vote: value, reasons: picked })
        fold(() => setPanel('closed'), thanksDuration)
      },
      (err: unknown) => {
        if (ac.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Could not send feedback')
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
  const fade = { duration: reduced ? duration.instant : duration.standard, ease: easing.standard }

  return (
    <div className={[styles.actions, className].filter(Boolean).join(' ')}>
      <div className={styles.row}>
        {leading}
        {(
          [
            ['up', ThumbsUp, 'Good response'],
            ['down', ThumbsDown, 'Bad response'],
          ] as const
        ).map(([key, Icon, label]) => {
          const on = value === key
          return (
            <motion.button
              key={key}
              type="button"
              className={styles.thumb}
              aria-label={label}
              aria-pressed={on}
              aria-expanded={panel !== 'closed' && on ? true : undefined}
              aria-controls={on && panel !== 'closed' ? panelId : undefined}
              disabled={disabled}
              whileTap={reduced ? undefined : { scale: 0.9 }}
              transition={transitions.press}
              onClick={() => choose(key)}
            >
              <motion.span className={styles.icon} initial={false} animate={{ scale: on && !reduced ? 1.12 : 1 }} transition={reduced ? transitions.instant : transitions.gesture}>
                <Icon size={16} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />
              </motion.span>
            </motion.button>
          )
        })}
        {trailing && <span className={styles.trailing}>{trailing}</span>}
      </div>
      <Collapse open={panel !== 'closed' && !!value} id={panelId}>
        <div
          className={styles.panel}
          role="group"
          aria-label="Feedback details"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && panel !== 'sending') {
              event.stopPropagation()
              close()
            }
          }}
        >
          <AnimatePresence mode="wait" initial={false}>
            {panel === 'thanks' ? (
              <motion.div key="thanks" className={styles.thanks} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                <Mark />
                <div>
                  <p className={styles.thanksTitle} role="status">
                    Thanks for the feedback
                  </p>
                  <p className={styles.muted}>{thanksMessage ?? (simulated ? 'Simulated, nothing was sent.' : 'It helps improve future replies.')}</p>
                </div>
              </motion.div>
            ) : (
              showForm && (
                <motion.div key="form" className={styles.form} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                  {chips.length > 0 && (
                    <>
                      <p className={styles.question}>{value === 'down' ? 'What went wrong?' : 'What was good?'}</p>
                      <div className={styles.chips} role="group" aria-label={value === 'down' ? 'Reasons' : 'What was good'}>
                        {chips.map((reason) => (
                          <button key={reason} type="button" className={styles.chip} aria-pressed={picked.includes(reason)} disabled={panel === 'sending'} onClick={() => toggle(reason)}>
                            {reason}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {value === 'down' && allowComment && (
                    <textarea ref={note} className={styles.note} aria-label="Optional note" rows={2} maxLength={commentMaxLength} placeholder={commentPlaceholder} value={comment} disabled={panel === 'sending'} onChange={(event) => setComment(event.target.value)} />
                  )}
                  {panel === 'error' && (
                    <p className={styles.error} role="alert">
                      <AlertCircle size={14} aria-hidden="true" />
                      {error || 'Could not send feedback'}
                    </p>
                  )}
                  <div className={styles.submitRow}>
                    <span className={styles.privacy}>{privacyNote}</span>
                    <button type="button" className={styles.submit} disabled={panel === 'sending'} onClick={submit}>
                      {panel === 'sending' && <span className={styles.spin} aria-hidden="true" />}
                      <span>{panel === 'error' ? 'Try again' : panel === 'sending' ? 'Sending' : 'Submit'}</span>
                    </button>
                  </div>
                </motion.div>
              )
            )}
          </AnimatePresence>
        </div>
      </Collapse>
    </div>
  )
}

function ClaudeMark() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" className={styles.claude}>
      <path d="M12 2v6M12 16v6M2 12h6M16 12h6M4.9 4.9l4.2 4.2M14.9 14.9l4.2 4.2M19.1 4.9l-4.2 4.2M9.1 14.9l-4.2 4.2" />
    </svg>
  )
}

const SAMPLE_PROMPT = 'Why is my orders query slower with the new index?'
const SAMPLE_REPLY = 'The index sorts orders by date before filtering for payment. Try indexing both status and created_at so the database can filter and sort in one pass.'

export interface AnswerRatingProps extends Omit<FeedbackActionsProps, 'leading'> {
  /** The model that wrote the reply. The mark draws at 16px and defaults to a generic starburst. */
  model?: { name: string; mark?: ReactNode }
  /** The person's message shown above the reply. Pass null to hide it. */
  prompt?: ReactNode | null
  /** The reply body. Defaults to a sample database answer. */
  children?: ReactNode
  /** Plain text for the copy action. Pass null to hide copy. */
  copyText?: string | null
  /** Shows a regenerate action in the row. */
  onRegenerate?: () => void
}

/**
 * An AI reply card with feedback: copy, thumbs up and thumbs down. Thumbs down opens an inline panel with reason chips and an optional note,
 * thumbs up asks what was good, and a submit shows a short thank you before the panel folds back into the row.
 */
export function AnswerRating({ model = { name: 'Claude Sonnet 5.5' }, prompt = SAMPLE_PROMPT, children, copyText, onRegenerate, className, ...feedback }: AnswerRatingProps) {
  const reduced = useReducedMotion()
  const [copied, setCopied] = useState(false)
  const later = useTimeout()
  const text = copyText === undefined ? (children === undefined ? SAMPLE_REPLY : null) : copyText
  const copy = () => {
    if (!text) return
    void navigator.clipboard?.writeText(text).catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1400)
  }
  const leading = (
    <>
      {text && (
        <button type="button" className={styles.thumb} aria-label={copied ? 'Copied' : 'Copy reply'} onClick={copy}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={copied ? 'done' : 'copy'} className={styles.icon} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast, ease: easing.standard }}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            </motion.span>
          </AnimatePresence>
        </button>
      )}
      {onRegenerate && (
        <button type="button" className={styles.regenerate} onClick={onRegenerate}>
          Regenerate
        </button>
      )}
    </>
  )
  return (
    <section className={[styles.card, className].filter(Boolean).join(' ')} aria-label="AI reply">
      {prompt !== null && <p className={styles.prompt}>{prompt}</p>}
      <div className={styles.who}>
        {model.mark ?? <ClaudeMark />}
        <span>{model.name}</span>
      </div>
      <div className={styles.body}>{children ?? <p>{SAMPLE_REPLY}</p>}</div>
      <FeedbackActions leading={leading} {...feedback} />
    </section>
  )
}

/** The reply card with the preview switch from the reference: make the next send fail, to see the inline error and Try again. */
export function AnswerRatingDemo(props: AnswerRatingProps) {
  const [fail, setFail] = useState(false)
  const failRef = useRef(fail)
  useEffect(() => {
    failRef.current = fail
  }, [fail])
  const onFeedback = useCallback(
    async (event: FeedbackEvent, { signal }: { signal: AbortSignal }) => {
      await sleep(event.stage === 'rating' ? 150 : 800, signal)
      if (event.stage === 'details' && failRef.current) throw new Error('Could not send feedback. Check your connection and try again.')
    },
    [],
  )
  return (
    <div className={styles.demo}>
      <AnswerRating onFeedback={onFeedback} {...props} />
      <Switch label="Simulate send error" checked={fail} onCheckedChange={setFail} />
    </div>
  )
}
