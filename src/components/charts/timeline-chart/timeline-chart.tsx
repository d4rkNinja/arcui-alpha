'use client'
import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable, Legend, Tooltip, TooltipBody, useHidden, useWidth } from '../core/chart'
import { seriesColor } from '../core/scale'
import t from './timeline-chart.module.css'

export { TimelineChartDemo } from './timeline-chart-demo'

export type Task = { name: string; group: string; start: number; end: number; done?: number }
const sample: Task[] = [{ name: 'Research', group: 'Design', start: 1, end: 4, done: 1 }, { name: 'Tokens', group: 'Design', start: 3, end: 7, done: 0.8 }, { name: 'Components', group: 'Build', start: 5, end: 12, done: 0.4 }, { name: 'Docs', group: 'Build', start: 9, end: 14, done: 0.1 }, { name: 'Release', group: 'Launch', start: 14, end: 16, done: 0 }]

/** How a task stands against today: done, on track, behind schedule or not started. */
const standing = (task: Task, today: number) => {
  const done = task.done ?? 0
  if (done >= 1) return 'Complete'
  if (today < task.start) return `Starts in ${task.start - today} weeks`
  return done + 0.001 < Math.min(1, (today - task.start) / Math.max(1, task.end - task.start)) ? 'Behind schedule' : 'On track'
}

/** Tasks on a shared week axis with progress, a today marker, schedule status, zoom and group filtering. */
export function TimelineChart({ tasks = sample, today = 8, title = 'Project timeline', onSelect, loading = false, emptyLabel = 'No tasks planned yet' }: { tasks?: Task[]; today?: number; title?: string; onSelect?: (name: string) => void; loading?: boolean; emptyLabel?: string }) {
  const [ref, width] = useWidth()
  const { hidden, toggle } = useHidden()
  const [zoom, setZoom] = useState('all')
  const [picked, setPicked] = useState('')
  const [hover, setHover] = useState<number | null>(null)
  const [emphasis, setEmphasis] = useState<string | null>(null)
  const last = Math.max(1, ...tasks.map((task) => task.end))
  const [from, to] = zoom === 'all' ? [0, last] : [Math.max(0, today - 4), today + 4]
  const pct = (v: number) => ((v - from) / (to - from)) * 100
  const groups = [...new Set(tasks.map((task) => task.group))]
  const shown = tasks.filter((task) => !hidden.includes(task.group))
  const step = Math.max(1, Math.ceil((to - from) / Math.max(2, Math.floor((width - 96) / 56))))
  const ticks = Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
  const task = hover === null ? null : shown[hover]
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]
    if (e.key === 'Escape') { setPicked(''); setHover(null) }
    if (!d) return
    e.preventDefault()
    const bars = [...(e.currentTarget.closest(`.${t.rows}`)?.querySelectorAll<HTMLButtonElement>('button') ?? [])]
    bars[bars.indexOf(e.currentTarget) + d]?.focus()
  }
  return (
    <figure className={s.figure} aria-busy={loading || undefined}>
      <div className={s.toolbar}>
        <Legend items={groups.map((g, i) => ({ name: g, color: seriesColor(i) }))} hidden={hidden} onToggle={toggle} onHighlight={setEmphasis} />
        <SegmentedControl label="Zoom" value={zoom} onValueChange={setZoom} options={[{ value: 'all', label: 'Whole plan' }, { value: 'near', label: 'Around today' }]} />
      </div>
      <div ref={ref} className={s.plot}>
        {loading ? <ChartState state="loading" shape="rows" height={192} /> : !shown.length ? <ChartState state="empty" shape="rows" message={tasks.length ? 'Choose a group to show' : emptyLabel} /> : (
          <div className={t.rows} data-picked={shown.some((x) => x.name === picked) || undefined} onPointerLeave={() => setHover(null)}>
            <div className={t.overlay} aria-hidden="true">
              {ticks.map((v) => <span key={v} className={t.guide} style={{ left: `${pct(v)}%` }} />)}
              {today >= from && today <= to && <span className={t.today} style={{ left: `${pct(today)}%` }} />}
            </div>
            {shown.map((item, i) => (
              <div key={`${zoom}-${item.name}`} className={`${t.row} ${s.appear}`} style={{ '--order': i, '--series': seriesColor(groups.indexOf(item.group)), opacity: emphasis && emphasis !== item.group ? 0.4 : 1 } as CSSProperties} onPointerEnter={() => setHover(i)}>
                <span className={t.name}>{item.name}</span>
                <div className={t.track}>
                  <button type="button" className={t.bar} aria-label={`${item.name}, week ${item.start} to ${item.end}, ${Math.round((item.done ?? 0) * 100)}% done`} aria-pressed={picked === item.name}
                    onClick={() => { setPicked((p) => (p === item.name ? '' : item.name)); onSelect?.(item.name) }} onFocus={() => setHover(i)} onBlur={() => setHover(null)} onKeyDown={move}
                    style={{ left: `${pct(item.start)}%`, width: `${pct(item.end) - pct(item.start)}%` }}>
                    <span className={t.done} style={{ width: `${(item.done ?? 0) * 100}%` }} />
                  </button>
                </div>
              </div>
            ))}
            <div className={t.scale} aria-hidden="true">
              <span className={t.name}>Week</span>
              <div className={t.ticks}>{ticks.map((v) => <span key={v} className={`${t.tick} ${s.axis}`} style={{ left: `${pct(v)}%` }}>{v}</span>)}</div>
            </div>
          </div>
        )}
        <Tooltip show={!!task && !loading} x={task ? 96 + (Math.min(100, Math.max(0, pct((task.start + task.end) / 2))) / 100) * (width - 96) : 0} width={width} top={hover === null ? 0 : (hover + 1) * 36}>
          {task && <TooltipBody title={task.name} aside={task.group} rows={[{ name: 'Weeks', value: `${task.start} to ${task.end}` }, { name: 'Done', color: seriesColor(groups.indexOf(task.group)), value: `${Math.round((task.done ?? 0) * 100)}%` }]} footer={standing(task, today)} />}
        </Tooltip>
      </div>
      <figcaption role="status" className={s.muted}>{picked ? `${picked} selected` : `Today is week ${today}`}</figcaption>
      <DataTable caption={title} head={['Task', 'Group', 'Start', 'End']} rows={tasks.map((x) => [x.name, x.group, x.start, x.end])} />
    </figure>
  )
}
