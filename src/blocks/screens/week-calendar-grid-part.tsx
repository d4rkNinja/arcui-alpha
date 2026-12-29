'use client'
// The time grid: all day row, hour columns, and drag to create, move and resize with keyboard equivalents.
import { motion } from 'motion/react'
import { Check, Plus, X } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { distance, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { addDays, dayDiff, formatDate, formatRange, formatTime, lastDay, type CalendarEvent, type CalendarSource, type Rsvp } from './week-calendar-part'
import styles from './week-calendar.module.css'

const SNAP = 15
const HOLD_MS = 350

type Drag = { kind: 'create' | 'move' | 'resize'; id?: string; day: number; start: number; end: number }
type Gesture = Drag & { x: number; y: number; grab: number; anchor: number; active: boolean; touch: boolean; timer?: number }

export type WeekGridProps = {
  days: string[]
  events: CalendarEvent[]
  calendars: CalendarSource[]
  today: string
  now: number
  selectedId?: string
  /** Which way the range last moved, for the slide. */
  direction: number
  onOpen: (id: string) => void
  onCreate: (date: string, start: number, end: number) => void
  onChange: (id: string, patch: Partial<CalendarEvent>, message: string) => void
  onRespond: (id: string, rsvp: Rsvp) => void
  onSwipe: (direction: 1 | -1) => void
}

/** Side by side columns for events that overlap. */
function columnsFor(events: CalendarEvent[]) {
  const placed = new Map<string, { col: number; cols: number }>()
  let cluster: CalendarEvent[] = []
  let ends: number[] = []
  const flush = () => {
    cluster.forEach((x) => (placed.get(x.id)!.cols = ends.length))
    cluster = []
    ends = []
  }
  for (const event of [...events].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (cluster.length && event.start >= Math.max(...ends)) flush()
    let col = ends.findIndex((end) => end <= event.start)
    if (col === -1) col = ends.length
    ends[col] = event.end
    cluster.push(event)
    placed.set(event.id, { col, cols: 1 })
  }
  flush()
  return placed
}

export function WeekGrid({ days, events, calendars, today, now, selectedId, direction, onOpen, onCreate, onChange, onRespond, onSwipe }: WeekGridProps) {
  const reduced = useReducedMotion()
  const layer = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const swallowClick = useRef(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const n = days.length
  const timed = events.filter((x) => !x.allDay && days.includes(x.date))
  const from = Math.min(7 * 60, ...timed.map((x) => Math.floor(x.start / 60) * 60))
  const to = Math.max(21 * 60, ...timed.map((x) => Math.ceil(x.end / 60) * 60))
  const span = to - from
  const hours = Array.from({ length: span / 60 }, (_, i) => from + i * 60)
  const sourceOf = (id: string) => calendars.find((c) => c.id === id)

  const snap = (m: number) => Math.round(m / SNAP) * SNAP
  const locate = (x: number, y: number) => {
    const box = layer.current!.getBoundingClientRect()
    return {
      day: Math.max(0, Math.min(n - 1, Math.floor(((x - box.left) / box.width) * n))),
      minute: Math.max(from, Math.min(to, from + ((y - box.top) / box.height) * span)),
    }
  }

  // While a touch drag is live the page must not scroll under the finger.
  useEffect(() => {
    const node = layer.current
    if (!node) return
    const hold = (e: TouchEvent) => { if (gesture.current?.active) e.preventDefault() }
    node.addEventListener('touchmove', hold, { passive: false })
    return () => node.removeEventListener('touchmove', hold)
  }, [])

  const stop = () => {
    window.clearTimeout(gesture.current?.timer)
    gesture.current = null
    setDrag(null)
  }

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    swallowClick.current = false
    const target = e.target as HTMLElement
    if (e.button !== 0 || target.closest('[data-nodrag]')) return
    const id = target.closest<HTMLElement>('[data-event]')?.dataset.event
    const event = id ? timed.find((x) => x.id === id) : undefined
    if (id && (!event || sourceOf(event.calendar)?.readOnly || id === 'draft')) return
    const at = locate(e.clientX, e.clientY)
    const resize = Boolean(target.closest('[data-resize]'))
    const touch = e.pointerType !== 'mouse'
    const anchor = Math.min(to - SNAP, Math.floor(at.minute / SNAP) * SNAP)
    const next: Gesture = {
      kind: event ? (resize ? 'resize' : 'move') : 'create',
      id,
      day: event ? days.indexOf(event.date) : at.day,
      start: event ? event.start : anchor,
      end: event ? event.end : Math.min(to, anchor + 60),
      x: e.clientX,
      y: e.clientY,
      grab: event ? at.minute - event.start : 0,
      anchor,
      active: false,
      touch,
    }
    if (touch) {
      next.timer = window.setTimeout(() => {
        next.active = true
        setDrag({ kind: next.kind, id: next.id, day: next.day, start: next.start, end: next.end })
      }, HOLD_MS)
    }
    gesture.current = next
  }

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y
    if (!g.active) {
      if (Math.hypot(dx, dy) < (g.touch ? distance.md : distance.nudge * 2)) return
      if (g.touch) {
        // Moved before the hold finished: a sideways swipe changes the dates, anything else is a scroll.
        if (Math.abs(dx) > Math.abs(dy) * 2) onSwipe(dx < 0 ? 1 : -1)
        return stop()
      }
      g.active = true
    }
    if (!layer.current!.hasPointerCapture(e.pointerId)) layer.current!.setPointerCapture(e.pointerId)
    const at = locate(e.clientX, e.clientY)
    if (g.kind === 'move') {
      const length = g.end - g.start
      const start = Math.max(from, Math.min(to - length, snap(at.minute - g.grab)))
      setDrag({ kind: 'move', id: g.id, day: at.day, start, end: start + length })
    } else if (g.kind === 'resize') {
      setDrag({ kind: 'resize', id: g.id, day: g.day, start: g.start, end: Math.max(g.start + SNAP, snap(at.minute)) })
    } else {
      const minute = snap(at.minute)
      setDrag({ kind: 'create', day: g.day, start: Math.min(g.anchor, minute), end: Math.max(g.anchor + SNAP, minute) })
    }
  }

  const up = () => {
    const g = gesture.current
    if (!g) return
    if (g.active) {
      swallowClick.current = true
      const d = drag ?? g
      if (d.kind === 'create') onCreate(days[d.day], d.start, d.end)
      else {
        const event = timed.find((x) => x.id === d.id)
        const date = days[d.day]
        if (event && (event.date !== date || event.start !== d.start || event.end !== d.end)) {
          onChange(event.id, { date, start: d.start, end: d.end }, `${d.kind === 'move' ? 'Moved' : 'Resized'} ${event.title} to ${formatDate(date, { weekday: 'short' })} ${formatRange(d.start, d.end)}`)
        }
      }
    } else if (g.kind === 'create') {
      onCreate(days[g.day], g.start, g.end)
    }
    stop()
  }

  const keys = (e: KeyboardEvent, event: CalendarEvent) => {
    if (!e.altKey || !e.key.startsWith('Arrow') || sourceOf(event.calendar)?.readOnly || event.id === 'draft') return
    e.preventDefault()
    const step = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
    let { date, start, end } = event
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') date = addDays(date, step)
    else if (e.shiftKey) end = Math.max(start + SNAP, Math.min(1440, end + step * SNAP))
    else {
      const length = end - start
      start = Math.max(0, Math.min(1440 - length, start + step * SNAP))
      end = start + length
    }
    onChange(event.id, { date, start, end }, `${e.shiftKey && !e.key.match(/Left|Right/) ? 'Resized' : 'Moved'} ${event.title} to ${formatDate(date, { weekday: 'short' })} ${formatRange(start, end)}`)
  }

  // The dragged event is drawn where it would land.
  const shown = timed.map((x) => (drag?.id === x.id ? { ...x, date: days[drag.day], start: drag.start, end: drag.end } : x))
  const placed = days.map((date) => columnsFor(shown.filter((x) => x.date === date)))

  const allDay = events.filter((x) => x.allDay && x.date <= days[n - 1] && lastDay(x) >= days[0]).sort((a, b) => a.date.localeCompare(b.date) || lastDay(b).localeCompare(lastDay(a)))
  const slide = reduced ? { opacity: 0 } : { opacity: 0, x: direction * distance.lg }

  return (
    <motion.div className={styles.scroller} layoutScroll style={{ '--days': n } as CSSProperties}>
      <p id="week-grid-help" className={styles.srOnly}>Press Enter to open an event. Hold Alt and use the arrow keys to move it, or Alt and Shift with up or down to change when it ends.</p>
      <div className={styles.head}>
        <div className={styles.headRow}>
          <span />
          <motion.div key={days[0]} className={styles.headDays} initial={direction ? slide : false} animate={{ opacity: 1, x: 0 }} transition={transitions.enter}>
            {days.map((date) => (
              // reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label
              <button type="button" key={date} className={styles.dayHead} data-today={date === today || undefined} onClick={() => onCreate(date, 9 * 60, 10 * 60)}>
                <span>{formatDate(date, { weekday: 'short' })}</span>
                <strong>{formatDate(date, { day: 'numeric' })}</strong>
                <Plus size={iconSize.sm} aria-hidden="true" />
                <span className={styles.srOnly}>, add event{date === today ? ' (today)' : ''}</span>
              </button>
            ))}
          </motion.div>
        </div>
        {allDay.length > 0 && (
          <div className={styles.headRow}>
            <span className={styles.gutterLabel}>All day</span>
            <ul className={styles.allDay} aria-label="All day events">
              {allDay.map((x) => {
                const first = Math.max(0, dayDiff(days[0], x.date))
                const last = Math.min(n - 1, dayDiff(days[0], lastDay(x)))
                return (
                  <li key={x.id} style={{ gridColumn: `${first + 1} / ${last + 2}` }}>
                    {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
                    <button type="button" className={`${styles.bar} ${styles[sourceOf(x.calendar)?.tone ?? 'accent']}`} data-selected={selectedId === x.id || undefined} data-draft={x.id === 'draft' || undefined} onClick={() => onOpen(x.id)} aria-label={`${x.title || 'New event'}, all day, ${sourceOf(x.calendar)?.name}`}>
                      <span>{x.title || 'New event'}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
      <div className={styles.body} style={{ '--hours': hours.length } as CSSProperties}>
        <div className={styles.gutter} aria-hidden="true">
          {hours.map((h) => <span key={h}>{h === from ? '' : formatTime(h)}</span>)}
        </div>
        <div ref={layer} className={styles.columns} data-dragging={drag ? drag.kind : undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={stop} onLostPointerCapture={() => gesture.current?.active && up()} onClickCapture={(e) => { if (swallowClick.current) { e.stopPropagation(); swallowClick.current = false } }}>
          <div className={styles.lanes} aria-hidden="true">
            {days.map((date) => <span key={date} data-weekend={[0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()) || undefined} />)}
          </div>
          <motion.div key={days[0]} className={styles.events} initial={direction ? slide : false} animate={{ opacity: 1, x: 0 }} transition={transitions.enter}>
            {shown.map((event) => {
              const day = days.indexOf(event.date)
              const { col, cols } = placed[day].get(event.id)!
              const source = sourceOf(event.calendar)
              const length = event.end - event.start
              const title = event.title || 'New event'
              const state = event.id === 'draft' ? 'draft' : event.rsvp === 'pending' ? 'pending' : event.rsvp === 'no' ? 'declined' : source?.readOnly ? 'teammate' : 'normal'
              // Read after the visible text, so the name starts with what is on screen.
              const words = [length < 90 && event.location, formatDate(event.date, { weekday: 'long' }), source?.name, state === 'pending' && 'not answered', state === 'declined' && 'declined'].filter(Boolean).join(', ')
              return (
                <motion.div
                  key={event.id}
                  layout={reduced ? false : 'position'}
                  transition={transitions.layout}
                  data-event={event.id}
                  data-state={state}
                  data-size={length < 45 ? 'short' : length < 75 ? 'medium' : 'tall'}
                  data-selected={selectedId === event.id || undefined}
                  data-lifted={drag?.id === event.id || undefined}
                  className={`${styles.event} ${styles[source?.tone ?? 'accent']}`}
                  style={{ left: `${((day + col / cols) / n) * 100}%`, width: `${100 / cols / n}%`, top: `${((event.start - from) / span) * 100}%`, height: `${(length / span) * 100}%` }}
                >
                  <div className={styles.card}>
                    {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
                    <button type="button" className={styles.open} aria-describedby="week-grid-help" onClick={() => onOpen(event.id)} onKeyDown={(e) => keys(e, event)}>
                      <span className={styles.eventTitle}>{title}</span>
                      <span className={styles.eventTime}>{formatRange(event.start, event.end)}</span>
                      {length >= 90 && event.location && <span className={styles.eventTime}>{event.location}</span>}
                      <span className={styles.srOnly}>, {words}</span>
                    </button>
                    {state === 'pending' && cols === 1 && length >= 60 && (
                      <div className={styles.answer} data-nodrag="">
                        <Button iconOnly size="xs" variant="secondary" aria-label={`Accept ${title}`} onClick={() => onRespond(event.id, 'yes')}><Check size={iconSize.sm} aria-hidden="true" /></Button>
                        <Button iconOnly size="xs" variant="ghost" aria-label={`Decline ${title}`} onClick={() => onRespond(event.id, 'no')}><X size={iconSize.sm} aria-hidden="true" /></Button>
                      </div>
                    )}
                    {!source?.readOnly && state !== 'draft' && <span className={styles.resize} data-resize="" aria-hidden="true" />}
                  </div>
                </motion.div>
              )
            })}
            {drag?.kind === 'create' && (
              <div className={`${styles.event} ${styles.accent} ${styles.ghost}`} style={{ left: `${(drag.day / n) * 100}%`, width: `${100 / n}%`, top: `${((drag.start - from) / span) * 100}%`, height: `${((drag.end - drag.start) / span) * 100}%` }}>
                <div className={styles.card}><span className={styles.eventTitle}>{formatRange(drag.start, drag.end)}</span></div>
              </div>
            )}
          </motion.div>
          {days.includes(today) && now >= from && now <= to && (
            <span className={styles.now} aria-hidden="true" style={{ left: `${(days.indexOf(today) / n) * 100}%`, width: `${100 / n}%`, top: `${((now - from) / span) * 100}%` }} />
          )}
        </div>
      </div>
    </motion.div>
  )
}
