'use client'
import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { ArrowUp, CheckCheck, ClipboardCheck, FileText, Image as ImageIcon, MessageSquare, UserPlus, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { collapse, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { InlineCounter } from '../../components/kit/kit'
import { logPhotos } from './activity-feed-art'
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
  /** Lead phrase shown before the actor, like "Inspected by". */
  action: string
  /** The thing the entry is about. It is the title of the entry. */
  target: string
  /** The apiary or yard the entry belongs to. */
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
  { id: 'a1', type: 'deploy', actor: 'Kasimir Veld', action: 'Inspected by', target: 'Hive 14, late swarm check', project: 'Lower meadow', day: 0, time: '11:20', unread: true, preview: 'Queen seen, no cells', detail: { kind: 'deploy', env: 'Hive 14, lower meadow', status: 'Queen seen, calm colony', duration: '22 minutes', commit: 'Eleven frames, two supers' } },
  { id: 'a2', type: 'comment', actor: 'Tamsin Rowe', action: 'Note from', target: 'Heather moor move', project: 'Moor yard', day: 0, time: '09:48', unread: true, preview: 'The track is soft after the rain.', detail: { kind: 'comment', text: 'The track is soft after the rain. I would take the flatbed up on Thursday instead of Wednesday and carry the empty supers in a second trip.' } },
  { id: 'a3', type: 'change', actor: 'Ottoline Pryce', action: 'Revised by', target: 'Autumn feeding rota', project: 'Lower meadow', day: 0, time: '08:30', unread: true, preview: 'Week 2 syrup moved', detail: { kind: 'diff', lines: [{ sign: ' ', text: 'Week 1: all yards, 1:1 syrup' }, { sign: '-', text: 'Week 2: moor yard, Friday' }, { sign: '+', text: 'Week 2: moor yard, Saturday' }, { sign: ' ', text: 'Week 3: review stores' }] } },
  { id: 'a4', type: 'file', actor: 'Lorcan Abbey', action: 'Attached by', target: 'Brood frame photos, orchard row', project: 'Orchard row', day: 0, time: '07:55', unread: true, detail: { kind: 'photos', count: 4 } },
  { id: 'a5', type: 'comment', actor: 'Wilhelmina Soto', action: 'Note from', target: 'Honey jar labels', project: 'Packing shed', day: 1, time: '16:12', unread: false, preview: 'The new batch needs a lot number.', detail: { kind: 'comment', text: 'The new batch needs a lot number before it goes on the shelf. I added a blank column to the label sheet.' } },
  { id: 'a6', type: 'deploy', actor: 'Bram Eskola', action: 'Inspected by', target: 'Hive 3, queen replacement', project: 'Orchard row', day: 1, time: '13:40', unread: false, preview: 'New queen accepted', detail: { kind: 'deploy', env: 'Hive 3, orchard row', status: 'New queen accepted', duration: '35 minutes', commit: 'Nine frames, one super' } },
  { id: 'a7', type: 'change', actor: 'Tamsin Rowe', action: 'Revised by', target: 'Extraction day plan', project: 'Packing shed', day: 1, time: '10:05', unread: false, preview: 'Start moved to 8:00', detail: { kind: 'diff', lines: [{ sign: '-', text: 'Start 09:00, uncap first' }, { sign: '+', text: 'Start 08:00, uncap first' }] } },
  { id: 'a8', type: 'member', actor: 'Ottoline Pryce', action: 'Welcomed by', target: 'Ines Takahashi joined the volunteers', project: 'Volunteers', day: 2, time: '17:30', unread: false, preview: 'Role: apiary helper' },
  { id: 'a9', type: 'file', actor: 'Kasimir Veld', action: 'Attached by', target: 'varroa count sheet, August', project: 'Lower meadow', day: 2, time: '12:18', unread: false, preview: '1.2 MB spreadsheet' },
  { id: 'a10', type: 'deploy', actor: 'Lorcan Abbey', action: 'Inspected by', target: 'Hive 9, entrance reducer', project: 'Moor yard', day: 3, time: '15:02', unread: false, preview: 'Wasps kept out', detail: { kind: 'deploy', env: 'Hive 9, moor yard', status: 'Reducer fitted', duration: '14 minutes', commit: 'Ten frames, no super' } },
  { id: 'a11', type: 'comment', actor: 'Bram Eskola', action: 'Note from', target: 'Winter wrap supplies', project: 'Packing shed', day: 3, time: '09:26', unread: false, preview: 'Order straps before the first frost.', detail: { kind: 'comment', text: 'Order straps before the first frost. We have only enough insulation boards for eight hives.' } },
]
const incomingActivities: Activity[] = [
  { id: 'n1', type: 'comment', actor: 'Ines Takahashi', action: 'Note from', target: 'Heather moor move', project: 'Moor yard', day: 0, time: '11:34', unread: true, preview: 'Thursday works for me too.' },
  { id: 'n2', type: 'deploy', actor: 'Bram Eskola', action: 'Inspected by', target: 'Hive 5, stores check', project: 'Orchard row', day: 0, time: '11:52', unread: true, preview: 'Two frames of capped honey', detail: { kind: 'deploy', env: 'Hive 5, orchard row', status: 'Stores are enough', duration: '18 minutes', commit: 'Ten frames, one super' } },
  { id: 'n3', type: 'file', actor: 'Wilhelmina Soto', action: 'Attached by', target: 'lot numbers, September.pdf', project: 'Packing shed', day: 0, time: '12:10', unread: true, preview: '210 KB PDF' },
]

type Range = 'today' | 'week' | 'month'
const rangeDays: Record<Range, number> = { today: 0, week: 6, month: 30 }
const rangeText: Record<Range, string> = { today: 'Today only', week: 'Last 7 days', month: 'Last 31 days' }
const filters: { id: 'all' | ActivityType; label: string }[] = [
  { id: 'all', label: 'All entries' }, { id: 'comment', label: 'Notes' }, { id: 'change', label: 'Revisions' }, { id: 'deploy', label: 'Inspections' }, { id: 'file', label: 'Attachments' },
]
const icons: Record<ActivityType, LucideIcon> = { comment: MessageSquare, change: FileText, deploy: ClipboardCheck, file: ImageIcon, member: UserPlus }
const typeLabel: Record<ActivityType, string> = { comment: 'Note', change: 'Revision', deploy: 'Inspection', file: 'Attachment', member: 'Member' }
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export interface ActivityFeedProps {
  /** Entries, newest first. */
  items?: Activity[]
  /** Entries that arrive while the log is open. They wait behind the newer entries bar. Pass [] to turn off the simulation. */
  incoming?: Activity[]
  /** Milliseconds between simulated arrivals. */
  incomingInterval?: number
  /** ISO date the day offsets count back from. */
  today?: string
  /** How far back the log reaches. */
  defaultRange?: Range
  /** Called when entries are marked seen, one at a time, by day or all at once. */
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
  if (d.kind === 'diff') return <pre className={s.diff} aria-label="Changed lines">{d.lines.map((l, i) => <span key={i} data-sign={l.sign}>{l.sign} {l.text}{'\n'}</span>)}</pre>
  if (d.kind === 'deploy') return (
    <dl className={s.deploy}>
      <div><dt>Hive and yard</dt><dd>{d.env}</dd></div><div><dt>Finding</dt><dd>{d.status}</dd></div>
      <div><dt>Time at the hive</dt><dd>{d.duration}</dd></div><div><dt>Contents</dt><dd>{d.commit}</dd></div>
    </dl>
  )
  return <div className={s.photos}>{logPhotos.slice(0, d.count).map((p, i) => <img key={i} src={p} alt={`Apiary picture ${i + 1}`} />)}</div>
}

/** An apiary log laid out as a day by day timeline on a vertical rail. Filters sit in a strip under the heading, entries open in place, each day can be marked seen, new entries wait behind a bar and the footer marks everything seen. */
export function ActivityFeed({
  items = activities,
  incoming = incomingActivities,
  incomingInterval = 6000,
  today = '2026-09-08',
  defaultRange = 'week',
  onRead,
  title = 'Apiary log',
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
    setNote(`${ids.length} ${ids.length === 1 ? 'entry' : 'entries'} marked seen.`)
  }
  const markDay = (day: number) => {
    const ids = visible.filter((e) => e.day === day && e.unread).map((e) => e.id)
    if (!ids.length) return
    markRead(ids)
    setNote(`${dayLabel(today, day).name}: ${ids.length} ${ids.length === 1 ? 'entry' : 'entries'} marked seen.`)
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
    setNote(`${waiting.length} newer ${waiting.length === 1 ? 'entry' : 'entries'} added to the top.`)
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
      <section data-house className={`${s.root} ${className ?? ''}`} aria-labelledby={`${uid}-t`}>
        <header className={s.head}>
          <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
          <span className={s.range}>{rangeText[defaultRange]}</span>
        </header>

        <div className={s.strip}>
          <div className={s.filters} role="radiogroup" aria-label="Kind of entry">
            {filters.map((f, i) => {
              const on = filter === f.id
              return (
                <button key={f.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={s.filter} onClick={() => setFilter(f.id)} onKeyDown={(e) => filterKeys(e, i)}>
                  {on && <motion.span layoutId={`${uid}-f`} className={s.thumb} transition={transitions.layout} />}
                  <span className={s.filterText}>{f.label}<span className={s.fcount}>{counts[f.id] ?? 0}</span></span>
                </button>
              )
            })}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {waiting.length > 0 && latest && (
            <motion.div key="new" className={s.newWrap} {...collapse}>
              <button type="button" className={s.newBtn} onClick={showNew}>
                <img className={s.newAvatar} src={v2Avatar(latest.actor)} alt="" />
                <span>Show {waiting.length} newer {waiting.length === 1 ? 'entry' : 'entries'}</span>
                <ArrowUp size={iconSize.sm} aria-hidden="true" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={scroller} className={s.scroll}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={filter} className={s.list} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
              {sweeping && <motion.span key={sweep} className={s.sweepLine} aria-hidden="true" initial={{ top: 0, opacity: 1 }} animate={{ top: '100%', opacity: 0.2 }} transition={transitions.page} />}
              {days.map((day) => {
                const label = dayLabel(today, day)
                const group = visible.filter((e) => e.day === day)
                const dayUnread = group.filter((e) => e.unread).length
                return (
                  <section key={day} className={s.day} aria-label={`${label.name} ${label.date}`}>
                    <div className={s.dayHead}>
                      <h3 className={s.dayTitle}><span className={s.dayName}>{label.name}</span> <span className={s.dayDate}>{label.date}</span></h3>
                      <button type="button" className={s.dayBtn} onClick={() => markDay(day)} disabled={!dayUnread} aria-label={dayUnread > 0 ? `Mark ${dayUnread} seen on ${label.name}` : `All seen on ${label.name}`}>
                        {dayUnread > 0 ? `Mark ${dayUnread} seen` : 'All seen'}
                      </button>
                    </div>
                    <ol className={s.events}>
                      <AnimatePresence initial={false}>
                        {group.map((e) => {
                          const Icon = icons[e.type]
                          const open = openId === e.id
                          const i = rowIndex++
                          const isNew = fresh.includes(e.id)
                          const expandable = !!e.detail
                          const content = (
                            <>
                              <span className={s.title2}>{e.target}</span>
                              <span className={s.byline}>
                                <img className={s.avatar} src={v2Avatar(e.actor)} alt="" />
                                <span>{e.action} <span className={s.actor} data-unread={e.unread || undefined}>{e.actor}</span></span>
                              </span>
                              <span className={s.meta}>
                                {e.unread && <span className={s.srOnly}>Unread, </span>}
                                <span className={s.time}>{e.time}</span> <span aria-hidden="true">·</span> {e.project}
                                {!open && e.preview ? <> <span aria-hidden="true">·</span> {e.preview}</> : null}
                              </span>
                            </>
                          )
                          return (
                            <motion.li key={e.id} className={s.event}
                              initial={isNew && !reduced ? { height: 0, opacity: 0 } : false} animate={{ height: 'auto', opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.collapse}>
                              <span className={s.node} data-unread={e.unread || undefined} style={sweeping ? { transitionDelay: `${i * stagger.item}s` } : undefined} title={typeLabel[e.type]}>
                                <Icon size={iconSize.sm} aria-hidden="true" /><span className={s.srOnly}>{typeLabel[e.type]}</span>
                              </span>
                              {expandable ? (
                                <button type="button" className={s.rowBtn} aria-expanded={open} aria-controls={`${uid}-${e.id}`} onClick={() => toggle(e)}>{content}</button>
                              ) : (
                                <button type="button" className={s.rowBtn} onClick={() => markRead([e.id])}>{content}</button>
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
              {!visible.length && <p className={s.empty}>No entries of this kind in the last week.</p>}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className={s.foot}>
          <span className={s.tally}>
            <AnimatePresence initial={false} mode="wait">
              {unread > 0 ? (
                <motion.span key="u" className={s.badge} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.press}>
                  <InlineCounter value={unread} /> of {inRange.length} not seen
                </motion.span>
              ) : (
                <motion.span key="z" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.press}>Everything seen</motion.span>
              )}
            </AnimatePresence>
          </span>
          <button type="button" className={s.markAll} onClick={markAll} disabled={!unread}><CheckCheck size={iconSize.sm} aria-hidden="true" />Mark all seen</button>
        </footer>
        <p className={s.srOnly} role="status" aria-live="polite">{note}</p>
      </section>
    </MotionConfig>
  )
}
