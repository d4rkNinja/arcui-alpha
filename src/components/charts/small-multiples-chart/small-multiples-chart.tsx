'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import { ChartState, chartStyles as s, DataTable } from '../core/chart'
import { areaPath, linePath } from '../core/scale'
import m from './small-multiples-chart.module.css'

const sample = ['Europe', 'Asia', 'Americas', 'Africa', 'Oceania', 'Online'].map((name, k) => { const r = seeded(k + 2); let v = 20 + k * 12; return { name, values: Array.from({ length: 16 }, () => Math.round((v = clamp(v + (r() - 0.45) * 14, 2, 140)))) } })

/** A trellis that reads as one chart: shared or independent scale, one cursor across every panel, change since the start and sorting. */
export function SmallMultiplesChart({ panels = sample, title = 'Sales by region', loading = false, emptyLabel = 'No panels to show' }: { panels?: { name: string; values: number[] }[]; title?: string; loading?: boolean; emptyLabel?: string }) {
  const [shared, setShared] = useState(true)
  const [sort, setSort] = useState('name')
  const [at, setAt] = useState<number | null>(null)
  const reduced = useReducedMotion()
  const n = panels[0]?.values.length ?? 0
  if (loading || !n) return <figure className={s.figure} aria-label={title} aria-busy={loading || undefined}><ChartState state={loading ? 'loading' : 'empty'} height={192} shape="cells" message={emptyLabel} /></figure>

  const globalMax = Math.max(1, ...panels.flatMap((p) => p.values))
  const ordered = [...panels].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b.values[n - 1] - a.values[n - 1]))
  const x = (i: number) => (i / Math.max(1, n - 1)) * 140
  const point = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(clamp(Math.round(((e.clientX - r.left) / (r.width || 140)) * (n - 1)), 0, n - 1)) }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setAt(null)
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (d) { e.preventDefault(); setAt(clamp((at ?? n - 1) + (at === null ? 0 : d), 0, n - 1)) }
  }
  return (
    <figure className={s.figure} aria-label={title}>
      <div className={m.controls}>
        <SegmentedControl label="Sort" value={sort} onValueChange={setSort} options={[{ value: 'name', label: 'Name' }, { value: 'latest', label: 'Latest' }]} />
        <Switch label="Shared scale" checked={shared} onCheckedChange={setShared} />
      </div>
      <div className={m.grid} tabIndex={0} role="group" aria-label={`${title}. Arrow keys move the cursor across every panel.`} onKeyDown={key} onBlur={(e) => e.target === e.currentTarget && setAt(null)} onPointerLeave={() => setAt(null)}>
        {ordered.map((p) => {
          const max = shared ? globalMax : Math.max(1, ...p.values)
          const y = (v: number) => 52 - (v / max) * 48
          const pts = p.values.map((v, i) => [x(i), y(v)] as [number, number])
          const now = p.values[at ?? n - 1]
          const change = now - p.values[0]
          return (
            <motion.div layout={!reduced} key={p.name} className={m.panel} transition={transitions.layout}>
              <div className={m.head}><span className={m.name}>{p.name}</span><span className={s.delta} data-tone={change > 0 ? 'up' : change < 0 ? 'down' : undefined}>{change > 0 ? '+' : ''}{change}</span></div>
              <span className={m.value}>{now}</span>
              <svg className={m.plot} viewBox="0 0 140 56" preserveAspectRatio="none" role="img" aria-label={`${p.name}: latest ${p.values[n - 1]}`} onPointerMove={point}>
                <g className={s.wipe}>
                  <motion.path className={m.area} initial={false} animate={{ d: areaPath(pts, pts.map(([px]) => [px, 56])) }} transition={reduced ? { duration: 0 } : transitions.chart} />
                  <motion.path className={m.line} initial={false} animate={{ d: linePath(pts) }} transition={reduced ? { duration: 0 } : transitions.chart} />
                </g>
                {at !== null && <line className={m.cursor} x1={x(at)} x2={x(at)} y1="0" y2="56" />}
                <path className={m.dot} d={`M${pts[at ?? n - 1][0]},${pts[at ?? n - 1][1]}h0`} />
              </svg>
            </motion.div>
          )
        })}
      </div>
      <span className={s.muted} aria-live="polite">{at === null ? `Latest of ${n} points, change since the first` : `Point ${at + 1} of ${n}`}</span>
      <DataTable caption={title} head={['Panel', 'First', 'Latest']} rows={panels.map((p) => [p.name, p.values[0], p.values[n - 1]])} />
    </figure>
  )
}

export { SmallMultiplesChartDemo } from './small-multiples-chart-demo'
