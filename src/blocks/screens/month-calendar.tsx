'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { CalendarClock, CalendarDays, ChevronLeft, ChevronRight, ListFilter, Mail, Plus, Video } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { Badge } from '../../components/data-display/badge/badge'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { UserMenu } from '../../components/overlays/user-menu/user-menu'
import { enter, swap } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, type ShellPanel, type NavItem } from '../navigation/app-shell'
import { MonthGrid, monthDays } from './month-calendar-part'
import {
  CalendarList, CalendarNotice, EventForm, InviteList, addDays, byTime, dayDiff, formatDate, formatRange, formatTime, lastDay, longDay, onDay,
  sampleCalendars, sampleEvents, sampleToday, useCalendarEvents, useWidth, whenText,
  type CalendarEvent, type CalendarSource,
} from './week-calendar-part'
import styles from './month-calendar.module.css'

export type { CalendarEvent, CalendarSource, CalendarTone, Rsvp } from './week-calendar-part'

/** Below this page width the day panel moves under the month. */
const DOCKED = 820
/** Below this page width days show dots instead of chips. */
const DOTS = 560
/** The working day that free time is looked for in. */
const WORK = [9 * 60, 17 * 60] as const

export type MonthCalendarProps = {
  /** Events on the calendar when it opens. Edits are kept inside the screen. */
  defaultEvents?: CalendarEvent[]
  /** Called with the whole list after every create, move, edit, reply, delete and undo. */
  onEventsChange?: (events: CalendarEvent[]) => void
  /** The calendars that can be filtered. Ones marked readOnly belong to teammates. */
  calendars?: CalendarSource[]
  /** The day treated as today, as YYYY-MM-DD. Pass the real date in your app. */
  today?: string
  /** Workspace name shown above the navigation. */
  workspace?: string
  /** The signed in person. */
  user?: { name: string; email: string }
  /** Text the event filter starts with. */
  defaultFilter?: string
  /** `loading` shows a placeholder and `error` offers a retry while the calendar is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

/** Gaps of an hour or more between timed events in the working day. */
function freeTime(events: CalendarEvent[]) {
  const busy = events.filter((x) => !x.allDay && x.rsvp !== 'no' && x.rsvp !== 'pending').sort((a, b) => a.start - b.start)
  const gaps: [number, number][] = []
  let cursor: number = WORK[0]
  for (const x of busy) {
    if (x.start - cursor >= 60) gaps.push([cursor, Math.min(x.start, WORK[1])])
    cursor = Math.max(cursor, x.end)
  }
  if (WORK[1] - cursor >= 60) gaps.push([cursor, WORK[1]])
  const booked = busy.reduce<[number, number]>(([total, until], x) => [total + Math.max(0, x.end - Math.max(x.start, until)), Math.max(until, x.end)], [0, 0])[0]
  return { gaps: gaps.filter(([a, b]) => b - a >= 60), booked }
}
const hoursText = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ''}`)

export function MonthCalendar({
  defaultEvents = sampleEvents,
  onEventsChange,
  calendars = sampleCalendars,
  today = sampleToday,
  workspace = 'Northline',
  user = { name: 'Alex Moreno', email: 'alex@northline.example' },
  defaultFilter = '', status = 'ready', onRetry,
}: MonthCalendarProps) {
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status
  const store = useCalendarEvents(defaultEvents, onEventsChange)
  const [month, setMonth] = useState(today)
  const [selected, setSelected] = useState(today)
  const [direction, setDirection] = useState(0)
  const [query, setQuery] = useState(defaultFilter)
  const [hidden, setHidden] = useState(() => new Set(calendars.filter((c) => c.hidden).map((c) => c.id)))
  const [selectedId, setSelectedId] = useState<string>()
  const [draft, setDraft] = useState<CalendarEvent | null>(null)
  const [root, width] = useWidth<HTMLDivElement>()
  const docked = width === 0 || width >= DOCKED
  const dots = width > 0 && width < DOTS

  const visible = useMemo(() => new Set(calendars.filter((c) => !hidden.has(c.id)).map((c) => c.id)), [calendars, hidden])
  const needle = query.trim().toLowerCase()
  const matching = store.events.filter((x) => visible.has(x.calendar) && (!needle || `${x.title} ${x.location ?? ''} ${x.guests?.join(' ') ?? ''}`.toLowerCase().includes(needle)))
  const shown = [...matching, ...(draft ? [draft] : [])]
  const event = store.events.find((x) => x.id === selectedId)
  const pending = store.events.filter((x) => x.rsvp === 'pending').length
  const weeks = monthDays(month)
  const inMonth = matching.filter((x) => x.date <= weeks[weeks.length - 1][6] && lastDay(x) >= weeks[0][0] && (x.date.slice(0, 7) === month.slice(0, 7) || lastDay(x).slice(0, 7) === month.slice(0, 7))).length
  const filtered = Boolean(needle) || calendars.some((c) => hidden.has(c.id) !== Boolean(c.hidden))

  const showMonth = (date: string) => {
    if (date.slice(0, 7) !== month.slice(0, 7)) setDirection(date > month ? 1 : -1)
    setMonth(date)
  }
  const selectDay = (date: string) => {
    setSelected(date)
    showMonth(date)
    setSelectedId(undefined)
    setDraft(null)
  }
  const step = (by: 1 | -1) => {
    const next = addDays(`${month.slice(0, 7)}-01`, by === 1 ? 32 : -2).slice(0, 7)
    selectDay(next === today.slice(0, 7) ? today : `${next}-01`)
  }
  const open = (id: string) => {
    const found = store.events.find((x) => x.id === id)
    if (!found) return
    setDraft(null)
    setSelected((day) => (onDay(found, day) ? day : found.date))
    setSelectedId(id)
  }
  const ownCalendar = () => calendars.find((c) => !c.readOnly && !hidden.has(c.id))?.id ?? calendars[0].id
  const plan = (from: string, to: string) => {
    setSelectedId(undefined)
    setSelected(from)
    setDraft({ id: 'draft', title: '', calendar: ownCalendar(), date: from, endDate: from === to ? undefined : to, start: from === to ? 9 * 60 : 0, end: from === to ? 10 * 60 : 0, allDay: from !== to })
  }
  const move = (moved: CalendarEvent, days: number) => {
    const date = addDays(moved.date, days)
    store.update(moved.id, { date, endDate: moved.endDate ? addDays(moved.endDate, days) : undefined }, `Moved ${moved.title} to ${formatDate(date, { weekday: 'short', month: 'short', day: 'numeric' })}`)
    setSelected(date)
    showMonth(date)
  }
  const close = () => {
    setSelectedId(undefined)
    setDraft(null)
  }
  const save = (e: FormEvent) => {
    e.preventDefault()
    if (!draft) return
    const { id: _, ...rest } = draft
    store.add({ ...rest, title: draft.title.trim() || 'Untitled event' })
    setQuery('')
    setDraft(null)
  }

  const readOnly = event && calendars.find((c) => c.id === event.calendar)?.readOnly
  const panel: ShellPanel | null = draft
    ? {
        id: 'draft',
        title: draft.endDate ? `New plan, ${dayDiff(draft.date, draft.endDate) + 1} days` : 'New event',
        description: whenText(draft),
        content: <EventForm event={draft} calendars={calendars} autoFocus onChange={(patch) => setDraft((d) => d && { ...d, ...patch })} />,
        footer: <form className={styles.panelActions} onSubmit={save}><Button variant="ghost" type="button" onClick={close}>Cancel</Button><Button type="submit">Save event</Button></form>,
      }
    : event
      ? {
          id: event.id,
          title: event.title || 'Untitled event',
          description: whenText(event),
          content: <EventForm event={event} calendars={calendars} onChange={(patch) => store.update(event.id, patch)} onRespond={(rsvp) => store.respond(event.id, rsvp)} />,
          footer: readOnly ? undefined : <div className={styles.panelActions}><Button variant="ghost" onClick={() => { store.remove(event.id); close() }}>Delete event</Button><Button variant="secondary" onClick={close}>Done</Button></div>,
        }
      : null

  const dayEvents = shown.filter((x) => onDay(x, selected)).sort((a, b) => Number(b.allDay ?? false) - Number(a.allDay ?? false) || a.start - b.start)
  const { gaps, booked } = freeTime(store.events.filter((x) => visible.has(x.calendar) && onDay(x, selected) && !calendars.find((c) => c.id === x.calendar)?.readOnly))

  const dayPanel = (
    <section className={styles.dayPanel} aria-labelledby="month-day-title">
      <header className={styles.dayHead}>
        <div>
          <h2 id="month-day-title">{formatDate(selected, { weekday: 'long', month: 'short', day: 'numeric' })}</h2>
          <p>{dayEvents.length === 0 ? 'Nothing scheduled' : `${dayEvents.length} ${dayEvents.length === 1 ? 'event' : 'events'}${booked ? `, ${hoursText(booked)} booked` : ''}`}</p>
        </div>
        <Button iconOnly size="sm" variant="secondary" aria-label={`Add event on ${longDay(selected)}`} onClick={() => plan(selected, selected)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
      </header>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div key={selected} {...enter}>
          {dayEvents.length === 0 ? (
            <EmptyState size="compact" title="A clear day" description={filtered ? 'Nothing matches the current filter.' : 'Add an event, or block the time to focus.'} />
          ) : (
            <ul className={styles.agenda}>
              {dayEvents.map((x) => {
                const source = calendars.find((c) => c.id === x.calendar)
                return (
                  <li key={x.id} className={`${styles.agendaItem} ${styles[source?.tone ?? 'accent']}`} data-state={x.rsvp}>
                    {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
                    <button type="button" className={styles.agendaOpen} onClick={() => open(x.id)}>
                      <span className={styles.agendaTitle}>{x.title || 'New event'}</span>
                      <span>{x.allDay ? (x.endDate ? `Until ${formatDate(x.endDate, { weekday: 'long' })}` : 'All day') : formatRange(x.start, x.end)}{x.location ? `, ${x.location}` : ''}</span>
                      <span className={styles.srOnly}>, {source?.name}</span>
                    </button>
                    {(x.guests?.length || x.video) && (
                      <div className={styles.agendaMeta}>
                        {x.guests?.length ? <AvatarGroup size="sm" max={4} label={`Guests of ${x.title}`} members={x.guests.map((name) => ({ name }))} /> : null}
                        {x.video && <span><Video size={iconSize.sm} aria-hidden="true" /> Video call</span>}
                      </div>
                    )}
                    {x.rsvp === 'pending' && (
                      <div className={styles.agendaMeta}>
                        <Button size="sm" variant="soft" onClick={() => store.respond(x.id, 'yes')} aria-label={`Accept ${x.title}`}>Accept</Button>
                        <Button size="sm" variant="ghost" onClick={() => store.respond(x.id, 'no')} aria-label={`Decline ${x.title}`}>Decline</Button>
                      </div>
                    )}
                    {x.rsvp === 'no' && <Badge size="sm">Declined</Badge>}
                  </li>
                )
              })}
            </ul>
          )}
          {gaps.length > 0 && (
            <div className={styles.free}>
              <h3>Free between 9 and 5</h3>
              <ul>
                {gaps.map(([start, end]) => (
                  <li key={start}>
                    <span>{formatRange(start, end)}<small>{hoursText(end - start)}</small></span>
                    <Button size="sm" variant="ghost" aria-label={`Block focus time, ${formatRange(start, Math.min(end, start + 120))}`} onClick={() => store.add({ title: 'Focus time', calendar: ownCalendar(), date: selected, start, end: Math.min(end, start + 120) })}>Block focus</Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  )

  const title = formatDate(month, { month: 'long', year: 'numeric' })
  const monthPage = (
    <div ref={root} className={styles.app} data-docked={docked || undefined}>
      <div className={styles.main}>
        <div className={styles.toolbar}>
          <div className={styles.range}>
            <h1>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={title} {...swap(direction < 0 ? -1 : 1)}>{title}</motion.span>
              </AnimatePresence>
            </h1>
            <span className={styles.count}><AnimatedCounter value={inMonth} size="sm" /> {inMonth === 1 ? 'event' : 'events'}</span>
          </div>
          <div className={styles.steps}>
            <Button iconOnly size="sm" variant="ghost" aria-label="Previous month" onClick={() => step(-1)}><ChevronLeft size={iconSize.md} aria-hidden="true" /></Button>
            <Button size="sm" variant="secondary" className={styles.todayButton} onClick={() => selectDay(today)}>Today</Button>
            <Button iconOnly size="sm" variant="ghost" aria-label="Next month" onClick={() => step(1)}><ChevronRight size={iconSize.md} aria-hidden="true" /></Button>
          </div>
          <Popover>
            <PopoverTrigger asChild>
              <Button size="sm" variant="secondary" aria-label={filtered ? 'Filter, on' : 'Filter'}>
                <ListFilter size={iconSize.sm} aria-hidden="true" /> Filter
                {filtered && <span className={styles.filterDot} aria-hidden="true" />}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className={styles.filters} aria-label="Filter events">
              <SearchField label="Search events" value={query} onValueChange={setQuery} resultCount={needle ? matching.length : undefined} placeholder="Title, place or person" />
              <CalendarList calendars={calendars} visible={visible} events={store.events} onToggle={(id) => setHidden((set) => { const copy = new Set(set); if (!copy.delete(id)) copy.add(id); return copy })} />
            </PopoverContent>
          </Popover>
        </div>
        <MonthGrid month={month} events={shown} calendars={calendars} today={today} selected={selected} selectedId={selectedId} dots={dots} direction={direction} onSelectDay={selectDay} onOpen={open} onPlan={plan} onMove={move} />
      </div>
      {dayPanel}
    </div>
  )

  const upcoming = matching.filter((x) => lastDay(x) >= today && x.rsvp !== 'no').sort(byTime).slice(0, 14)
  const upcomingDays = [...new Set(upcoming.map((x) => (x.date < today ? today : x.date)))]
  const upcomingPage = (
    <div className={styles.page}>
      {upcoming.length === 0 && <EmptyState title="Nothing coming up" description="No events match the calendars and search you picked." action={<Button variant="secondary" onClick={() => { setQuery(''); setHidden(new Set(calendars.filter((c) => c.hidden).map((c) => c.id))) }}>Clear filter</Button>} />}
      {upcomingDays.map((date) => (
        <section key={date} className={styles.group} aria-label={longDay(date)}>
          <h2>{date === today ? 'Today' : date === addDays(today, 1) ? 'Tomorrow' : formatDate(date, { weekday: 'long' })}<span>{formatDate(date, { month: 'long', day: 'numeric' })}</span></h2>
          <ul>
            {upcoming.filter((x) => (x.date < today ? today : x.date) === date).map((x) => (
              <li key={x.id}>
                {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
                <button type="button" className={`${styles.row} ${styles[calendars.find((c) => c.id === x.calendar)?.tone ?? 'accent']}`} onClick={() => open(x.id)}>
                  <span className={styles.rowTime}>{x.allDay ? 'All day' : formatTime(x.start)}</span>
                  <i aria-hidden="true" />
                  <span className={styles.rowText}><strong>{x.title}</strong><span>{[x.location, calendars.find((c) => c.id === x.calendar)?.name].filter(Boolean).join(', ')}</span></span>
                  {x.rsvp === 'pending' && <Badge tone="warning" size="sm">Reply needed</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )

  const placeholder = load === 'loading' ? <Skeleton label="Loading calendar" variant="rows" lines={8} />
    : (
      <Alert tone="danger" title="The calendar did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    )
  const loaded = (items: NavItem[]) => (load === 'ready' ? items : items.map((item) => ({ ...item, content: placeholder, actions: undefined, tabs: undefined, flush: false })))

  return (
    <>
      <AppShell
        brand={workspace}
        height="full"
        footer={<UserMenu user={user} showName showTheme={false} align="start" />}
        panel={panel}
        onPanelClose={close}
        items={loaded([
          {
            id: 'month',
            label: 'Month',
            icon: <CalendarDays size={iconSize.md} aria-hidden="true" />,
            flush: true,
            actions: <Button size="sm" onClick={() => plan(selected, selected)}><Plus size={iconSize.sm} aria-hidden="true" /> New event</Button>,
            content: monthPage,
          },
          { id: 'upcoming', label: 'Upcoming', icon: <CalendarClock size={iconSize.md} aria-hidden="true" />, content: upcomingPage },
          {
            id: 'invitations',
            label: 'Invitations',
            icon: <Mail size={iconSize.md} aria-hidden="true" />,
            badge: pending || undefined,
            content: <InviteList events={store.events} calendars={calendars} onRespond={store.respond} onOpen={(x) => open(x.id)} />,
          },
        ])}
      />
      <CalendarNotice store={store} />
    </>
  )
}
