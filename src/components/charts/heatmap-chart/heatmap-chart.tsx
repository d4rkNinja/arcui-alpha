'use client'
import { useState, type CSSProperties, type KeyboardEvent } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable, useWidth } from '../core/chart'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import m from './heatmap-chart.module.css'

export interface HeatmapDataset {
  id: string
  /** Shown in the range switch. */
  label: string
  /** values[row][column] */
  values: number[][]
  /** The same grid for the period before. Shows a change beside the headline. */
  previous?: number[][]
}

export interface HeatmapChartProps {
  /** Row headers, top to bottom. */
  rows?: string[]
  /** Column headers, left to right. */
  columns?: string[]
  /** One grid, values[row][column]. Use `datasets` to offer a range switch instead. */
  values?: number[][]
  /** Grids to switch between. Takes over from `values`. */
  datasets?: HeatmapDataset[]
  /** Card title, also the accessible name of the grid. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** Noun after counts, such as "tickets". */
  unit?: string
  /** Which way is good news for the change beside the headline. */
  goodDirection?: 'up' | 'down'
  onSelect?: (row: number, column: number) => void
  /** Print each value in its cell when cells are wide enough. */
  showValues?: boolean
  loading?: boolean
  emptyLabel?: string
}

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = ['8am', '10am', '12pm', '2pm', '4pm', '6pm']
const week = [
  [42, 64, 51, 55, 38, 16],
  [30, 51, 48, 52, 41, 14],
  [24, 46, 44, 47, 35, 18],
  [21, 43, 39, 61, 44, 20],
  [25, 48, 46, 44, 30, 12],
  [6, 12, 17, 14, 11, 8],
  [4, 9, 13, 12, 12, 14],
]
/* Earlier weeks bend the same rhythm by a fixed, uneven factor. */
const bend = (grid: number[][], factor: number, spread: number) => grid.map((row, i) => row.map((v, j) => Math.max(1, Math.round(v * factor * (1 + spread * (((i * 5 + j * 3) % 7) - 3))))))
const last = bend(week, 1.07, 0.06)
const sampleDatasets: HeatmapDataset[] = [
  { id: 'this', label: 'This week', values: week, previous: last },
  { id: 'last', label: 'Last week', values: last, previous: bend(week, 0.98, 0.04) },
  { id: 'average', label: '4 week average', values: bend(week, 1.03, 0.02) },
]

const steps = 5
const level = (share: number) => `${Math.round(8 + share * 92)}%`
const sum = (grid: number[][]) => grid.reduce((a, row) => a + row.reduce((b, v) => b + v, 0), 0)

