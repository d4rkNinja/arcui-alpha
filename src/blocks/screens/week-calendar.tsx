'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { CalendarDays, ChevronLeft, ChevronRight, Link2, Mail, PanelRight, Plus, Video } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Calendar } from '../../components/inputs/calendar/calendar'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Switch } from '../../components/inputs/switch/switch'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { Drawer, DrawerContent } from '../../components/overlays/drawer/drawer'
import { UserMenu } from '../../components/overlays/user-menu/user-menu'
import { swap } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, type ShellPanel, type NavItem } from '../navigation/app-shell'
import { WeekGrid } from './week-calendar-grid-part'
import {
  CalendarList, CalendarNotice, EventForm, InviteList, addDays, byTime, formatDate, formatRange, fromLocalDate, longDay,
  sampleCalendars, sampleEvents, sampleNow, sampleToday, toLocalDate, useCalendarEvents, useWidth, weekNumber, weekStart, whenText,
  type CalendarEvent, type CalendarSource,
} from './week-calendar-part'
import styles from './week-calendar.module.css'

export type { CalendarEvent, CalendarSource, CalendarTone, Rsvp } from './week-calendar-part'

export type BookingLink = { id: string; name: string; minutes: number; slug: string; active: boolean }
export type Booking = { id: string; guest: string; link: string; date: string; start: number }

const sampleLinks: BookingLink[] = [
  { id: 'intro', name: 'Intro call', minutes: 30, slug: 'intro', active: true },
  { id: 'demo', name: 'Product demo', minutes: 45, slug: 'demo', active: true },
  { id: 'hours', name: 'Office hours', minutes: 15, slug: 'office-hours', active: false },
]
const sampleBookings: Booking[] = [
  { id: 'b1', guest: 'Nadia Rossi', link: 'Product demo', date: '2026-11-12', start: 17 * 60 },
  { id: 'b2', guest: 'Tom Okoro', link: 'Intro call', date: '2026-11-16', start: 14 * 60 },
  { id: 'b3', guest: 'Harbor Labs', link: 'Product demo', date: '2026-11-18', start: 15 * 60 + 30 },
]
const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/** Below this page width the side panel becomes a drawer. */
const DOCKED = 780
/** Below this grid width the week shows three days. */
const FULL_WEEK = 540

