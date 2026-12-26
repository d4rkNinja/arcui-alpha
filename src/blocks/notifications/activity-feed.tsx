'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ArrowUp, CheckCheck, GitCommitHorizontal, Image as ImageIcon, MessageSquare, Rocket, UserPlus, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { stagger } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { art } from '../../utilities/art'
import { InlineCounter } from '../../components/kit/kit'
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
  actor: string
  action: string
  target: string
  project: string
  /** Days before today. */
  day: number
  /** Time of day, like "10:42". */
  time: string
  unread: boolean
  /** One line shown under the event while it is collapsed. */
  preview?: string
  detail?: ActivityDetail
}

const activities: Activity[] = [
  { id: 'a1', type: 'comment', actor: 'Emma Collins', action: 'commented on', target: 'Pricing page v3', project: 'Website', day: 0, time: '10:42', unread: true, preview: 'Can we move the annual toggle above the cards?', detail: { kind: 'comment', text: 'Can we move the annual toggle above the cards? People look for it before they read the prices.' } },
  { id: 'a2', type: 'deploy', actor: 'Olivia Bennett', action: 'deployed', target: 'atlas-web to Production', project: 'Atlas', day: 0, time: '10:05', unread: true, preview: 'a41f9c2 Cache plan limits per workspace', detail: { kind: 'deploy', env: 'Production', status: 'Succeeded', duration: '2m 14s', commit: 'a41f9c2 Cache plan limits per workspace' } },
  { id: 'a3', type: 'change', actor: 'Marcus Johnson', action: 'changed', target: 'checkout/summary.tsx', project: 'Atlas', day: 0, time: '09:31', unread: true, preview: 'app/checkout/summary.tsx', detail: { kind: 'diff', lines: [{ sign: ' ', text: 'const total = subtotal - discount' }, { sign: '-', text: 'const tax = total * 0.2' }, { sign: '+', text: 'const tax = Math.round(total * rate)' }, { sign: ' ', text: 'return total + tax' }] } },
  { id: 'a4', type: 'file', actor: 'Jasmine Brooks', action: 'added 4 photos to', target: 'Autumn catalog', project: 'Brand', day: 0, time: '08:57', unread: true, detail: { kind: 'photos', count: 4 } },
  { id: 'a5', type: 'comment', actor: 'Noah Patel', action: 'commented on', target: 'Onboarding checklist', project: 'Atlas', day: 1, time: '17:20', unread: true, preview: 'Step three still feels long on mobile.', detail: { kind: 'comment', text: 'Step three still feels long on mobile. Could we split the invite step?' } },
  { id: 'a6', type: 'deploy', actor: 'Priya Shah', action: 'deployed', target: 'atlas-api to Staging', project: 'Atlas', day: 1, time: '15:48', unread: true, preview: 'c09b1de Retry webhook deliveries', detail: { kind: 'deploy', env: 'Staging', status: 'Succeeded', duration: '1m 52s', commit: 'c09b1de Retry webhook deliveries' } },
  { id: 'a7', type: 'change', actor: 'Liam Foster', action: 'changed', target: 'tokens.ts', project: 'Design system', day: 1, time: '14:12', unread: false, preview: 'src/design-system/tokens.ts', detail: { kind: 'diff', lines: [{ sign: '-', text: "accent: 'violet'" }, { sign: '+', text: "accent: 'indigo'" }] } },
  { id: 'a8', type: 'file', actor: 'Sofia Rossi', action: 'uploaded', target: 'Q3 brand guide.pdf', project: 'Brand', day: 1, time: '11:05', unread: false, preview: '4.2 MB PDF' },
  { id: 'a9', type: 'member', actor: 'Emma Collins', action: 'invited Diego Alvarez to', target: 'Atlas', project: 'Atlas', day: 1, time: '09:40', unread: false, preview: 'Role: Editor' },
  { id: 'a10', type: 'comment', actor: 'Olivia Bennett', action: 'commented on', target: 'Release notes', project: 'Docs', day: 2, time: '16:30', unread: false, preview: 'Added the migration note at the top.', detail: { kind: 'comment', text: 'Added the migration note at the top. Please check the wording.' } },
  { id: 'a11', type: 'deploy', actor: 'Marcus Johnson', action: 'deployed', target: 'atlas-web to Preview', project: 'Atlas', day: 2, time: '12:15', unread: false, preview: 'f77a3b0 Pricing page v3', detail: { kind: 'deploy', env: 'Preview', status: 'Succeeded', duration: '1m 40s', commit: 'f77a3b0 Pricing page v3' } },
  { id: 'a12', type: 'change', actor: 'Jasmine Brooks', action: 'changed', target: 'logo-mark.svg', project: 'Brand', day: 2, time: '10:02', unread: false, preview: 'assets/logo-mark.svg' },
  { id: 'a13', type: 'member', actor: 'Diego Alvarez', action: 'joined', target: 'Atlas', project: 'Atlas', day: 2, time: '09:00', unread: false, preview: 'Invited by Emma Collins' },
]
const incomingActivities: Activity[] = [
  { id: 'n1', type: 'deploy', actor: 'Aiden Reyes', action: 'deployed', target: 'atlas-web to Preview', project: 'Atlas', day: 0, time: '10:58', unread: true, preview: 'b3d92aa Fix coupon rounding', detail: { kind: 'deploy', env: 'Preview', status: 'Succeeded', duration: '1m 31s', commit: 'b3d92aa Fix coupon rounding' } },
  { id: 'n2', type: 'comment', actor: 'Noah Patel', action: 'commented on', target: 'Pricing page v3', project: 'Website', day: 0, time: '11:04', unread: true, preview: 'Agreed, the toggle should come first.' },
  { id: 'n3', type: 'file', actor: 'Sofia Rossi', action: 'uploaded', target: 'Pricing page v3 notes.md', project: 'Website', day: 0, time: '11:20', unread: true, preview: '12 KB' },
]

