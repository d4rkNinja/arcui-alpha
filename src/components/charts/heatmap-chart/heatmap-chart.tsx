'use client'
import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import { seeded } from '../../../utilities/cx'
import { ChartState, chartStyles as s, Tooltip, TooltipBody, useWidth } from '../core/chart'
import m from './heatmap-chart.module.css'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = Array.from({ length: 12 }, (_, i) => `${i * 2}h`)
const r = seeded(19)
const sample = days.map((_, d) => hours.map((__, h) => Math.round(r() * 40 + (h > 3 && h < 9 && d < 5 ? 55 : 5))))

const steps = 5
const level = (share: number) => `${Math.round(8 + share * 92)}%`

/** Matrix heatmap with row and column headers, a tooltip, a keyboard grid and a scale that filters to one intensity band. */
export function HeatmapChart({ rows = days, columns = hours, values = sample, title = 'Activity by hour', onSelect, loading = false, emptyLabel = 'No activity recorded' }: { rows?: string[]; columns?: string[]; values?: number[][]; title?: string; onSelect?: (row: number, column: number) => void; loading?: boolean; emptyLabel?: string }) {
  const [ref, width] = useWidth()
  const [at, setAt] = useState<[number, number]>([0, 0])
  const [hover, setHover] = useState<[number, number] | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const [picked, setPicked] = useState('')
  const [band, setBand] = useState<number | null>(null)
  const max = Math.max(...values.flat(), 1)
  const bandOf = (v: number) => Math.min(steps - 1, Math.floor((v / max) * steps))
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -columns.length], End: [0, columns.length] }
    if (e.key === 'Escape') { setHover(null); setBand(null) }
    if (!d[e.key]) return
    e.preventDefault()
    const next: [number, number] = [Math.max(0, Math.min(rows.length - 1, at[0] + d[e.key][0])), Math.max(0, Math.min(columns.length - 1, at[1] + d[e.key][1]))]
    setKeyboard(true)
    setAt(next)
    setHover(next)
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-cell="${next.join('-')}"]`)?.focus()
  }
  if (loading || !rows.length || !columns.length) return <figure className={s.figure} aria-busy={loading || undefined}><ChartState state={loading ? 'loading' : 'empty'} height={rows.length ? rows.length * 30 : undefined} shape="cells" message={emptyLabel} /></figure>

  const value = (p: [number, number]) => values[p[0]]?.[p[1]] ?? 0
  const gutter = 36
  const cell = (width - gutter) / columns.length
  const every = Math.max(1, Math.ceil(32 / Math.max(1, cell)))
  const columnValues = hover ? values.map((row) => row[hover[1]] ?? 0) : []
  const rank = hover ? columnValues.filter((v) => v > value(hover)).length + 1 : 0

  return (
    <figure className={s.figure}>
      <div ref={ref} className={s.plot}>
        <div role="grid" aria-label={title} className={m.grid} data-filter={band !== null || undefined} style={{ '--columns': columns.length } as CSSProperties} onKeyDown={key} onPointerLeave={() => setHover(null)} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHover(null)}>
          <div role="row" className={m.contents}>
            <span role="columnheader"><span className={s.srTable}>Row</span></span>
            {columns.map((col, j) => <span key={col} role="columnheader" aria-label={col} className={m.head} data-on={hover?.[1] === j || undefined}>{j % every === 0 ? col : ''}</span>)}
          </div>
          {rows.map((row, i) => (
            <div key={row} role="row" className={m.contents}>
              <span role="rowheader" className={m.row} data-on={hover?.[0] === i || undefined}>{row}</span>
              {columns.map((col, j) => (
                <span key={col} role="gridcell" className={`${m.cell} ${s.appear}`} style={{ '--order': Math.min(12, i + j) } as CSSProperties}>
                  <button type="button" className={m.button} data-cell={`${i}-${j}`} tabIndex={at[0] === i && at[1] === j ? 0 : -1} aria-label={`${row} ${col}: ${value([i, j])}`} aria-pressed={picked === `${i}-${j}`}
                    data-on={(hover?.[0] === i && hover[1] === j) || undefined} data-out={(band !== null && bandOf(value([i, j])) !== band) || undefined}
                    style={{ '--level': level(value([i, j]) / max) } as CSSProperties}
                    onClick={() => { setAt([i, j]); setPicked((p) => (p === `${i}-${j}` ? '' : `${i}-${j}`)); onSelect?.(i, j) }}
                    onPointerEnter={() => { setKeyboard(false); setHover([i, j]) }} />
                </span>
              ))}
            </div>
          ))}
        </div>
        <Tooltip show={!!hover} x={hover ? gutter + cell * (hover[1] + 0.5) : 0} width={width} top={hover ? (hover[0] + 1) * 30 - 8 : 0} instant={keyboard}>
          {hover && <TooltipBody title={`${rows[hover[0]]} ${columns[hover[1]]}`} rows={[{ name: title, color: 'var(--series-1)', value: value(hover) }, { name: `Rank at ${columns[hover[1]]}`, value: `${rank} of ${rows.length}` }]} />}
        </Tooltip>
      </div>
      <div className={m.foot}>
        <figcaption role="status" className={s.muted}>{picked ? `${rows[at[0]]} ${columns[at[1]]}: ${value(at)}` : band === null ? `Peak ${max}` : `${values.flat().filter((v) => bandOf(v) === band).length} cells from ${Math.round((band / steps) * max)} to ${Math.round(((band + 1) / steps) * max)}`}</figcaption>
        <div className={m.scale} role="group" aria-label="Filter by intensity">
          <span>Low</span>
          {Array.from({ length: steps }, (_, i) => <button key={i} type="button" className={m.step} aria-pressed={band === i} aria-label={`${Math.round((i / steps) * max)} to ${Math.round(((i + 1) / steps) * max)}`} style={{ '--level': level((i + 0.5) / steps) } as CSSProperties} onClick={() => setBand((b) => (b === i ? null : i))} />)}
          <span>High</span>
        </div>
      </div>
    </figure>
  )
}

export { HeatmapChartDemo } from './heatmap-chart-demo'
