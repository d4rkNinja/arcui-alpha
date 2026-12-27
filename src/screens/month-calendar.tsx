'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Plus, Search, SlidersHorizontal, Users, Video, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../components/actions/button/button'
import { transitions } from '../design-system/motion/presets'
import { duration, easing } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { cx } from '../utilities/cx'
import { addDays, addMonths, dayLabel, dayNumber, diffDays, endOf, fromMinutes, monthLabel, monthOf, sampleCalendars, sampleEvents, samplePeople, shortTime, toMinutes, weekOf, weekdayIndex, weekdayName, type CalendarEvent, type CalendarPerson, type CalendarSource, type Rsvp } from './month-calendar-data'
import styles from './month-calendar.module.css'

export type { CalendarEvent, CalendarPerson, CalendarSource, Rsvp } from './month-calendar-data'

export interface MonthCalendarProps {
  /** Sessions with id, title, calendarId, start and an optional inclusive end day. Timed sessions carry time and endTime. */
  events?: CalendarEvent[]
  /** Calendars with id, name, any CSS color and an optional lucide icon. */
  calendars?: CalendarSource[]
  /** People referenced by attendees and organizers. */
  people?: CalendarPerson[]
  /** The signed in person in people. Their invites get an RSVP control. */
  userId?: string
  /** ISO date treated as today. */
  today?: string
  /** Controlled month as YYYY-MM. Pair with onMonthChange. */
  month?: string
  /** Month shown on mount when uncontrolled. */
  defaultMonth?: string
  /** Called when the month changes. */
  onMonthChange?: (month: string) => void
  /** 0 starts weeks on Sunday, 1 on Monday. */
  weekStartsOn?: 0 | 1
  /** Shows Saturday and Sunday columns. */
  showWeekends?: boolean
  /** Locale for month, weekday, date and time labels. */
  locale?: string
  /** Name of the archive or lab, used in the accessible name of the screen. */
  workspace?: string
  /** Persists a new session. Throw an Error to keep the form open and show its message. */
  onEventCreate?: (event: CalendarEvent) => void | Promise<void>
  /** Deletes a session. Undo calls onEventCreate with the same session. */
  onEventDelete?: (event: CalendarEvent) => void | Promise<void>
  /** Called after a session is moved, answered or put on another calendar. */
  onEventChange?: (event: CalendarEvent) => void
  /** Extra class on the root. */
  className?: string
}

