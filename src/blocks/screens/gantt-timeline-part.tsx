'use client'
// The gantt chart: sticky task column, scrolling time axis, bars that drag and resize, dependency lines and a today line.
import { AnimatePresence, motion } from 'motion/react'
import { ChevronRight } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { collapse, transitions } from '../../design-system/motion/presets'
import { distance, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { addDays, dayDiff, formatDate } from './week-calendar-part'
import styles from './gantt-timeline.module.css'

export type GanttTask = {
  id: string
  name: string
  phase: string
  team: string
  owner: string
  /** First day, as YYYY-MM-DD. */
  start: string
  /** Last day, inclusive. */
  end: string
  /** Percent complete, 0 to 100. */
  progress: number
  /** A single day marker, drawn as a diamond. */
  milestone?: boolean
  /** Ids of tasks that have to finish first. */
  dependsOn?: string[]
}

export type GanttStatus = 'done' | 'conflict' | 'behind' | 'planned' | 'active'
export type GanttZoom = 'day' | 'week' | 'month'
export type GanttGroupView = { id: string; name: string; tasks: GanttTask[] }

/** Dependencies this task starts before the end of. */
export const conflictsOf = (task: GanttTask, tasks: GanttTask[]) =>
  (task.dependsOn ?? []).map((id) => tasks.find((x) => x.id === id)).filter((x): x is GanttTask => Boolean(x && task.start <= x.end))

export function statusOf(task: GanttTask, tasks: GanttTask[], today: string): GanttStatus {
  if (task.progress >= 100) return 'done'
  if (conflictsOf(task, tasks).length) return 'conflict'
  if (task.start > today) return 'planned'
  const share = Math.min(1, (dayDiff(task.start, today) + 1) / (dayDiff(task.start, task.end) + 1))
  return !task.milestone && task.progress < share * 100 - 15 ? 'behind' : 'active'
}
export const statusWords: Record<GanttStatus, string> = { done: 'Done', conflict: 'Conflict', behind: 'Behind', planned: 'Not started', active: 'On track' }
export const shortDate = (iso: string) => formatDate(iso, { month: 'short', day: 'numeric' })
export const rangeText = (task: GanttTask) => (task.milestone || task.start === task.end ? shortDate(task.start) : `${shortDate(task.start)} – ${shortDate(task.end)}`)

const HOLD_MS = 350
type Drag = { id: string; mode: 'move' | 'start' | 'end'; start: string; end: string }

export type GanttChartProps = {
  groups: GanttGroupView[]
  /** Every task, for dependency lines that leave the filtered set. */
  tasks: GanttTask[]
  today: string
  /** First and last day of the axis. The first has to be a Monday. */
  from: string
  to: string
  zoom: GanttZoom
  collapsed: Set<string>
  selectedId?: string
  /** Changes when the person asks to jump to today. */
  todayRequest: number
  onToggle: (group: string) => void
  onOpen: (id: string) => void
  onChange: (id: string, patch: Partial<GanttTask>, message: string) => void
}

export function GanttChart({ groups, tasks, today, from, to, zoom, collapsed, selectedId, todayRequest, onToggle, onOpen, onChange }: GanttChartProps) {
  const reduced = useReducedMotion()
  const scroller = useRef<HTMLDivElement>(null)
  const axis = useRef<HTMLDivElement>(null)
  const centre = useRef<number | null>(null)
  const gesture = useRef<(Drag & { x: number; from: { start: string; end: string }; active: boolean; touch: boolean; timer?: number }) | null>(null)
  const swallow = useRef(false)
  const [drag, setDrag] = useState<Drag | null>(null)
  const days = dayDiff(from, to) + 1
  const offset = (iso: string) => dayDiff(from, iso)
  const at = (n: number) => `calc(var(--day) * ${n})`

  const labelWidth = () => (axis.current && scroller.current ? axis.current.offsetLeft : 0)
  const scrollToToday = (smooth: boolean) => {
    const node = scroller.current
    if (!node || !axis.current) return
    const day = axis.current.offsetWidth / days
    const room = node.clientWidth - labelWidth()
    node.scrollTo({ left: day * offset(today) - room * 0.45, behavior: smooth ? 'smooth' : 'auto' })
  }
  useEffect(() => { scrollToToday(todayRequest > 0 && !reduced) }, [todayRequest])
  // Zooming keeps the date in the middle of the view where it was. It is noted on scroll, while the old scale is still drawn.
  const moved = useRef(false)
  const note = () => {
    // The scroll that follows a zoom is our own and says nothing about where the person is looking.
    if (moved.current) { moved.current = false; return }
    const node = scroller.current
    if (node && axis.current) centre.current = (node.scrollLeft + (node.clientWidth - labelWidth()) / 2) / axis.current.offsetWidth
  }
  useLayoutEffect(() => {
    const node = scroller.current
    if (node && axis.current && centre.current !== null) {
      const before = node.scrollLeft
      node.scrollLeft = centre.current * axis.current.offsetWidth - (node.clientWidth - labelWidth()) / 2
      moved.current = node.scrollLeft !== before
    }
  }, [zoom])

  useEffect(() => {
    const node = scroller.current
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
  const down = (e: ReactPointerEvent<HTMLElement>, task: GanttTask) => {
    swallow.current = false
    if (e.button !== 0) return
    const edge = (e.target as HTMLElement).closest<HTMLElement>('[data-edge]')?.dataset.edge as 'start' | 'end' | undefined
    const touch = e.pointerType !== 'mouse'
    const g: NonNullable<typeof gesture.current> = { id: task.id, mode: edge ?? 'move', start: task.start, end: task.end, from: { start: task.start, end: task.end }, x: e.clientX, active: false, touch }
    if (touch) g.timer = window.setTimeout(() => { g.active = true; setDrag({ id: g.id, mode: g.mode, start: g.start, end: g.end }) }, HOLD_MS)
    // Captured from the start: a resize handle is narrow and the first move can already be outside the bar.
    else e.currentTarget.setPointerCapture(e.pointerId)
    gesture.current = g
  }
  const move = (e: ReactPointerEvent<HTMLElement>) => {
    const g = gesture.current
    if (!g) return
    if (!g.active) {
      if (Math.abs(e.clientX - g.x) < (g.touch ? distance.md : distance.nudge * 2)) return
      if (g.touch) return stop()
      g.active = true
    }
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
    const by = Math.round((e.clientX - g.x) / (axis.current!.offsetWidth / days))
    let { start, end } = g.from
    if (g.mode !== 'end') start = addDays(start, by)
    if (g.mode !== 'start') end = addDays(end, by)
    if (start > end) {
      if (g.mode === 'start') start = end
      else end = start
    }
    if (start < from) { if (g.mode === 'move') end = addDays(end, dayDiff(start, from)); start = from }
    if (end > to) { if (g.mode === 'move') start = addDays(start, dayDiff(end, to)); end = to }
    g.start = start
    g.end = end
    setDrag({ id: g.id, mode: g.mode, start, end })
  }
  const up = (task: GanttTask) => {
    const g = gesture.current
    if (!g) return
    if (g.active) {
      swallow.current = true
      if (g.start !== task.start || g.end !== task.end) {
        onChange(task.id, { start: g.start, end: g.end }, `${g.mode === 'move' ? 'Moved' : 'Resized'} ${task.name} to ${rangeText({ ...task, start: g.start, end: g.end })}`)
      }
    }
    stop()
  }
  const keys = (e: KeyboardEvent, task: GanttTask) => {
    if (!e.altKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    const by = e.key === 'ArrowLeft' ? -1 : 1
    const resize = e.shiftKey && !task.milestone
    const start = resize ? task.start : addDays(task.start, by)
    const end = addDays(task.end, by)
    if (start < from || end > to || end < start) return
    onChange(task.id, { start, end }, `${resize ? 'Resized' : 'Moved'} ${task.name} to ${rangeText({ ...task, start, end })}`)
  }

  const view = (task: GanttTask) => (drag?.id === task.id ? { ...task, start: drag.start, end: drag.end } : task)

  // Every row has the same height, so dependency lines can be drawn in day and row units.
  type Row = { key: string; group: GanttGroupView; task?: GanttTask }
  const rows: Row[] = groups.flatMap((group) => [{ key: `group-${group.id}`, group }, ...(collapsed.has(group.id) ? [] : group.tasks.map((task) => ({ key: task.id, group, task })))])
  const rowOf = new Map(rows.map((row, i) => [row.task?.id, i]))
  const links = rows.flatMap(({ task }) =>
    (task?.dependsOn ?? []).flatMap((id) => {
      const before = tasks.find((x) => x.id === id)
      if (!task || !before || !rowOf.has(id)) return []
      const a = view(before)
      const b = view(task)
      const x1 = offset(a.end) + (a.milestone ? 0.5 : 1)
      const x2 = offset(b.start) + (b.milestone ? 0.5 : 0)
      const y1 = rowOf.get(id)! + 0.5
      const y2 = rowOf.get(task.id)! + 0.5
      const stub = zoom === 'month' ? 1.5 : 0.5
      const late = b.start <= a.end
      const path = x2 >= x1 + stub ? `M${x1} ${y1} H${x1 + stub} V${y2} H${x2}` : `M${x1} ${y1} H${x1 + stub} V${(y1 + y2) / 2} H${x2 - stub} V${y2} H${x2}`
      return [{ key: `${id}-${task.id}`, path, x2, y2, late, active: selectedId === id || selectedId === task.id }]
    }),
  )

  const total = groups.reduce((n, g) => n + g.tasks.length, 0)
  const months: { iso: string; start: number; length: number }[] = []
  for (let i = 0; i < days; i++) {
    const iso = addDays(from, i)
    const last = months[months.length - 1]
    if (last && last.iso.slice(0, 7) === iso.slice(0, 7)) last.length++
    else months.push({ iso, start: i, length: 1 })
  }
  const step = zoom === 'day' ? 1 : 7
  const ticks = Array.from({ length: Math.ceil(days / step) }, (_, i) => addDays(from, i * step))

  return (
    <div ref={scroller} onScroll={note} className={styles.scroller} data-zoom={zoom} data-dragging={drag ? drag.mode : undefined} style={{ '--days': days, '--rows': rows.length } as CSSProperties}>
      <p id="gantt-help" className={styles.srOnly}>Press Enter for task details. Hold Alt and use left and right to move the task, or Alt and Shift to change its due date.</p>
      <div className={styles.canvas}>
        <div className={styles.axisRow}>
          <span className={styles.corner}><span>{total === 1 ? '1 task' : `${total} tasks`}</span></span>
          <div ref={axis} className={styles.axis} aria-hidden="true">
            {months.map((m) => <span key={m.iso} className={styles.month} style={{ left: at(m.start), width: at(m.length) }}><span>{m.length * (zoom === 'month' ? 1 : 3) > 12 ? formatDate(m.iso, { month: 'long' }) : ''}</span></span>)}
            {ticks.map((iso) => <span key={iso} className={styles.tick} data-today={(today >= iso && dayDiff(iso, today) < step) || undefined} style={{ left: at(offset(iso)), width: at(step) }}>{Number(iso.slice(8))}</span>)}
          </div>
        </div>
        <motion.div key={zoom} className={styles.rows} initial={reduced ? false : { opacity: 0.4 }} animate={{ opacity: 1 }} transition={transitions.enter}>
          <div className={styles.backdrop} aria-hidden="true">
            <svg viewBox={`0 0 ${days} ${Math.max(1, rows.length)}`} preserveAspectRatio="none">
              {links.map((link) => <path key={link.key} d={link.path} data-late={link.late || undefined} data-active={link.active || undefined} />)}
            </svg>
            {links.map((link) => <span key={link.key} className={styles.arrow} data-late={link.late || undefined} data-active={link.active || undefined} style={{ left: at(link.x2), top: `calc(var(--row) * ${link.y2})` }} />)}
            {today >= from && today <= to && <span className={styles.today} style={{ left: at(offset(today) + 0.5) }} />}
          </div>
          <AnimatePresence initial={false}>
            {rows.map(({ key, group, task }) => {
              if (!task) {
                const open = !collapsed.has(group.id)
                const start = group.tasks.map((x) => view(x).start).sort()[0]
                const end = group.tasks.map((x) => view(x).end).sort().reverse()[0]
                const done = Math.round(group.tasks.reduce((n, x) => n + x.progress, 0) / group.tasks.length)
                return (
                  <motion.div key={key} layout={reduced ? false : 'position'} transition={transitions.layout} className={styles.row} data-group="">
                    <div className={styles.label}>
                      {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
                      <button type="button" className={styles.groupToggle} aria-expanded={open} onClick={() => onToggle(group.id)}>
                        <ChevronRight size={iconSize.sm} aria-hidden="true" />
                        <span>{group.name}</span>
                        <span className={styles.meta}>{group.tasks.length}<span className={styles.srOnly}> tasks, {done}% done</span></span>
                      </button>
                    </div>
                    <div className={styles.track}>
                      <span className={styles.summary} style={{ left: at(offset(start)), width: at(dayDiff(start, end) + 1) }}><span style={{ width: `${done}%` }} /></span>
                    </div>
                  </motion.div>
                )
              }
              const shown = view(task)
              const status = statusOf(shown, tasks, today)
              const length = dayDiff(shown.start, shown.end) + 1
              const lifted = drag?.id === task.id
              return (
                <motion.div key={key} layout={reduced ? false : 'position'} {...collapse} className={styles.row} data-selected={selectedId === task.id || undefined}>
                  <div className={styles.label}>
                    {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
                    <button type="button" className={styles.taskName} onClick={() => onOpen(task.id)}>
                      <Avatar name={task.owner} size="sm" className={styles.avatar} aria-hidden="true" />
                      <span className={styles.name}>{task.name}</span>
                      <span className={styles.meta} data-status={status}>{status === 'conflict' || status === 'behind' ? statusWords[status] : shortDate(shown.end)}</span>
                      <span className={styles.srOnly}>, {task.owner}, {statusWords[status]}</span>
                    </button>
                  </div>
                  <div className={styles.track}>
                    {lifted && <span className={styles.was} style={{ left: at(offset(task.start)), width: at(dayDiff(task.start, task.end) + 1) }} />}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-roledescription={task.milestone ? 'Milestone' : 'Task bar'}
                      aria-pressed={selectedId === task.id}
                      aria-label={`${task.name}, ${rangeText(shown)}, ${task.progress}% done${status === 'conflict' ? ', starts before a dependency ends' : ''}`}
                      aria-describedby="gantt-help"
                      className={task.milestone ? styles.milestone : styles.bar}
                      data-status={status}
                      data-lifted={lifted || undefined}
                      style={{ left: at(offset(shown.start)), width: at(length) }}
                      onPointerDown={(e) => down(e, task)}
                      onPointerMove={move}
                      onPointerUp={() => up(task)}
                      onPointerCancel={stop}
                      onClick={() => { if (swallow.current) swallow.current = false; else onOpen(task.id) }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(task.id) }
                        else keys(e, task)
                      }}
                    >
                      {!task.milestone && (
                        <>
                          <span className={styles.fill} style={{ width: `${task.progress}%` }} />
                          <span className={styles.percent} aria-hidden="true">{task.progress}%</span>
                          <span className={styles.edge} data-edge="start" aria-hidden="true" />
                          <span className={styles.edge} data-edge="end" aria-hidden="true" />
                        </>
                      )}
                    </div>
                    {task.milestone && <span className={styles.milestoneName} aria-hidden="true" style={{ left: at(offset(shown.start) + 1) }}>{shortDate(shown.start)}</span>}
                    {lifted && <span className={styles.dragDate} aria-hidden="true" style={{ left: at(offset(shown.start)) }}>{rangeText(shown)}</span>}
                  </div>
                </motion.div>
              )
            })}
          </AnimatePresence>
        </motion.div>
      </div>
    </div>
  )
}
