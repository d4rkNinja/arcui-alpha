'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ArrowUp, CheckCheck, GitCommitHorizontal, Image as ImageIcon, MessageSquare, Rocket, UserPlus, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge } from '../../components/data-display/badge/badge'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, fade, enter, pop, transitions } from '../../design-system/motion/presets'
import { distance, iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { feedPhotos } from './activity-feed-art'
import s from './activity-feed.module.css'

export type ActivityType = 'comment' | 'change' | 'deploy' | 'file' | 'member'
export type ActivityDetail =
  | { kind: 'comment'; text: string }
  | { kind: 'diff'; lines: { sign: '+' | '-' | ' '; text: string }[] }
  | { kind: 'deploy'; env: string; status: string; duration: string; commit: string }
  | { kind: 'photos'; count: number }
export interface Activity {
  id: string
  type: ActivityType
  /** Who did it. */
  actor: string
  /** What they did, shown between the actor and the target, like "commented on". */
  action: string
  /** The thing the entry is about. */
  target: string
  /** The project the entry belongs to. */
  project: string
  /** Days before today. */
  day: number
  /** Time of day, like "10:42". */
  time: string
  unread: boolean
  /** One line shown under the title while the entry is closed. */
  preview?: string
  detail?: ActivityDetail
}

const activities: Activity[] = [
  { id: 'a1', type: 'comment', actor: 'Amara Okafor', action: 'commented on', target: 'Pricing page v3', project: 'Website', day: 0, time: '10:42', unread: true, preview: 'Can the annual toggle sit above the cards?', detail: { kind: 'comment', text: 'Can the annual toggle sit above the cards? People miss it under the table on smaller screens.' } },
  { id: 'a2', type: 'deploy', actor: 'Daniel Ferreira', action: 'deployed', target: 'billing-api to production', project: 'Billing', day: 0, time: '10:05', unread: true, preview: 'Cache plan limits per workspace', detail: { kind: 'deploy', env: 'Production', status: 'Healthy', duration: '1 min 48 s', commit: 'a41f9c2 Cache plan limits' } },
  { id: 'a3', type: 'change', actor: 'Lena Hoffmann', action: 'changed', target: 'checkout/summary.tsx', project: 'Billing', day: 0, time: '09:31', unread: true, preview: 'Show tax before the total', detail: { kind: 'diff', lines: [{ sign: ' ', text: '<Row label="Subtotal" />' }, { sign: '-', text: '<Row label="Total" />' }, { sign: '+', text: '<Row label="Tax" />' }, { sign: '+', text: '<Row label="Total" strong />' }] } },
  { id: 'a4', type: 'file', actor: 'Jonas Weber', action: 'added 4 photos to', target: 'Autumn catalogue', project: 'Brand', day: 0, time: '08:57', unread: true, detail: { kind: 'photos', count: 4 } },
  { id: 'a5', type: 'comment', actor: 'Priya Raman', action: 'replied on', target: 'Onboarding checklist', project: 'Website', day: 1, time: '16:12', unread: false, preview: 'Step two can be skipped for invited members.', detail: { kind: 'comment', text: 'Step two can be skipped for invited members, since their workspace already has a name.' } },
  { id: 'a6', type: 'deploy', actor: 'Daniel Ferreira', action: 'deployed', target: 'website to preview', project: 'Website', day: 1, time: '13:40', unread: false, preview: 'New pricing table', detail: { kind: 'deploy', env: 'Preview', status: 'Healthy', duration: '58 s', commit: '7be02d1 New pricing table' } },
  { id: 'a7', type: 'change', actor: 'Amara Okafor', action: 'changed', target: 'billing/proration.ts', project: 'Billing', day: 1, time: '10:05', unread: false, preview: 'Round to whole cents', detail: { kind: 'diff', lines: [{ sign: '-', text: 'return price * share' }, { sign: '+', text: 'return Math.round(price * share)' }] } },
  { id: 'a8', type: 'member', actor: 'Lena Hoffmann', action: 'invited', target: 'Mei Tanaka to the workspace', project: 'Team', day: 2, time: '17:30', unread: false, preview: 'Role: editor' },
  { id: 'a9', type: 'file', actor: 'Jonas Weber', action: 'uploaded', target: 'Q3 invoices.csv', project: 'Billing', day: 2, time: '12:18', unread: false, preview: '1.2 MB spreadsheet' },
]
const incomingActivities: Activity[] = [
  { id: 'n1', type: 'comment', actor: 'Mei Tanaka', action: 'commented on', target: 'Pricing page v3', project: 'Website', day: 0, time: '11:34', unread: true, preview: 'Agreed, above the cards reads better.', detail: { kind: 'comment', text: 'Agreed, above the cards reads better. I will move it in the next pass.' } },
  { id: 'n2', type: 'deploy', actor: 'Priya Raman', action: 'deployed', target: 'website to production', project: 'Website', day: 0, time: '11:52', unread: true, preview: 'Move the annual toggle', detail: { kind: 'deploy', env: 'Production', status: 'Healthy', duration: '1 min 12 s', commit: 'c90d114 Move the annual toggle' } },
]

type Range = 'today' | 'week' | 'month'
const rangeDays: Record<Range, number> = { today: 0, week: 6, month: 30 }
const filters: { id: 'all' | ActivityType; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'comment', label: 'Comments' }, { id: 'change', label: 'Changes' }, { id: 'deploy', label: 'Deploys' }, { id: 'file', label: 'Files' },
]
const icons: Record<ActivityType, LucideIcon> = { comment: MessageSquare, change: GitCommitHorizontal, deploy: Rocket, file: ImageIcon, member: UserPlus }
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export interface ActivityFeedProps {
  /** Entries, newest first. */
  items?: Activity[]
  /** Entries that arrive while the feed is open. They wait behind the new updates button. Pass [] to turn off the simulation. */
  incoming?: Activity[]
  /** Milliseconds between simulated arrivals. */
  incomingInterval?: number
  /** ISO date the day offsets count back from. */
  today?: string
  /** How far back the feed reaches. */
  defaultRange?: Range
  /** Called when entries are marked read, one at a time or all at once. */
  onRead?: (ids: string[]) => void
  /** Heading. */
  title?: string
  /** Extra class on the root. */
  className?: string
}

