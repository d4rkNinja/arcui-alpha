'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Asterisk, Bug, CircleHelp, CreditCard, Frown, Hash, LifeBuoy, Lightbulb, Mail, Meh, MessagesSquare, Pause, Play, RotateCcw, Smile } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import styles from './triage-lanes.module.css'

export type TicketChannel = 'email' | 'intercom' | 'slack' | 'zendesk'
export type TicketIntent = 'billing' | 'refund' | 'bug' | 'feature' | 'question'
export type TicketSentiment = 'positive' | 'neutral' | 'negative'

export type TicketClassification = {
  /** What the customer wants. */
  intent: TicketIntent
  /** How the customer feels. */
  sentiment: TicketSentiment
  /** 0 to 1. */
  confidence: number
}

export type TicketMessage = {
  /** Stable id. */
  id: string
  /** Where it came from. */
  channel: TicketChannel
  /** Customer name. */
  customer: string
  /** Customer company. */
  company: string
  /** Short subject. */
  subject: string
  /** First line of the message. */
  preview: string
  /** Time label such as 9:42. */
  receivedAt?: string
  /** What the built-in simulated classifier answers. */
  sample?: TicketClassification
}

export type TicketLane = {
  /** Stable id. */
  id: string
  /** Lane name. */
  label: string
  /** People tickets are assigned to, round robin. */
  assignees?: string[]
  /** Tickets routed earlier. */
  count: number
  /** Marks the lane that collects low confidence tickets. */
  review?: boolean
}

export type RoutedTicket = {
  id: string
  subject: string
  channel: TicketChannel
  classification: TicketClassification
  lane: string
  assignee?: string
  /** For review tickets, the lane the classifier would pick. */
  suggested?: string
}

export type TriageLanesProps = {
  /** Incoming messages, processed in order. */
  tickets?: TicketMessage[]
  /** Team lanes left to right. */
  lanes?: TicketLane[]
  /** Tickets already in the lanes on first render, newest first. */
  initialRouted?: RoutedTicket[]
  /** Your classifier. Reject to show the error state. Simulated when omitted. */
  classify?: (ticket: TicketMessage, context: { signal: AbortSignal }) => Promise<TicketClassification>
  /** Picks the lane id for a confident classification. */
  route?: (ticket: TicketMessage, classification: TicketClassification) => string
  /** Confidence below this sends the ticket to the review lane. */
  reviewThreshold?: number
  /** Starts over when the queue runs out. */
  loop?: boolean
  /** Controls the flow. Pair with onPausedChange. */
  paused?: boolean
  /** Starts paused when uncontrolled. */
  defaultPaused?: boolean
  /** Called by the Pause and Resume button. */
  onPausedChange?: (paused: boolean) => void
  /** Called when a ticket lands in a lane. */
  onRoute?: (ticket: RoutedTicket) => void
  /** Called when someone confirms a review ticket's suggested lane. */
  onReview?: (ticket: RoutedTicket, lane: string) => void
  /** Rows shown per lane. */
  maxVisible?: number
  /** Playback speed multiplier for the simulated flow. */
  speed?: number
  /** Card title. */
  title?: string
  /** Classifier model name. */
  model?: string
  /** Class on the root section. */
  className?: string
}

const sampleTickets: TicketMessage[] = [
  { id: 't1', channel: 'slack', customer: 'Aiko Tanaka', company: 'Brightline', subject: 'Okta sync', preview: 'Can we sync Okta groups before adding 140 seats?', receivedAt: '9:42', sample: { intent: 'feature', sentiment: 'positive', confidence: 0.91 } },
  { id: 't2', channel: 'email', customer: 'Marta Silva', company: 'Northfield', subject: 'Invoice mismatch', preview: 'Our March invoice shows 12 seats but we only have 9.', receivedAt: '9:44', sample: { intent: 'billing', sentiment: 'negative', confidence: 0.95 } },
  { id: 't3', channel: 'zendesk', customer: 'Ben Carter', company: 'Kestrel', subject: 'Webhook retries', preview: 'Webhooks stop retrying after the third failure.', receivedAt: '9:46', sample: { intent: 'bug', sentiment: 'neutral', confidence: 0.93 } },
  { id: 't4', channel: 'intercom', customer: 'Lena Fischer', company: 'Oakline', subject: 'Quick question', preview: 'Hi, something looks off with my account. Can someone look?', receivedAt: '9:47', sample: { intent: 'question', sentiment: 'neutral', confidence: 0.52 } },
  { id: 't5', channel: 'email', customer: 'Omar Haddad', company: 'Fairlight', subject: 'Excel export', preview: 'Could exports also come as xlsx, not only CSV?', receivedAt: '9:51', sample: { intent: 'feature', sentiment: 'positive', confidence: 0.89 } },
  { id: 't6', channel: 'slack', customer: 'Priya Nair', company: 'Halden', subject: 'Refund request', preview: 'We moved plans by mistake and would like the difference back.', receivedAt: '9:53', sample: { intent: 'refund', sentiment: 'negative', confidence: 0.96 } },
]

