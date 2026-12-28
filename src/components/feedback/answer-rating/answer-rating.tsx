'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Copy, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { Switch } from '../../inputs/switch/switch'
import { Collapse, Mark } from '../../kit/kit'
import { COMPASS_POINTS, COMPASS_RING, COMPASS_TICKS } from './answer-rating-art'
import styles from './answer-rating.module.css'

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
  positiveReasons = ['Correct figures', 'Clear steps', 'Good worked example', 'Saved a trip to the plotter'],
  allowComment = true,
  commentPlaceholder = 'Add a note for the desk (optional)',
  commentMaxLength = 1000,
  privacyNote = 'The desk reads this reply and your note',
  thanksMessage,
  thanksDuration = 1600,
  disabled = false,
  reasons,
  onSubmit,
}: FeedbackCore) {
  const reduced = useReducedMotion()
  const negative = negativeReasons ?? reasons ?? ['Wrong scale or figures', 'Missed the question', 'Too long', 'Unsafe advice', 'Other']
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
      setError(err instanceof Error ? err.message : 'Could not save your mark')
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
        setError(err instanceof Error ? err.message : 'Could not send your note')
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
        type="button"
        className={styles.tool}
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
          <Icon size={iconSize.md} aria-hidden="true" fill={on ? 'currentColor' : 'none'} />
        </motion.span>
      </motion.button>
    )
  })

  const details = (
    <Collapse open={panel !== 'closed' && !!value} id={panelId}>
      <div
        className={styles.panel}
        role="group"
        aria-label="Reply feedback"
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
                  Noted, thank you
                </p>
                <p className={styles.muted}>{thanksMessage ?? (simulated ? 'Sample mode, nothing was sent.' : 'The desk will use it on the next revision.')}</p>
              </div>
            </motion.div>
          ) : (
            showForm && (
              <motion.div key="form" className={styles.form} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                {chips.length > 0 && (
                  <fieldset className={styles.reasons}>
                    <legend className={styles.question}>{value === 'down' ? 'What should the desk fix?' : 'What worked well?'}</legend>
                    <div className={styles.list}>
                      {chips.map((reason) => {
                        const on = picked.includes(reason)
                        return (
                          <button key={reason} type="button" className={styles.reason} aria-pressed={on} disabled={panel === 'sending'} onClick={() => toggle(reason)}>
                            <span className={styles.box} aria-hidden="true">
                              {on && <Check size={iconSize.xs} />}
                            </span>
                            <span>{reason}</span>
                          </button>
                        )
                      })}
                    </div>
                  </fieldset>
                )}
                {value === 'down' && allowComment && (
                  <textarea ref={note} className={styles.note} aria-label="Note for the desk" rows={2} maxLength={commentMaxLength} placeholder={commentPlaceholder} value={comment} disabled={panel === 'sending'} onChange={(event) => setComment(event.target.value)} />
                )}
                {panel === 'error' && (
                  <p className={styles.error} role="alert">
                    <AlertCircle size={iconSize.sm} aria-hidden="true" />
                    {error || 'Could not send your note'}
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
  )

  return { buttons, details }
}

/** The feedback control on its own: helpful and unhelpful buttons, a reasons list that opens below them, and a short confirmation. */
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

const SAMPLE_PROMPT = 'Which paper keeps the 1:25,000 hiking sheets flat after they are folded?'
const SAMPLE_REPLY = 'Use a 120 gsm uncoated matte stock. It folds cleanly along the grain and the ink does not crack at the creases. Fold parallel to the grain and press each crease once.'

export interface AnswerRatingProps extends Omit<FeedbackActionsProps, 'leading'> {
  /** The assistant that wrote the reply. The mark draws at 16px and defaults to a compass rose. */
  model?: { name: string; mark?: ReactNode }
  /** The question shown beside the reply. Pass null to hide it. */
  prompt?: ReactNode | null
  /** The reply body. Defaults to a sample answer about map paper. */
  children?: ReactNode
  /** Plain text for the copy action. Pass null to hide copy. */
  copyText?: string | null
  /** Shows an ask again action in the header. */
  onRegenerate?: () => void
}

/**
 * A reply panel from a print desk assistant. The header holds the assistant name with copy, ask again and the two rating buttons.
 * An unhelpful mark opens a reasons list and a note below the reply, a helpful mark asks what worked, and sending shows a short
 * confirmation before the panel folds shut.
 */
export function AnswerRating({ model = { name: 'Plate Desk Assistant' }, prompt = SAMPLE_PROMPT, children, copyText, onRegenerate, className, trailing, ...feedback }: AnswerRatingProps) {
  const reduced = useReducedMotion()
  const [copied, setCopied] = useState(false)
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
      <header className={styles.head}>
        <div className={styles.who}>
          {model.mark ?? <CompassMark />}
          <span>{model.name}</span>
        </div>
        <div className={styles.tools}>
          {text && (
            <button type="button" className={styles.tool} aria-label={copied ? 'Copied' : 'Copy reply'} onClick={copy}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={copied ? 'done' : 'copy'} className={styles.icon} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast, ease: easing.standard }}>
                  {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                </motion.span>
              </AnimatePresence>
            </button>
          )}
          {onRegenerate && (
            <button type="button" className={styles.again} onClick={onRegenerate}>
              Ask again
            </button>
          )}
          {buttons}
        </div>
      </header>
      {prompt !== null && <p className={styles.prompt}>{prompt}</p>}
      <div className={styles.body}>{children ?? <p>{SAMPLE_REPLY}</p>}</div>
      {trailing && <div className={styles.foot}>{trailing}</div>}
      {details}
    </section>
  )
}

/** The reply panel with a switch that makes the next send fail, so the inline error and Try again can be seen. */
export function AnswerRatingDemo(props: AnswerRatingProps) {
  const [fail, setFail] = useState(false)
  const failRef = useRef(fail)
  useEffect(() => {
    failRef.current = fail
  }, [fail])
  const onFeedback = useCallback(async (event: FeedbackEvent, { signal }: { signal: AbortSignal }) => {
    await sleep(event.stage === 'rating' ? 150 : 800, signal)
    if (event.stage === 'details' && failRef.current) throw new Error('The note did not reach the desk. Check the connection and try again.')
  }, [])
  return (
    <div className={styles.demo} data-house="">
      <AnswerRating onFeedback={onFeedback} {...props} />
      <div className={styles.demoControls}>
        <p>Sample answer. Feedback is simulated.</p>
        <Switch label="Fail the next send" checked={fail} onCheckedChange={setFail} />
      </div>
    </div>
  )
}