type Range = 'today' | 'week' | 'month'
const rangeDays: Record<Range, number> = { today: 0, week: 6, month: 30 }
const filters: { id: 'all' | ActivityType; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'comment', label: 'Comments' }, { id: 'change', label: 'Changes' }, { id: 'deploy', label: 'Deploys' }, { id: 'file', label: 'Files' },
]
const icons: Record<ActivityType, LucideIcon> = { comment: MessageSquare, change: GitCommitHorizontal, deploy: Rocket, file: ImageIcon, member: UserPlus }
const typeLabel: Record<ActivityType, string> = { comment: 'Comment', change: 'Change', deploy: 'Deploy', file: 'File', member: 'Member' }
const photos = [art.chair, art.lamp, art.throw, art.vase]
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export interface ActivityFeedProps {
  /** Events, newest first. */
  items?: Activity[]
  /** Events that arrive while the feed is open. They wait behind the new updates button. Pass [] to turn off the simulation. */
  incoming?: Activity[]
  /** Milliseconds between simulated arrivals. */
  incomingInterval?: number
  /** ISO date the day offsets count back from. */
  today?: string
  /** How far back the feed reaches. */
  defaultRange?: Range
  /** Called when events are marked read, one at a time or all at once. */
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
  if (d.kind === 'diff') return <pre className={s.diff} aria-label="Changes">{d.lines.map((l, i) => <span key={i} data-sign={l.sign}>{l.sign} {l.text}{'\n'}</span>)}</pre>
  if (d.kind === 'deploy') return (
    <dl className={s.deploy}>
      <div><dt>Environment</dt><dd>{d.env}</dd></div><div><dt>Status</dt><dd>{d.status}</dd></div>
      <div><dt>Duration</dt><dd>{d.duration}</dd></div><div><dt>Commit</dt><dd>{d.commit}</dd></div>
    </dl>
  )
  return <div className={s.photos}>{photos.slice(0, d.count).map((p, i) => <img key={i} src={p} alt={`Photo ${i + 1}`} />)}</div>
}