const sampleLanes: TicketLane[] = [
  { id: 'billing', label: 'Billing', assignees: ['Andre Williams', 'Sofia Ramirez'], count: 15 },
  { id: 'engineering', label: 'Engineering', assignees: ['Daniel Kim', 'Olivia Bennett'], count: 10 },
  { id: 'success', label: 'Success', assignees: ['Hannah Walsh', 'Jordan Reyes'], count: 6 },
  { id: 'review', label: 'Needs review', count: 1, review: true },
]

const cls = (intent: TicketIntent, confidence: number, sentiment: TicketSentiment = 'neutral'): TicketClassification => ({ intent, sentiment, confidence })
const sampleRouted: RoutedTicket[] = [
  { id: 'r1', subject: 'Duplicate charge', channel: 'email', classification: cls('billing', 0.97), lane: 'billing', assignee: 'Andre Williams' },
  { id: 'r2', subject: 'Receipt', channel: 'email', classification: cls('billing', 0.92), lane: 'billing', assignee: 'Andre Williams' },
  { id: 'r3', subject: 'New card', channel: 'intercom', classification: cls('billing', 0.96), lane: 'billing', assignee: 'Sofia Ramirez' },
  { id: 'r4', subject: 'CSV export', channel: 'intercom', classification: cls('bug', 0.94), lane: 'engineering', assignee: 'Daniel Kim' },
  { id: 'r5', subject: 'API limit', channel: 'zendesk', classification: cls('bug', 0.93), lane: 'engineering', assignee: 'Daniel Kim' },
  { id: 'r6', subject: 'Safari SSO', channel: 'slack', classification: cls('bug', 0.95), lane: 'engineering', assignee: 'Olivia Bennett' },
  { id: 'r7', subject: 'Dark mode', channel: 'intercom', classification: cls('feature', 0.9), lane: 'success', assignee: 'Jordan Reyes' },
  { id: 'r8', subject: 'Plan help', channel: 'email', classification: cls('question', 0.48), lane: 'review', suggested: 'success' },
]

const intents: Record<TicketIntent, { label: string; icon: ReactNode }> = {
  billing: { label: 'Billing', icon: <CreditCard size={14} /> },
  refund: { label: 'Refund', icon: <RotateCcw size={14} /> },
  bug: { label: 'Bug report', icon: <Bug size={14} /> },
  feature: { label: 'Feature request', icon: <Lightbulb size={14} /> },
  question: { label: 'Question', icon: <CircleHelp size={14} /> },
}
const sentiments: Record<TicketSentiment, { label: string; icon: ReactNode }> = {
  positive: { label: 'Positive', icon: <Smile size={14} /> },
  neutral: { label: 'Neutral', icon: <Meh size={14} /> },
  negative: { label: 'Negative', icon: <Frown size={14} /> },
}
const channels: Record<TicketChannel, { label: string; icon: ReactNode; tone: string }> = {
  email: { label: 'Email', icon: <Mail size={15} />, tone: 'var(--danger)' },
  intercom: { label: 'Intercom', icon: <MessagesSquare size={15} />, tone: 'var(--foreground)' },
  slack: { label: 'Slack', icon: <Hash size={15} />, tone: 'var(--tone-orchid)' },
  zendesk: { label: 'Zendesk', icon: <LifeBuoy size={15} />, tone: 'var(--tone-teal)' },
}

