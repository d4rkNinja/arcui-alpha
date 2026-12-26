'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { seeded } from '../../../utilities/cx'
import { chartStyles as s } from '../core/chart'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = Array.from({ length: 12 }, (_, i) => `${i * 2}h`)
const r = seeded(19)
const sample = days.map((_, d) => hours.map((__, h) => Math.round(r() * 40 + (h > 3 && h < 9 && d < 5 ? 55 : 5))))

/** Matrix heatmap with a readable scale, keyboard grid navigation and selection. */
export function HeatmapChart({ rows = days, columns = hours, values = sample, title = 'Activity by hour', onSelect }: { rows?: string[]; columns?: string[]; values?: number[][]; title?: string; onSelect?: (row: number, column: number) => void }) {
  const [at, setAt] = useState<[number, number]>([0, 0])
  const max = Math.max(...values.flat(), 1)
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    if (!d[e.key]) return
    e.preventDefault()
    const next: [number, number] = [Math.max(0, Math.min(rows.length - 1, at[0] + d[e.key][0])), Math.max(0, Math.min(columns.length - 1, at[1] + d[e.key][1]))]
    setAt(next)
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-cell="${next.join('-')}"]`)?.focus()
  }
  return (
    <figure className={s.figure}>
      <div role="grid" aria-label={title} onKeyDown={key} style={{ display: 'grid', gridTemplateColumns: `auto repeat(${columns.length}, minmax(0, 1fr))`, gap: 'var(--space-1)' }}>
        {rows.map((row, i) => (
          <div key={row} role="row" style={{ display: 'contents' }}>
            <span role="rowheader" className={s.axis} style={{ color: 'var(--text-muted)', paddingInlineEnd: 'var(--space-2)' }}>{row}</span>
            {columns.map((col, j) => (
              <span key={col} role="gridcell" style={{ display: 'grid' }}>
                <motion.button type="button" data-cell={`${i}-${j}`} tabIndex={at[0] === i && at[1] === j ? 0 : -1} aria-label={`${row} ${col}: ${values[i][j]}`} aria-pressed={at[0] === i && at[1] === j} onClick={() => { setAt([i, j]); onSelect?.(i, j) }} onPointerEnter={() => setAt([i, j])} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: at[0] === i && at[1] === j ? 1.12 : 1 }} transition={{ ...transitions.chart, delay: (i + j) * stagger.char }} style={{ aspectRatio: '1', minWidth: 0, padding: 0, border: 0, borderRadius: 'var(--space-1)', background: `color-mix(in oklab, var(--series-1) ${8 + (values[i][j] / max) * 92}%, var(--surface-muted))`, cursor: 'pointer' }} />
              </span>
            ))}
          </div>
        ))}
      </div>
      <figcaption role="status">{rows[at[0]]} {columns[at[1]]}: {values[at[0]][at[1]]}</figcaption>
      <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}><span>0</span><span style={{ flex: 1, height: 'var(--space-2)', borderRadius: 'var(--radius-pill)', background: 'linear-gradient(90deg, color-mix(in oklab, var(--series-1) 8%, var(--surface-muted)), var(--series-1))' }} /><span>{max}</span></div>
    </figure>
  )
}
