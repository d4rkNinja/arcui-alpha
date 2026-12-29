'use client'
// The month grid: weeks with multi day bars and chips in lanes, drag to reschedule or plan across days, and keyboard equivalents.
import { motion } from 'motion/react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { distance } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { addDays, byTime, dayDiff, formatDate, formatTime, lastDay, longDay, onDay, weekStart, weekday, type CalendarEvent, type CalendarSource } from './week-calendar-part'
import styles from './month-calendar.module.css'

const HOLD_MS = 350

export type MonthGridProps = {
  /** Any day in the month to draw, as YYYY-MM-DD. */
  month: string
  events: CalendarEvent[]
  calendars: CalendarSource[]
  today: string
  selected: string
  selectedId?: string
  /** Show a dot per event instead of chips, for narrow frames. */
  dots: boolean
  direction: number
  onSelectDay: (date: string) => void
  onOpen: (id: string) => void
  onPlan: (from: string, to: string) => void
  onMove: (event: CalendarEvent, days: number) => void
}

type Segment = { event: CalendarEvent; from: number; to: number; lane: number; starts: boolean; ends: boolean; index: number }

/** Lanes for one week: spanning events first, then by time. */
function layWeek(events: CalendarEvent[], first: string): Segment[] {
  const last = addDays(first, 6)
  const taken: boolean[][] = []
  return events
    .filter((x) => x.date <= last && lastDay(x) >= first)
    .sort((a, b) => {
      const span = dayDiff(b.date, lastDay(b)) - dayDiff(a.date, lastDay(a))
      return span || Number(b.allDay ?? false) - Number(a.allDay ?? false) || byTime(a, b)
    })
    .map((event) => {
      const from = Math.max(0, dayDiff(first, event.date))
      const to = Math.min(6, dayDiff(first, lastDay(event)))
      let lane = 0
      while (taken[lane]?.slice(from, to + 1).some(Boolean)) lane++
      taken[lane] ??= []
      for (let i = from; i <= to; i++) taken[lane][i] = true
      return { event, from, to, lane, starts: event.date >= first, ends: lastDay(event) <= last, index: Math.floor(dayDiff(weekStart(event.date), first) / 7) }
    })
}

/** Which segments fit, and how many each day has to keep behind "more". */
function fit(segments: Segment[], lanes: number) {
  const hidden = new Set(segments.filter((s) => s.lane >= lanes))
  let more: number[]
  for (;;) {
    more = Array.from({ length: 7 }, (_, day) => [...hidden].filter((s) => s.from <= day && s.to >= day).length)
    // The last lane gives way to the "more" button wherever something is already hidden.
    const extra = segments.filter((s) => !hidden.has(s) && s.lane === lanes - 1 && more.slice(s.from, s.to + 1).some(Boolean))
    if (!extra.length) break
    extra.forEach((s) => hidden.add(s))
  }
  return { shown: segments.filter((s) => !hidden.has(s)), more }
}

export function monthDays(month: string) {
  const first = `${month.slice(0, 7)}-01`
  const start = weekStart(first)
  const next = `${addDays(first, 32).slice(0, 7)}-01`
  const weeks = Math.ceil((weekday(first) + dayDiff(first, next)) / 7)
  return Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, d) => addDays(start, w * 7 + d)))
}

