'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Pause, Play } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { enter, transitions } from '../../../design-system/motion/presets'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../animated-counter/animated-counter'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { channelArt, intentArt, moodArt, routerArt, type Glyph } from './triage-lanes-art'
import styles from './triage-lanes.module.css'

export type TicketChannel = 'email' | 'desk' | 'radio' | 'app'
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
  /** How the ticket arrived. */
  channel: TicketChannel
  /** Customer name. */
  customer: string
  /** The customer’s company. */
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
  /** Team name. */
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
  /** For review tickets, the team the classifier would pick. */
  suggested?: string
}

export type TriageLanesProps = {
  /** Incoming tickets, processed in order. */
  tickets?: TicketMessage[]
  /** Team lanes from top to bottom. */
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
  /** Called when someone confirms a review ticket’s suggested team. */
  onReview?: (ticket: RoutedTicket, lane: string) => void
  /** Tickets shown per lane. */
  maxVisible?: number
  /** Playback speed multiplier for the simulated flow. */
  speed?: number
  /** Board title. */
  title?: string
  /** Classifier model name. */
  model?: string
  /** Class on the root section. */
  className?: string
}

const sampleTickets: TicketMessage[] = [
  { id: 't1', channel: 'email', customer: 'Nadia Karim', company: 'Harbor Freight Co', subject: 'Charged twice this month', preview: 'Our December invoice was paid twice. Can you reverse one payment?', receivedAt: '9:42', sample: { intent: 'billing', sentiment: 'negative', confidence: 0.96 } },
  { id: 't2', channel: 'app', customer: 'Jonas Berg', company: 'Lumen Studio', subject: 'Export times out', preview: 'CSV export spins and then fails for projects with many rows.', receivedAt: '9:44', sample: { intent: 'bug', sentiment: 'negative', confidence: 0.93 } },
  { id: 't3', channel: 'desk', customer: 'Mei Tanaka', company: 'Fieldnote Labs', subject: 'Weekly summary by email', preview: 'Could the dashboard send us a summary every Monday?', receivedAt: '9:45', sample: { intent: 'feature', sentiment: 'positive', confidence: 0.9 } },
  { id: 't4', channel: 'email', customer: 'Omar Haddad', company: 'Northgate Health', subject: 'Question about our plan', preview: 'Something changed on our account and we are not sure what it means.', receivedAt: '9:47', sample: { intent: 'question', sentiment: 'neutral', confidence: 0.52 } },
  { id: 't5', channel: 'radio', customer: 'Clara Dubois', company: 'Atelier Ouest', subject: 'Refund unused seats', preview: 'We removed six seats on Monday and would like the difference back.', receivedAt: '9:51', sample: { intent: 'refund', sentiment: 'neutral', confidence: 0.91 } },
  { id: 't6', channel: 'app', customer: 'Ravi Menon', company: 'Orbit Payroll', subject: 'Single sign-on loop', preview: 'Half of the team is sent back to the login page after signing in.', receivedAt: '9:53', sample: { intent: 'bug', sentiment: 'negative', confidence: 0.95 } },
]

const sampleLanes: TicketLane[] = [
  { id: 'billing', label: 'Billing', assignees: ['Ines Varga', 'Tomas Eklund'], count: 14 },
  { id: 'engineering', label: 'Engineering', assignees: ['Kofi Mensah', 'Lotte Brandt'], count: 9 },
  { id: 'success', label: 'Customer success', assignees: ['Rhea Okafor', 'Idris Vale'], count: 6 },
  { id: 'review', label: 'Needs a person', count: 1, review: true },
]

const cls = (intent: TicketIntent, confidence: number, sentiment: TicketSentiment = 'neutral'): TicketClassification => ({ intent, sentiment, confidence })
const sampleRouted: RoutedTicket[] = [
  { id: 'r1', subject: 'Receipt for November', channel: 'email', classification: cls('billing', 0.97), lane: 'billing', assignee: 'Ines Varga' },
  { id: 'r2', subject: 'Update the card on file', channel: 'app', classification: cls('billing', 0.92), lane: 'billing', assignee: 'Tomas Eklund' },
  { id: 'r4', subject: 'API rate limit errors', channel: 'desk', classification: cls('bug', 0.94), lane: 'engineering', assignee: 'Kofi Mensah' },
  { id: 'r5', subject: 'Webhook retries stopped', channel: 'email', classification: cls('bug', 0.93), lane: 'engineering', assignee: 'Lotte Brandt' },
  { id: 'r7', subject: 'Dark mode for reports', channel: 'app', classification: cls('feature', 0.9), lane: 'success', assignee: 'Idris Vale' },
  { id: 'r8', subject: 'Help choosing a plan', channel: 'email', classification: cls('question', 0.48), lane: 'review', suggested: 'success' },
]