function dayLabel(today: string, offset: number) {
  const [y, m, d] = today.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d - offset))
  const date = `${months[t.getUTCMonth()]} ${t.getUTCDate()}`
  return { name: offset === 0 ? 'Today' : offset === 1 ? 'Yesterday' : weekdays[t.getUTCDay()], date }
}

function DetailView({ d }: { d: ActivityDetail }) {
  if (d.kind === 'comment') return <blockquote className={s.quote}>{d.text}</blockquote>
  if (d.kind === 'diff') return <pre className={s.diff} aria-label="Changed lines" tabIndex={0}>{d.lines.map((l, i) => <span key={i} data-sign={l.sign}>{l.sign} {l.text}{'\n'}</span>)}</pre>
  if (d.kind === 'deploy') return (
    <dl className={s.deploy}>
      <div><dt>Environment</dt><dd>{d.env}</dd></div><div><dt>Status</dt><dd>{d.status}</dd></div>
      <div><dt>Duration</dt><dd>{d.duration}</dd></div><div><dt>Commit</dt><dd>{d.commit}</dd></div>
    </dl>
  )
  return <div className={s.photos}>{feedPhotos.slice(0, d.count).map((p, i) => <img key={i} src={p} alt={`Attached photo ${i + 1}`} />)}</div>
}

