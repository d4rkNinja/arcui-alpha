'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { CalendarDays, CalendarRange, ChevronDown, ChevronLeft, ChevronRight, Inbox, Plus, Search, Users, Video, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type DragEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../components/actions/button/button'
import { transitions } from '../design-system/motion/presets'
import { duration, easing } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { cx } from '../utilities/cx'
import { addDays, addMonths, dayLabel, dayNumber, diffDays, endOf, fromMinutes, monthGrid, monthLabel, monthOf, sampleCalendars, sampleEvents, samplePeople, shortTime, toMinutes, weekdayIndex, weekdayName, type CalendarEvent, type CalendarPerson, type CalendarSource, type Rsvp } from './month-calendar-data'
import { PanelClose, SideAccount, SideBrand, SideItem, SideLabel, WorkspaceShell } from './crm-workspace-shell'
import styles from './month-calendar.module.css'

export type { CalendarEvent, CalendarPerson, CalendarSource, Rsvp } from './month-calendar-data'

export interface MonthCalendarProps {
  /** Events with id, title, calendarId, start and an optional inclusive end day. Timed events carry time and endTime. */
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
  /** Workspace name in the sidebar. */
  workspace?: string
  /** Persists a new event. Throw an Error to keep the form open and show its message. */
  onEventCreate?: (event: CalendarEvent) => void | Promise<void>
  /** Deletes an event. Undo calls onEventCreate with the same event. */
  onEventDelete?: (event: CalendarEvent) => void | Promise<void>
  /** Called after an event is moved, answered or put on another calendar. */
  onEventChange?: (event: CalendarEvent) => void
  /** Extra class on the root. */
  className?: string
}

type Page = 'month' | 'upcoming' | 'invites'
type Panel = { mode: 'closed' } | { mode: 'day' } | { mode: 'event'; id: string } | { mode: 'new' }
type Bar = { e: CalendarEvent; from: number; to: number; lane: number }
const rsvpLabels: { id: Rsvp; label: string }[] = [{ id: 'yes', label: 'Yes' }, { id: 'maybe', label: 'Maybe' }, { id: 'no', label: 'No' }]
const isBar = (e: CalendarEvent) => !e.time || endOf(e) > e.start

