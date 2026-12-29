'use client'
// Shared by week-calendar and month-calendar: types, date maths, sample data, the event form, invitations and calendar toggles.
import { AnimatePresence, motion } from 'motion/react'
import { CalendarCheck, Video } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { Badge } from '../../components/data-display/badge/badge'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import Toast from '../../components/feedback/toast/toast'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { DatePicker } from '../../components/inputs/date-picker/date-picker'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Switch } from '../../components/inputs/switch/switch'
import { TimePicker } from '../../components/inputs/time-picker/time-picker'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import styles from './week-calendar.module.css'

export type CalendarTone = 'accent' | 'sky' | 'orchid' | 'violet' | 'amber' | 'rose' | 'teal'
export type Rsvp = 'pending' | 'yes' | 'maybe' | 'no'

export type CalendarSource = {
  id: string
  name: string
  tone: CalendarTone
  /** Heading the calendar is listed under. */
  group: string
  /** Starts switched off. */
  hidden?: boolean
  /** Someone else's calendar: events can be read, not changed. */
  readOnly?: boolean
}

export type CalendarEvent = {
  id: string
  title: string
  calendar: string
  /** First day, as YYYY-MM-DD. */
  date: string
  /** Last day, inclusive, for events that span days. */
  endDate?: string
  /** Minutes after midnight. */
  start: number
  end: number
  allDay?: boolean
  location?: string
  /** Has a video link. */
  video?: boolean
  guests?: string[]
  /** Set on events someone else invited you to. */
  rsvp?: Rsvp
  organizer?: string
}

// ---------------------------------------------------------------- dates

