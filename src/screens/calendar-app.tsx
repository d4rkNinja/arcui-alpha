'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronLeft, ChevronRight, Hammer, House, Layers, ListTodo, MapPin, PanelRight, Plus, Users, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { collapse, enter, fade } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { clamp } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Collapse } from '../components/kit/kit'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { stageMark } from './calendar-app-art'
import {
  ACCOUNT_EMAIL, CALENDARS, MONTHS, SAMPLE_EVENTS, TEAMMATES, WEEKDAYS,
  addDays, clockLabel, dayOfMonth, diffDays, eventsOn, isoWeek, monthOf, rangeTitle, startOfWeek, timeRange, weekdayOf, yearOf,
  type CalendarEvent, type CalendarInfo,
} from './calendar-app-data'
import s from './calendar-app.module.css'

export type { CalendarEvent, CalendarInfo } from './calendar-app-data'
export type CalendarView = 'week' | 'workweek' | 'day'

export interface CalendarAppProps {
  /** Events to show. Edits are kept in the component; persist them with onCreate, onUpdate and onDelete. */
  events?: CalendarEvent[]
  /** Calendars in the side panel, grouped by account. */
  calendars?: CalendarInfo[]
  /** The date treated as today, as YYYY-MM-DD. */
  today?: string
  /** View shown first. */
  initialView?: CalendarView
  /** Email of the signed in account. */
  account?: string
  /** Name of the signed in person. */
  userName?: string
  /** Workshop name in the top band. */
  workspace?: string
  /** Time zone label above the hours. */
  zone?: string
  /** Called after a new event is created. */
  onCreate?: (event: CalendarEvent) => void
  /** Called after an event is edited, moved or resized. */
  onUpdate?: (event: CalendarEvent) => void
  /** Called after an event is deleted. */
  onDelete?: (event: CalendarEvent) => void
}

const GRID_START = 8 * 60
const GRID_END = 22 * 60
const HOURS = (GRID_END - GRID_START) / 60
const SNAP = 15
const MINUTE_OPTIONS = Array.from({ length: (GRID_END - GRID_START) / SNAP + 1 }, (_, i) => GRID_START + i * SNAP)
const monthStart = (key: string) => `${key.slice(0, 8)}01`
const shortDay = (key: string) => `${WEEKDAYS[weekdayOf(key)].slice(0, 3)} ${MONTHS[monthOf(key)].slice(0, 3)} ${dayOfMonth(key)}`
const idOf = (key: string) => key.slice(0, key.lastIndexOf('@'))

interface Placed { event: CalendarEvent; lane: number; lanes: number }
/** Side by side lanes for events that overlap in time. */
function place(list: CalendarEvent[]): Placed[] {
  const sorted = [...list].sort((a, b) => a.start - b.start || b.end - a.end)
  const out: Placed[] = []
  let group: Placed[] = []
  let groupEnd = -1
  const close = () => { const lanes = Math.max(1, ...group.map((g) => g.lane + 1)); group.forEach((g) => { g.lanes = lanes }); out.push(...group); group = [] }
  for (const event of sorted) {
    if (group.length && event.start >= groupEnd) close()
    const taken = new Set(group.filter((g) => g.event.end > event.start).map((g) => g.lane))
    let lane = 0
    while (taken.has(lane)) lane++
    group.push({ event, lane, lanes: 1 })
    groupEnd = Math.max(groupEnd, event.end)
  }
  close()
  return out
}

interface DragState { key: string; mode: 'move' | 'resize'; days: number; dm: number; px: number; py: number }
interface DragRef { key: string; id: string; date: string; mode: 'move' | 'resize'; x: number; y: number; moved: boolean; start: number; end: number; col: number; days: number; dm: number }