const intents: Record<TicketIntent, { label: string; glyph: Glyph }> = {
  billing: { label: 'Billing', glyph: intentArt.billing },
  refund: { label: 'Refund', glyph: intentArt.refund },
  bug: { label: 'Bug report', glyph: intentArt.bug },
  feature: { label: 'Feature request', glyph: intentArt.feature },
  question: { label: 'Question', glyph: intentArt.question },
}
const sentiments: Record<TicketSentiment, { label: string; glyph: Glyph }> = {
  positive: { label: 'Happy', glyph: moodArt.positive },
  neutral: { label: 'Neutral', glyph: moodArt.neutral },
  negative: { label: 'Frustrated', glyph: moodArt.negative },
}
const channelLabels: Record<TicketChannel, string> = { email: 'Email', desk: 'Help widget', radio: 'Phone', app: 'In-app chat' }

const defaultRoute = (_t: TicketMessage, c: TicketClassification) => (c.intent === 'billing' || c.intent === 'refund' ? 'billing' : c.intent === 'bug' ? 'engineering' : 'success')

function Icon({ paths, size = 14 }: { paths: Glyph; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths.map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

function Channel({ channel }: { channel: TicketChannel }) {
  const c = channelArt[channel]
  return <span className={styles.channel} role="img" aria-label={channelLabels[channel]}><Icon paths={c.paths} size={iconSize.md} /></span>
}

type Phase = 'arriving' | 'classifying' | 'labels' | 'routing' | 'landed' | 'error' | 'done'
type Current = { n: number; index: number; phase: Phase; tick: number; result?: TicketClassification; lane?: string; attempt: number }

/** Support tickets come in one at a time, a classifier labels intent, mood and confidence, and each one moves into a team lane with a named person. Low confidence tickets wait for one click in the review lane. Simulated without `classify`. */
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
  maxVisible = 2,
  speed = 1,
  title = 'Ticket triage',
  model = 'Atlas 2 Mini',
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

  const assign = (laneId: string) => {
    const def = laneDefs.find((l) => l.id === laneId)
    if (!def?.assignees?.length) return undefined
    rr.current[laneId] = (rr.current[laneId] ?? 0) + 1
    return def.assignees[(rr.current[laneId] - 1) % def.assignees.length]
  }

  const land = (t: TicketMessage, result: TicketClassification, lane: string) => {
    const review = reviewLane && result.confidence < reviewThreshold
    const target = review && reviewLane ? reviewLane.id : lane
    const assignee = assign(target)
    const item: RoutedTicket = { id: `${t.id}-${cur.n}`, subject: t.subject, channel: t.channel, classification: result, lane: target, assignee, suggested: review ? lane : undefined }
    setRouted((p) => [item, ...p])
    setExtra((p) => ({ ...p, [target]: (p[target] ?? 0) + 1 }))
    setMessage(review ? `${t.subject} is waiting in ${laneLabel(target)} at ${Math.round(result.confidence * 100)}% confidence.` : `${t.subject} went to ${laneLabel(target)}${assignee ? `, assigned to ${assignee}` : ''}.`)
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
        if (tick >= 20 && cur.result) bump({ phase: 'routing', tick: 0, lane: route(ticket, cur.result) })
        else bump({ tick })
        break
      case 'routing':
        if (tick >= 8 && cur.result && cur.lane) {
          land(ticket, cur.result, cur.lane)
          bump({ phase: 'landed', tick: 0 })
        } else bump({ tick })
        break
      case 'landed':
        if (tick >= 8) {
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
    const assignee = assign(lane)
    const moved: RoutedTicket = { ...item, lane, assignee, suggested: undefined }
    setRouted((p) => [moved, ...p.filter((r) => r.id !== item.id)])
    setExtra((p) => ({ ...p, [item.lane]: (p[item.lane] ?? 0) - 1, [lane]: (p[lane] ?? 0) + 1 }))
    setMessage(`${item.subject} went to ${laneLabel(lane)}${assignee ? `, assigned to ${assignee}` : ''}.`)
    onReview?.(moved, lane)
  }

  const result = cur.result
  const intent = result && intents[result.intent]
  const sentiment = result && sentiments[result.sentiment]
  const pct = result ? Math.round(result.confidence * 100) : 0
  const low = Boolean(result && reviewLane && result.confidence < reviewThreshold)
  const targetId = cur.phase === 'routing' && cur.lane ? (low && reviewLane ? reviewLane.id : cur.lane) : null
  const chip = (delay: number) => ({ ...(reduced ? { initial: false as const } : { initial: enter.initial }), animate: enter.animate, transition: { ...transitions.enter, delay: reduced ? 0 : delay } })
  const reading = cur.phase === 'arriving' || cur.phase === 'classifying'
  // The subject travels from the incoming card into its lane: both share one layout id.
  const shared = (key: string) => (reduced ? undefined : `${titleId}-${key}`)

  return (
    <section ref={root} className={cx(styles.root, className)} aria-labelledby={titleId}>
      <header className={styles.head}>
        <span className={styles.mark} aria-hidden="true"><Icon paths={routerArt} size={iconSize.lg} /></span>
        <div className={styles.heading}>
          <h3 id={titleId} className={styles.title}>{title}</h3>
          <p className={styles.sub}><span className={styles.num}><AnimatedCounter value={total} /></span> routed today by {model}</p>
        </div>
        <Button variant="secondary" size="sm" onClick={togglePause}>
          {isPaused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
          {isPaused ? 'Resume' : 'Pause'}
        </Button>
      </header>

      <div className={styles.arrival} aria-live="off">
        <AnimatePresence mode="wait" initial={false}>
          {ticket && cur.phase !== 'done' ? (
            <motion.div key={cur.n} className={styles.stub} {...(reduced ? {} : enter)} aria-busy={cur.phase === 'classifying'}>
              <div className={styles.top}>
                <Channel channel={ticket.channel} />
                <span className={styles.customer}>{ticket.customer}</span>
                <span className={styles.company}>{ticket.company}</span>
                <span className={styles.time}>{ticket.receivedAt}</span>
              </div>
              {cur.phase === 'landed' ? (
                <p className={styles.subject}>{ticket.subject}</p>
              ) : (
                <motion.p className={styles.subject} layoutId={shared(`${ticket.id}-${cur.n}`)}>{ticket.subject}</motion.p>
              )}
              <p className={styles.preview}>{ticket.preview}</p>
              <div className={styles.labels}>
                {reading ? (
                  <>
                    <span className={cx(styles.classifying, !reduced && styles.pulse)}>Reading the ticket</span>
                    <span className={styles.bone} aria-hidden="true" />
                    <span className={styles.bone} aria-hidden="true" />
                  </>
                ) : cur.phase === 'error' ? (
                  <>
                    <span className={styles.err}>Could not read this ticket</span>
                    <Button size="sm" variant="secondary" onClick={() => setCur((c) => ({ ...c, phase: 'classifying', attempt: c.attempt + 1 }))}>Retry</Button>
                    <Button size="sm" variant="ghost" onClick={() => setCur((c) => ({ ...c, phase: 'routing', tick: 0, result: { intent: 'question', sentiment: 'neutral', confidence: 0 }, lane: route(ticket, { intent: 'question', sentiment: 'neutral', confidence: 0 }) }))}>Send to review</Button>
                  </>
                ) : (
                  result && intent && sentiment && (
                    <>
                      <motion.span className={styles.label} {...chip(0)}><Icon paths={intent.glyph} />{intent.label}</motion.span>
                      <motion.span className={styles.label} data-tone={result.sentiment} {...chip(0.06)}><Icon paths={sentiment.glyph} />{sentiment.label}</motion.span>
                      <motion.span className={styles.label} data-tone={low ? 'low' : 'sure'} {...chip(0.12)}>
                        <span className={styles.meter} aria-hidden="true"><motion.span initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: pct / 100 }} transition={transitions.chart} /></span>
                        {pct}% sure
                      </motion.span>
                      {(cur.phase === 'routing' || cur.phase === 'landed') && (
                        <motion.span className={styles.destination} {...chip(0)}>
                          <ArrowRight size={iconSize.sm} aria-hidden="true" />
                          {laneLabel(low ? reviewLane?.id : cur.lane)}
                        </motion.span>
                      )}
                    </>
                  )
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div key="done" className={cx(styles.stub, styles.caught)} {...(reduced ? {} : enter)}>The queue is clear</motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={styles.desks}>
        {laneDefs.map((l) => {
          const items = routed.filter((r) => r.lane === l.id).slice(0, maxVisible)
          return (
            <section key={l.id} className={styles.lane} data-target={targetId === l.id || undefined} data-review={l.review || undefined} aria-label={`${l.label}, ${count(l)} tickets`}>
              <header className={styles.laneHead}>
                <h4>{l.label}</h4>
                <span className={styles.count}><AnimatedCounter value={count(l)} /></span>
              </header>
              <ul className={styles.items}>
                <AnimatePresence initial={false} mode="popLayout">
                  {items.map((r) => (
                    <motion.li key={r.id} layout={reduced ? false : 'position'} className={styles.item} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={reduced ? transitions.instant : transitions.layout}>
                      <Channel channel={r.channel} />
                      <span className={styles.text}>
                        <motion.span className={styles.itemSubject} layoutId={shared(r.id)}>{r.subject}</motion.span>
                        <span className={styles.meta}>
                          {l.review ? (
                            <span>{Math.round(r.classification.confidence * 100)}% sure, suggests {laneLabel(r.suggested)}</span>
                          ) : (
                            <>
                              {r.assignee && <img src={v2Avatar(r.assignee)} alt="" width={16} height={16} className={styles.av} />}
                              <span>{r.assignee?.split(' ')[0]}</span>
                              <span className={styles.pc}>{Math.round(r.classification.confidence * 100)}% sure</span>
                            </>
                          )}
                        </span>
                      </span>
                      {l.review && (
                        <Button size="sm" variant="soft" className={styles.send} onClick={() => confirm(r)} aria-label={`Route ${r.subject} to ${laneLabel(r.suggested)}`}>Route</Button>
                      )}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
              {items.length === 0 && <p className={styles.empty}>{l.review ? 'Nothing waiting' : 'No tickets yet'}</p>}
            </section>
          )
        })}
      </div>
      <p className={styles.foot}>Sample tickets and a simulated classifier. Nothing is sent.</p>
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}