/** A team activity feed grouped by day on an avatar timeline, with a type filter, a new updates button, details that open in place and a mark all read sweep. New entries are simulated. */
export function ActivityFeed({
  items = activities,
  incoming = incomingActivities,
  incomingInterval = 6000,
  today = '2026-09-24',
  defaultRange = 'week',
  onRead,
  title = 'Activity',
  className,
}: ActivityFeedProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [events, setEvents] = useState(items)
  const [filter, setFilter] = useState<'all' | ActivityType>('all')
  const [arrived, setArrived] = useState(incoming.length)
  const [shown, setShown] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string[]>([])
  const [swept, setSwept] = useState(false)
  const [note, setNote] = useState('')
  const scroller = useRef<HTMLDivElement>(null)

  useInterval(() => setArrived((n) => Math.min(incoming.length, n + 1)), arrived < incoming.length ? incomingInterval : null)
  const waiting = incoming.slice(shown, arrived)

  const inRange = useMemo(() => events.filter((e) => e.day <= rangeDays[defaultRange]), [events, defaultRange])
  const unread = inRange.filter((e) => e.unread).length
  const visible = inRange.filter((e) => filter === 'all' || e.type === filter)
  const days = [...new Set(visible.map((e) => e.day))].sort((a, b) => a - b)

  const markRead = (ids: string[]) => {
    const targets = ids.filter((id) => events.find((e) => e.id === id)?.unread)
    if (!targets.length) return
    setEvents((cur) => cur.map((e) => (targets.includes(e.id) ? { ...e, unread: false } : e)))
    onRead?.(targets)
  }
  const markAll = () => {
    const ids = inRange.filter((e) => e.unread).map((e) => e.id)
    if (!ids.length) return
    setSwept(true)
    markRead(ids)
    setNote(`${ids.length} ${ids.length === 1 ? 'entry' : 'entries'} marked read.`)
  }
  const open = (e: Activity) => {
    setSwept(false)
    if (e.detail) setOpenId((cur) => (cur === e.id ? null : e.id))
    markRead([e.id])
  }
  const showNew = () => {
    if (!waiting.length) return
    setSwept(false)
    setEvents((cur) => [...[...waiting].reverse(), ...cur])
    setFresh((f) => [...f, ...waiting.map((w) => w.id)])
    setShown(arrived)
    setFilter('all')
    scroller.current?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    scroller.current?.focus({ preventScroll: true })
    setNote(`${waiting.length} new ${waiting.length === 1 ? 'update' : 'updates'} added to the top.`)
  }

  let rowIndex = 0

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <section data-house className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`}>
        <header className={s.head}>
          <div className={s.headText}>
            <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
            <AnimatePresence initial={false}>
              {unread > 0 && (
                <motion.span key="unread" {...pop}>
                  <Badge tone="info" size="sm"><AnimatedCounter value={unread} /> unread</Badge>
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={markAll} disabled={!unread}><CheckCheck size={iconSize.sm} aria-hidden="true" /> Mark all read</Button>
        </header>

        <div className={s.strip}>
          <SegmentedControl overflow="scroll" label="Kind of entry" value={filter} onValueChange={(v) => setFilter(v as typeof filter)} options={filters.map((f) => ({ value: f.id, label: f.label }))} />
        </div>

        <div className={s.frame}>
          <div ref={scroller} className={s.scroll} tabIndex={0} role="region" aria-label="Entries">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={filter} className={s.list} {...fade} transition={reduced ? transitions.instant : transitions.press}>
                <GlideHighlight hover="[data-row]" className={s.glide} />
                {days.map((day) => {
                  const label = dayLabel(today, day)
                  const group = visible.filter((e) => e.day === day)
                  return (
                    <section key={day} aria-label={`${label.name} ${label.date}`}>
                      <h3 className={s.dayHead}><span>{label.name}</span> <span className={s.dayDate}>{label.date}</span></h3>
                      <ol className={s.events}>
                        <AnimatePresence initial={false}>
                          {group.map((e) => {
                            const Icon = icons[e.type]
                            const expanded = openId === e.id
                            const i = rowIndex++
                            const delay = swept && !reduced ? { transitionDelay: `${i * stagger.item}s` } : undefined
                            const Row = (e.detail ? 'button' : 'div') as 'button'
                            return (
                              <motion.li key={e.id} className={s.event}
                                initial={fresh.includes(e.id) && !reduced ? { height: 0, opacity: 0 } : false} animate={{ height: 'auto', opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.collapse}>
                                {/* reuse-ok: the whole entry is one hit area. An entry with nothing to open is not a control. */}
                                <Row className={s.row} {...(e.detail ? { 'data-row': '', type: 'button' as const, 'aria-expanded': expanded, 'aria-controls': expanded ? `${uid}-${e.id}` : undefined, onClick: () => open(e) } : {})}>
                                  <span className={s.face} aria-hidden="true">
                                    <img className={s.avatar} src={v2Avatar(e.actor)} alt="" />
                                    <span className={s.kind}><Icon size={iconSize.xs} /></span>
                                  </span>
                                  <span className={s.text}>
                                    <span className={s.sentence}>
                                      {e.unread && <span className={s.srOnly}>Unread. </span>}
                                      <span className={s.strong}>{e.actor}</span> {e.action} <span className={s.strong}>{e.target}</span>
                                    </span>
                                    <span className={s.meta}>{e.project}{e.preview && !expanded ? ` · ${e.preview}` : ''}</span>
                                  </span>
                                  <span className={s.when}>
                                    <span className={s.time} data-unread={e.unread || undefined} style={delay}>{e.time}</span>
                                    <span className={s.dot} data-unread={e.unread || undefined} style={delay} aria-hidden="true" />
                                  </span>
                                </Row>
                                <AnimatePresence initial={false}>
                                  {expanded && e.detail && (
                                    <motion.div id={`${uid}-${e.id}`} className={s.detail} {...collapse}>
                                      <div className={s.detailInner}><DetailView d={e.detail} /></div>
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              </motion.li>
                            )
                          })}
                        </AnimatePresence>
                      </ol>
                    </section>
                  )
                })}
                {!visible.length && <EmptyState size="compact" title="Nothing here yet" description="There are no entries of this kind in this period." />}
              </motion.div>
            </AnimatePresence>
          </div>

          <AnimatePresence initial={false}>
            {waiting.length > 0 && (
              <motion.div key="new" className={s.newWrap} {...enter} initial={reduced ? { opacity: 0 } : { opacity: 0, y: -distance.lg }} exit={{ opacity: 0, y: reduced ? 0 : -distance.md, transition: transitions.exit }} transition={reduced ? transitions.instant : transitions.spring}>
                <Button type="button" size="sm" className={s.newBtn} onClick={showNew}>
                  <span className={s.faces} aria-hidden="true">
                    {waiting.slice(-3).map((w) => <img key={w.id} src={v2Avatar(w.actor)} alt="" />)}
                  </span>
                  {waiting.length} new {waiting.length === 1 ? 'update' : 'updates'}
                  <ArrowUp size={iconSize.sm} aria-hidden="true" />
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className={s.srOnly} role="status">{note}</p>
      </section>
    </MotionConfig>
  )
}
