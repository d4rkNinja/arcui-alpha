'use client'
import { motion } from 'motion/react'
import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable } from '../core/chart'
import { areaPath } from '../core/scale'
import m from './horizon-chart.module.css'

const sample = ['api', 'auth', 'billing', 'search', 'worker', 'web'].map((name, k) => { const r = seeded(k + 31); let v = 40; return { name, values: Array.from({ length: 48 }, () => (v = clamp(v + (r() - 0.5) * 24, 0, 100))) } })

/** Folded area rows: darker bands mean higher values, so many series fit in little height. One cursor reads every row at once. */
export function HorizonChart({ series = sample, title = 'Load by service', loading = false, emptyLabel = 'No series to show' }: { series?: { name: string; values: number[] }[]; title?: string; loading?: boolean; emptyLabel?: string }) {
  const [bands, setBands] = useState('3')
  const [at, setAt] = useState<number | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const reduced = useReducedMotion()
  const uid = useId()
  const n = series[0]?.values.length ?? 0
  const max = Math.max(...series.flatMap((x) => x.values), 1)
  const count = Number(bands)
  const band = max / count
  const layer = (values: number[], i: number) => areaPath(values.map((v, j) => [(j / Math.max(1, n - 1)) * 400, 24 - (clamp(v - i * band, 0, band) / band) * 24]), values.map((_, j) => [(j / Math.max(1, n - 1)) * 400, 24]))
  const point = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setKeyboard(false); setAt(clamp(Math.round(((e.clientX - r.left) / (r.width || 400)) * (n - 1)), 0, n - 1)) }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setAt(null)
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (d) { e.preventDefault(); setKeyboard(true); setAt(clamp((at ?? n - 1) + (at === null ? 0 : d), 0, n - 1)) }
  }

  if (loading || !n) return <figure className={s.figure} aria-label={title} aria-busy={loading || undefined}><ChartState state={loading ? 'loading' : 'empty'} height={192} shape="rows" message={emptyLabel} /></figure>

  return (
    <figure className={s.figure} aria-label={title}>
      <div className={s.toolbar}>
        <span className={s.muted} aria-live="polite">{at === null ? `Latest of ${n} samples` : `Sample ${at + 1} of ${n}`}</span>
        <SegmentedControl label="Bands" value={bands} onValueChange={setBands} options={['2', '3', '4'].map((v) => ({ value: v, label: `${v} bands` }))} />
      </div>
      <div className={s.plot}>
        <div className={m.rows} tabIndex={0} role="group" aria-label={`${title}. Arrow keys move the cursor.`} onKeyDown={key} onBlur={() => setAt(null)} onPointerLeave={() => setAt(null)}>
          {series.map((x, k) => (
            <div key={x.name} className={m.row}>
              <span className={m.name}>{x.name}</span>
              <svg className={m.plot} viewBox="0 0 400 24" preserveAspectRatio="none" role="img" aria-label={`${x.name}, latest ${Math.round(x.values[n - 1])}, peak ${Math.round(Math.max(...x.values))}`} onPointerMove={point}>
                <clipPath id={`${uid}-${k}`}><rect width="400" height="24" /></clipPath>
                <g className={s.wipe} clipPath={`url(#${uid}-${k})`}>{Array.from({ length: count }, (_, i) => <motion.path key={i} fill="var(--series-1)" fillOpacity={1 / count + 0.1} initial={false} animate={{ d: layer(x.values, i) }} transition={reduced ? { duration: 0 } : transitions.chart} />)}</g>
              </svg>
              <span className={m.read}>{Math.round(x.values[at ?? n - 1])}</span>
            </div>
          ))}
        </div>
        <div className={m.track} aria-hidden="true">
          {at !== null && <motion.span className={m.cursor} initial={{ left: `${(at / Math.max(1, n - 1)) * 100}%` }} animate={{ left: `${(at / Math.max(1, n - 1)) * 100}%` }} transition={reduced || keyboard ? { duration: 0 } : transitions.glide} />}
        </div>
      </div>
      <DataTable caption={title} head={['Series', 'Latest', 'Peak']} rows={series.map((x) => [x.name, Math.round(x.values[n - 1]), Math.round(Math.max(...x.values))])} />
    </figure>
  )
}

export { HorizonChartDemo } from './horizon-chart-demo'