/** A team activity feed grouped by day with filters, expandable details, live updates and mark all read. */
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
  const [arrived, setArrived] = useState(Math.min(1, incoming.length))
  const [shown, setShown] = useState(0)
  const [openId, setOpenId] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string[]>([])
  const [sweep, setSweep] = useState(0)
  const [note, setNote] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)

  useInterval(() => setArrived((n) => Math.min(incoming.length, n + 1)), arrived < incoming.length ? incomingInterval : null)
  const waiting = incoming.slice(shown, arrived)

  const inRange = useMemo(() => events.filter((e) => e.day <= rangeDays[defaultRange]), [events, defaultRange])
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: inRange.length }
    for (const e of inRange) c[e.type] = (c[e.type] ?? 0) + 1
    return c
  }, [inRange])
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
    setSweep((n) => n + 1)
    markRead(ids)
    setNote(`${ids.length} marked read.`)
  }
  const toggle = (e: Activity) => {
    setOpenId((cur) => (cur === e.id ? null : e.id))
    markRead([e.id])
  }
  const showNew = () => {
    if (!waiting.length) return
    setEvents((cur) => [...waiting, ...cur])
    setFresh((f) => [...f, ...waiting.map((w) => w.id)])
    setShown(arrived)
    setFilter('all')
    scroller.current?.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' })
    setNote(`${waiting.length} new ${waiting.length === 1 ? 'update' : 'updates'} shown.`)
  }
  useEffect(() => {
    if (!sweep) return
    const t = window.setTimeout(() => setSweep(0), (inRange.length + 4) * stagger.item * 1000)
    return () => window.clearTimeout(t)
  }, [sweep, inRange.length])

  const filterKeys = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const n = (i + d + filters.length) % filters.length
    setFilter(filters[n].id)
    const group = e.currentTarget.parentElement
    window.requestAnimationFrame(() => group?.querySelectorAll<HTMLElement>('[role="radio"]')[n]?.focus())
  }

  let rowIndex = 0
  const sweeping = sweep > 0 && !reduced
  const latest = waiting[waiting.length - 1]

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <section className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`}>
        <header className={s.head}>
          <div className={s.titleRow}>
            <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
            <AnimatePresence initial={false}>
              {unread > 0 && (
                <motion.span key="u" className={s.badge} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={transitions.press}>
                  <InlineCounter value={unread} /> unread
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <button type="button" className={s.markAll} onClick={markAll} disabled={!unread}><CheckCheck size={14} aria-hidden="true" />Mark all read</button>
        </header>
        <div className={s.filterWrap}>
          <div className={s.filters} role="radiogroup" aria-label="Event type">
            {filters.map((f, i) => {
              const on = filter === f.id
              return (
                <button key={f.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={s.filter} onClick={() => setFilter(f.id)} onKeyDown={(e) => filterKeys(e, i)}>
                  {on && <motion.span layoutId={`${uid}-f`} className={s.thumb} transition={transitions.layout} />}
                  <span className={s.filterText}>{f.label}<span className={s.fcount} data-all={f.id === 'all' || undefined}>{counts[f.id] ?? 0}</span></span>
                </button>
              )
            })}
          </div>
        </div>

        <div className={s.listWrap}>
          <div ref={scroller} className={s.scroll}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={filter} ref={listRef} className={s.list} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                {sweeping && <motion.span key={sweep} className={s.sweepLine} aria-hidden="true" initial={{ top: 0, opacity: 1 }} animate={{ top: '100%', opacity: 0.2 }} transition={{ duration: Math.max(1, inRange.length) * stagger.item, ease: 'linear' }} />}
                {days.map((day) => {
                  const label = dayLabel(today, day)
                  const group = visible.filter((e) => e.day === day)
                  return (
                    <section key={day} className={s.day} aria-label={`${label.name} ${label.date}`}>
                      <h3 className={s.dayHead}><span className={s.dayName}>{label.name}</span> <span className={s.dayDate}>{label.date}</span></h3>
                      <ol className={s.events}>
                        <AnimatePresence initial={false}>
                          {group.map((e, gi) => {
                            const Icon = icons[e.type]
                            const open = openId === e.id
                            const i = rowIndex++
                            const isNew = fresh.includes(e.id)
                            const expandable = !!e.detail
                            const lineFor = (
                              <>
                                <span className={s.avatarCol}>
                                  <img className={s.avatar} src={v2Avatar(e.actor)} alt="" />
                                  <span className={s.typeBadge} title={typeLabel[e.type]}><Icon size={10} aria-hidden="true" /></span>
                                </span>
                                <span className={s.body}>
                                  <span className={s.sentence}><span className={s.actor} data-unread={e.unread || undefined}>{e.actor}</span> {e.action} <span className={s.target}>{e.target}</span></span>
                                  <span className={s.meta}><span className={s.metaTime}>{e.time} <span aria-hidden="true">·</span> </span>{e.project}{(!open && e.preview) ? <> <span aria-hidden="true">·</span> {e.preview}</> : null}</span>
                                </span>
                                <span className={s.time} data-unread={e.unread || undefined} style={sweeping ? { transitionDelay: `${i * stagger.item}s` } : undefined}>
                                  {e.unread && <span className={s.srOnly}>Unread, </span>}{e.time}
                                </span>
                              </>
                            )
                            return (
                              <motion.li key={e.id} className={s.event} data-last={gi === group.length - 1 || undefined}
                                initial={isNew && !reduced ? { height: 0, opacity: 0 } : false} animate={{ height: 'auto', opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.collapse}>
                                {expandable ? (
                                  <button type="button" className={s.rowBtn} aria-expanded={open} aria-controls={`${uid}-${e.id}`} onClick={() => toggle(e)}>{lineFor}</button>
                                ) : (
                                  <button type="button" className={s.rowBtn} onClick={() => markRead([e.id])}>{lineFor}</button>
                                )}
                                {expandable && e.detail && (
                                  <AnimatePresence initial={false}>
                                    {open && (
                                      <motion.div id={`${uid}-${e.id}`} className={s.detail} {...collapse}>
                                        <div className={s.detailInner}><DetailView d={e.detail} /></div>
                                      </motion.div>
                                    )}
                                  </AnimatePresence>
                                )}
                              </motion.li>
                            )
                          })}
                        </AnimatePresence>
                      </ol>
                    </section>
                  )
                })}
                {!visible.length && <p className={s.empty}>No activity of this type yet.</p>}
              </motion.div>
            </AnimatePresence>
          </div>

          <AnimatePresence>
            {waiting.length > 0 && latest && (
              <motion.button key="new" type="button" className={s.newBtn} onClick={showNew}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={transitions.press}>
                <img className={s.newAvatar} src={v2Avatar(latest.actor)} alt="" />
                <span>{waiting.length} new {waiting.length === 1 ? 'update' : 'updates'}</span>
                <ArrowUp size={14} aria-hidden="true" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>
        <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
      </section>
    </MotionConfig>
  )
}
