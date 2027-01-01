'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import { collapse } from '../../../design-system/motion/presets'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable, Legend, useHidden, useWidth } from '../core/chart'
import { seriesColor } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import t from './timeline-chart.module.css'

export { TimelineChartDemo } from './timeline-chart-demo'

export type Task = { name: string; group: string; start: number; end: number; done?: number }
const sample: Task[] = [
  { name: 'User research', group: 'Design', start: 1, end: 4, done: 1 },
  { name: 'Design system', group: 'Design', start: 3, end: 7, done: 0.85 },
  { name: 'App screens', group: 'Build', start: 5, end: 12, done: 0.35 },
  { name: 'Payments API', group: 'Build', start: 6, end: 11, done: 0.45 },
  { name: 'Help docs', group: 'Build', start: 9, end: 14, done: 0.1 },
  { name: 'Beta test', group: 'Launch', start: 12, end: 15, done: 0 },
  { name: 'Store release', group: 'Launch', start: 15, end: 16, done: 0 },
]

/** The share of a task that should be finished by today. */
const due = (task: Task, today: number) => Math.min(1, Math.max(0, (today - task.start) / Math.max(1, task.end - task.start)))
/** How a task stands against today: done, on track, behind schedule or not started. */
const standing = (task: Task, today: number) => {
  const done = task.done ?? 0
  if (done >= 1) return 'Complete'
  if (today < task.start) return task.start - today === 1 ? `Starts next week` : `Starts in ${task.start - today} weeks`
  return done + 0.001 < due(task, today) ? 'Behind schedule' : 'On track'
}

export interface TimelineChartProps {
  /** Tasks in the order they are listed. `done` is from 0 to 1. */
  tasks?: Task[]
  /** The current week, marked on the axis. */
  today?: number
  /** Card title. Also names the table. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** Called when a task row is pressed. */
  onSelect?: (name: string) => void
  loading?: boolean
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
}

