'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { chartStyles as s, DataTable } from '../core/chart'
import { seriesColor } from '../core/scale'

export type Task = { name: string; group: string; start: number; end: number; done?: number }
const sample: Task[] = [{ name: 'Research', group: 'Design', start: 1, end: 4, done: 1 }, { name: 'Tokens', group: 'Design', start: 3, end: 7, done: 0.8 }, { name: 'Components', group: 'Build', start: 5, end: 12, done: 0.4 }, { name: 'Docs', group: 'Build', start: 9, end: 14, done: 0.1 }, { name: 'Release', group: 'Launch', start: 14, end: 16, done: 0 }]

/** Tasks on a shared time axis with progress, a today marker, zoom and group filter. */
export function TimelineChart({ tasks = sample, today = 8, title = 'Project timeline', onSelect }: { tasks?: Task[]; today?: number; title?: string; onSelect?: (name: string) => void }) {
  const [zoom, setZoom] = useState('all')
  const [picked, setPicked] = useState('')
  const last = Math.max(...tasks.map((t) => t.end))
  const [from, to] = zoom === 'all' ? [0, last] : [Math.max(0, today - 4), today + 4]
  const pct = (v: number) => ((v - from) / (to - from)) * 100
  const groups = [...new Set(tasks.map((t) => t.group))]
  return (
    <figure className={s.figure}>
      <SegmentedControl label="Zoom" value={zoom} onValueChange={setZoom} options={[{ value: 'all', label: 'Whole plan' }, { value: 'near', label: 'Around today' }]} />
      <div style={{ position: 'relative', overflow: 'hidden' }}>
        {tasks.map((t, i) => (
          <div key={t.name} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', minHeight: 'var(--control-height-md)' }}>
            <span style={{ width: '6rem', flex: 'none' }}>{t.name}</span>
            <div style={{ position: 'relative', flex: 1, height: 'var(--space-8)', overflow: 'hidden' }}>
              <motion.button type="button" aria-label={`${t.name}, week ${t.start} to ${t.end}, ${Math.round((t.done ?? 0) * 100)}% done`} aria-pressed={picked === t.name} onClick={() => { setPicked(t.name); onSelect?.(t.name) }} initial={{ opacity: 0 }} animate={{ opacity: 1, left: `${pct(t.start)}%`, width: `${pct(t.end) - pct(t.start)}%` }} transition={{ ...transitions.chart, delay: i * stagger.item }} style={{ position: 'absolute', insetBlock: 0, padding: 0, border: picked === t.name ? 'var(--border-width) solid var(--foreground)' : 0, borderRadius: 'var(--space-2)', overflow: 'hidden', background: `color-mix(in oklab, ${seriesColor(groups.indexOf(t.group))} 30%, var(--surface))`, cursor: 'pointer' }}>
                <span style={{ display: 'block', height: '100%', width: `${(t.done ?? 0) * 100}%`, background: seriesColor(groups.indexOf(t.group)) }} />
              </motion.button>
              {today >= from && today <= to && <motion.span aria-hidden="true" initial={false} animate={{ left: `${pct(today)}%` }} transition={transitions.chart} style={{ position: 'absolute', insetBlock: 0, width: '2px', background: 'var(--danger)', pointerEvents: 'none' }} />}
            </div>
          </div>
        ))}
      </div>
      <figcaption role="status">{picked ? `${picked} selected` : `Today is week ${today}`}</figcaption>
      <DataTable caption={title} head={['Task', 'Group', 'Start', 'End']} rows={tasks.map((t) => [t.name, t.group, t.start, t.end])} />
    </figure>
  )
}