/** A month calendar app: a month grid with event chips and N more, a day panel with busy time and free gaps, filters, drag to reschedule, invitations and an upcoming list. */
export function MonthCalendar({
  events: eventsProp = sampleEvents,
  calendars = sampleCalendars,
  people = samplePeople,
  userId = 'emma-collins',
  today = '2026-11-12',
  month: monthProp,
  defaultMonth,
  onMonthChange,
  weekStartsOn = 1,
  showWeekends = true,
  locale = 'en-US',
  workspace = 'Copperline',
  onEventCreate,
  onEventDelete,
  onEventChange,
  className,
}: MonthCalendarProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const viewRef = useRef<HTMLDivElement>(null)
  const [events, setEvents] = useState(eventsProp)
  const [synced, setSynced] = useState(eventsProp)
  if (synced !== eventsProp) { setSynced(eventsProp); setEvents(eventsProp) }
  const [monthState, setMonthState] = useState(defaultMonth ?? monthOf(today))
  const month = monthProp ?? monthState
  const [dir, setDir] = useState<1 | -1>(1)
  const [page, setPage] = useState<Page>('month')
  const [selected, setSelected] = useState(today)
  const [panel, setPanel] = useState<Panel>({ mode: 'closed' })
  const [hidden, setHidden] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [team, setTeam] = useState<string | null>(null)
  const [teamOpen, setTeamOpen] = useState(false)
  const [undo, setUndo] = useState<{ text: string; restore: () => void } | null>(null)
  const [dragId, setDragId] = useState<string | null>(null)
  const [dropDay, setDropDay] = useState<string | null>(null)
  const [rowH, setRowH] = useState(0)
  const [focusTick, setFocusTick] = useState(0)
  const [announce, setAnnounce] = useState('')
  const [form, setForm] = useState({ title: '', time: '', calendarId: calendars[0]?.id ?? '', error: '' })

  useEffect(() => {
    const el = viewRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setRowH(el.clientHeight / 6))
    ro.observe(el)
    return () => ro.disconnect()
  }, [page])
  useEffect(() => {
    if (focusTick) document.querySelector<HTMLElement>(`[data-day="${selected}"]`)?.focus()
  }, [focusTick, selected])

  const personOf = (id: string) => people.find((p) => p.id === id)
  const calOf = (id: string) => calendars.find((c) => c.id === id) ?? calendars[0]
  const me = personOf(userId)
  const setMonth = (next: string) => { if (next === month) return; setDir(next > month ? 1 : -1); if (monthProp === undefined) setMonthState(next); onMonthChange?.(next) }
  const goDay = (iso: string, focus = false) => { setSelected(iso); setMonth(monthOf(iso)); if (focus) setFocusTick((n) => n + 1) }

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return events.filter((e) => !hidden.includes(e.calendarId) && (!q || e.title.toLowerCase().includes(q) || (e.location ?? '').toLowerCase().includes(q)) && (!team || e.organizer === team || e.attendees?.some((a) => a.id === team)))
  }, [events, hidden, query, team])
  const monthCount = events.filter((e) => monthOf(e.start) === month).length
  const pendingList = events.filter((e) => e.rsvp === 'pending')
  const grid = useMemo(() => monthGrid(month, weekStartsOn), [month, weekStartsOn])
  const cols = showWeekends ? 7 : 5
  const focusable = grid.flat().includes(selected) ? selected : `${month}-01`

  const layout = (week: string[]) => {
    const days = showWeekends ? week : week.filter((d) => weekdayIndex(d) !== 0 && weekdayIndex(d) !== 6)
    const bars: Bar[] = []
    const ends: number[][] = []
    const chips: Record<string, CalendarEvent[]> = {}
    for (const e of [...visible].sort((a, b) => a.start.localeCompare(b.start) || diffDays(endOf(b), b.start) - diffDays(endOf(a), a.start))) {
      if (isBar(e)) {
        const idx = days.map((d, i) => (d >= e.start && d <= endOf(e) ? i : -1)).filter((i) => i >= 0)
        if (!idx.length) continue
        const from = idx[0]
        const to = idx[idx.length - 1]
        let lane = ends.findIndex((l) => l.every((x, i) => i < from || i > to ? true : x === 0))
        if (lane < 0) { ends.push(Array(days.length).fill(0)); lane = ends.length - 1 }
        for (let i = from; i <= to; i++) ends[lane][i] = 1
        bars.push({ e, from, to, lane })
      } else if (days.includes(e.start)) (chips[e.start] ??= []).push(e)
    }
    for (const k of Object.keys(chips)) chips[k].sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
    return { days, bars, lanes: ends.length, chips }
  }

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
    showUndo(`${e.title} deleted.`, () => { commit([...events]); void onEventCreate?.(e) })
  }
  const create = async (e: CalendarEvent) => {
    try { await onEventCreate?.(e) } catch (err) { setForm((f) => ({ ...f, error: err instanceof Error ? err.message : 'Could not save the event.' })); return false }
    commit([...events, e]); setAnnounce(`${e.title} added.`); return true
  }
  const submitNew = async () => {
    if (!form.title.trim()) { setForm({ ...form, error: 'Enter a title.' }); return }
    const e: CalendarEvent = { id: `${uid}-n${events.length}`, title: form.title.trim(), calendarId: form.calendarId, start: selected, ...(form.time ? { time: form.time, endTime: fromMinutes(Math.min(1439, toMinutes(form.time) + 60)) } : {}) }
    if (await create(e)) { setForm({ ...form, title: '', time: '', error: '' }); setPanel({ mode: 'day' }) }
  }
  const openNew = () => { setForm((f) => ({ ...f, error: '' })); setPanel({ mode: 'new' }) }

  const onGridKey = (ev: KeyboardEvent<HTMLElement>) => {
    const t = ev.target as HTMLElement
    const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'
    if (ev.key === '/' && !typing) { ev.preventDefault(); document.getElementById(`${uid}-q`)?.focus(); return }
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
    else if (k === 'PageDown') { ev.preventDefault(); setMonth(addMonths(month, 1)) }
    else if (k === 'PageUp') { ev.preventDefault(); setMonth(addMonths(month, -1)) }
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
  const eventLabel = (e: CalendarEvent) => `${e.time && !isBar(e) ? `${shortTime(e.time)} ` : ''}${e.title}, ${e.start === endOf(e) ? dayLabel(e.start, locale) : `${dayLabel(e.start, locale)} to ${dayLabel(endOf(e), locale)}`}, ${timeRange(e)}${e.rsvp === 'pending' ? ', awaiting your reply' : ''}`
  const calStyle = (id: string) => ({ '--cal': calOf(id)?.color }) as CSSProperties
  const fade = reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }
  const slide = reduced ? transitions.instant : transitions.collapse
  const openEvent = (id: string) => { setSelected(events.find((e) => e.id === id)?.start ?? selected); setPanel({ mode: 'event', id }) }

  const miniWeeks = monthGrid(month, weekStartsOn)
  const sidebar = (collapse: ReactNode) => (
    <>
      <SideBrand name={workspace} mark={<CalendarDays size={14} />} collapse={collapse} />
      <SideItem icon={CalendarDays} label="Calendar" active={page === 'month'} onClick={() => setPage('month')} />
      <SideItem icon={CalendarRange} label="Upcoming" active={page === 'upcoming'} onClick={() => setPage('upcoming')} />
      <SideItem icon={Inbox} label="Invitations" count={pendingList.length} active={page === 'invites'} onClick={() => setPage('invites')} />
      <SideLabel chevron={false}>Jump to date</SideLabel>
      <div className={styles.mini} role="group" aria-label="Jump to date">
        <p className={styles.miniTitle}>{monthLabel(month, locale)}</p>
        <div className={styles.miniGrid}>
          {miniWeeks[0].map((d) => <span key={d} className={styles.miniHead} aria-hidden>{weekdayName(weekdayIndex(d), locale).slice(0, 1)}</span>)}
          {miniWeeks.flat().map((d) => <button key={d} type="button" tabIndex={-1} aria-label={dayLabel(d, locale, true)} className={cx(styles.miniDay, monthOf(d) !== month && styles.miniOut, d === today && styles.miniToday)} onClick={() => { setPage('month'); goDay(d); setPanel({ mode: 'day' }) }}>{dayNumber(d)}</button>)}
        </div>
      </div>
      <SideLabel>My calendars</SideLabel>
      {calendars.map((c) => {
        const Icon: LucideIcon = c.icon ?? CalendarDays
        const off = hidden.includes(c.id)
        return (
          <button key={c.id} type="button" className={cx(styles.calRow, off && styles.calOff)} aria-pressed={!off} onClick={() => setHidden(off ? hidden.filter((x) => x !== c.id) : [...hidden, c.id])}>
            <Icon className={styles.calIcon} size={15} style={{ color: c.color }} aria-hidden />
            <span className={styles.calName}>{c.name}</span>
            <span className={styles.calCount}>{events.filter((e) => e.calendarId === c.id && monthOf(e.start) === month).length}<span className={styles.srOnly}> events this month</span></span>
          </button>
        )
      })}
      <button type="button" className={styles.calRow} aria-expanded={teamOpen} onClick={() => setTeamOpen((v) => !v)}>
        <Users className={styles.calIcon} size={15} aria-hidden /><span className={styles.calName}>Team calendars</span>
        <motion.span style={{ display: 'inline-flex' }} animate={{ rotate: teamOpen ? 180 : 0 }} transition={fade}><ChevronDown size={12} aria-hidden /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {teamOpen && (
          <motion.div style={{ overflow: 'hidden' }} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
            {people.filter((p) => p.id !== userId).slice(0, 4).map((p) => (
              <button key={p.id} type="button" className={cx(styles.calRow, team && team !== p.id && styles.calOff)} aria-pressed={team === p.id} onClick={() => setTeam(team === p.id ? null : p.id)}>
                <img className={styles.calIcon} src={p.avatar ?? v2Avatar(p.name)} alt="" width={16} height={16} style={{ borderRadius: '50%' }} /><span className={styles.calName}>{p.name}</span>
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <SideAccount name={me?.name ?? 'You'} email={me?.email ?? ''} />
    </>
  )

  const weekdayHeads = (grid[0] ?? []).filter((d) => showWeekends || (weekdayIndex(d) !== 0 && weekdayIndex(d) !== 6))

  const eventButton = (e: CalendarEvent, cls: string, children: ReactNode) => (
    <button type="button" data-event={e.id} className={cx(cls, e.rsvp === 'pending' && styles.chipPending, e.rsvp === 'no' && styles.chipDeclined)} style={calStyle(e.calendarId)} aria-label={eventLabel(e)} draggable onDragStart={(ev) => { setDragId(e.id); ev.dataTransfer.setData('text/plain', e.id); ev.dataTransfer.effectAllowed = 'move' }} onDragEnd={() => { setDragId(null); setDropDay(null) }} onClick={() => openEvent(e.id)}>{children}</button>
  )

  const monthView = (
    <div className={styles.wrap} onKeyDown={onGridKey}>
      <div className={styles.weekdays} style={{ ['--n' as string]: cols }} aria-hidden>
        {weekdayHeads.map((d) => <span key={d} className={styles.weekday}>{weekdayName(weekdayIndex(d), locale)}</span>)}
      </div>
      <div className={styles.viewport} ref={viewRef}>
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div key={month} className={styles.weeks} role="group" aria-label={monthLabel(month, locale)} initial={reduced ? false : { opacity: 0, x: 12 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reduced ? 0 : -12 * dir, transition: { duration: reduced ? 0 : duration.exit } }} transition={reduced ? transitions.instant : { duration: duration.standard, ease: easing.enter }}>
            {grid.map((week) => {
              const L = layout(week)
              const cap = rowH ? Math.max(1, Math.floor((rowH - 28 - L.lanes * 20 - 4) / 20)) : 99
              return (
                <div key={week[0]} className={styles.week} style={{ ['--n' as string]: L.days.length, ['--lanes' as string]: L.lanes, gridTemplateRows: `1.75rem ${L.lanes > 0 ? `repeat(${L.lanes}, 1.25rem) ` : ''}minmax(0, 1fr)` }}>
                  {L.days.map((d, i) => {
                    const count = visible.filter((e) => d >= e.start && d <= endOf(e)).length
                    return (
                      <button key={d} type="button" data-day={d} tabIndex={d === focusable ? 0 : -1} aria-label={`${dayLabel(d, locale, true)}${d === today ? ', today' : ''}, ${count} ${count === 1 ? 'event' : 'events'}`} aria-pressed={d === selected}
                        className={cx(styles.cell, monthOf(d) !== month && styles.cellOut, d === today && styles.cellToday, dropDay === d && styles.cellDrop)} style={{ gridColumn: i + 1 }}
                        onClick={() => { setSelected(d); setPanel({ mode: 'day' }) }} onDragOver={(e) => { if (dragId) { e.preventDefault(); setDropDay(d) } }} onDragLeave={() => setDropDay((x) => (x === d ? null : x))} onDrop={(e) => onDrop(e, d)}>
                        <span className={styles.plus} aria-hidden>+</span>
                      </button>
                    )
                  })}
                  {L.days.map((d, i) => <span key={`n${d}`} className={cx(styles.num, monthOf(d) !== month && styles.numOut, d === today && styles.numToday)} style={{ gridColumn: i + 1 }} aria-hidden>{dayNumber(d)}</span>)}
                  {L.bars.map((b) => <div key={`${b.e.id}-${b.lane}`} className={styles.barSlot} style={{ gridColumn: `${b.from + 1} / ${b.to + 2}`, gridRow: b.lane + 2 }}>{eventButton(b.e, styles.bar, b.e.title)}</div>)}
                  {L.days.map((d, i) => {
                    const list = L.chips[d] ?? []
                    const shown = list.length > cap ? list.slice(0, cap - 1) : list
                    const occ = L.bars.reduce((m, b) => (i >= b.from && i <= b.to ? Math.max(m, b.lane + 1) : m), 0)
                    return (
                      <div key={`c${d}`} className={styles.chips} style={{ gridColumn: i + 1, gridRow: '2 / -1', paddingTop: `calc(${occ} * 1.25rem)` }}>
                        {shown.map((e) => <span key={e.id} style={{ display: 'contents' }}>{eventButton(e, styles.chip, <><span className={styles.chipTime}>{shortTime(e.time ?? '')}</span>{' '}<span className={styles.chipTitle}>{e.title}</span></>)}</span>)}
                        {list.length > shown.length && <button type="button" className={styles.more} aria-label={`${list.length - shown.length} more on ${dayLabel(d, locale)}`} onClick={() => { setSelected(d); setPanel({ mode: 'day' }) }}>{list.length - shown.length} more</button>}
                      </div>
                    )
                  })}
                  {L.days.map((d, i) => { const n = visible.filter((e) => d >= e.start && d <= endOf(e)).length; return n ? <span key={`t${d}`} className={styles.ticks} style={{ gridColumn: i + 1 }} aria-hidden>{Array.from({ length: Math.min(4, n) }, (_, k) => <span key={k} className={styles.tick} />)}</span> : null })}
                </div>
              )
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      <ul className={styles.dayList} aria-label={`Events on ${dayLabel(selected, locale)}`}>
        {visible.filter((e) => selected >= e.start && selected <= endOf(e)).map((e) => <li key={e.id}><button type="button" className={styles.item} style={calStyle(e.calendarId)} onClick={() => openEvent(e.id)}>{e.title}<span className={styles.itemMeta}>{timeRange(e)}</span></button></li>)}
      </ul>
    </div>
  )

  const upcoming = events.filter((e) => endOf(e) >= today).sort((a, b) => a.start.localeCompare(b.start) || (a.time ?? '').localeCompare(b.time ?? '')).slice(0, 14)
  const upcomingDays = Array.from(new Set(upcoming.map((e) => e.start)))
  const listPage = (
    <div className={styles.page}>
      {page === 'upcoming' ? upcomingDays.map((d) => (
        <section key={d}>
          <h2 className={styles.dayHead}>{d === today ? 'Today' : dayLabel(d, locale, true)}</h2>
          <ul className={styles.list}>{upcoming.filter((e) => e.start === d).map((e) => <li key={e.id}><button type="button" className={styles.item} style={calStyle(e.calendarId)} onClick={() => { setPage('month'); goDay(e.start); openEvent(e.id) }}>{e.title}<span className={styles.itemMeta}>{timeRange(e)}{e.location ? `, ${e.location}` : ''}</span></button></li>)}</ul>
        </section>
      )) : (
        <ul className={styles.list} aria-label="Invitations">
          <AnimatePresence initial={false}>
            {pendingList.map((e) => (
              <motion.li key={e.id} style={{ overflow: 'hidden' }} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
                <div className={styles.item} style={calStyle(e.calendarId)}>
                  <span>{e.title}</span><span className={styles.itemMeta}>{dayLabel(e.start, locale)}, {timeRange(e)}, from {personOf(e.organizer ?? '')?.name ?? 'a teammate'}</span>
                  <div className={styles.rsvpRow}>{rsvpLabels.map((r) => <button key={r.id} type="button" className={styles.mini2} onClick={() => { patch(e, { rsvp: r.id }); setAnnounce(`Replied ${r.label} to ${e.title}.`) }}>{r.label}</button>)}</div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      {((page === 'upcoming' && !upcoming.length) || (page === 'invites' && !pendingList.length)) && <p className={styles.empty}>{page === 'invites' ? 'No pending invitations.' : 'Nothing coming up.'}</p>}
    </div>
  )

  /* Day panel: busy strip, all day events, schedule and free gaps. */
  const dayEvents = events.filter((e) => selected >= e.start && selected <= endOf(e) && !hidden.includes(e.calendarId))
  const timed = dayEvents.filter((e) => e.time && !isBar(e)).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  const DAY_START = 8 * 60
  const DAY_END = 19 * 60
  const busy = timed.map((e) => ({ s: Math.max(DAY_START, toMinutes(e.time ?? '08:00')), e: Math.min(DAY_END, toMinutes(e.endTime ?? fromMinutes(toMinutes(e.time ?? '08:00') + 60))) })).filter((b) => b.e > b.s)
  const gaps: { s: number; e: number }[] = []
  let cursor = 9 * 60
  for (const b of [...busy].sort((x, y) => x.s - y.s)) { if (b.s - cursor >= 60) gaps.push({ s: cursor, e: b.s }); cursor = Math.max(cursor, b.e) }
  if (18 * 60 - cursor >= 60) gaps.push({ s: cursor, e: 18 * 60 })
  const blockFocus = (g: { s: number; e: number }) => {
    const e: CalendarEvent = { id: `${uid}-f${events.length}`, title: 'Focus time', calendarId: calendars[0]?.id ?? '', start: selected, time: fromMinutes(g.s), endTime: fromMinutes(Math.min(g.e, g.s + 120)) }
    void create(e)
  }
  const current = panel.mode === 'event' ? events.find((e) => e.id === panel.id) : undefined
  const myStatus = (e: CalendarEvent): Rsvp => e.rsvp ?? 'yes'

  const panelNode: ReactNode = panel.mode === 'closed' || page !== 'month' ? null : panel.mode === 'new' ? (
    <form className={styles.panelBody} noValidate onSubmit={(e) => { e.preventDefault(); void submitNew() }} onKeyDown={(e) => { if (e.key === 'Escape') setPanel({ mode: 'day' }) }}>
      <div className={styles.panelHead}><h2 className={styles.panelTitle}>New event</h2><PanelClose onClick={() => setPanel({ mode: 'day' })} /></div>
      <p className={styles.itemMeta}>{dayLabel(selected, locale, true)}</p>
      <label className={styles.field}>Title<input className={styles.input} value={form.title} aria-invalid={!!form.error} autoFocus onChange={(e) => setForm({ ...form, title: e.target.value, error: '' })} /></label>
      {form.error && <p role="alert" className={styles.error}>{form.error}</p>}
      <label className={styles.field}>Start time, blank for all day<input className={styles.input} type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label>
      <label className={styles.field}>Calendar<select className={styles.input} value={form.calendarId} onChange={(e) => setForm({ ...form, calendarId: e.target.value })}>{calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <div><Button type="submit">Add event</Button></div>
    </form>
  ) : current ? (
    <div className={styles.panelBody}>
      <div className={styles.panelHead}><h2 className={styles.panelTitle}>{current.title}</h2><PanelClose onClick={() => setPanel({ mode: 'day' })} /></div>
      <p className={styles.itemMeta}>{dayLabel(current.start, locale, true)}{endOf(current) !== current.start ? ` to ${dayLabel(endOf(current), locale)}` : ''}<br />{timeRange(current)}{current.location ? `, ${current.location}` : ''}</p>
      {current.attendees && current.rsvp !== undefined && (
        <LayoutGroup id={`${uid}-rsvp`}>
          <div className={styles.seg} role="radiogroup" aria-label="Your reply">
            {rsvpLabels.map((r) => <button key={r.id} type="button" role="radio" aria-checked={myStatus(current) === r.id} className={cx(styles.segBtn, myStatus(current) === r.id && styles.segOn)} onClick={() => { patch(current, { rsvp: r.id }); setAnnounce(`Replied ${r.label}.`) }}>{myStatus(current) === r.id && <motion.span layoutId="rsvp" className={styles.segThumb} transition={reduced ? transitions.instant : transitions.morph} />}<span className={styles.segLabel}>{r.label}</span></button>)}
          </div>
        </LayoutGroup>
      )}
      {current.video && <Button variant="secondary" size="sm" onClick={async () => { try { await navigator.clipboard.writeText(current.video?.url ?? '') ; setAnnounce('Call link copied.') } catch { setAnnounce('Could not copy the link.') } }}><Video size={14} aria-hidden />Copy {current.video.provider === 'zoom' ? 'Zoom' : 'Meet'} link</Button>}
      {current.attendees && (
        <div><p className={styles.sectionTitle}>Guests</p>
          <ul className={styles.guests}>{current.attendees.map((a) => { const p = personOf(a.id); return <li key={a.id} className={styles.guest}><img src={p?.avatar ?? v2Avatar(p?.name ?? a.id)} alt="" />{p?.name ?? a.id}, {a.status}</li> })}</ul>
        </div>
      )}
      {current.notes && <div><p className={styles.sectionTitle}>Notes</p><p className={styles.itemMeta}>{current.notes}</p></div>}
      <label className={styles.field}>Calendar<select className={styles.input} value={current.calendarId} onChange={(e) => patch(current, { calendarId: e.target.value })}>{calendars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <div><Button variant="danger" size="sm" onClick={() => void remove(current)}>Delete</Button></div>
    </div>
  ) : (
    <div className={styles.panelBody}>
      <div className={styles.panelHead}><h2 className={styles.panelTitle}>{dayLabel(selected, locale, true)}</h2><PanelClose onClick={() => setPanel({ mode: 'closed' })} /></div>
      <div role="img" aria-label={`Busy time, ${busy.length} blocks between 8 and 7`}>
        <div className={styles.strip}>{busy.map((b, i) => <span key={i} className={styles.stripBusy} style={{ left: `${((b.s - DAY_START) / (DAY_END - DAY_START)) * 100}%`, width: `${((b.e - b.s) / (DAY_END - DAY_START)) * 100}%` }} />)}</div>
        <div className={styles.stripLabels}><span>8a</span><span>12p</span><span>7p</span></div>
      </div>
      {dayEvents.filter(isBar).length > 0 && <div><p className={styles.sectionTitle}>All day</p><ul className={styles.list}>{dayEvents.filter(isBar).map((e) => <li key={e.id}><button type="button" className={styles.item} style={calStyle(e.calendarId)} onClick={() => openEvent(e.id)}>{e.title}</button></li>)}</ul></div>}
      <div><p className={styles.sectionTitle}>Schedule</p>
        <ul className={styles.list}>{timed.map((e) => <li key={e.id}><button type="button" className={styles.item} style={calStyle(e.calendarId)} onClick={() => openEvent(e.id)}>{e.title}<span className={styles.itemMeta}>{timeRange(e)}{e.attendees ? `, ${e.attendees.length} guests` : ''}{e.video ? ', video call' : ''}</span></button></li>)}</ul>
        {!timed.length && <p className={styles.itemMeta}>Nothing scheduled.</p>}
      </div>
      {gaps.length > 0 && <div><p className={styles.sectionTitle}>Free time</p><div className={styles.list}>{gaps.map((g) => <div key={g.s} className={styles.gap}><span>{shortTime(fromMinutes(g.s))} to {shortTime(fromMinutes(g.e))}</span><button type="button" className={styles.mini2} onClick={() => blockFocus(g)}>Block focus time</button></div>)}</div></div>}
      <div><Button size="sm" onClick={openNew}><Plus size={14} aria-hidden />New event</Button></div>
    </div>
  )

  return (
    <WorkspaceShell
      className={className}
      label={`${workspace} calendar`}
      sidebar={sidebar}
      title={<AnimatePresence mode="popLayout" initial={false}><motion.span key={page === 'month' ? month : page} style={{ display: 'inline-block' }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>{page === 'month' ? monthLabel(month, locale) : page === 'upcoming' ? 'Upcoming' : 'Invitations'}</motion.span></AnimatePresence>}
      meta={page === 'month' ? `${monthCount} events` : undefined}
      actions={page === 'month' ? (
        <div className={styles.tools}>
          <label className={styles.search}><Search size={14} aria-hidden /><input id={`${uid}-q`} type="search" aria-label="Filter events" placeholder="Filter events" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setQuery('') }} /></label>
          <Button size="sm" variant="ghost" onClick={() => goDay(today)}>Today</Button>
          <button type="button" className={styles.iconBtn} aria-label="Previous month" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={16} aria-hidden /></button>
          <button type="button" className={styles.iconBtn} aria-label="Next month" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={16} aria-hidden /></button>
          <Button size="sm" onClick={openNew}><Plus size={14} aria-hidden />New event</Button>
        </div>
      ) : null}
      panel={panelNode}
      panelLabel="Day details"
      onPanelClose={() => setPanel({ mode: 'closed' })}
    >
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        {page === 'month' ? monthView : listPage}
        <AnimatePresence>
          {undo && (
            <motion.div key="undo" role="status" className={styles.notice} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
              {undo.text}<Button size="sm" variant="secondary" onClick={() => { undo.restore(); setUndo(null) }}>Undo</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </WorkspaceShell>
  )
}
