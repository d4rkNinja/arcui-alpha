'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { clamp, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import { ChartState, chartStyles as s, DataTable } from '../core/chart'
import { MorphPath } from '../core/morph'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import m from './small-multiples-chart.module.css'

/* Name, first week, weekly growth, size and timing of the swing. */
const regions: [string, number, number, number, number][] = [['Europe', 1240, 24, 120, 0], ['North America', 1610, 19, 90, 2], ['Asia Pacific', 860, 46, 110, 4], ['Latin America', 990, 8, 150, 1], ['Middle East', 1180, -22, 90, 3], ['Africa', 640, 27, 100, 5]]
const sample = regions.map(([name, start, step, swing, phase], k) => { const r = seeded(k + 4); return { name, values: Array.from({ length: 16 }, (_, i) => Math.round(start + step * i + Math.sin(i * 0.8 + phase) * swing + (r() - 0.5) * swing * 0.8)) } })
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const sampleLabels = Array.from({ length: 16 }, (_, i) => day.format(Date.UTC(2026, 5, 1 + i * 7)))
const grouped = new Intl.NumberFormat('en-US')

export interface SmallMultiplesChartProps {
  /** One panel per group, each with the same number of points. */
  panels?: { name: string; values: number[] }[]
  /** Card title. Also names the chart for assistive technology. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** A name for each point, such as a date. Points are numbered when left out. */
  labels?: string[]
  /** Range switch options, each the number of latest points to show. Fewer than two hides the switch. */
  ranges?: number[]
  /** What one point is, such as "week". Names the range switch options. */
  period?: string
  /** Formats panel values, the headline and the table. */
  formatValue?: (value: number) => string
  loading?: boolean
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
}

function Change({ now, before }: { now: number; before: number | undefined }) {
  const change = percentChange(now, before)
  if (!change) return null
  const Arrow = change.change > 0 ? ArrowUpRight : change.change < 0 ? ArrowDownRight : Minus
  return (
    <span className={m.change} data-tone={change.change > 0 ? 'up' : change.change < 0 ? 'down' : undefined}>
      <Arrow size={iconSize.sm} aria-hidden="true" />
      {change.text}
    </span>
  )
}

/** A trellis that reads as one chart: a total that follows one cursor across every panel, a shared or independent scale and sorting. */
export function SmallMultiplesChart({ panels = sample, title = 'Weekly active teams', detail = panels === sample ? 'By region' : undefined, labels = panels === sample ? sampleLabels : undefined, ranges = [8, 16], period = 'week', formatValue = (v) => grouped.format(v), loading = false, emptyLabel = 'No panels to show', className }: SmallMultiplesChartProps) {
  const [shared, setShared] = useState(true)
  const [sort, setSort] = useState('name')
  const [hover, setAt] = useState<number | null>(null)
  const reduced = useReducedMotion()
  const points = panels[0]?.values.length ?? 0
  const options = ranges.filter((count) => count <= points)
  const [range, setRange] = useState(() => String(options[options.length - 1] ?? points))
  const n = options.length > 1 ? Math.min(Number(range), points) : points
  const from = points - n
  const empty = !n
  const at = hover === null || hover >= n ? null : hover
  const index = at ?? n - 1
  const name = (i: number) => labels?.[from + i] ?? `Point ${i + 1}`
  const shown = panels.map((p) => ({ name: p.name, values: p.values.slice(from) }))
  const total = (i: number) => shown.reduce((sum, p) => sum + (p.values[i] ?? 0), 0)

  const globalMax = Math.max(1, ...shown.flatMap((p) => p.values))
  const ordered = [...shown].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : (b.values[n - 1] ?? 0) - (a.values[n - 1] ?? 0)))
  const x = (i: number) => (i / Math.max(1, n - 1)) * 140
  const point = (e: PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); setAt(clamp(Math.round(((e.clientX - r.left) / (r.width || 140)) * (n - 1)), 0, n - 1)) }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return setAt(null)
    const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: n - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    setAt(clamp(next, 0, n - 1))
  }
  return (
    <ChartCard
      title={title}
      detail={detail}
      className={className}
      actions={options.length > 1 && <SegmentedControl label={`${title} range`} value={range} onValueChange={(v) => { setRange(v); setAt(null) }} options={options.map((count) => ({ value: String(count), label: `${count} ${period}s` }))} />}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={empty ? 0 : total(index)}
        text={empty ? undefined : formatValue(total(index))}
        change={empty || index === 0 ? null : percentChange(total(index), total(0))}
        caption={empty ? undefined : index === 0 ? `All panels, ${name(0)}` : `All panels, ${name(index)}, compared with ${name(0)}`}
      />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={256} shape="line" message={emptyLabel} /> : (
        <>
          <div className={m.grid} tabIndex={0} role="group" aria-label={`${title}. Arrow keys move the cursor across every panel.`} onKeyDown={key} onBlur={(e) => e.target === e.currentTarget && setAt(null)} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
            {ordered.map((p) => {
              const max = shared ? globalMax : Math.max(1, ...p.values)
              const min = shared ? 0 : Math.min(...p.values) * 0.9
              const y = (v: number) => 62 - ((v - min) / Math.max(1, max - min)) * 58
              const pts = p.values.map((v, i) => [x(i), y(v)] as [number, number])
              const now = p.values[index] ?? 0
              return (
                <motion.div layout={reduced ? false : 'position'} key={p.name} className={m.panel} transition={transitions.layout}>
                  <span className={m.name}>{p.name}</span>
                  <span className={m.figure}>
                    <span className={m.value}>{formatValue(now)}</span>
                    <Change now={now} before={index > 0 ? p.values[0] : undefined} />
                  </span>
                  <svg className={m.plot} viewBox="0 0 140 64" preserveAspectRatio="none" role="img" aria-label={`${p.name}: latest ${formatValue(p.values[n - 1] ?? 0)}`} onPointerMove={point} onPointerDown={point}>
                    <line className={m.base} x1="0" x2="140" y1="63.5" y2="63.5" />
                    <g className={s.wipe}>
                      <MorphPath className={m.area} points={pts} base={pts.map(([px]) => [px, 64])} />
                      <MorphPath className={m.line} points={pts} />
                    </g>
                    {at !== null && <line className={m.cursor} x1={x(at)} x2={x(at)} y1="0" y2="64" />}
                    {/* The dot travels with its line on a range or scale change, and keeps up with the cursor while reading. */}
                    {pts[index] && <motion.path className={m.dot} initial={false} animate={{ d: `M${pts[index][0]},${pts[index][1]}h0` }} transition={reduced || at !== null ? { duration: 0 } : transitions.chart} />}
                  </svg>
                </motion.div>
              )
            })}
          </div>
          <div className={m.controls}>
            <SegmentedControl label="Sort" value={sort} onValueChange={setSort} options={[{ value: 'name', label: 'Name' }, { value: 'latest', label: 'Latest' }]} />
            <Switch label="Shared scale" checked={shared} onCheckedChange={setShared} />
          </div>
        </>
      )}
      <span className={s.srTable} aria-live="polite">{at === null ? '' : `${name(at)}: ${formatValue(total(at))}`}</span>
      <DataTable caption={title} head={['Panel', 'First', 'Latest']} rows={shown.map((p) => [p.name, formatValue(p.values[0] ?? 0), formatValue(p.values[n - 1] ?? 0)])} />
    </ChartCard>
  )
}

export { SmallMultiplesChartDemo } from './small-multiples-chart-demo'