export type WeekCalendarProps = {
  /** Events on the calendar when it opens. Edits are kept inside the screen. */
  defaultEvents?: CalendarEvent[]
  /** Called with the whole list after every create, edit, reply, delete and undo. */
  onEventsChange?: (events: CalendarEvent[]) => void
  /** The calendars that can be switched on and off. Ones marked readOnly belong to teammates. */
  calendars?: CalendarSource[]
  /** The day treated as today, as YYYY-MM-DD. Pass the real date in your app. */
  today?: string
  /** The time now in minutes after midnight, for the now line and next meeting. */
  now?: number
  /** Which range the grid opens on. */
  defaultView?: 'week' | 'day'
  /** Workspace name shown above the navigation. */
  workspace?: string
  /** The signed in person. */
  user?: { name: string; email: string }
  /** Links people can book time through. */
  bookingLinks?: BookingLink[]
  /** Meetings already booked through those links. */
  bookings?: Booking[]
  /** `loading` shows a placeholder and `error` offers a retry while the calendar is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

export function WeekCalendar({
  defaultEvents = sampleEvents,
  onEventsChange,
  calendars = sampleCalendars,
  today = sampleToday,
  now = sampleNow,
  defaultView = 'week',
  workspace = 'Northline',
  user = { name: 'Alex Moreno', email: 'alex@northline.example' },
  bookingLinks = sampleLinks,
  bookings = sampleBookings, status = 'ready', onRetry,
}: WeekCalendarProps) {
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status
  const store = useCalendarEvents(defaultEvents, onEventsChange)
  const [view, setView] = useState<'week' | 'day'>(defaultView)
  const [anchor, setAnchor] = useState(today)
  const [month, setMonth] = useState(today)
  const [direction, setDirection] = useState(0)
  const [hidden, setHidden] = useState(() => new Set(calendars.filter((c) => c.hidden).map((c) => c.id)))
  const [selectedId, setSelectedId] = useState<string>()
  const [draft, setDraft] = useState<CalendarEvent | null>(null)
  const [sideOpen, setSideOpen] = useState(true)
  const [drawer, setDrawer] = useState(false)
  const [links, setLinks] = useState(bookingLinks)
  const [hours, setHours] = useState(() => weekDays.map((_, i) => i < 5))
  const [creatingLink, setCreatingLink] = useState(false)
  const [root, width] = useWidth<HTMLDivElement>()

  const docked = width === 0 || width >= DOCKED
  const gridWidth = width === 0 ? 1000 : width - (docked && sideOpen ? 288 : 0)
  const three = view === 'week' && gridWidth < FULL_WEEK
  const count = view === 'day' ? 1 : three ? 3 : 7
  const first = view === 'week' && !three ? weekStart(anchor) : anchor
  const days = Array.from({ length: count }, (_, i) => addDays(first, i))
  const last = days[days.length - 1]

  const visible = useMemo(() => new Set(calendars.filter((c) => !hidden.has(c.id)).map((c) => c.id)), [calendars, hidden])
  const shown = [...store.events.filter((x) => visible.has(x.calendar)), ...(draft ? [draft] : [])]
  const selected = store.events.find((x) => x.id === selectedId)
  const pending = store.events.filter((x) => x.rsvp === 'pending').length
  const next = store.events.filter((x) => !x.allDay && x.rsvp !== 'no' && !calendars.find((c) => c.id === x.calendar)?.readOnly && (x.date > today || (x.date === today && x.end > now))).sort(byTime)[0]

  const goTo = (date: string) => {
    if (date === anchor) return
    setDirection(date > anchor ? 1 : -1)
    setAnchor(date)
    setMonth(date)
  }
  const step = (by: 1 | -1) => goTo(addDays(anchor, by * count))
  const open = (id: string) => {
    if (id === 'draft') return
    setDraft(null)
    setSelectedId(id)
    setDrawer(false)
  }
  const create = (date: string, start: number, end: number) => {
    setSelectedId(undefined)
    setDraft({ id: 'draft', title: '', calendar: calendars.find((c) => !c.readOnly && !hidden.has(c.id))?.id ?? calendars[0].id, date, start, end })
  }
  const close = () => {
    setSelectedId(undefined)
    setDraft(null)
  }
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!draft) return
    const { id: _, ...rest } = draft
    store.add({ ...rest, title: draft.title.trim() || 'Untitled event' })
    setHidden((set) => new Set([...set].filter((id) => id !== draft.calendar)))
    setDraft(null)
  }

  const readOnly = selected && calendars.find((c) => c.id === selected.calendar)?.readOnly
  const panel: ShellPanel | null = draft
    ? {
        id: 'draft',
        title: 'New event',
        description: whenText(draft),
        content: <EventForm event={draft} calendars={calendars} autoFocus onChange={(patch) => setDraft((d) => d && { ...d, ...patch })} />,
        footer: <form className={styles.panelActions} onSubmit={save}><Button variant="ghost" type="button" onClick={close}>Cancel</Button><Button type="submit">Save event</Button></form>,
      }
    : selected
      ? {
          id: selected.id,
          title: selected.title || 'Untitled event',
          description: whenText(selected),
          content: <EventForm event={selected} calendars={calendars} onChange={(patch) => store.update(selected.id, patch)} onRespond={(rsvp) => store.respond(selected.id, rsvp)} />,
          footer: readOnly ? undefined : <div className={styles.panelActions}><Button variant="ghost" onClick={() => { store.remove(selected.id); close() }}>Delete event</Button><Button variant="secondary" onClick={close}>Done</Button></div>,
        }
      : null

  const side = (
    <div className={styles.side}>
      {next && (
        <section className={styles.next} aria-label="Next meeting">
          <p>{next.date === today ? (next.start <= now ? 'Happening now' : 'Next meeting') : `Next on ${formatDate(next.date, { weekday: 'long' })}`}</p>
          {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
          <button type="button" onClick={() => { goTo(next.date); open(next.id) }}>
            <strong>{next.title}</strong>
            <span>{formatRange(next.start, next.end)}{next.location ? `, ${next.location}` : ''}</span>
          </button>
          {next.video && <Button size="sm" variant="secondary" onClick={() => open(next.id)}><Video size={iconSize.sm} aria-hidden="true" /> Meeting details</Button>}
        </section>
      )}
      <Calendar
        className={styles.mini}
        value={toLocalDate(anchor)}
        month={toLocalDate(month)}
        onMonthChange={(d) => setMonth(fromLocalDate(d))}
        onChange={(d) => { goTo(fromLocalDate(d)); setDrawer(false) }}
        markedDates={[...new Set(store.events.filter((x) => visible.has(x.calendar)).map((x) => x.date))].map(toLocalDate)}
        markedLabel="Has events"
        monthPicker={false}
        showToday={false}
      />
      <CalendarList calendars={calendars} visible={visible} events={store.events} onToggle={(id) => setHidden((set) => { const copy = new Set(set); if (!copy.delete(id)) copy.add(id); return copy })} />
    </div>
  )

  const title = view === 'day'
    ? formatDate(anchor, { weekday: 'short', month: 'short', day: 'numeric' })
    : `${formatDate(first, { month: 'short', day: 'numeric' })} – ${formatDate(last, first.slice(5, 7) === last.slice(5, 7) ? { day: 'numeric' } : { month: 'short', day: 'numeric' })}`

  const calendarPage = (
    <div ref={root} className={styles.app}>
      <div className={styles.main}>
        <div className={styles.toolbar}>
          <div className={styles.range}>
            <h1>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={title} {...swap(direction < 0 ? -1 : 1)}>{title}</motion.span>
              </AnimatePresence>
            </h1>
            <span>{first.slice(0, 4)}, week {weekNumber(first)}</span>
          </div>
          <div className={styles.steps}>
            <Button iconOnly size="sm" variant="ghost" aria-label="Previous dates" onClick={() => step(-1)}><ChevronLeft size={iconSize.md} aria-hidden="true" /></Button>
            <Button size="sm" variant="secondary" className={styles.todayButton} onClick={() => goTo(today)}>Today</Button>
            <Button iconOnly size="sm" variant="ghost" aria-label="Next dates" onClick={() => step(1)}><ChevronRight size={iconSize.md} aria-hidden="true" /></Button>
          </div>
          <SegmentedControl label="View" value={view} onValueChange={(v) => { setDirection(0); setView(v as 'week' | 'day') }} options={[{ value: 'week', label: gridWidth < FULL_WEEK ? '3 days' : 'Week' }, { value: 'day', label: 'Day' }]} />
          <span className={styles.sideToggle}><Button iconOnly size="sm" variant="ghost" aria-label={docked ? (sideOpen ? 'Hide calendars' : 'Show calendars') : 'Show calendars'} aria-pressed={docked ? sideOpen : undefined} onClick={() => (docked ? setSideOpen((v) => !v) : setDrawer(true))}>
            <PanelRight size={iconSize.md} aria-hidden="true" />
          </Button></span>
        </div>
        <WeekGrid
          days={days}
          events={shown}
          calendars={calendars}
          today={today}
          now={now}
          selectedId={selectedId}
          direction={direction}
          onOpen={open}
          onCreate={create}
          onChange={(id, patch, message) => store.update(id, patch, message)}
          onRespond={store.respond}
          onSwipe={step}
        />
      </div>
      {docked && sideOpen && <aside className={styles.aside} aria-label="Calendars">{side}</aside>}
      <Drawer open={drawer && !docked} onOpenChange={setDrawer}>
        <DrawerContent side="right" size="sm" title="Calendars" aria-describedby={undefined}>{side}</DrawerContent>
      </Drawer>
    </div>
  )

  const bookingPage = (
    <div className={styles.page}>
      <section className={styles.sheet} aria-labelledby="links-title">
        <h2 id="links-title" className={styles.sheetTitle}>Your links</h2>
        <p className={styles.sheetNote}>Sample links. Copying works, nothing is published.</p>
        {links.length === 0 && <EmptyState size="compact" title="No booking links" description="Create a link so people can pick a time that is free." />}
        <ul className={styles.list}>
          {links.map((link) => (
            <li key={link.id} className={styles.linkRow} data-off={!link.active || undefined}>
              <div className={styles.linkText}>
                <strong>{link.name}</strong>
                <span>{link.minutes} minutes, northline.example/{link.slug}</span>
              </div>
              <CopyButton iconOnly label={`Copy ${link.name} link`} value={`https://northline.example/${link.slug}`} disabled={!link.active} />
              <Switch aria-label={`${link.name} link is open for booking`} checked={link.active} onCheckedChange={(active) => setLinks((all) => all.map((x) => (x.id === link.id ? { ...x, active } : x)))} />
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.sheet} aria-labelledby="bookings-title">
        <h2 id="bookings-title" className={styles.sheetTitle}>Upcoming bookings</h2>
        <ul className={styles.list}>
          {bookings.map((b) => (
            <li key={b.id} className={styles.linkRow}>
              <div className={styles.linkText}>
                <strong>{b.guest}</strong>
                <span>{b.link}</span>
              </div>
              <span className={styles.bookedAt}>{longDay(b.date)}, {formatRange(b.start, b.start + (links.find((l) => l.name === b.link)?.minutes ?? 30))}</span>
            </li>
          ))}
        </ul>
      </section>
      <section className={styles.sheet} aria-labelledby="hours-title">
        <h2 id="hours-title" className={styles.sheetTitle}>Bookable hours</h2>
        <p className={styles.sheetNote}>Times already on your calendar are never offered.</p>
        <ul className={styles.list}>
          {weekDays.map((day, i) => (
            <li key={day} className={styles.hoursRow}>
              <Switch label={day} labelPosition="end" checked={hours[i]} onCheckedChange={(on) => setHours((all) => all.map((x, j) => (j === i ? on : x)))} />
              <span>{hours[i] ? formatRange(9 * 60, 17 * 60) : 'Unavailable'}</span>
            </li>
          ))}
        </ul>
      </section>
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
            id: 'calendar',
            label: 'Calendar',
            icon: <CalendarDays size={iconSize.md} aria-hidden="true" />,
            flush: true,
            actions: <Button size="sm" onClick={() => create(days.includes(today) ? today : days[0], 9 * 60, 10 * 60)}><Plus size={iconSize.sm} aria-hidden="true" /> New event</Button>,
            content: calendarPage,
          },
          {
            id: 'invitations',
            label: 'Invitations',
            icon: <Mail size={iconSize.md} aria-hidden="true" />,
            badge: pending || undefined,
            content: <InviteList events={store.events} calendars={calendars} onRespond={store.respond} onOpen={(event) => open(event.id)} />,
          },
          {
            id: 'booking',
            label: 'Booking links',
            icon: <Link2 size={iconSize.md} aria-hidden="true" />,
            actions: <Button size="sm" onClick={() => setCreatingLink(true)}><Plus size={iconSize.sm} aria-hidden="true" /> New link</Button>,
            content: bookingPage,
          },
        ])}
      />
      <NewLink open={creatingLink} onOpenChange={setCreatingLink} taken={links.map((l) => l.slug)} onCreate={(link) => setLinks((all) => [...all, link])} />
      <CalendarNotice store={store} />
    </>
  )
}

function NewLink({ open, onOpenChange, taken, onCreate }: { open: boolean; onOpenChange: (open: boolean) => void; taken: string[]; onCreate: (link: BookingLink) => void }) {
  const [name, setName] = useState('')
  const [minutes, setMinutes] = useState('30')
  const [error, setError] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    if (!slug) return setError('Give the link a name.')
    if (taken.includes(slug)) return setError('A link with this name already exists.')
    onCreate({ id: slug, slug, name: name.trim(), minutes: Number(minutes), active: true })
    setName('')
    onOpenChange(false)
  }
  return (
    <Dialog open={open} onOpenChange={(next) => { setError(''); onOpenChange(next) }}>
      <DialogContent size="sm" title="New booking link" description="People pick a free time from your bookable hours.">
        <form className={styles.form} onSubmit={submit} noValidate>
          <Input label="Name" value={name} error={error || undefined} placeholder="Customer interview" onChange={(e) => { setName(e.target.value); setError('') }} />
          <SegmentedControl label="Length" fullWidth value={minutes} onValueChange={setMinutes} options={['15', '30', '45', '60'].map((v) => ({ value: v, label: `${v} min` }))} />
          <div className={styles.panelActions}>
            <Button variant="ghost" type="button" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit">Create link</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