const defaultRoute = (_t: TicketMessage, c: TicketClassification) => (c.intent === 'billing' || c.intent === 'refund' ? 'billing' : c.intent === 'bug' ? 'engineering' : 'success')

function Channel({ channel }: { channel: TicketChannel }) {
  const c = channels[channel]
  return <span className={styles.channel} style={{ color: c.tone }} role="img" aria-label={c.label}>{c.icon}</span>
}

type Phase = 'arriving' | 'classifying' | 'labels' | 'routing' | 'landed' | 'error' | 'done'
type Current = { n: number; index: number; phase: Phase; tick: number; result?: TicketClassification; lane?: string; attempt: number }

/** A support ticket router. Messages arrive one at a time, an AI classifier labels intent, sentiment and confidence, and each ticket moves into a team lane with an assignee. Low confidence tickets wait for one click in the review lane. Simulated without `classify`. */
export function TriageLanes({
  tickets = sampleTickets,
  lanes: laneDefs = sampleLanes,
  initialRouted,
  classify,
  route = defaultRoute,
  reviewThreshold = 0.7,
  loop = true,
  paused,
  defaultPaused = false,
  onPausedChange,
  onRoute,
  onReview,
  maxVisible = 3,
  speed = 1,
  title = 'Ticket routing',
  model = 'Claude Haiku 5.5',
  className,
}: TriageLanesProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const titleId = useId()
  const [inner, setInner] = useState(defaultPaused)
  const isPaused = paused ?? inner
  const [visible, setVisible] = useState(true)
  const [cur, setCur] = useState<Current>({ n: 0, index: 0, phase: 'classifying', tick: 0, attempt: 1 })
  const [routed, setRouted] = useState<RoutedTicket[]>(initialRouted ?? (tickets === sampleTickets ? sampleRouted : []))
  const [extra, setExtra] = useState<Record<string, number>>({})
  const [message, setMessage] = useState('')
  const rr = useRef<Record<string, number>>({})

  const ticket = tickets[cur.index]
  const laneLabel = (id?: string) => laneDefs.find((l) => l.id === id)?.label ?? id ?? ''
  const reviewLane = laneDefs.find((l) => l.review)
  const count = (l: TicketLane) => l.count + (extra[l.id] ?? 0)
  const total = laneDefs.reduce((n, l) => n + count(l), 0)

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!classify || !ticket || cur.phase !== 'classifying') return
    const ctl = new AbortController()
    classify(ticket, { signal: ctl.signal }).then(
      (result) => { if (!ctl.signal.aborted) setCur((c) => (c.n === cur.n ? { ...c, phase: 'labels', tick: 0, result } : c)) },
      () => { if (!ctl.signal.aborted) setCur((c) => (c.n === cur.n ? { ...c, phase: 'error' } : c)) },
    )
    return () => ctl.abort()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur.n, cur.attempt, cur.phase === 'classifying'])

  const land = (t: TicketMessage, result: TicketClassification, lane: string) => {
    const review = reviewLane && result.confidence < reviewThreshold
    const suggested = lane
    const target = review && reviewLane ? reviewLane.id : lane
    const def = laneDefs.find((l) => l.id === target)
    let assignee: string | undefined
    if (def?.assignees?.length) {
      rr.current[target] = (rr.current[target] ?? 0) + 1
      assignee = def.assignees[(rr.current[target] - 1) % def.assignees.length]
    }
    const item: RoutedTicket = { id: `${t.id}-${cur.n}`, subject: t.subject, channel: t.channel, classification: result, lane: target, assignee, suggested: review ? suggested : undefined }
    setRouted((p) => [item, ...p])
    setExtra((p) => ({ ...p, [target]: (p[target] ?? 0) + 1 }))
    setMessage(review ? `${t.subject} sent to ${laneLabel(target)} at ${Math.round(result.confidence * 100)}% confidence. Simulated, nothing was sent.` : `${t.subject} routed to ${laneLabel(target)}${assignee ? `, assigned to ${assignee}` : ''}.`)
    onRoute?.(item)
  }

  useInterval(() => {
    if (!ticket) return
    const bump = (patch: Partial<Current>) => setCur((c) => ({ ...c, ...patch }))
    const tick = cur.tick + 1
    switch (cur.phase) {
      case 'arriving':
        bump(tick >= 2 ? { phase: 'classifying', tick: 0 } : { tick })
        break
      case 'classifying':
        if (classify) break
        if (tick >= 14) bump({ phase: 'labels', tick: 0, result: ticket.sample ?? { intent: 'question', sentiment: 'neutral', confidence: 0.8 } })
        else bump({ tick })
        break
      case 'labels':
        if (tick >= 14 && cur.result) bump({ phase: 'routing', tick: 0, lane: route(ticket, cur.result) })
        else bump({ tick })
        break
      case 'routing':
        if (tick >= 3 && cur.result && cur.lane) {
          land(ticket, cur.result, cur.lane)
          bump({ phase: 'landed', tick: 0 })
        } else bump({ tick })
        break
      case 'landed':
        if (tick >= 4) {
          const next = cur.index + 1
          if (next >= tickets.length && !loop) bump({ phase: 'done' })
          else setCur({ n: cur.n + 1, index: next % tickets.length, phase: 'arriving', tick: 0, attempt: 1 })
        } else bump({ tick })
        break
      default:
        break
    }
  }, !isPaused && visible && ticket && cur.phase !== 'done' && cur.phase !== 'error' ? 100 / Math.max(0.25, speed) : null)

  const togglePause = () => {
    const next = !isPaused
    if (paused === undefined) setInner(next)
    onPausedChange?.(next)
    setMessage(next ? 'Paused.' : 'Resumed.')
  }

  const confirm = (item: RoutedTicket) => {
    const lane = item.suggested ?? laneDefs.find((l) => !l.review)?.id ?? item.lane
    const def = laneDefs.find((l) => l.id === lane)
    let assignee: string | undefined
    if (def?.assignees?.length) {
      rr.current[lane] = (rr.current[lane] ?? 0) + 1
      assignee = def.assignees[(rr.current[lane] - 1) % def.assignees.length]
    }
    const moved: RoutedTicket = { ...item, lane, assignee, suggested: undefined }
    setRouted((p) => [moved, ...p.filter((r) => r.id !== item.id)])
    setExtra((p) => ({ ...p, [item.lane]: (p[item.lane] ?? 0) - 1, [lane]: (p[lane] ?? 0) + 1 }))
    setMessage(`${item.subject} sent to ${laneLabel(lane)}${assignee ? `, assigned to ${assignee}` : ''}.`)
    onReview?.(moved, lane)
  }

  const swap = reduced ? { initial: false as const } : { initial: { opacity: 0, y: 4 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: duration.fast } }
  const result = cur.result
  const intent = result && intents[result.intent]
  const sentiment = result && sentiments[result.sentiment]
  const pct = result ? Math.round(result.confidence * 100) : 0
  const targetIndex = cur.phase === 'routing' && cur.lane ? laneDefs.findIndex((l) => l.id === (result && reviewLane && result.confidence < reviewThreshold ? reviewLane.id : cur.lane)) : -1

  return (
    <section ref={root} className={cx(styles.root, className)} aria-labelledby={titleId}>
      <header className={styles.head}>
        <Asterisk size={16} className={styles.mark} aria-hidden="true" />
        <h3 id={titleId} className={styles.title}>{title}</h3>
        <span className={styles.model}>{model}</span>
        <span className={styles.routed}><span className={styles.num}>{total}</span> routed today</span>
        <button type="button" className={styles.pause} onClick={togglePause}>
          {isPaused ? <Play size={13} aria-hidden="true" /> : <Pause size={13} aria-hidden="true" />}
          {isPaused ? 'Resume' : 'Pause'}
        </button>
      </header>

      <div className={styles.incoming} aria-live="off">
        <AnimatePresence mode="wait" initial={false}>
          {ticket && cur.phase !== 'done' ? (
            <motion.div key={cur.n} className={styles.card} {...swap} aria-busy={cur.phase === 'classifying'}>
              <div className={styles.top}>
                <Channel channel={ticket.channel} />
                <span className={styles.customer}>{ticket.customer}</span>
                <span className={styles.company}>{ticket.company}</span>
                <span className={styles.time}>{ticket.receivedAt}</span>
              </div>
              <p className={styles.subject}>{ticket.subject}</p>
              <p className={styles.preview}>{ticket.preview}</p>
              <div className={styles.labels}>
                {cur.phase === 'arriving' || cur.phase === 'classifying' ? (
                  <span className={cx(styles.classifying, !reduced && styles.pulse)}>Classifying ticket</span>
                ) : cur.phase === 'error' ? (
                  <>
                    <span className={styles.err}>Couldn&apos;t classify</span>
                    <button type="button" className={styles.link} onClick={() => setCur((c) => ({ ...c, phase: 'classifying', attempt: c.attempt + 1 }))}>Retry</button>
                    <button type="button" className={styles.link} onClick={() => setCur((c) => ({ ...c, phase: 'routing', tick: 0, result: { intent: 'question', sentiment: 'neutral', confidence: 0 }, lane: route(ticket, { intent: 'question', sentiment: 'neutral', confidence: 0 }) }))}>Send to review</button>
                  </>
                ) : (
                  result && intent && sentiment && (
                    <>
                      <motion.span className={cx(styles.chip)} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.fast }}>{intent.icon}{intent.label}</motion.span>
                      <motion.span className={cx(styles.chip, styles[result.sentiment])} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.fast, delay: 0.05 }}>{sentiment.icon}{sentiment.label}</motion.span>
                      <motion.span className={cx(styles.chip, styles.conf)} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.fast, delay: 0.1 }}>
                        <span className={styles.meter} aria-hidden="true"><span style={{ width: `${pct}%` }} /></span>
                        {pct}%
                      </motion.span>
                    </>
                  )
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div key="done" className={cx(styles.card, styles.caught)} {...swap}>All caught up</motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={styles.wires} aria-hidden="true">
        <span className={styles.stub} />
        <span className={styles.bar} />
        {laneDefs.map((l, i) => (
          <span key={l.id} className={styles.wire} style={{ left: `${((i + 0.5) / laneDefs.length) * 100}%` }}>
            <span className={cx(styles.pulseLine, targetIndex === i && styles.pulseOn)} />
          </span>
        ))}
      </div>

      <div className={styles.lanes}>
        {laneDefs.map((l) => {
          const items = routed.filter((r) => r.lane === l.id).slice(0, maxVisible)
          return (
            <section key={l.id} className={styles.lane} aria-label={`${l.label}, ${count(l)} tickets`}>
              <header className={styles.laneHead}>
                <h4>{l.label}</h4>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={count(l)} className={styles.num} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: duration.fast }}>{count(l)}</motion.span>
                </AnimatePresence>
              </header>
              <ul className={styles.items}>
                <AnimatePresence initial={false}>
                  {items.map((r) => (
                    <motion.li key={r.id} className={styles.itemWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
                      {l.review ? (
                        <button type="button" className={cx(styles.item, styles.reviewItem)} onClick={() => confirm(r)}>
                          <span className={styles.l1}><Channel channel={r.channel} /><span className={styles.sub}>{r.subject}</span></span>
                          <span className={styles.l2}><CircleHelp size={14} className={styles.warn} aria-hidden="true" /><span className={styles.who}>{laneLabel(r.suggested)}?</span><span className={styles.pc}>{Math.round(r.classification.confidence * 100)}%</span></span>
                          <span className={styles.sr}>{`, confidence. Send to ${laneLabel(r.suggested)}`}</span>
                        </button>
                      ) : (
                        <div className={styles.item}>
                          <span className={styles.l1}><Channel channel={r.channel} /><span className={styles.sub}>{r.subject}</span></span>
                          <span className={styles.l2}>
                            {r.assignee && <img src={v2Avatar(r.assignee)} alt="" width={16} height={16} className={styles.av} />}
                            <span className={styles.who}>{r.assignee?.split(' ')[0]}</span>
                            <span className={styles.pc}>{Math.round(r.classification.confidence * 100)}%</span>
                          </span>
                        </div>
                      )}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {items.length === 0 && <p className={styles.empty}>No tickets yet</p>}
            </section>
          )
        })}
      </div>
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}
