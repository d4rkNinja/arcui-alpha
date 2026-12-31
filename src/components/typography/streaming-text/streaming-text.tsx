'use client'
import { Play, RotateCcw, Square } from 'lucide-react'
import { useRef, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useActive } from '../../../hooks/use-active'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useStream } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { CopyButton } from '../../actions/copy-button/copy-button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './streaming-text.module.css'

/** Text that streams in word by word with a caret, can be stopped and continued, and can be copied. Screen readers hear the finished response once. */
export function StreamingText({ text = 'Your export is being prepared. It includes every invoice from the last quarter, grouped by customer, with refunds listed separately.', replay = true, className }: {
  /** The full response. It is revealed a few characters at a time. */
  text?: string
  /** Offers Replay once the response is complete. */
  replay?: boolean
  /** Class on the text block. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const [stopped, setStopped] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  // Off screen or in a hidden tab the response waits, so it is still arriving when someone looks.
  const active = useActive(root)
  const stream = useStream(text, !reduced && !stopped && active, 2)
  const done = reduced || stream.done
  const shown = reduced ? text : stream.text
  const act = () => {
    if (!done) return setStopped((v) => !v)
    setStopped(false)
    stream.restart()
  }
  return (
    <div ref={root} className={s.root}>
      <div className={s.stack}>
        {/* The full text holds the final height, so nothing below moves while it streams. */}
        <p aria-hidden="true" className={cx(s.text, s.ghost, className)}>{text}</p>
        <p aria-hidden="true" className={cx(s.text, className)}>
          {reduced ? text : shown.split(/(\s+)/).map((word, i) => <span key={i} className={s.word}>{word}</span>)}
          {!done && <span className={s.caret} data-paused={stopped || undefined} />}
        </p>
      </div>
      <span className={s.srOnly} role="status">{done ? text : stopped ? 'Response stopped' : ''}</span>
      <div className={s.actions}>
        {!reduced && (!done || replay) && (
          <Button size="sm" variant={done ? 'ghost' : 'secondary'} onClick={act}>
            {done ? <RotateCcw size={iconSize.sm} aria-hidden="true" /> : stopped ? <Play size={iconSize.sm} aria-hidden="true" /> : <Square size={iconSize.sm} aria-hidden="true" />}
            {done ? 'Replay' : stopped ? 'Continue' : 'Stop'}
          </Button>
        )}
        {(done || stopped) && <CopyButton value={shown} label="Copy response" iconOnly variant="plain" />}
      </div>
    </div>
  )
}

const replies = [
  {
    id: 'limits',
    label: 'Rate limits',
    question: 'What are the API rate limits?',
    answer: 'Each API key can send 600 requests a minute, with short bursts up to 100 a second. When you go over, the response has status 429 and a Retry-After header. Wait that many seconds, then send the request again.',
  },
  {
    id: 'invoices',
    label: 'Invoices',
    question: 'Where do I find last month’s invoice?',
    answer: 'Open Settings, then Billing. Every invoice is listed with its date and total, and you can download each one as a PDF. Billing admins also get a copy by email on the first of the month.',
  },
  {
    id: 'deploys',
    label: 'Rollbacks',
    question: 'How do I roll back a deploy?',
    answer: 'Open the deploy history, pick the last version that worked, and choose Roll back. Traffic moves to that version in about a minute. Database migrations are not reversed, so check those separately.',
  },
]

/** A support assistant answering one of three questions. The reply streams in and can be stopped, continued, copied or replayed. */
export function StreamingTextDemo() {
  const [asked, setAsked] = useState(replies[0]!.id)
  const current = replies.find((c) => c.id === asked) ?? replies[0]!
  return (
    <div className={s.demo}>
      <section className={s.card} aria-label="Support assistant">
        <h3 className={s.question}>{current.question}</h3>
        <StreamingText key={current.id} text={current.answer} />
      </section>
      <SegmentedControl label="Question" value={asked} onValueChange={setAsked} options={replies.map((c) => ({ value: c.id, label: c.label }))} />
      <p className={s.note}>Sample assistant. Replies are simulated and nothing is sent.</p>
    </div>
  )
}