/** Tasks on a shared week axis: the headline reads progress against plan, for the whole set or the task in hand. */
export function TimelineChart({ tasks = sample, today = 8, title = 'Launch plan', detail = tasks === sample ? 'Mobile app release' : undefined, onSelect, loading = false, emptyLabel = 'No tasks planned yet', className }: TimelineChartProps) {
  const [ref, width] = useWidth()
  const { hidden, toggle } = useHidden()
  const [zoom, setZoom] = useState('all')
  const [picked, setPicked] = useState('')
  const [hover, setHover] = useState('')
  const [pointed, setEmphasis] = useState<string | null>(null)
  // A group hidden while its key is still pointed at must not keep the others dimmed.
  const emphasis = pointed && !hidden.includes(pointed) ? pointed : null
  const narrow = width < 480
  const last = Math.max(1, ...tasks.map((task) => task.end))
  const [from, to] = zoom === 'all' ? [0, last] : [Math.max(0, today - 4), today + 4]
  const pct = (v: number) => ((Math.min(to, Math.max(from, v)) - from) / (to - from)) * 100
  const groups = [...new Set(tasks.map((task) => task.group))]
  const shown = tasks.filter((task) => !hidden.includes(task.group))
  const room = width - (narrow ? 0 : 176)
  const step = Math.max(1, Math.ceil((to - from) / Math.max(2, Math.floor(room / 56))))
  const ticks = Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)

  const task = shown.find((x) => x.name === (hover || picked))
  const weigh = (list: Task[], share: (x: Task) => number) => {
    const length = list.reduce((sum, x) => sum + Math.max(1, x.end - x.start), 0)
    return length ? Math.round((list.reduce((sum, x) => sum + share(x) * Math.max(1, x.end - x.start), 0) / length) * 100) : 0
  }
  const scope = task ? [task] : shown
  const done = weigh(scope, (x) => x.done ?? 0)
  const gap = done - weigh(scope, (x) => due(x, today))
  const empty = !tasks.length

  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (e.key === 'Escape') { setPicked(''); setHover('') }
    if (!d) return
    e.preventDefault()
    const bars = [...(e.currentTarget.closest(`.${t.rows}`)?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    bars[bars.indexOf(e.currentTarget) + d]?.focus()
  }

  return (
    <ChartCard
      title={title}
      detail={detail}
      className={className}
      actions={<SegmentedControl label="Zoom" value={zoom} onValueChange={setZoom} options={[{ value: 'all', label: 'Whole plan' }, { value: 'near', label: 'Around today' }]} />}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={done}
        suffix="%"
        change={{ change: gap, text: gap === 0 ? 'On plan' : `${Math.abs(gap)} pts ${gap > 0 ? 'ahead' : 'behind'}` }}
        caption={task
          ? `${task.name}, weeks ${task.start} to ${task.end}. ${standing(task, today)}`
          : `Done across ${shown.length} ${shown.length === 1 ? 'task' : 'tasks'}. Week ${today}${today > last ? `, past the last planned week (${last})` : ` of ${last}`}`}
      />
      <div ref={ref} className={s.plot}>
        {loading || !shown.length ? <ChartState state={loading ? 'loading' : 'empty'} shape="rows" height={288} message={tasks.length ? 'Choose a group to show' : emptyLabel} /> : (
          <div className={t.rows} data-narrow={narrow || undefined} data-picked={shown.some((x) => x.name === picked) || undefined} onPointerLeave={() => setHover('')}>
            <div className={t.overlay} aria-hidden="true">
              {ticks.map((v) => <span key={v} className={t.guide} style={{ translate: `${pct(v)}% 0` }} />)}
              {today >= from && today <= to && <span className={t.today} style={{ translate: `${pct(today)}% 0` }}><span>Today</span></span>}
            </div>
            <AnimatePresence initial={false}>
              {shown.map((item, i) => {
                const share = item.done ?? 0
                // The bar and its finished part are clipped from the full track, so a zoom slides their ends without layout.
                const span = { '--from': `${pct(item.start)}%`, '--to': `${100 - pct(item.end)}%`, '--done-to': `${100 - pct(item.start + (item.end - item.start) * share)}%` } as CSSProperties
                return (
                  <motion.div key={item.name} className={t.slot} {...collapse}>
                    <button type="button" className={`${t.row} ${s.appear}`} style={{ '--order': i, '--series': seriesColor(groups.indexOf(item.group)) } as CSSProperties}
                      data-dim={(emphasis && emphasis !== item.group) || undefined}
                      aria-label={`${item.name} ${Math.round(share * 100)}% done, week ${item.start} to ${item.end}`} aria-pressed={picked === item.name}
                      onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(item.name)}
                      onClick={() => { setPicked((p) => (p === item.name ? '' : item.name)); onSelect?.(item.name) }}
                      onFocus={(e) => e.currentTarget.matches(':focus-visible') && setHover(item.name)} onBlur={() => setHover('')} onKeyDown={move}>
                      <span className={t.name}>{item.name} <span className={t.share}>{Math.round(share * 100)}%</span></span>
                      <span className={t.track}>
                        <span className={t.bar} style={span} data-off={!(item.end > from && item.start < to) || undefined}>
                          <span className={t.done} />
                        </span>
                      </span>
                    </button>
                  </motion.div>
                )
              })}
            </AnimatePresence>
            <div className={t.scale} aria-hidden="true">
              <span className={t.name}>Week</span>
              <span className={t.ticks}>{ticks.map((v, i) => <span key={v} className={t.tick} data-end={i === 0 ? 'start' : pct(v) > 96 ? 'end' : undefined} style={{ translate: `${pct(v)}% 0` }}><span>{v}</span></span>)}</span>
            </div>
          </div>
        )}
      </div>
      {!loading && !empty && <Legend items={groups.map((g, i) => ({ name: g, color: seriesColor(i) }))} hidden={hidden} onToggle={toggle} onHighlight={setEmphasis} />}
      <DataTable caption={title} head={['Task', 'Group', 'Start', 'End']} rows={tasks.map((x) => [x.name, x.group, x.start, x.end])} />
    </ChartCard>
  )
}