/** A week planner for a workshop: the time grid on the left, a side panel on the right that holds the day's agenda, the event editor, a date picker, calendars and people. Events can be created, moved, resized and edited. */
export function CalendarApp({ events: seed = SAMPLE_EVENTS, calendars = CALENDARS, today = '2026-11-12', initialView = 'week', account = ACCOUNT_EMAIL, userName = 'Ottoline Brandt', workspace = 'Wicker Loft', zone = 'GMT+1', onCreate, onUpdate, onDelete }: CalendarAppProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [events, setEvents] = useState<CalendarEvent[]>(seed)
  const [view, setView] = useState<CalendarView>(initialView)
  const [anchor, setAnchor] = useState(today)
  const [dir, setDir] = useState(0)
  const [month, setMonth] = useState(monthStart(today))
  const [hidden, setHidden] = useState<Set<string>>(() => new Set())
  const [people, setPeople] = useState<string[]>([])
  const [side, setSide] = useState(true)
  const [jumpOpen, setJumpOpen] = useState(false)
  const [calsOpen, setCalsOpen] = useState(true)
  const [editing, setEditing] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<DragState | null>(null)
  const [status, setStatus] = useState('')
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const col0 = useRef<HTMLDivElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  const dragRef = useRef<DragRef | null>(null)
  const counter = useRef(0)

  const count = view === 'day' ? 1 : view === 'workweek' ? 5 : 7
  const first = view === 'day' ? anchor : startOfWeek(anchor)
  const days = useMemo(() => Array.from({ length: count }, (_, i) => addDays(first, i)), [first, count])
  const last = days[days.length - 1]
  const editingEvent = editing ? events.find((e) => e.id === idOf(editing)) ?? null : null
  const hasEditor = editingEvent !== null

  // Narrow containers start with the side panel closed.
  useEffect(() => {
    const el = root.current
    if (!el) return
    let narrow: boolean | null = null
    const measure = () => {
      const n = el.clientWidth < 560
      if (n !== narrow) { narrow = n; setSide(!n) }
    }
    measure()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  // Keep header columns aligned with the scrolling body.
  useLayoutEffect(() => {
    const el = scroller.current
    const app = root.current
    if (!el || !app) return
    const fit = () => app.style.setProperty('--sbw', `${el.offsetWidth - el.clientWidth}px`)
    fit()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    ro?.observe(el)
    return () => ro?.disconnect()
  }, [])

  // The editor sits in the side panel; put the cursor in its title when it opens.
  useEffect(() => {
    if (!editing || !hasEditor) return
    titleRef.current?.focus()
    titleRef.current?.select()
  }, [editing, hasEditor])

  const go = useCallback((key: string, step = 0) => {
    setDir(step || Math.sign(diffDays(anchor, key)))
    setAnchor(key)
    if (monthStart(key) !== month) setMonth(monthStart(key))
  }, [anchor, month])
  const shift = (n: number) => go(addDays(anchor, n * (view === 'day' ? 1 : 7)), n)
  const chooseView = (v: CalendarView) => { setView(v); setDir(0); setStatus(`${v === 'workweek' ? 'Work week' : v === 'week' ? 'Week' : 'Day'} view`) }

  const shown = (list: CalendarEvent[]) => list.filter((e) => !hidden.has(e.calendar))
  const keyOf = (e: CalendarEvent, date: string) => `${e.id}@${date}`
  const update = (id: string, patch: Partial<CalendarEvent>) => {
    setEvents((list) => list.map((e) => { if (e.id !== id) return e; const next = { ...e, ...patch }; onUpdate?.(next); return next }))
  }
  const focusEvent = (key: string) => requestAnimationFrame(() => root.current?.querySelector<HTMLElement>(`[data-event="${typeof CSS === 'undefined' ? key : CSS.escape(key)}"]`)?.focus())
  const edit = (key: string) => { setEditing(key); setSide(true) }
  const closeEditor = () => { const key = editing; setEditing(null); if (key) focusEvent(key) }
  const remove = (e: CalendarEvent) => { setEvents((list) => list.filter((x) => x.id !== e.id)); onDelete?.(e); setEditing(null); setSelected(null); setStatus(`${e.title} deleted`) }
  const create = (date: string, start: number) => {
    const begin = clamp(start, GRID_START, GRID_END - 60)
    const event: CalendarEvent = { id: `new-${++counter.current}`, title: 'New event', date, start: begin, end: begin + 60, calendar: calendars[0]?.id ?? 'bench' }
    setEvents((list) => [...list, event])
    onCreate?.(event)
    setSelected(keyOf(event, date))
    edit(keyOf(event, date))
    setStatus(`New event on ${shortDay(date)} at ${clockLabel(begin, true)}`)
  }

  // Pointer: move and resize with a 15 minute snap.
  const down = (e: ReactPointerEvent<HTMLDivElement>, ev: CalendarEvent, date: string, col: number) => {
    if (e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    const key = keyOf(ev, date)
    const mode = (e.target as HTMLElement).dataset.grip ? 'resize' : 'move'
    dragRef.current = { key, id: ev.id, date, mode, x: e.clientX, y: e.clientY, moved: false, start: ev.start, end: ev.end, col, days: 0, dm: 0 }
    setSelected(key)
  }
  const moveDrag = (e: ReactPointerEvent<HTMLDivElement>, key: string) => {
    const d = dragRef.current
    if (!d || d.key !== key) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 4) return
    d.moved = true
    const hourPx = (body.current?.offsetHeight ?? 1) / HOURS
    const colW = col0.current?.offsetWidth ?? 1
    let dm = Math.round(((dy / hourPx) * 60) / SNAP) * SNAP
    let dd = d.mode === 'move' ? Math.round(dx / colW) : 0
    if (d.mode === 'move') { dm = clamp(dm, GRID_START - d.start, GRID_END - d.end); dd = clamp(dd, -d.col, count - 1 - d.col) }
    else dm = clamp(dm, SNAP - (d.end - d.start), GRID_END - d.end)
    d.days = dd
    d.dm = dm
    setDrag({ key, mode: d.mode, days: dd, dm, px: dd * colW, py: (dm / 60) * hourPx })
  }
  const upDrag = (ev: CalendarEvent, key: string) => {
    const d = dragRef.current
    dragRef.current = null
    setDrag(null)
    if (!d || d.key !== key) return
    if (!d.moved) { edit(key); return }
    if (d.mode === 'resize') update(ev.id, { end: ev.end + d.dm })
    else update(ev.id, { start: ev.start + d.dm, end: ev.end + d.dm, ...(ev.date === d.date ? { date: addDays(d.date, d.days) } : {}) })
    setStatus(`${ev.title} ${d.mode === 'resize' ? 'resized' : 'moved'}`)
  }
  const keyEvent = (e: KeyboardEvent<HTMLDivElement>, ev: CalendarEvent, date: string) => {
    const key = keyOf(ev, date)
    const step = e.key === 'ArrowUp' ? -SNAP : e.key === 'ArrowDown' ? SNAP : 0
    if (e.key === 'Enter' || e.key === ' ') edit(key)
    else if (e.key === 'Delete' || e.key === 'Backspace') remove(ev)
    else if (e.key === 'Escape') setSelected(null)
    else if (step) {
      if (e.shiftKey) { const end = clamp(ev.end + step, ev.start + SNAP, GRID_END); update(ev.id, { end }); setStatus(`${ev.title} ends at ${clockLabel(end, true)}`) }
      else { const dm = clamp(step, GRID_START - ev.start, GRID_END - ev.end); update(ev.id, { start: ev.start + dm, end: ev.end + dm }); setStatus(`${ev.title} starts at ${clockLabel(ev.start + dm, true)}`) }
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      if (ev.date !== date) return
      const next = addDays(ev.date, e.key === 'ArrowLeft' ? -1 : 1)
      if (!days.includes(next)) return
      update(ev.id, { date: next })
      setSelected(keyOf(ev, next))
      focusEvent(keyOf(ev, next))
      setStatus(`${ev.title} moved to ${shortDay(next)}`)
    } else return
    e.preventDefault()
  }
  const keyMain = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement
    if (e.metaKey || e.ctrlKey || e.altKey || t.closest('input, select, textarea, button, [role="dialog"], [data-event]')) return
    if (e.key === 't') go(today)
    else if (e.key === 'w') chooseView('week')
    else if (e.key === 'd') chooseView('day')
    else if (e.key === 'n') create(anchor, 10 * 60)
    else if (e.key === 'ArrowLeft') shift(-1)
    else if (e.key === 'ArrowRight') shift(1)
    else return
    e.preventDefault()
  }

  const addPerson = () => { const next = TEAMMATES.find((p) => !people.includes(p.name)); if (next) { setPeople([...people, next.name]); setStatus(`${next.name}'s free time added`) } }
  const toggleCal = (id: string) => setHidden((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n })

  // Mini month.
  const mFirst = startOfWeek(month)
  const mCells = Array.from({ length: 42 }, (_, i) => addDays(mFirst, i))
  const week = new Set(days)
  const allDay = shown(events).filter((e) => e.allDay).map((e) => ({ e, a: Math.max(0, diffDays(first, e.date)), b: Math.min(count - 1, diffDays(first, e.endDate ?? e.date)) })).filter((x) => x.b >= 0 && x.a <= count - 1 && x.a <= x.b)
  const slide = reduced || !dir ? {} : { initial: { opacity: 0, x: dir * 16 }, animate: { opacity: 1, x: 0 }, transition: enter.transition }
  const accounts = [...new Set(calendars.map((c) => c.account))]
  const label = (id: string) => calendars.find((c) => c.id === id)?.name ?? id
  const agendaItems = [
    ...shown(events.filter((e) => e.allDay && e.date <= anchor && (e.endDate ?? e.date) >= anchor)).map((e) => ({ e, t: 'All day' })),
    ...shown(eventsOn(events, anchor)).sort((a, b) => a.start - b.start).map((e) => ({ e, t: timeRange(e.start, e.end) })),
  ]

  return (
    <div className={s.root} data-house="">
      <div ref={root} className={s.app} data-side={side ? 'open' : 'closed'}>
        <div className={s.main} tabIndex={-1} onKeyDown={keyMain}>
          <div className={s.top}>
            <span className={s.org}><img className={s.logo} src={stageMark} alt="" width={24} height={24} />{workspace}</span>
            <button type="button" className={s.primary} onClick={() => create(anchor, 10 * 60)}><Plus size={16} aria-hidden="true" />New event</button>
          </div>
          <div className={s.bar}>
            <h2 className={s.range} aria-live="polite">{rangeTitle(first, last)}{view !== 'day' && <small>Week {isoWeek(first)}</small>}</h2>
            <span className={s.nav}>
              <button type="button" className={s.ghost} aria-label={view === 'day' ? 'Previous day' : 'Previous week'} onClick={() => shift(-1)}><ChevronLeft size={16} aria-hidden="true" /></button>
              <button type="button" className={s.pill} onClick={() => go(today)}>Today</button>
              <button type="button" className={s.ghost} aria-label={view === 'day' ? 'Next day' : 'Next week'} onClick={() => shift(1)}><ChevronRight size={16} aria-hidden="true" /></button>
            </span>
            <SegmentedControl label="View" value={view} onValueChange={(v) => chooseView(v as CalendarView)} options={[{ value: 'week', label: 'Week' }, { value: 'workweek', label: 'Work week' }, { value: 'day', label: 'Day' }]} />
            {!side && <button type="button" className={s.ghost} aria-label="Show side panel" onClick={() => setSide(true)}><PanelRight size={16} aria-hidden="true" /></button>}
          </div>

          <motion.div key={`h-${first}-${count}`} className={`${s.cols} ${s.head}`} style={{ '--n': count } as CSSProperties} {...slide}>
            <span className={s.zone}>{zone}</span>
            {days.map((d) => (
              <button key={d} type="button" className={s.dayHead} data-today={d === today} data-weekend={weekdayOf(d) >= 5} onClick={() => { go(d); setView('day') }}>
                <span className={s.dow}>{WEEKDAYS[weekdayOf(d)].slice(0, 3)}</span>{' '}
                <span className={s.dnum}>{dayOfMonth(d)}</span>
                <span className={s.srOnly}>, {WEEKDAYS[weekdayOf(d)]} {MONTHS[monthOf(d)].slice(0, 3)} {dayOfMonth(d)}, open day view</span>
              </button>
            ))}
          </motion.div>
          <div className={`${s.cols} ${s.allday}`} style={{ '--n': count } as CSSProperties}>
            <span className={s.allLabel}>All day</span>
            {allDay.map(({ e, a, b }, i) => (
              <button key={e.id} type="button" className={s.ad} style={{ gridColumn: `${a + 2} / ${b + 3}`, gridRow: i + 1 }} onClick={() => { go(e.date); setStatus(`${e.title}, ${label(e.calendar)}`) }}>{e.title}</button>
            ))}
          </div>

          <div ref={scroller} className={s.scroller}>
            <motion.div ref={body} key={`b-${first}-${count}`} className={`${s.cols} ${s.body}`} style={{ '--n': count, '--hours': HOURS } as CSSProperties} {...slide}>
              <div className={s.gutter} aria-hidden="true">
                {Array.from({ length: HOURS }, (_, i) => <span key={i} className={s.hlabel} style={{ top: `calc(var(--hour) * ${i})`, transform: i === 0 ? 'none' : undefined }}>{clockLabel(GRID_START + i * 60, true)}</span>)}
              </div>
              {days.map((date, c) => {
                const list = place(shown(eventsOn(events, date)))
                return (
                  <div
                    key={date}
                    ref={c === 0 ? col0 : undefined}
                    className={s.col}
                    data-weekend={weekdayOf(date) >= 5}
                    role="group"
                    aria-label={`${WEEKDAYS[weekdayOf(date)]} ${shortDay(date).slice(4)}`}
                    onClick={(e) => {
                      if (e.target !== e.currentTarget) return
                      const y = e.clientY - e.currentTarget.getBoundingClientRect().top
                      const minutes = GRID_START + Math.floor(((y / ((body.current?.offsetHeight ?? 1) / HOURS)) * 60) / 30) * 30
                      create(date, minutes)
                    }}
                  >
                    {people.flatMap((name) => TEAMMATES.find((p) => p.name === name)?.busy.filter((b) => b.date === date).map((b, i) => (
                      <div key={`${name}${i}`} className={s.busy} role="img" aria-label={`${name} is busy ${timeRange(b.start, b.end)}`} style={{ '--t': (b.start - GRID_START) / 60, '--d': (b.end - b.start) / 60 } as CSSProperties} />
                    )) ?? [])}
                    {list.map(({ event: ev, lane, lanes }, i) => {
                      const key = keyOf(ev, date)
                      const dr = drag?.key === key ? drag : null
                      const dragging = !!dr
                      const s0 = ev.start + (dr?.mode === 'move' ? dr.dm : 0)
                      const e0 = ev.end + (dr ? dr.dm : 0)
                      const dur = ev.end - ev.start + (dr?.mode === 'resize' ? dr.dm : 0)
                      const short = dur <= 45
                      return (
                        <div
                          key={key}
                          role="button"
                          tabIndex={0}
                          data-event={key}
                          data-selected={selected === key}
                          data-tentative={!!ev.tentative}
                          data-dragging={dragging}
                          data-short={short}
                          aria-label={`${ev.title} ${short ? clockLabel(s0) : timeRange(s0, e0)}${!short && ev.location && dur >= 90 ? ` ${ev.location}` : ''}${!short && ev.people && dur >= 120 && ev.people.length > 3 ? ` +${ev.people.length - 3}` : ''}, ${WEEKDAYS[weekdayOf(date)]} ${shortDay(date).slice(4)}${ev.location && (short || dur < 90) ? `, ${ev.location}` : ''}${ev.tentative ? ', tentative' : ''}, ${label(ev.calendar)}. Press Enter to edit. Up and down arrows move it, shift with up or down changes its length, left and right change the day.`}
                          className={s.ev}
                          style={{ '--t': (ev.start - GRID_START) / 60, '--d': dur / 60, '--l': lane / lanes, '--w': 1 / lanes, '--i': i, ...(dr?.mode === 'move' ? { translate: `${dr.px}px ${dr.py}px` } : {}) } as CSSProperties}
                          onPointerDown={(e) => down(e, ev, date, c)}
                          onPointerMove={(e) => moveDrag(e, key)}
                          onPointerUp={() => upDrag(ev, key)}
                          onPointerCancel={() => { dragRef.current = null; setDrag(null) }}
                          onKeyDown={(e) => keyEvent(e, ev, date)}
                          onFocus={() => setSelected(key)}
                        >
                          <span className={s.evTitle}>{ev.title}</span>{' '}
                          <span className={s.evTime}>{short ? clockLabel(s0) : timeRange(s0, e0)}</span>{' '}
                          {!short && ev.location && dur >= 90 && <span className={s.evLoc}><MapPin size={10} aria-hidden="true" /> {ev.location}</span>}
                          {!short && ev.people && dur >= 120 && (
                            <span className={s.faces} aria-hidden="true">{ev.people.slice(0, 3).map((p) => <img key={p} src={v2Avatar(p)} alt="" />)}{ev.people.length > 3 && <span>+{ev.people.length - 3}</span>}</span>
                          )}
                          <span className={s.grip} data-grip="true" aria-hidden="true" />
                        </div>
                      )
                    })}
                  </div>
                )
              })}
            </motion.div>
          </div>
        </div>

        <aside className={s.side} aria-label="Side panel">
          <div className={s.sideHead}>
            <h3 className={s.sideTitle}>{shortDay(anchor)}</h3>
            <button type="button" className={s.ghost} aria-label="Hide side panel" onClick={() => setSide(false)}><X size={16} aria-hidden="true" /></button>
          </div>

          <AnimatePresence initial={false}>
            {editingEvent && editing && (
              <motion.section key="editor" className={s.editorWrap} aria-label={`Edit ${editingEvent.title}`} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeEditor() } }}>
                <div className={s.editor}>
                  <p className={s.sectionHead}>Event details</p>
                  <label className={s.field}>Title<input ref={titleRef} value={editingEvent.title} onChange={(e) => update(editingEvent.id, { title: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') closeEditor() }} /></label>
                  <div className={s.two}>
                    <label className={s.field}>Starts
                      <select value={editingEvent.start} onChange={(e) => { const v = Number(e.target.value); update(editingEvent.id, { start: v, end: Math.max(editingEvent.end, v + SNAP) }) }}>{MINUTE_OPTIONS.slice(0, -1).map((m) => <option key={m} value={m}>{clockLabel(m, true)}</option>)}</select>
                    </label>
                    <label className={s.field}>Ends
                      <select value={editingEvent.end} onChange={(e) => update(editingEvent.id, { end: Number(e.target.value) })}>{MINUTE_OPTIONS.filter((m) => m > editingEvent.start).map((m) => <option key={m} value={m}>{clockLabel(m, true)}</option>)}</select>
                    </label>
                  </div>
                  <label className={s.field}>Calendar
                    <select value={editingEvent.calendar} onChange={(e) => update(editingEvent.id, { calendar: e.target.value })}>{calendars.map((cal) => <option key={cal.id} value={cal.id}>{cal.name}</option>)}</select>
                  </label>
                  <label className={s.check}><input type="checkbox" checked={!!editingEvent.tentative} onChange={(e) => update(editingEvent.id, { tentative: e.target.checked })} /><span>Tentative</span></label>
                  <div className={s.editorFoot}>
                    <button type="button" className={`${s.pill} ${s.danger}`} onClick={() => remove(editingEvent)}>Delete</button>
                    <button type="button" className={s.pill} onClick={closeEditor}>Done</button>
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          <section className={s.section} aria-label="Agenda">
            <p className={s.sectionHead}><ListTodo size={14} aria-hidden="true" />Agenda for {shortDay(anchor)}</p>
            <ul className={s.agenda}>
              {agendaItems.map(({ e, t }) => <li key={e.id}><span>{e.title}</span><small>{t}</small></li>)}
            </ul>
            {agendaItems.length === 0 && <p className={s.none}>Nothing booked. The bench is quiet.</p>}
          </section>

          <section className={s.section}>
            <button type="button" className={s.group} aria-expanded={jumpOpen} aria-controls={`${uid}-mini`} onClick={() => setJumpOpen(!jumpOpen)}><span>Pick a date</span><ChevronDown size={14} className={s.chev} aria-hidden="true" /></button>
            <Collapse open={jumpOpen} id={`${uid}-mini`}>
              <div className={s.mini}>
                <div className={s.miniHead}>
                  <span aria-live="polite">{MONTHS[monthOf(month)]} {yearOf(month)}</span>
                  <span>
                    <button type="button" className={s.ghost} aria-label="Previous month" onClick={() => setMonth(addDays(month, -1).slice(0, 8) + '01')}><ChevronLeft size={14} aria-hidden="true" /></button>
                    <button type="button" className={s.ghost} aria-label="Next month" onClick={() => setMonth(addDays(month, 32).slice(0, 8) + '01')}><ChevronRight size={14} aria-hidden="true" /></button>
                  </span>
                </div>
                <div className={s.mdow} aria-hidden="true">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}</div>
                <div className={s.miniGrid}>
                  {Array.from({ length: 6 }, (_, r) => (
                    <div key={r} className={s.mrow} data-active={mCells.slice(r * 7, r * 7 + 7).some((d) => week.has(d))}>
                      {mCells.slice(r * 7, r * 7 + 7).map((d) => (
                        <button key={d} type="button" className={s.mday} data-out={monthOf(d) !== monthOf(month)} data-today={d === today} data-selected={d === anchor} aria-label={`${shortDay(d)}, ${yearOf(d)}`} aria-current={d === today ? 'date' : undefined} onClick={() => go(d)}>{dayOfMonth(d)}</button>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </Collapse>
          </section>

          <section className={s.section}>
            <button type="button" className={s.group} aria-expanded={calsOpen} aria-controls={`${uid}-cals`} onClick={() => setCalsOpen(!calsOpen)}><Layers size={14} aria-hidden="true" /><span>Calendars</span><ChevronDown size={14} className={s.chev} aria-hidden="true" /></button>
            <Collapse open={calsOpen} id={`${uid}-cals`}>
              <div>
                {accounts.map((acc) => (
                  <div key={acc}>
                    <p className={s.account}>{acc === 'work' ? <Hammer size={12} aria-hidden="true" /> : <House size={12} aria-hidden="true" />}<span>{acc === 'work' ? account : 'Home'}</span></p>
                    <ul className={s.calList}>
                      {calendars.filter((c) => c.account === acc).map((c) => (
                        <li key={c.id}><label className={s.check}><input type="checkbox" checked={!hidden.has(c.id)} onChange={() => toggleCal(c.id)} /><span>{c.name}</span></label></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </Collapse>
          </section>

          <section className={s.section}>
            <div className={s.group} data-static="true"><Users size={14} aria-hidden="true" /><span>People</span><button type="button" className={s.ghost} aria-label="Add a teammate's free time" disabled={people.length === TEAMMATES.length} onClick={addPerson}><Plus size={14} aria-hidden="true" /></button></div>
            <ul className={s.calList}>
              {people.map((p) => (
                <li key={p}><span className={s.check}><img className={s.small} src={v2Avatar(p)} alt="" width={16} height={16} /><span>{p}</span><button type="button" className={`${s.ghost} ${s.removeBtn}`} aria-label={`Remove ${p}`} onClick={() => setPeople(people.filter((x) => x !== p))}><X size={12} aria-hidden="true" /></button></span></li>
              ))}
            </ul>
          </section>

          <div className={s.user}>
            <img src={v2Avatar(userName)} alt="" />
            <div><strong>{userName}</strong><small>{account}</small></div>
          </div>
        </aside>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{status}</span>
    </div>
  )
}