/** Matrix heatmap under a headline total. The headline reads whichever cell is in focus, the grid is walked with arrow keys and the scale filters to one intensity band. */
export function HeatmapChart({ rows = days, columns = hours, values, datasets = values ? undefined : sampleDatasets, title = 'Support tickets', detail = 'Opened by day and time of day', unit = 'tickets', goodDirection = 'down', onSelect, showValues = true, loading = false, emptyLabel = 'No activity recorded' }: HeatmapChartProps) {
  const [ref, width] = useWidth()
  const [range, setRange] = useState(datasets?.[0]?.id ?? '')
  const [at, setAt] = useState<[number, number]>([0, 0])
  const [hover, setHover] = useState<[number, number] | null>(null)
  const [picked, setPicked] = useState<[number, number] | null>(null)
  const [band, setBand] = useState<number | null>(null)

  const dataset = datasets?.find((d) => d.id === range) ?? datasets?.[0]
  const grid = dataset?.values ?? values ?? []
  const empty = !rows.length || !columns.length || !grid.some((row) => row.length)
  const flat = grid.flat()
  const max = Math.max(...flat, 1)
  const bandOf = (v: number) => Math.min(steps - 1, Math.floor((v / max) * steps))
  const bandLow = (i: number) => Math.round((i / steps) * max)

  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], Home: [0, -columns.length], End: [0, columns.length] }
    if (e.key === 'Escape') { setHover(null); setPicked(null); setBand(null) }
    if (!d[e.key]) return
    e.preventDefault()
    const next: [number, number] = [Math.max(0, Math.min(rows.length - 1, at[0] + d[e.key][0])), Math.max(0, Math.min(columns.length - 1, at[1] + d[e.key][1]))]
    setAt(next)
    setHover(next)
    e.currentTarget.querySelector<HTMLButtonElement>(`[data-cell="${next.join('-')}"]`)?.focus()
  }

  const value = (p: [number, number]) => grid[p[0]]?.[p[1]] ?? 0
  const read = hover ?? picked
  const gutter = 44
  const cell = (width - gutter) / Math.max(1, columns.length)
  const every = Math.max(1, Math.ceil(34 / Math.max(1, cell)))
  const printed = showValues && cell >= 36

  let shown = empty ? 0 : sum(grid)
  let before = dataset?.previous ? sum(dataset.previous) : undefined
  let caption = ''
  if (!empty) {
    const peak = flat.indexOf(Math.max(...flat))
    const wide = grid[0].length
    caption = `${unit[0].toUpperCase()}${unit.slice(1)} in all, busiest ${rows[Math.floor(peak / wide)]} at ${columns[peak % wide]}`
    if (read) {
      shown = value(read)
      before = dataset?.previous?.[read[0]]?.[read[1]]
      caption = `${unit[0].toUpperCase()}${unit.slice(1)} on ${rows[read[0]]} from ${columns[read[1]]}`
    } else if (band !== null) {
      shown = flat.filter((v) => bandOf(v) === band).length
      before = undefined
      caption = `Slots with ${bandLow(band)} to ${bandLow(band + 1)} ${unit}`
    }
  }

  return (
    <ChartCard
      title={title}
      detail={detail}
      actions={datasets && datasets.length > 1 ? <SegmentedControl label="Range" value={dataset?.id ?? ''} onValueChange={setRange} options={datasets.map((d) => ({ value: d.id, label: d.label }))} /> : undefined}
    >
      <ChartHeadline loading={loading} empty={empty} value={shown} change={before === undefined ? null : percentChange(shown, before)} goodDirection={goodDirection} caption={caption} />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={Math.max(1, rows.length) * 42 + 40} shape="cells" message={emptyLabel} /> : (
        <figure className={s.figure}>
          <div ref={ref} className={s.plot}>
            <div role="grid" aria-label={title} className={m.grid} data-filter={band !== null || undefined} style={{ '--columns': columns.length } as CSSProperties} onKeyDown={key} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setHover(null) }} onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setHover(null)}>
              <div role="row" className={m.contents}>
                <span role="columnheader"><span className={s.srTable}>Row</span></span>
                {columns.map((col, j) => <span key={col} role="columnheader" aria-label={col} className={m.head} data-on={read?.[1] === j || undefined}>{j % every === 0 ? col : ''}</span>)}
              </div>
              {rows.map((row, i) => (
                <div key={row} role="row" className={m.contents}>
                  <span role="rowheader" className={m.row} data-on={read?.[0] === i || undefined}>{row}</span>
                  {columns.map((col, j) => {
                    const on = picked?.[0] === i && picked[1] === j
                    return (
                      <span key={col} role="gridcell" className={`${m.cell} ${s.appear}`} style={{ '--order': Math.min(12, i + j) } as CSSProperties}>
                        <button type="button" className={m.button} data-cell={`${i}-${j}`} tabIndex={at[0] === i && at[1] === j ? 0 : -1} aria-label={`${row} ${col}: ${value([i, j])} ${unit}`} aria-pressed={on}
                          data-on={(hover?.[0] === i && hover[1] === j) || undefined}
                          data-out={(band !== null && bandOf(value([i, j])) !== band) || undefined}
                          style={{ '--level': level(value([i, j]) / max) } as CSSProperties}
                          onClick={() => { setAt([i, j]); setPicked(on ? null : [i, j]); onSelect?.(i, j) }}
                          onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) { setAt([i, j]); setHover([i, j]) } }}
                          onPointerEnter={() => setHover([i, j])}>{printed ? <span>{value([i, j])}</span> : null}</button>
                      </span>
                    )
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className={m.scale} role="group" aria-label="Filter by intensity">
            <span>Fewer</span>
            {Array.from({ length: steps }, (_, i) => <button key={i} type="button" className={m.step} aria-pressed={band === i} aria-label={`${bandLow(i)} to ${bandLow(i + 1)} ${unit}`} style={{ '--level': level((i + 0.5) / steps) } as CSSProperties} onClick={() => { setPicked(null); setBand((b) => (b === i ? null : i)) }} />)}
            <span>More</span>
          </div>
          <span className={s.srTable} role="status">{picked ? `${rows[picked[0]]} ${columns[picked[1]]}: ${value(picked)} ${unit}` : band !== null ? `${shown} ${caption.toLowerCase()}` : ''}</span>
          <DataTable caption={title} head={['Row', ...columns]} rows={rows.map((row, i) => [row, ...columns.map((_, j) => value([i, j]))])} />
        </figure>
      )}
    </ChartCard>
  )
}

export { HeatmapChartDemo } from './heatmap-chart-demo'