export function MonthGrid({ month, events, calendars, today, selected, selectedId, dots, direction, onSelectDay, onOpen, onPlan, onMove }: MonthGridProps) {
  const reduced = useReducedMotion()
  const weeks = monthDays(month)
  const inMonth = (date: string) => date.slice(0, 7) === month.slice(0, 7)
  const body = useRef<HTMLDivElement>(null)
  const probe = useRef<HTMLSpanElement>(null)
  const [lanes, setLanes] = useState(3)
  const [drag, setDrag] = useState<{ kind: 'move' | 'range'; id?: string; from: string; to: string } | null>(null)
  const gesture = useRef<{ kind: 'move' | 'range'; id?: string; origin: string; x: number; y: number; active: boolean; touch: boolean; timer?: number } | null>(null)
  const swallow = useRef(false)
  const [keyRange, setKeyRange] = useState<{ anchor: string; end: string } | null>(null)
  const focusDate = useRef<string | null>(null)

  useEffect(() => {
    const node = body.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => {
      // The probe is one day number tall plus one lane, so the count follows the density.
      if (!probe.current) return
      const [head, lane] = [...probe.current.children].map((c) => (c as HTMLElement).offsetHeight)
      if (lane && node.offsetHeight) setLanes(Math.max(1, Math.floor((node.offsetHeight / weeks.length - head) / lane)))
    })
    observer.observe(node)
    const hold = (e: TouchEvent) => { if (gesture.current?.active) e.preventDefault() }
    node.addEventListener('touchmove', hold, { passive: false })
    return () => { observer.disconnect(); node.removeEventListener('touchmove', hold) }
  }, [month.slice(0, 7), dots])

  useEffect(() => {
    if (!focusDate.current) return
    const node = body.current?.querySelector<HTMLElement>(`[data-date="${focusDate.current}"]`)
    if (node) { node.focus(); focusDate.current = null }
  })

  const dateAt = (x: number, y: number) => {
    const box = body.current!.getBoundingClientRect()
    const col = Math.max(0, Math.min(6, Math.floor(((x - box.left) / box.width) * 7)))
    const row = Math.max(0, Math.min(weeks.length - 1, Math.floor(((y - box.top) / box.height) * weeks.length)))
    return weeks[row][col]
  }
  const stop = () => {
    window.clearTimeout(gesture.current?.timer)
    gesture.current = null
    setDrag(null)
  }
  const preview = (g: NonNullable<typeof gesture.current>, date: string) => {
    if (g.kind === 'range') return setDrag({ kind: 'range', from: g.origin < date ? g.origin : date, to: g.origin < date ? date : g.origin })
    const event = events.find((x) => x.id === g.id)!
    const from = addDays(event.date, dayDiff(g.origin, date))
    setDrag({ kind: 'move', id: g.id, from, to: addDays(from, dayDiff(event.date, lastDay(event))) })
  }
  const down = (e: ReactPointerEvent) => {
    swallow.current = false
    if (e.button !== 0) return
    const target = e.target as HTMLElement
    const id = target.closest<HTMLElement>('[data-event]')?.dataset.event
    if (target.closest('[data-more]')) return
    const event = id ? events.find((x) => x.id === id) : undefined
    if (id && (!event || id === 'draft' || calendars.find((c) => c.id === event.calendar)?.readOnly)) return
    const touch = e.pointerType !== 'mouse'
    if (dots && !id) return
    const g: NonNullable<typeof gesture.current> = { kind: id ? 'move' : 'range', id, origin: dateAt(e.clientX, e.clientY), x: e.clientX, y: e.clientY, active: false, touch }
    if (touch) g.timer = window.setTimeout(() => { g.active = true; preview(g, g.origin) }, HOLD_MS)
    gesture.current = g
  }
  const move = (e: ReactPointerEvent) => {
    const g = gesture.current
    if (!g) return
    if (!g.active) {
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < (g.touch ? distance.md : distance.nudge * 2)) return
      if (g.touch) return stop()
      g.active = true
    }
    if (!body.current!.hasPointerCapture(e.pointerId)) body.current!.setPointerCapture(e.pointerId)
    preview(g, dateAt(e.clientX, e.clientY))
  }
  const up = () => {
    const g = gesture.current
    if (!g) return
    if (g.active && drag) {
      swallow.current = true
      if (drag.kind === 'range') {
        if (drag.from === drag.to) onSelectDay(drag.from)
        else onPlan(drag.from, drag.to)
      } else {
        const event = events.find((x) => x.id === drag.id)
        if (event && event.date !== drag.from) onMove(event, dayDiff(event.date, drag.from))
      }
    }
    stop()
  }

  const dayKeys = (e: KeyboardEvent, date: string) => {
    const col = weekday(date)
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -col, End: 6 - col }[e.key]
    if (step === undefined) {
      if (e.key === 'Enter' && keyRange && keyRange.anchor !== keyRange.end) {
        e.preventDefault()
        onPlan(keyRange.anchor < keyRange.end ? keyRange.anchor : keyRange.end, keyRange.anchor < keyRange.end ? keyRange.end : keyRange.anchor)
        setKeyRange(null)
      }
      if (e.key === 'Escape' && keyRange) { e.preventDefault(); setKeyRange(null) }
      return
    }
    e.preventDefault()
    const next = addDays(date, step)
    focusDate.current = next
    setKeyRange(e.shiftKey ? { anchor: keyRange?.anchor ?? date, end: next } : null)
    onSelectDay(next)
  }
  const eventKeys = (e: KeyboardEvent, event: CalendarEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!e.altKey || step === undefined || event.id === 'draft' || calendars.find((c) => c.id === event.calendar)?.readOnly) return
    e.preventDefault()
    onMove(event, step)
  }

  const shown = drag?.kind === 'move' ? events.map((x) => (x.id === drag.id ? { ...x, date: drag.from, endDate: x.endDate ? drag.to : undefined } : x)) : events
  const range = drag?.kind === 'range' ? drag : keyRange ? { from: [keyRange.anchor, keyRange.end].sort()[0], to: [keyRange.anchor, keyRange.end].sort()[1] } : null
  // The day in the tab order: the selected one if this month shows it, otherwise the first.
  const tabDay = weeks.some((w) => w.includes(selected)) ? selected : `${month.slice(0, 7)}-01`

  return (
    <div className={styles.grid} data-dots={dots || undefined}>
      <p id="month-grid-help" className={styles.srOnly}>Arrow keys move between days. Shift and the arrows select several days, then Enter plans across them. On an event, hold Alt and use the arrows to move it.</p>
      <div className={styles.weekdays} aria-hidden="true">
        {weeks[0].map((date) => <span key={date}>{formatDate(date, { weekday: dots ? 'narrow' : 'short' })}</span>)}
      </div>
      <motion.div
        key={month.slice(0, 7)}
        ref={body}
        role="group"
        aria-label={formatDate(month, { month: 'long', year: 'numeric' })}
        className={styles.weeks}
        style={{ '--weeks': weeks.length } as CSSProperties}
        initial={direction ? (reduced ? { opacity: 0 } : { opacity: 0, x: direction * distance.lg }) : false}
        animate={{ opacity: 1, x: 0 }}
        transition={transitions.enter}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={stop}
        onClickCapture={(e) => { if (swallow.current) { e.stopPropagation(); swallow.current = false } }}
      >
        <span ref={probe} className={styles.probe} aria-hidden="true"><i className={styles.probeHead} /><i className={styles.probeLane} /></span>
        {weeks.map((week) => {
          const { shown: segments, more } = fit(layWeek(shown, week[0]), lanes)
          return (
            <div key={week[0]} className={styles.week}>
              {week.map((date) => {
                const count = shown.filter((x) => onDay(x, date)).length
                return (
                  // reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label
                  <button
                    type="button"
                    key={date}
                    data-date={date}
                    className={styles.day}
                    tabIndex={date === tabDay ? 0 : -1}
                    aria-pressed={date === selected}
                    aria-describedby="month-grid-help"
                    data-outside={!inMonth(date) || undefined}
                    data-today={date === today || undefined}
                    data-range={(range && date >= range.from && date <= range.to) || (drag?.kind === 'move' && date >= drag.from && date <= drag.to) || undefined}
                    onClick={(e) => {
                      if (e.shiftKey) { onPlan([selected, date].sort()[0], [selected, date].sort()[1]); return }
                      setKeyRange(null)
                      onSelectDay(date)
                    }}
                    onKeyDown={(e) => dayKeys(e, date)}
                  >
                    <span className={styles.number}>{Number(date.slice(8))}</span>
                    <span className={styles.srOnly}>, {longDay(date)}{date === today ? ', today' : ''}, {count} {count === 1 ? 'event' : 'events'}</span>
                    {dots && (
                      <span className={styles.dotRow} aria-hidden="true">
                        {shown.filter((x) => onDay(x, date)).slice(0, 4).map((x) => <i key={x.id} className={styles[calendars.find((c) => c.id === x.calendar)?.tone ?? 'accent']} />)}
                      </span>
                    )}
                  </button>
                )
              })}
              {!dots && (
                <div className={styles.lanes}>
                  {segments.map(({ event, from, to, lane, starts, ends, index }) => {
                    const source = calendars.find((c) => c.id === event.calendar)
                    const bar = event.allDay || event.date !== lastDay(event)
                    const state = event.id === 'draft' ? 'draft' : event.rsvp === 'pending' ? 'pending' : event.rsvp === 'no' ? 'declined' : 'normal'
                    const title = event.title || 'New event'
                    return (
                      <motion.button
                        type="button"
                        key={event.id}
                        // reuse-ok: layout moves an event chip between lanes, it is not a selection pill
                        layoutId={reduced ? undefined : `${month.slice(0, 7)}:${event.id}:${index}`}
                        layout={reduced ? false : 'position'}
                        transition={transitions.layout}
                        data-event={event.id}
                        data-bar={bar || undefined}
                        data-state={state}
                        data-selected={selectedId === event.id || undefined}
                        data-lifted={drag?.id === event.id || undefined}
                        data-starts={starts || undefined}
                        data-ends={ends || undefined}
                        className={`${styles.chip} ${styles[source?.tone ?? 'accent']}`}
                        style={{ gridColumn: `${from + 1} / ${to + 2}`, gridRow: lane + 1 }}
                        onClick={() => onOpen(event.id)}
                        onKeyDown={(e: KeyboardEvent) => eventKeys(e, event)}
                      >
                        {!bar && <span className={styles.dot} aria-hidden="true" />}
                        {!bar && <span className={styles.time}>{formatTime(event.start, false)}{event.start < 720 ? 'a' : 'p'}</span>}
                        <span className={styles.title}>{title}</span>
                        <span className={styles.srOnly}>, {longDay(event.date)}{event.endDate && event.endDate !== event.date ? ` to ${longDay(event.endDate)}` : ''}, {source?.name}{state === 'pending' ? ', not answered' : ''}{state === 'declined' ? ', declined' : ''}</span>
                      </motion.button>
                    )
                  })}
                  {more.map((n, day) => n > 0 && (
                    // reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label
                    <button type="button" key={week[day]} data-more="" className={styles.more} style={{ gridColumn: day + 1, gridRow: lanes }} onClick={() => onSelectDay(week[day])}>
                      {n} more<span className={styles.srOnly}> on {longDay(week[day])}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </motion.div>
    </div>
  )
}
