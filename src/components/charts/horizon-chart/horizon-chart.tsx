'use client'
import { motion } from 'motion/react'
import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable } from '../core/chart'
import { areaPath } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import m from './horizon-chart.module.css'

export interface HorizonSeries {
  name: string
  values: number[]
}

export interface HorizonChartProps {
  /** One row per series, all with the same number of samples. */
  series?: HorizonSeries[]
  /** Card title, also the accessible name of the rows. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** One label per sample, such as a time of day. Read out under the cursor. */
  labels?: string[]
  /** Printed after every value. */
  suffix?: string
  /** Which way is good news for the change beside the headline. */
  goodDirection?: 'up' | 'down'
  loading?: boolean
  emptyLabel?: string
}

/* A day of half-hour CPU samples. The invoice batch at 14:30 pushes billing and the worker pool hard. */
const wave = (seed: number, base: number, spikeAt: number, spike: number) => {
  const r = seeded(seed)
  let v = base
  return Array.from({ length: 48 }, (_, j) => {
    const push = spike * Math.exp(-((j - spikeAt) ** 2) / 30)
    v = clamp(v + (r() - 0.5) * 16, 0, 100)
    return Math.round(clamp(v * 0.4 + base * 0.6 + push, 0, 100))
  })
}
const sample: HorizonSeries[] = [
  { name: 'gateway', values: wave(3, 34, 38, 34) },
  { name: 'auth', values: wave(7, 22, 18, 26) },
  { name: 'billing', values: wave(11, 24, 29, 58) },
  { name: 'exports', values: wave(27, 18, 33, 46) },
  { name: 'mailer', values: wave(31, 26, 20, 30) },
  { name: 'search', values: wave(15, 38, 36, 28) },
  { name: 'uploads', values: wave(35, 30, 24, 36) },
  { name: 'web', values: wave(23, 42, 40, 22) },
  { name: 'worker', values: wave(19, 28, 30, 66) },
]
const times = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)

const fill = (i: number, count: number) => `color-mix(in oklab, var(--series-1) ${Math.round(32 + (i / Math.max(1, count - 1)) * 68)}%, var(--surface))`