const at = (iso: string) => new Date(`${iso}T00:00:00Z`)
export const addDays = (iso: string, n: number) => {
  const d = at(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
export const dayDiff = (from: string, to: string) => Math.round((at(to).getTime() - at(from).getTime()) / 86_400_000)
/** Monday is 0. */
export const weekday = (iso: string) => (at(iso).getUTCDay() + 6) % 7
export const weekStart = (iso: string) => addDays(iso, -weekday(iso))
export const weekNumber = (iso: string) => {
  const thursday = addDays(weekStart(iso), 3)
  return 1 + Math.floor(dayDiff(`${thursday.slice(0, 4)}-01-01`, thursday) / 7)
}
export const formatDate = (iso: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(at(iso))
export const longDay = (iso: string) => formatDate(iso, { weekday: 'long', month: 'long', day: 'numeric' })
/** For the date pickers, which work in local time. */
export const toLocalDate = (iso: string) => new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))
export const fromLocalDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function formatTime(minute: number, suffix = true) {
  const h = Math.floor(minute / 60) % 24
  const m = minute % 60
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${suffix ? (h < 12 ? ' AM' : ' PM') : ''}`
}
export const formatRange = (start: number, end: number) => `${formatTime(start, (start < 720) !== (end < 720))} – ${formatTime(end)}`
export const toClock = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
export const fromClock = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
export const lastDay = (e: CalendarEvent) => e.endDate ?? e.date
export const onDay = (e: CalendarEvent, iso: string) => e.date <= iso && lastDay(e) >= iso
export const byTime = (a: CalendarEvent, b: CalendarEvent) => a.date.localeCompare(b.date) || a.start - b.start || a.title.localeCompare(b.title)
export const whenText = (e: CalendarEvent) =>
  `${longDay(e.date)}${e.endDate && e.endDate !== e.date ? ` to ${longDay(e.endDate)}` : ''}, ${e.allDay ? 'all day' : formatRange(e.start, e.end)}`

// ---------------------------------------------------------------- sample data

export const sampleToday = '2026-11-12'
export const sampleNow = 10 * 60 + 20

export const sampleCalendars: CalendarSource[] = [
  { id: 'work', name: 'Work', tone: 'accent', group: 'Your calendars' },
  { id: 'launch', name: 'Releases', tone: 'violet', group: 'Your calendars' },
  { id: 'personal', name: 'Personal', tone: 'amber', group: 'Your calendars' },
  { id: 'priya', name: 'Priya Raman', tone: 'orchid', group: 'Teammates', hidden: true, readOnly: true },
  { id: 'jonas', name: 'Jonas Weber', tone: 'sky', group: 'Teammates', hidden: true, readOnly: true },
  { id: 'amara', name: 'Amara Okafor', tone: 'rose', group: 'Teammates', hidden: true, readOnly: true },
]

const t = (h: number, m = 0) => h * 60 + m
type Seed = Omit<CalendarEvent, 'id'>
const e = (date: string, start: number, end: number, title: string, calendar = 'work', more: Partial<CalendarEvent> = {}): Seed => ({ date, start, end, title, calendar, ...more })
const all = (date: string, title: string, calendar: string, endDate?: string): Seed => ({ date, endDate, start: 0, end: 0, allDay: true, title, calendar })

const seeds: Seed[] = [
  // This week
  e('2026-11-09', t(9, 30), t(10, 30), 'Sprint planning', 'work', { video: true, guests: ['Priya Raman', 'Jonas Weber', 'Amara Okafor', 'Leo Martins'] }),
  e('2026-11-09', t(13), t(14), 'Lunch with Mei', 'personal', { location: 'Corner Table' }),
  e('2026-11-09', t(15), t(15, 45), 'Support triage', 'work', { guests: ['Leo Martins'] }),
  e('2026-11-10', t(10), t(11, 30), 'Design review', 'work', { location: 'Room 4B', guests: ['Sofia Lindqvist', 'Priya Raman'] }),
  e('2026-11-10', t(11), t(12), 'Pricing page sync', 'launch', { rsvp: 'pending', organizer: 'Sofia Lindqvist', video: true, guests: ['Sofia Lindqvist'] }),
  e('2026-11-10', t(14, 30), t(15, 30), 'Call with Harbor Labs', 'work', { video: true }),
  e('2026-11-10', t(17), t(18), 'Dentist', 'personal'),
  e('2026-11-11', t(9), t(9, 45), 'Roadmap check-in', 'work', { video: true }),
  e('2026-11-11', t(11), t(13), 'Focus time', 'work'),
  e('2026-11-11', t(14), t(16), 'Release rehearsal', 'launch', { location: 'Room 2A', guests: ['Jonas Weber', 'Leo Martins'] }),
  all('2026-11-12', 'Team offsite', 'work', '2026-11-13'),
  e('2026-11-12', t(9, 30), t(11, 30), 'Quarterly review', 'work', { location: 'Studio 3', guests: ['Priya Raman', 'Jonas Weber', 'Amara Okafor', 'Sofia Lindqvist', 'Mei Tanaka'] }),
  e('2026-11-12', t(12), t(13), 'Candidate lunch', 'work', { rsvp: 'yes', organizer: 'Amara Okafor' }),
  e('2026-11-12', t(14), t(16, 30), 'Planning workshop', 'work', { location: 'Studio 3', guests: ['Priya Raman', 'Mei Tanaka'] }),
  e('2026-11-13', t(9), t(10), 'Metrics review', 'work', { video: true }),
  e('2026-11-13', t(11, 30), t(12, 30), 'Security walkthrough', 'work', { rsvp: 'pending', organizer: 'Leo Martins', video: true, guests: ['Leo Martins', 'Jonas Weber'] }),
  e('2026-11-13', t(15), t(17), 'Version 3.2 rollout', 'launch'),
  e('2026-11-14', t(10), t(11, 30), 'Farmers market', 'personal'),
  e('2026-11-15', t(11), t(12, 30), 'Brunch with Sam', 'personal'),
  // Teammates
  e('2026-11-09', t(11), t(12), 'Budget review', 'priya'),
  e('2026-11-11', t(10), t(12), 'Interviews', 'priya'),
  e('2026-11-10', t(9), t(10), 'On-call handover', 'jonas'),
  e('2026-11-13', t(13), t(14, 30), 'Database upgrade', 'jonas'),
  e('2026-11-11', t(16), t(17, 30), 'Onboarding session', 'amara'),
  e('2026-11-12', t(16, 30), t(17, 30), 'Hiring debrief', 'amara'),
  // The rest of the month
  all('2026-11-03', 'Billing migration', 'launch', '2026-11-04'),
  e('2026-11-02', t(9, 30), t(10, 30), 'Sprint planning', 'work', { video: true }),
  e('2026-11-03', t(11), t(12), 'Invoice review', 'work'),
  e('2026-11-04', t(14), t(15), 'Call with Harbor Labs', 'work', { video: true }),
  e('2026-11-05', t(10), t(11), 'Pricing freeze', 'launch'),
  e('2026-11-06', t(16), t(17), 'Demo day', 'work', { location: 'Studio 3' }),
  all('2026-11-07', 'Weekend in Porto', 'personal', '2026-11-08'),
  all('2026-11-16', 'Version 4.0 launch week', 'launch', '2026-11-20'),
  e('2026-11-16', t(9, 30), t(10, 30), 'Sprint planning', 'work', { video: true }),
  e('2026-11-17', t(8), t(9), 'Launch go or no-go', 'launch'),
  e('2026-11-17', t(13), t(14), 'Press briefing', 'launch', { rsvp: 'pending', organizer: 'Mei Tanaka', video: true }),
  e('2026-11-18', t(10), t(11), 'Hiring panel', 'work', { rsvp: 'maybe', organizer: 'Amara Okafor' }),
  e('2026-11-19', t(19), t(21), 'Launch dinner', 'work', { location: 'Pier 9' }),
  all('2026-11-21', "Ava's birthday", 'personal'),
  e('2026-11-23', t(9, 30), t(10, 30), 'Sprint planning', 'work', { video: true }),
  all('2026-11-24', 'Conference in Berlin', 'work', '2026-11-26'),
  e('2026-11-27', t(15), t(16), 'Retrospective', 'work'),
  e('2026-11-28', t(10, 30), t(12), 'Brunch', 'personal'),
  e('2026-11-30', t(9, 30), t(10, 30), 'Sprint planning', 'work', { video: true }),
  e('2026-12-03', t(15), t(17), 'Offsite prep', 'work', { rsvp: 'pending', organizer: 'Priya Raman' }),
]

export const sampleEvents: CalendarEvent[] = seeds.map((s, i) => ({ ...s, id: `ev-${i + 1}` }))

// ---------------------------------------------------------------- state

/** Holds the events, remembers the last change for undo, and words what happened. */
export function useCalendarEvents(initial: CalendarEvent[], onEventsChange?: (events: CalendarEvent[]) => void) {
  const [events, setEvents] = useState(initial)
  const [notice, setNotice] = useState<{ open: boolean; title: string; undo?: CalendarEvent[] } | null>(null)
  const count = useRef(0)
  const store = (next: CalendarEvent[]) => {
    setEvents(next)
    onEventsChange?.(next)
  }
  const say = (title: string, undo?: CalendarEvent[]) => setNotice({ open: true, title, undo })
  return {
    events,
    notice,
    dismiss: () => setNotice((n) => n && { ...n, open: false }),
    add(event: Omit<CalendarEvent, 'id'>) {
      const id = `new-${++count.current}`
      store([...events, { ...event, id }])
      say(`Added ${event.title}`, events)
      return id
    },
    /** `message` announces the change and offers undo. Leave it out for typing. */
    update(id: string, patch: Partial<CalendarEvent>, message?: string) {
      store(events.map((x) => (x.id === id ? { ...x, ...patch } : x)))
      if (message) say(message, events)
    },
    remove(id: string) {
      const gone = events.find((x) => x.id === id)
      if (!gone) return
      store(events.filter((x) => x.id !== id))
      say(`Deleted ${gone.title}`, events)
    },
    respond(id: string, rsvp: Rsvp) {
      const event = events.find((x) => x.id === id)
      if (!event) return
      store(events.map((x) => (x.id === id ? { ...x, rsvp } : x)))
      const words = { yes: 'Accepted', maybe: 'Replied maybe to', no: 'Declined', pending: 'Cleared reply to' }
      say(`${words[rsvp]} ${event.title}`, events)
    },
    undo(previous: CalendarEvent[]) {
      store(previous)
      say('Change undone')
    },
  }
}

export function CalendarNotice({ store }: { store: ReturnType<typeof useCalendarEvents> }) {
  const { notice } = store
  if (!notice) return null
  const undo = notice.undo
  return (
    <div className={styles.notice}>
      <Toast open={notice.open} title={notice.title} duration={5000} onOpenChange={(open) => !open && store.dismiss()} action={undo ? { label: 'Undo', onClick: () => store.undo(undo) } : undefined} />
    </div>
  )
}

/** The element's width, zero until measured. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = ref.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setWidth(node.offsetWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

// ---------------------------------------------------------------- pieces

export function CalendarList({ calendars, visible, events, onToggle }: {
  calendars: CalendarSource[]
  visible: Set<string>
  events: CalendarEvent[]
  onToggle: (id: string) => void
}) {
  const groups = [...new Set(calendars.map((c) => c.group))]
  return (
    <div className={styles.calendarGroups}>
      {groups.map((group) => (
        <fieldset key={group} className={styles.calendarGroup}>
          <legend className={styles.sideHeading}>{group}</legend>
          {calendars.filter((c) => c.group === group).map((c) => (
            <div key={c.id} className={`${styles.calendarRow} ${styles[c.tone]}`}>
              <Checkbox label={c.name} checked={visible.has(c.id)} onCheckedChange={() => onToggle(c.id)} />
              <span className={styles.swatch} aria-hidden="true" />
              <span className={styles.rowCount} aria-label={`${events.filter((x) => x.calendar === c.id).length} events`}>{events.filter((x) => x.calendar === c.id).length}</span>
            </div>
          ))}
        </fieldset>
      ))}
    </div>
  )
}

export const replyOptions = [{ value: 'yes', label: 'Yes' }, { value: 'maybe', label: 'Maybe' }, { value: 'no', label: 'No' }]

/** The body of the event panel. Changes apply as they are made. */
export function EventForm({ event, calendars, autoFocus, onChange, onRespond }: {
  event: CalendarEvent
  calendars: CalendarSource[]
  autoFocus?: boolean
  onChange: (patch: Partial<CalendarEvent>) => void
  onRespond?: (rsvp: Rsvp) => void
}) {
  const source = calendars.find((c) => c.id === event.calendar)
  const title = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!autoFocus) return
    // After the panel has taken focus, move it on to the title.
    const frame = requestAnimationFrame(() => title.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [autoFocus])

  const guests = event.guests?.length ? (
    <div className={styles.guests}>
      <AvatarGroup members={event.guests.map((name) => ({ name }))} max={5} size="sm" label={`Guests of ${event.title}`} />
      <span>{event.guests.join(', ')}</span>
    </div>
  ) : null

  if (source?.readOnly) {
    return (
      <dl className={styles.facts}>
        <div><dt>When</dt><dd>{whenText(event)}</dd></div>
        <div><dt>Calendar</dt><dd>{source.name}, view only</dd></div>
        {event.location && <div><dt>Where</dt><dd>{event.location}</dd></div>}
      </dl>
    )
  }

  return (
    <div className={styles.form}>
      {event.rsvp && onRespond && (
        <div className={styles.reply}>
          <p>{event.organizer} invited you{event.rsvp === 'pending' ? '. Going?' : ''}</p>
          <SegmentedControl label="Your reply" fullWidth options={replyOptions} value={event.rsvp} onValueChange={(v) => onRespond(v as Rsvp)} />
        </div>
      )}
      <Input ref={title} label="Title" value={event.title} placeholder="Add a title" onChange={(x) => onChange({ title: x.target.value })} />
      <DatePicker label="Date" value={toLocalDate(event.date)} onChange={(d) => {
        if (!d) return
        const date = fromLocalDate(d)
        onChange({ date, endDate: event.endDate ? addDays(date, dayDiff(event.date, event.endDate)) : undefined })
      }} />
      <Switch label="All day" checked={Boolean(event.allDay)} onCheckedChange={(allDay) => onChange(allDay ? { allDay } : { allDay, endDate: undefined, start: event.start || 540, end: event.end || 600 })} />
      {!event.allDay && (
        <div className={styles.times}>
          <TimePicker label="Starts" value={toClock(event.start)} onChange={(v) => {
            const start = fromClock(v)
            onChange({ start, end: Math.min(1440, start + (event.end - event.start)) })
          }} />
          <TimePicker label="Ends" value={toClock(event.end)} onChange={(v) => onChange({ end: Math.max(event.start + 15, fromClock(v)) })} />
        </div>
      )}
      <Select label="Calendar" value={event.calendar} onValueChange={(calendar) => onChange({ calendar })} options={calendars.filter((c) => !c.readOnly).map((c) => ({ value: c.id, label: c.name }))} />
      <Input label="Location" value={event.location ?? ''} placeholder="Add a room or address" onChange={(x) => onChange({ location: x.target.value })} />
      {event.video && <p className={styles.meta}><Video size={iconSize.sm} aria-hidden="true" /> Video call link (sample, nothing opens)</p>}
      {guests}
    </div>
  )
}

/** Invitations waiting for a reply, then the ones already answered. */
export function InviteList({ events, calendars, onRespond, onOpen }: {
  events: CalendarEvent[]
  calendars: CalendarSource[]
  onRespond: (id: string, rsvp: Rsvp) => void
  onOpen: (event: CalendarEvent) => void
}) {
  const invites = events.filter((x) => x.rsvp).sort(byTime)
  const waiting = invites.filter((x) => x.rsvp === 'pending')
  const answered = invites.filter((x) => x.rsvp !== 'pending')
  const clash = (event: CalendarEvent) => events.find((x) => x.id !== event.id && !x.allDay && x.date === event.date && x.rsvp !== 'no' && x.rsvp !== 'pending' && !calendars.find((c) => c.id === x.calendar)?.readOnly && x.start < event.end && x.end > event.start)
  const row = (event: CalendarEvent, children: ReactNode) => {
    const other = event.rsvp === 'pending' ? clash(event) : undefined
    return (
      <motion.li key={event.id} {...collapse}>
        <div className={styles.invite}>
          <span className={styles.dateTile} aria-hidden="true"><span>{formatDate(event.date, { month: 'short' })}</span><strong>{formatDate(event.date, { day: 'numeric' })}</strong></span>
          <div className={styles.inviteText}>
            {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
            <button type="button" className={styles.inviteTitle} onClick={() => onOpen(event)}>{event.title}</button>
            <span>{formatDate(event.date, { weekday: 'long' })}, {event.allDay ? 'all day' : formatRange(event.start, event.end)}</span>
            <span className={styles.from}><Avatar name={event.organizer ?? 'Unknown'} size="sm" aria-hidden="true" /> {event.organizer}</span>
            {other && <span className={styles.clash}>Overlaps {other.title}</span>}
          </div>
          <div className={styles.inviteActions}>{children}</div>
        </div>
      </motion.li>
    )
  }
  const words = { yes: ['Going', 'success'], maybe: ['Maybe', 'warning'], no: ['Declined', 'neutral'] } as const
  return (
    <div className={styles.page}>
      <section aria-labelledby="invites-waiting" className={styles.sheet}>
        <h2 id="invites-waiting" className={styles.sheetTitle}>Waiting for your reply</h2>
        {waiting.length === 0 && <EmptyState size="compact" tone="success" icon={<CalendarCheck size={iconSize.lg} aria-hidden="true" />} title="No invites waiting" description="New invitations show up here and as dashed blocks on the calendar." />}
        <ul className={styles.list}>
          <AnimatePresence initial={false}>
            {waiting.map((event) => row(event, <>
              <Button size="sm" variant="soft" onClick={() => onRespond(event.id, 'yes')} aria-label={`Accept ${event.title}`}>Accept</Button>
              <Button size="sm" variant="ghost" onClick={() => onRespond(event.id, 'maybe')} aria-label={`Maybe ${event.title}`}>Maybe</Button>
              <Button size="sm" variant="ghost" onClick={() => onRespond(event.id, 'no')} aria-label={`Decline ${event.title}`}>Decline</Button>
            </>))}
          </AnimatePresence>
        </ul>
      </section>
      {answered.length > 0 && (
        <section aria-labelledby="invites-answered" className={styles.sheet}>
          <h2 id="invites-answered" className={styles.sheetTitle}>Answered</h2>
          <ul className={styles.list}>
            <AnimatePresence initial={false}>
              {answered.map((event) => {
                const [label, tone] = words[event.rsvp as 'yes' | 'maybe' | 'no']
                return row(event, <>
                  <Badge tone={tone}>{label}</Badge>
                  <Button size="sm" variant="ghost" onClick={() => onRespond(event.id, 'pending')} aria-label={`Change reply to ${event.title}`}>Change</Button>
                </>)
              })}
            </AnimatePresence>
          </ul>
        </section>
      )}
    </div>
  )
}