type Page = 'week' | 'upcoming' | 'invites'
type Panel = { mode: 'closed' } | { mode: 'day' } | { mode: 'event'; id: string } | { mode: 'new' }
type Bar = { e: CalendarEvent; from: number; to: number; lane: number }
const rsvpLabels: { id: Rsvp; label: string }[] = [{ id: 'yes', label: 'Yes' }, { id: 'maybe', label: 'Maybe' }, { id: 'no', label: 'No' }]
const isBar = (e: CalendarEvent) => !e.time || endOf(e) > e.start
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** A schedule for a restoration lab, shown one week at a time. A month menu and week steppers sit above a day strip with span bars and session counts. Under it an agenda lists every day of the week. Sessions can be dragged onto a strip day to reschedule. The side column holds the chosen day, with booked time, open bench slots and the session form. Filters, date jump and calendar toggles sit in a disclosure. Replies due and a coming up list are separate views. */
export function MonthCalendar({
  events: eventsProp = sampleEvents,
  calendars = sampleCalendars,
  people = samplePeople,
  userId = 'ilse-marenko',
  today = '2027-02-17',
  month: monthProp,
  defaultMonth,
  onMonthChange,
  weekStartsOn = 1,
  showWeekends = true,
  locale = 'en-US',
  workspace = 'Halden Annex',
  onEventCreate,
  onEventDelete,
  onEventChange,
  className,
}: MonthCalendarProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [events, setEvents] = useState(eventsProp)
  const [synced, setSynced] = useState(eventsProp)
  if (synced !== eventsProp) { setSynced(eventsProp); setEvents(eventsProp) }
  const [monthState, setMonthState] = useState(defaultMonth ?? monthOf(today))
  const month = monthProp ?? monthState
  const [page, setPage] = useState<Page>('week')
  const [selected, setSelected] = useState(today)
  const [panel, setPanel] = useState<Panel>({ mode: 'day' })
  const [hidden, setHidden] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [team, setTeam] = useState<string | null>(null)
  const [refineOpen, setRefineOpen] = useState(false)
  const [teamOpen, setTeamOpen] = useState(false)
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropDay, setDropDay] = useState<string | null>(null)
  const [focusTick, setFocusTick] = useState(0)
  const [announce, setAnnounce] = useState('')
  const [form, setForm] = useState({ title: '', time: '', calendarId: calendars[0]?.id ?? '', error: '' })

  useEffect(() => {
    if (focusTick) document.querySelector<HTMLElement>(`[data-day="${selected}"]`)?.focus()
  }, [focusTick, selected])

  const personOf = (id: string) => people.find((p) => p.id === id)
  const calOf = (id: string) => calendars.find((c) => c.id === id) ?? calendars[0]
  const setMonth = (next: string) => { if (next === month) return; if (monthProp === undefined) setMonthState(next); onMonthChange?.(next) }
  const goDay = (iso: string, focus = false) => { setSelected(iso); setMonth(monthOf(iso)); if (focus) setFocusTick((n) => n + 1) }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return events.filter((e) => !hidden.includes(e.calendarId) && (!q || e.title.toLowerCase().includes(q) || (e.location ?? '').toLowerCase().includes(q)) && (!team || e.organizer === team || e.attendees?.some((a) => a.id === team)))
  }, [events, hidden, query, team])
  const monthCount = events.filter((e) => monthOf(e.start) === month).length
  const pendingList = events.filter((e) => e.rsvp === 'pending')
  const anchor = monthOf(selected) === month ? selected : `${month}-01`
  const weekDays = useMemo(() => weekOf(anchor, weekStartsOn).filter((d) => showWeekends || (weekdayIndex(d) !== 0 && weekdayIndex(d) !== 6)), [anchor, weekStartsOn, showWeekends])
  const monthChoices = useMemo(() => Array.from({ length: 13 }, (_, i) => addMonths(month, i - 4)), [month])

  /* Span bars for the week strip: lanes keep overlapping spans on separate rows. */
  const spans = useMemo(() => {
    const bars: Bar[] = []
    const lanes: number[][] = []
    for (const e of [...visible].filter(isBar).sort((a, b) => a.start.localeCompare(b.start) || diffDays(endOf(b), b.start) - diffDays(endOf(a), a.start))) {
      const idx = weekDays.map((d, i) => (d >= e.start && d <= endOf(e) ? i : -1)).filter((i) => i >= 0)
      if (!idx.length) continue
      const from = idx[0]
      const to = idx[idx.length - 1]
      let lane = lanes.findIndex((l) => l.every((x, i) => (i < from || i > to ? true : x === 0)))
      if (lane < 0) { lanes.push(Array(weekDays.length).fill(0)); lane = lanes.length - 1 }
      for (let i = from; i <= to; i++) lanes[lane][i] = 1
      bars.push({ e, from, to, lane })
    }
    return { bars, lanes: lanes.length }
  }, [visible, weekDays])

  const commit = (next: CalendarEvent[]) => setEvents(next)
  const showUndo = (text: string, restore: () => void) => { setUndo({ text, restore }); setAnnounce(text); later(() => setUndo(null), 6000) }
  const patch = (e: CalendarEvent, change: Partial<CalendarEvent>, text?: string) => {
    const updated = { ...e, ...change }
    const prev = events
    commit(events.map((x) => (x.id === e.id ? updated : x)))
    onEventChange?.(updated)
    if (text) showUndo(text, () => { commit(prev); onEventChange?.(e) })
  }
  const move = (e: CalendarEvent, start: string) => {
    if (start === e.start) return
    const delta = diffDays(start, e.start)
    patch(e, { start, end: e.end ? addDays(e.end, delta) : undefined }, `${e.title} moved to ${dayLabel(start, locale)}.`)
  }
  const remove = async (e: CalendarEvent) => {
    commit(events.filter((x) => x.id !== e.id))
    setPanel({ mode: 'day' })
    await onEventDelete?.(e)
    showUndo(`${e.title} removed.`, () => { commit([...events]); void onEventCreate?.(e) })
  }
  const create = async (e: CalendarEvent) => {
    try { await onEventCreate?.(e) } catch (err) { setForm((f) => ({ ...f, error: err instanceof Error ? err.message : 'Could not save the session.' })); return false }
    commit([...events, e]); setAnnounce(`${e.title} added.`); return true
  }
  const submitNew = async () => {
    if (!form.title.trim()) { setForm({ ...form, error: 'Give the session a title.' }); return }
    const e: CalendarEvent = { id: `${uid}-n${events.length}`, title: form.title.trim(), calendarId: form.calendarId, start: selected, ...(form.time ? { time: form.time, endTime: fromMinutes(Math.min(1439, toMinutes(form.time) + 60)) } : {}) }
    if (await create(e)) { setForm({ ...form, title: '', time: '', error: '' }); setPanel({ mode: 'day' }) }
  }
  const openNew = () => { setForm((f) => ({ ...f, error: '' })); setPage('week'); setPanel({ mode: 'new' }) }
  const focusFilter = () => { setRefineOpen(true); later(() => document.getElementById(`${uid}-q`)?.focus(), 0) }

  const onGridKey = (ev: KeyboardEvent<HTMLElement>) => {
    const t = ev.target as HTMLElement
    const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'
    if (ev.key === '/' && !typing) { ev.preventDefault(); focusFilter(); return }
    if (typing) return
    const k = ev.key
    const chipId = t.dataset.event
    if (chipId) {
      const e = events.find((x) => x.id === chipId)
      if (!e) return
      if (ev.altKey && k.startsWith('Arrow')) { ev.preventDefault(); move(e, addDays(e.start, k === 'ArrowLeft' ? -1 : k === 'ArrowRight' ? 1 : k === 'ArrowUp' ? -7 : 7)); return }
      if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); void remove(e); return }
      return
    }
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
    if (k in map && t.dataset.day) { ev.preventDefault(); goDay(addDays(selected, map[k]), true) }
    else if (k === 'PageDown') { ev.preventDefault(); goDay(`${addMonths(month, 1)}-01`) }
    else if (k === 'PageUp') { ev.preventDefault(); goDay(`${addMonths(month, -1)}-01`) }
    else if (k.toLowerCase() === 't') { goDay(today, true) }
    else if (k.toLowerCase() === 'n') { ev.preventDefault(); openNew() }
    else if ((k === 'Enter' || k === ' ') && t.dataset.day) { ev.preventDefault(); setSelected(t.dataset.day); setPanel({ mode: 'day' }) }
    else if (k === 'Escape') setPanel((p) => (p.mode === 'event' || p.mode === 'new' ? { mode: 'day' } : { mode: 'closed' }))
  }
  const onDrop = (e: DragEvent, iso: string) => {
    e.preventDefault()
    const ev = events.find((x) => x.id === dragId)
    setDragId(null); setDropDay(null)
    if (ev) move(ev, iso)
  }

  const timeRange = (e: CalendarEvent) => (e.time ? `${shortTime(e.time)}${e.endTime ? ` to ${shortTime(e.endTime)}` : ''}` : 'All day')
  const eventLabel = (e: CalendarEvent) => `${e.time && !isBar(e) ? `${shortTime(e.time)} ` : ''}${e.title}, ${e.start === endOf(e) ? dayLabel(e.start, locale) : `${dayLabel(e.start, locale)} to ${dayLabel(endOf(e), locale)}`}, ${timeRange(e)}${e.location ? `, ${e.location}` : ''}${e.rsvp === 'pending' ? ', reply due' : ''}`
  const calStyle = (id: string) => ({ '--cal': calOf(id)?.color }) as CSSProperties
  const fade = reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }
  const slide = reduced ? transitions.instant : transitions.collapse
  const openEvent = (id: string) => { setSelected(events.find((e) => e.id === id)?.start ?? selected); setPage('week'); setPanel({ mode: 'event', id }) }
  const countOn = (d: string) => visible.filter((e) => d >= e.start && d <= endOf(e)).length

  const eventButton = (e: CalendarEvent, cls: string, children: ReactNode) => (
    <button type="button" data-event={e.id} className={cx(cls, e.rsvp === 'pending' && styles.chipPending, e.rsvp === 'no' && styles.chipDeclined)} style={calStyle(e.calendarId)} aria-label={eventLabel(e)} draggable onDragStart={(ev) => { setDragId(e.id); ev.dataTransfer.setData('text/plain', e.id); ev.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { setDragId(null); setDropDay(null) }} onClick={() => openEvent(e.id)}>{children}</button>
  )

  const stepWeek = (n: -1 | 1) => goDay(addDays(anchor, 7 * n))
  const weekTitle = `${dayLabel(weekDays[0] ?? anchor, locale)} to ${dayLabel(weekDays[weekDays.length - 1] ?? anchor, locale)}`

  const weekView = (
    <div className={styles.wrap} onKeyDown={onGridKey}>
      <div className={styles.weekHead}>
        <button type="button" className={styles.iconBtn} aria-label="Earlier week" onClick={() => stepWeek(-1)}><ChevronLeft size={16} aria-hidden /></button>
        <h2 className={styles.weekTitle}>
          <AnimatePresence mode="popLayout" initial={false}><motion.span key={weekTitle} style={{ display: 'inline-block' }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>{weekTitle}</motion.span></AnimatePresence>
        </h2>
        <button type="button" className={styles.iconBtn} aria-label="Later week" onClick={() => stepWeek(1)}><ChevronRight size={16} aria-hidden /></button>
        <button type="button" className={styles.textBtn} onClick={() => goDay(today, true)}>Back to today</button>
      </div>
      <div className={styles.strip} role="group" aria-label="Days of the week" style={{ ['--n' as string]: weekDays.length, ['--lanes' as string]: spans.lanes }}>
        {weekDays.map((d, i) => {
          const n = countOn(d)
          return (
            <button key={d} type="button" data-day={d} tabIndex={d === anchor ? 0 : -1} aria-label={`${dayLabel(d, locale, true)}${d === today ? ', today' : ''}, ${plural(n, 'session', 'sessions')}`} aria-pressed={d === selected}
              className={cx(styles.dayBtn, d === today && styles.dayToday, dropDay === d && styles.dayDrop)} style={{ gridColumn: i + 1 }}
              onClick={() => { setSelected(d); setPanel({ mode: 'day' }) }} onDragOver={(e) => { if (dragId) { e.preventDefault(); setDropDay(d) } }} onDragLeave={() => setDropDay((x) => (x === d ? null : x))} onDrop={(e) => onDrop(e, d)}>
              <span className={styles.dayName} aria-hidden>{weekdayName(weekdayIndex(d), locale)}</span>
              <span className={styles.dayNum} aria-hidden>{dayNumber(d)}</span>
              <span className={styles.dayCount} aria-hidden>{n ? n : ''}</span>
            </button>
          )
        })}
        {spans.bars.map((b) => <div key={`${b.e.id}-${b.lane}`} className={styles.barSlot} style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.lane + 2 }}>{eventButton(b.e, styles.bar, b.e.title)}</div>)}
      </div>
      <div className={styles.agenda} role="region" aria-label="Agenda for the week">
        {weekDays.map((d) => {
          const day = visible.filter((e) => d >= e.start && d <= endOf(e))
          const all = day.filter(isBar)
          const timed = day.filter((e) => !isBar(e)).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
          return (
            <section key={d} className={cx(styles.agendaDay, d === selected && styles.agendaOn)}>
              <h3 className={styles.agendaHead}><button type="button" className={styles.agendaBtn} onClick={() => { setSelected(d); setPanel({ mode: 'day' }) }}>{d === today ? 'Today' : dayLabel(d, locale)}</button></h3>
              <ul className={styles.agendaList}>
                {all.map((e) => <li key={e.id}>{eventButton(e, styles.agendaItem, <><span className={styles.agendaTime}>All day</span><span className={styles.agendaTitle}>{e.title}</span></>)}</li>)}
                {timed.map((e) => <li key={e.id}>{eventButton(e, styles.agendaItem, <><span className={styles.agendaTime}>{shortTime(e.time ?? '')}</span><span className={styles.agendaTitle}>{e.title}</span>{e.rsvp === 'pending' && <span className={styles.agendaFlag}>Reply due</span>}</>)}</li>)}
                {!day.length && <li className={styles.agendaEmpty}>Nothing booked</li>}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )

  const upcoming = events.filter((e) => endOf(e) >= today).sort((a, b) => a.start.localeCompare(b.start) || (a.time ?? '').localeCompare(b.time ?? '')).slice(0, 14)
  const upcomingDays = Array.from(new Set(upcoming.map((e) => e.start)))
  const listPage = (
    <div className={styles.page}>
      {page === 'upcoming' ? upcomingDays.map((d) => (
        <section key={d} className={styles.dayRow}>
          <h2 className={styles.dayHead}>{d === today ? 'Today' : dayLabel(d, locale, true)}</h2>
          <ul className={styles.list}>{upcoming.filter((e) => e.start === d).map((e) => <li key={e.id}><button type="button" className={styles.item} style={calStyle(e.calendarId)} onClick={() => { goDay(e.start); openEvent(e.id) }}>{e.title}<span className={styles.itemMeta}>{timeRange(e)}{e.location ? `, ${e.location}` : ''}</span></button></li>)}</ul>
        </section>
      )) : (
        <ul className={styles.list} aria-label="Replies due">
          <AnimatePresence initial={false}>
            {pendingList.map((e) => (
              <motion.li key={e.id} style={{ overflow: 'hidden' }} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                <div className={cx(styles.item, styles.invite)} style={calStyle(e.calendarId)}>
                  <span className={styles.inviteText}><span>{e.title}</span><span className={styles.itemMeta}>{dayLabel(e.start, locale)}, {timeRange(e)}, asked by {personOf(e.organizer ?? '')?.name ?? 'a colleague'}</span></span>
                  <div className={styles.rsvpRow}>{rsvpLabels.map((r) => <button key={r.id} type="button" className={styles.mini2} onClick={() => { patch(e, { rsvp: r.id }); setAnnounce(`Replied ${r.label} to ${e.title}.`) }}>{r.label}</button>)}</div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {((page === 'upcoming' && !upcoming.length) || (page === 'invites' && !pendingList.length)) && <p className={styles.empty}>{page === 'invites' ? 'No sessions are waiting for your reply.' : 'The bench is clear from today.'}</p>}
    </div>
  )

  /* Day ledger: booked strip, all day sessions, schedule and open slots. */
  const dayEvents = events.filter((e) => selected >= e.start && selected <= endOf(e) && !hidden.includes(e.calendarId))
  const timed = dayEvents.filter((e) => e.time && !isBar(e)).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  const DAY_START = 8 * 60
  const DAY_END = 19 * 60
  const busy = timed.map((e) => ({ s: Math.max(DAY_START, toMinutes(e.time ?? '08:00')), e: Math.min(DAY_END, toMinutes(e.endTime ?? fromMinutes(toMinutes(e.time ?? '08:00') + 60))) })).filter((b) => b.e > b.s)
  const gaps: { s: number; e: number }[] = []
  let cursor = 9 * 60
  for (const b of [...busy].sort((x, y) => x.s - y.s)) { if (b.s - cursor >= 60) gaps.push({ s: cursor, e: b.s }); cursor = Math.max(cursor, b.e) }
  if (18 * 60 - cursor >= 60) gaps.push({ s: cursor, e: 18 * 60 })
  const holdSlot = (g: { s: number; e: number }) => {
    const e: CalendarEvent = { id: `${uid}-f${events.length}`, title: 'Held bench time', calendarId: calendars[0]?.id ?? '', start: selected, time: fromMinutes(g.s), endTime: fromMinutes(Math.min(g.e, g.s + 120)) }
    void create(e)
  }
  const current = panel.mode === 'event' ? events.find((e) => e.id === panel.id) : undefined
  const myStatus = (e: CalendarEvent): Rsvp => e.rsvp ?? 'yes'
  const closeBtn = (to: Panel) => <button type="button" className={styles.iconBtn} aria-label="Close details" onClick={() => setPanel(to)}><X size={16} aria-hidden /></button>

  const panelNode: ReactNode = panel.mode === 'closed' ? (
    <div className={styles.panelBody}>
      <p className={styles.itemMeta}>Choose a day or a session to see its details here.</p>
      <div><Button size="sm" variant="secondary" onClick={() => setPanel({ mode: 'day' })}>Show {dayLabel(selected, locale)}</Button></div>
    </div>
  ) : panel.mode === 'new' ? (
    <form className={styles.panelBody} noValidate onSubmit={(e) => { e.preventDefault(); void submitNew() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setPanel({ mode: 'day' }) } }}>
      <div className={styles.panelHead}><h2 className={styles.panelTitle}>New session</h2>{closeBtn({ mode: 'day' })}</div>
      <p className={styles.itemMeta}>{dayLabel(selected, locale, true)}</p>
      <div className={styles.formGrid}>
        <label className={styles.field}>Session title<input className={styles.input} value={form.title} aria-invalid={!!form.error} autoFocus onChange={(e) => setForm({ ...form, title: e.target.value, error: '' })} /></label>
        <label className={styles.field}>Start time, blank for all day<input className={styles.input} type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label>
        <label className={styles.field}>Calendar<select className={styles.input} value={form.calendarId} onChange={(e) => setForm({ ...form, calendarId: e.target.value })}>{calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      </div>
      {form.error && <p role="alert" className={styles.error}>{form.error}</p>}
      <div><Button type="submit">Add session</Button></div>
    </form>
  ) : current ? (
    <div className={styles.panelBody}>
      <div className={styles.panelHead}><h2 className={styles.panelTitle}>{current.title}</h2>{closeBtn({ mode: 'day' })}</div>
      <p className={styles.itemMeta}>{dayLabel(current.start, locale, true)}{endOf(current) !== current.start ? ` to ${dayLabel(endOf(current), locale)}` : ''}<br />{timeRange(current)}{current.location ? `, ${current.location}` : ''}</p>
      {current.attendees && current.rsvp !== undefined && (
        <LayoutGroup id={`${uid}-rsvp`}>
          <div className={styles.seg} role="radiogroup" aria-label="Your reply">
            {rsvpLabels.map((r) => <button key={r.id} type="button" role="radio" aria-checked={myStatus(current) === r.id} className={cx(styles.segBtn, myStatus(current) === r.id && styles.segOn)} onClick={() => { patch(current, { rsvp: r.id }); setAnnounce(`Replied ${r.label}.`) }}>{myStatus(current) === r.id && <motion.span layoutId="rsvp" className={styles.segThumb} transition={reduced ? transitions.instant : transitions.morph} />}<span className={styles.segLabel}>{r.label}</span></button>)}
          </div>
        </LayoutGroup>
      )}
      {current.video && <div><Button variant="secondary" size="sm" onClick={async () => { try { await navigator.clipboard.writeText(current.video?.url ?? ''); setAnnounce('Viewing link copied.') } catch { setAnnounce('Could not copy the link.') } }}><Video size={14} aria-hidden />Copy viewing link</Button></div>}
      {current.attendees && (
        <div><p className={styles.sectionTitle}>Crew</p>
          <ul className={styles.guests}>{current.attendees.map((a) => { const p = personOf(a.id); return <li key={a.id} className={styles.guest}><img src={p?.avatar ?? v2Avatar(p?.name ?? a.id)} alt="" />{p?.name ?? a.id}, {a.status}</li> })}</ul>
        </div>
      )}
      {current.notes && <div><p className={styles.sectionTitle}>Notes</p><p className={styles.itemMeta}>{current.notes}</p></div>}
      <label className={styles.field}>Calendar<select className={styles.input} value={current.calendarId} onChange={(e) => patch(current, { calendarId: e.target.value })}>{calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <div><Button variant="danger" size="sm" onClick={() => void remove(current)}>Delete session</Button></div>
    </div>
  ) : (
    <div className={styles.panelBody}>
      <div className={styles.panelHead}><h2 className={styles.panelTitle}>{dayLabel(selected, locale, true)}</h2><Button size="sm" onClick={openNew}><Plus size={14} aria-hidden />Add session</Button>{closeBtn({ mode: 'closed' })}</div>
      <div role="img" aria-label={`Booked bench time, ${plural(busy.length, 'block', 'blocks')} between 8 am and 7 pm`}>
        <div className={styles.hours}>{busy.map((b, i) => <span key={i} className={styles.hoursBusy} style={{ left: `${((b.s - DAY_START) / (DAY_END - DAY_START)) * 100}%`, width: `${((b.e - b.s) / (DAY_END - DAY_START)) * 100}%` }} />)}</div>
        <div className={styles.hoursLabels}><span>8a</span><span>12p</span><span>7p</span></div>
      </div>
      {dayEvents.filter(isBar).length > 0 && <div><p className={styles.sectionTitle}>All day</p><ul className={styles.list}>{dayEvents.filter(isBar).map((e) => <li key={e.id}><button type="button" className={styles.item} style={calStyle(e.calendarId)} onClick={() => openEvent(e.id)}>{e.title}</button></li>)}</ul></div>}
      <div><p className={styles.sectionTitle}>Schedule</p>
        <ul className={styles.list}>{timed.map((e) => <li key={e.id}><button type="button" className={styles.item} style={calStyle(e.calendarId)} onClick={() => openEvent(e.id)}>{e.title}<span className={styles.itemMeta}>{timeRange(e)}{e.attendees ? `, ${plural(e.attendees.length, 'person', 'people')}` : ''}{e.video ? ', remote viewing' : ''}</span></button></li>)}</ul>
        {!timed.length && <p className={styles.itemMeta}>Nothing booked.</p>}
      </div>
      {gaps.length > 0 && <div><p className={styles.sectionTitle}>Open bench time</p><div className={styles.list}>{gaps.map((g) => <div key={g.s} className={styles.gap}><span>{shortTime(fromMinutes(g.s))} to {shortTime(fromMinutes(g.e))}</span><button type="button" className={styles.mini2} onClick={() => holdSlot(g)}>Hold this slot</button></div>)}</div></div>}
    </div>
  )
  const panelKey = panel.mode === 'event' ? `e-${panel.id}` : panel.mode

  const heading = page === 'week' ? monthLabel(month, locale) : page === 'upcoming' ? 'Coming up' : 'Replies due'
  const views: { id: Page; label: string; count?: number }[] = [{ id: 'week', label: 'Week' }, { id: 'upcoming', label: 'Coming up' }, { id: 'invites', label: 'Replies due', count: pendingList.length }]

  return (
    <div className={cx(styles.root, className)} data-house="" role="region" aria-label={`${workspace} schedule`}>
      <header className={styles.head}>
        <h1 className={styles.title}>
          <AnimatePresence mode="popLayout" initial={false}><motion.span key={page === 'week' ? month : page} style={{ display: 'inline-block' }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>{heading}</motion.span></AnimatePresence>
        </h1>
        {page === 'week' && <span className={styles.meta}>{plural(monthCount, 'session', 'sessions')} this month</span>}
        <nav className={styles.views} aria-label="Views">
          {views.map((v) => (
            <button key={v.id} type="button" className={cx(styles.view, page === v.id && styles.viewOn)} aria-current={page === v.id ? 'page' : undefined} onClick={() => setPage(v.id)}>
              {v.label}{v.count ? <span className={styles.viewCount}>{v.count}</span> : null}
            </button>
          ))}
        </nav>
      </header>

      {page === 'week' && (
        <div className={styles.band}>
          <label className={styles.monthPick}>Month
            <select className={styles.monthSel} value={month} onChange={(e) => { const v = e.target.value; goDay(v === monthOf(today) ? today : `${v}-01`) }}>
              {monthChoices.map((m) => <option key={m} value={m}>{monthLabel(m, locale)}</option>)}
            </select>
          </label>
          <Button size="sm" variant="ghost" aria-expanded={refineOpen} aria-controls={`${uid}-refine`} onClick={() => setRefineOpen((v) => !v)}><SlidersHorizontal size={14} aria-hidden />Refine<motion.span style={{ display: 'inline-flex' }} animate={{ rotate: refineOpen ? 180 : 0 }} transition={fade}><ChevronDown size={12} aria-hidden /></motion.span></Button>
          <Button size="sm" className={styles.addBtn} onClick={openNew}><Plus size={14} aria-hidden />Add session</Button>
        </div>
      )}
      {page === 'week' && (
        <AnimatePresence initial={false}>
          {refineOpen && (
            <motion.div key="refine" id={`${uid}-refine`} className={styles.refine} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
              <div className={styles.refineBody}>
                <label className={styles.search}><Search size={14} aria-hidden /><input id={`${uid}-q`} type="search" aria-label="Filter sessions" placeholder="Filter sessions" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} /></label>
                <label className={styles.jump}>Jump to date<input className={styles.dateInput} type="date" value={selected} onChange={(e) => { const v = e.target.value; if (v) { setPage('week'); goDay(v); setPanel({ mode: 'day' }) } }} /></label>
                <div className={styles.legend} role="group" aria-label="Calendars">
                  {calendars.map((c) => {
                    const Icon: LucideIcon = c.icon ?? CalendarDays
                    const off = hidden.includes(c.id)
                    return (
                      <button key={c.id} type="button" className={cx(styles.calRow, off && styles.calOff)} aria-pressed={!off} onClick={() => setHidden(off ? hidden.filter((x) => x !== c.id) : [...hidden, c.id])}>
                        <Icon className={styles.calIcon} size={14} style={{ color: c.color }} aria-hidden />
                        <span>{c.name}</span>
                        <span className={styles.calCount}>{events.filter((e) => e.calendarId === c.id && monthOf(e.start) === month).length}<span className={styles.srOnly}> sessions this month</span></span>
                      </button>
                    )
                  })}
                  <button type="button" className={styles.calRow} aria-expanded={teamOpen} onClick={() => setTeamOpen((v) => !v)}>
                    <Users className={styles.calIcon} size={14} aria-hidden /><span>Crew schedules</span>
                    <motion.span style={{ display: 'inline-flex' }} animate={{ rotate: teamOpen ? 180 : 0 }} transition={fade}><ChevronDown size={12} aria-hidden /></motion.span>
                  </button>
                </div>
                <AnimatePresence initial={false}>
                  {teamOpen && (
                    <motion.div className={styles.crew} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                      <div className={styles.crewRow} role="group" aria-label="Crew schedules">
                        {people.filter((p) => p.id !== userId).slice(0, 4).map((p) => (
                          <button key={p.id} type="button" className={cx(styles.calRow, team && team !== p.id && styles.calOff)} aria-pressed={team === p.id} onClick={() => setTeam(team === p.id ? null : p.id)}>
                            <img className={styles.crewAvatar} src={p.avatar ?? v2Avatar(p.name)} alt="" width={16} height={16} /><span>{p.name}</span>
                          </button>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      <div className={cx(styles.body, page === 'week' && styles.bodyWeek)}>
        <div className={styles.stage}>{page === 'week' ? weekView : listPage}</div>
        {page === 'week' && (
          <aside className={styles.side} aria-label="Day details" onKeyDown={(e) => { if (e.key === 'Escape') setPanel((p) => (p.mode === 'event' || p.mode === 'new' ? { mode: 'day' } : { mode: 'closed' })) }}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={panelKey} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>{panelNode}</motion.div>
            </AnimatePresence>
          </aside>
        )}
      </div>
      <AnimatePresence>
        {undo && (
          <motion.div key="undo" role="status" className={styles.notice} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
            {undo.text}<Button size="sm" variant="secondary" onClick={() => { undo.restore(); setUndo(null) }}>Undo</Button>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}