/** Folded area rows under a headline average: darker bands mean higher values, so many series fit in little height. One cursor reads every row at once. */
export function HorizonChart({ series = sample, title = 'CPU load by service', detail = 'Yesterday, in half-hour samples', labels = series === sample ? times : undefined, suffix = '%', goodDirection = 'down', loading = false, emptyLabel = 'No series to show' }: HorizonChartProps) {
  const [bands, setBands] = useState('3')
  const [at, setAt] = useState<number | null>(null)
  const [sort, setSort] = useState('name')
  const [keyboard, setKeyboard] = useState(false)
  const reduced = useReducedMotion()
  const uid = useId()
  const n = series[0]?.values.length ?? 0
  const empty = !n
  const max = Math.max(...series.flatMap((x) => x.values), 1)
  const top = suffix === '%' && max <= 100 ? 100 : max
  const count = Number(bands)
  const band = top / count
  const x = (j: number) => (j / Math.max(1, n - 1)) * 400
  const floor = (values: number[]) => values.map((_, j) => [x(j), 24] as [number, number])
  const layer = (values: number[], i: number) => areaPath(values.map((v, j) => [x(j), 24 - (clamp(v - i * band, 0, band) / band) * 24]), floor(values))
  const i = at !== null && at < n ? at : n - 1
  const when = (j: number) => labels?.[j] ?? `sample ${j + 1}`

  const point = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setKeyboard(false); setAt(clamp(Math.round(((e.clientX - r.left) / (r.width || 400)) * (n - 1)), 0, n - 1)) }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setAt(null)
    const next = e.key === 'ArrowLeft' ? (at ?? n) - 1 : e.key === 'ArrowRight' ? (at ?? n - 2) + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null
    if (next === null) return
    e.preventDefault()
    setKeyboard(true)
    setAt(clamp(next, 0, n - 1))
  }

  const peak = (values: number[]) => Math.max(...values)
  const rows = sort === 'peak' ? [...series].sort((a, b) => peak(b.values) - peak(a.values)) : sort === 'now' ? [...series].sort((a, b) => b.values[i] - a.values[i]) : series
  const mean = (j: number) => Math.round((series.reduce((sum, row) => sum + (row.values[j] ?? 0), 0) / (series.length || 1)) * 10) / 10
  const busiest = empty ? undefined : series.reduce((a, b) => (b.values[i] > a.values[i] ? b : a))
  const diff = empty ? 0 : Math.round((mean(i) - mean(0)) * 10) / 10
  const marks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * (n - 1)))

  return (
    <ChartCard
      title={title}
      detail={detail}
      actions={<SegmentedControl label="Bands" value={bands} onValueChange={setBands} options={['2', '3', '4'].map((v) => ({ value: v, label: `${v} bands` }))} />}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={empty ? 0 : mean(i)}
        decimals={1}
        suffix={suffix}
        change={empty || i === 0 ? null : { change: diff, text: `${diff > 0 ? '+' : ''}${diff}${suffix === '%' ? ' pts' : suffix}` }}
        goodDirection={goodDirection}
        caption={busiest ? `Average at ${when(i)}, since ${when(0)}. Busiest: ${busiest.name} at ${busiest.values[i]}${suffix}` : ''}
      />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={360} shape="rows" message={emptyLabel} /> : (
        <figure className={`${s.figure} ${m.figure}`} aria-label={title}>
          <div className={m.sort}>
            <span>Sort by</span>
            <SegmentedControl label="Sort rows" value={sort} onValueChange={setSort} options={[{ value: 'name', label: 'Name' }, { value: 'peak', label: 'Peak' }, { value: 'now', label: at === null ? 'Latest' : 'Cursor' }]} />
          </div>
          <div className={s.plot}>
            <div className={m.rows} tabIndex={0} role="group" aria-label={`${title}. Arrow keys move the cursor.`} onKeyDown={key} onBlur={() => setAt(null)} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setAt(null) }}>
              {rows.map((row, k) => (
                <motion.div key={row.name} layout={reduced ? false : 'position'} transition={transitions.layout} className={m.row} style={{ zIndex: rows.length - k }}>
                  <span className={m.name}>{row.name}</span>
                  <svg className={m.plot} viewBox="0 0 400 24" preserveAspectRatio="none" role="img" aria-label={`${row.name}, latest ${row.values[n - 1]}${suffix}, peak ${peak(row.values)}${suffix}`} onPointerMove={point} onPointerDown={point}>
                    <clipPath id={`${uid}-${k}`}><rect width="400" height="24" /></clipPath>
                    <g clipPath={`url(#${uid}-${k})`}>
                      {Array.from({ length: count }, (_, b) => <motion.path key={b} style={{ fill: fill(b, count) }} initial={reduced ? false : { d: areaPath(floor(row.values), floor(row.values)) }} animate={{ d: layer(row.values, b) }} transition={reduced ? { duration: 0 } : transitions.chart} />)}
                    </g>
                  </svg>
                  <span className={m.read}>{row.values[i]}{suffix}</span>
                </motion.div>
              ))}
            </div>
            <div className={m.track} aria-hidden="true">
              {at !== null && <motion.span className={m.cursor} initial={{ left: `${(i / Math.max(1, n - 1)) * 100}%` }} animate={{ left: `${(i / Math.max(1, n - 1)) * 100}%` }} transition={reduced || keyboard ? { duration: 0 } : transitions.glide} />}
            </div>
          </div>
          <div className={m.axis} aria-hidden="true">
            <span />
            <span className={m.times}>{marks.map((j, k) => <span key={k}>{labels?.[j] ?? j + 1}</span>)}</span>
            <span />
          </div>
          <ul className={m.key} aria-label="How to read the bands">
            {Array.from({ length: count }, (_, b) => (
              <li key={b}><i style={{ background: fill(b, count) }} aria-hidden="true" />{Math.round(b * band) + (b ? 1 : 0)} to {Math.round((b + 1) * band)}{suffix}</li>
            ))}
          </ul>
          <span className={s.srTable} role="status">{keyboard && at !== null ? `${when(i)}: ${series.map((row) => `${row.name} ${row.values[i]}${suffix}`).join(', ')}` : ''}</span>
          <DataTable caption={title} head={['Series', 'Latest', 'Peak']} rows={series.map((row) => [row.name, row.values[n - 1], peak(row.values)])} />
        </figure>
      )}
    </ChartCard>
  )
}

export { HorizonChartDemo } from './horizon-chart-demo'
