'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, compact } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import type { Series } from '../core/cartesian'
import { ChartState, ChartSync, chartStyles as s, DataTable, Legend, Tooltip, TooltipBody, useHidden, useHoverIndex, useWidth } from '../core/chart'
import { areaPath, linear, linePath, niceTicks } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import m from './comparison-chart.module.css'

export { ComparisonChartDemo } from './comparison-chart-demo'

export interface ComparisonChartProps {
  /** One label per point. */
  labels?: string[]
  /** The period being judged, drawn solid. */
  current?: Series
  /** What it is compared with, drawn dashed. */
  previous?: Series
  /** Card title, also the accessible name of the plot. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** Printed before every value, such as a currency sign. */
  prefix?: string
  /** Which way is good news. Sets the tone of the change and the difference bars. */
  goodDirection?: 'up' | 'down'
  /** Show a skeleton in place of the plot. */
  loading?: boolean
  /** Message when there is nothing to plot. */
  emptyLabel?: string
}

const sampleLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const sampleCurrent: Series = { name: '2025', values: [42100, 39800, 48600, 46200, 53400, 58100, 55300, 61200, 66800, 71400, 69900, 78300] }
const samplePrevious: Series = { name: '2024', values: [36500, 37200, 41800, 47900, 49100, 51600, 56800, 54300, 58700, 62100, 64500, 69800] }

const PLOT = 232
const DIFF = 72
const HEIGHT = PLOT + 32 + DIFF + 28

/** Current against previous on one axis, with the gap for every point drawn underneath. Read it by point, as a running total or indexed to the first point. */
export function ComparisonChart(props: ComparisonChartProps) {
  return (
    <ChartSync>
      <Comparison {...props} />
    </ChartSync>
  )
}

function Comparison({ labels = sampleLabels, current = sampleCurrent, previous = samplePrevious, title = 'Revenue', detail = 'Monthly invoiced revenue against the year before', prefix = '$', goodDirection = 'up', loading = false, emptyLabel = 'Nothing to compare yet' }: ComparisonChartProps) {
  const [ref, width] = useWidth()
  const reduced = useReducedMotion()
  const { hidden, toggle } = useHidden()
  const [hover, setHover] = useHoverIndex()
  const [mode, setMode] = useState('value')
  const [keyboard, setKeyboard] = useState(false)
  const count = Math.min(labels.length, current.values.length, previous.values.length)
  const empty = count === 0

  const shape = (values: number[]) => {
    const cut = values.slice(0, count)
    if (mode === 'total') return cut.map((_, i) => cut.slice(0, i + 1).reduce((a, b) => a + b, 0))
    if (mode === 'index') return cut.map((v) => Math.round((v / (cut[0] || 1)) * 100))
    return cut
  }
  const now = shape(current.values)
  const before = shape(previous.values)
  const gaps = now.map((v, i) => v - before[i])
  const unit = mode === 'index' ? '' : prefix
  const format = (v: number) => `${unit}${v.toLocaleString('en-US')}`
  const signed = (v: number) => `${v > 0 ? '+' : v < 0 ? '\u2212' : ''}${unit}${compact(Math.abs(v))}`
  const good = (v: number) => (v > 0 === (goodDirection === 'up') ? 'up' : 'down')

  const lines = [
    { name: previous.name, color: previous.color ?? 'var(--text-muted)', dashed: true, values: before },
    { name: current.name, color: current.color ?? 'var(--series-1)', dashed: false, values: now },
  ]
  const shown = lines.filter((line) => !hidden.includes(line.name))
  const all = (shown.length ? shown : lines).flatMap((line) => line.values)
  const ticks = niceTicks(Math.min(0, ...all), Math.max(1, ...all))
  const tick = (t: number) => `${unit}${compact(t)}`
  const left = Math.max(...ticks.map((t) => tick(t).length), 3) * 7 + 12
  const inner = Math.max(10, width - left - 8)
  const slot = inner / Math.max(1, count)
  const x = (i: number) => left + slot * (i + 0.5)
  const y = linear(ticks[0], ticks[ticks.length - 1], PLOT - 4, 8)
  // The zero line splits the strip by how far gaps reach each way, so the bars use all of it.
  const rise = Math.max(0, ...gaps)
  const fall = Math.max(0, ...gaps.map((g) => -g))
  const perUnit = DIFF / (rise + fall || 1)
  const diffTop = PLOT + 32
  const zero = diffTop + (rise + fall ? rise * perUnit : DIFF)
  const bar = Math.min(22, Math.max(3, slot * 0.56))
  const every = Math.max(1, Math.ceil((Math.max(3, ...labels.map((l) => l.length)) * 7 + 14) / slot))
  const at = hover !== null && hover >= 0 && hover < count ? hover : null
  const morph = reduced ? { duration: 0 } : transitions.chart
  const travel = reduced || keyboard ? { duration: 0 } : transitions.glide

  const sum = (values: number[]) => values.slice(0, count).reduce((a, b) => a + b, 0)
  const i = at ?? count - 1
  const overall = at === null && mode !== 'index'
  const value = empty ? 0 : overall ? sum(current.values) : now[i]
  const against = empty ? 0 : overall ? sum(previous.values) : before[i]
  const caption = empty ? '' : overall ? `${labels[0]} to ${labels[count - 1]} ${current.name}, against ${format(against)} in ${previous.name}` : mode === 'total' ? `By ${labels[i]} ${current.name}, against ${format(against)}` : mode === 'index' ? `${labels[i]} ${current.name} with ${labels[0]} as 100, against ${against}` : `${labels[i]} ${current.name}, against ${format(against)} in ${previous.name}`

  const point = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    setKeyboard(false)
    setHover(clamp(Math.floor((((e.clientX - b.left) / (b.width || width)) * width - left) / slot), 0, count - 1))
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setHover(null)
    const next = e.key === 'ArrowLeft' ? (at ?? count) - 1 : e.key === 'ArrowRight' ? (at ?? -1) + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : null
    if (next === null) return
    e.preventDefault()
    setKeyboard(true)
    setHover(clamp(next, 0, count - 1))
  }

  return (
    <ChartCard
      title={title}
      detail={detail}
      actions={<SegmentedControl label="Scale" value={mode} onValueChange={setMode} options={[{ value: 'value', label: 'Monthly' }, { value: 'total', label: 'Running total' }, { value: 'index', label: 'Indexed' }]} />}
    >
      <ChartHeadline loading={loading} empty={empty} value={value} prefix={unit} change={empty ? null : percentChange(value, against)} goodDirection={goodDirection} caption={caption} />
      <figure className={s.figure} aria-busy={loading || undefined}>
        {!empty && <Legend items={[...lines].reverse().map((line) => ({ name: line.name, color: line.color, dashed: line.dashed }))} hidden={hidden} onToggle={toggle} />}
        <div ref={ref} className={s.plot}>
          {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={HEIGHT} message={emptyLabel} /> : (
            <>
              <svg className={`${s.svg} ${m.svg}`} viewBox={`0 0 ${width} ${HEIGHT}`} role="application" aria-label={`${title}. Arrow keys inspect points.`} tabIndex={0}
                onKeyDown={key} onBlur={() => setHover(null)} onPointerDown={point} onPointerMove={point} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setHover(null) }}>
                <AnimatePresence initial={false}>
                  {ticks.map((t) => (
                    // A tick that has to move is replaced, so labels never travel through one another.
                    <motion.g key={`${t}:${Math.round(y(t))}`} initial={{ opacity: 0, y: y(t) }} animate={{ opacity: 1, y: y(t) }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.instant }} transition={morph}>
                      <line className={t === ticks[0] ? s.baseline : s.grid} x1={left} x2={width - 8} />
                      <text className={s.axis} x={left - 8} dy="0.32em" textAnchor="end">{tick(t)}</text>
                    </motion.g>
                  ))}
                </AnimatePresence>
                {at !== null && <motion.rect className={s.band} rx="6" y="4" width={slot} height={HEIGHT - 28} initial={{ x: x(at) - slot / 2 }} animate={{ x: x(at) - slot / 2 }} transition={travel} />}
                <g className={s.wipe}>
                  <AnimatePresence initial={false}>
                    {shown.map((line) => {
                      const points = line.values.map((v, j) => [x(j), y(v)] as [number, number])
                      return (
                        <motion.g key={line.name} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={reduced ? { duration: 0 } : transitions.enter}>
                          {!line.dashed && <motion.path fill={line.color} fillOpacity="0.1" initial={false} animate={{ d: areaPath(points, points.map(([px]) => [px, y(ticks[0])] as [number, number])) }} transition={morph} />}
                          <motion.path fill="none" stroke={line.color} strokeWidth={line.dashed ? 1.75 : 2.25} strokeDasharray={line.dashed ? '4 5' : undefined} strokeLinejoin="round" strokeLinecap="round" initial={false} animate={{ d: linePath(points) }} transition={morph} />
                        </motion.g>
                      )
                    })}
                  </AnimatePresence>
                </g>
                {/* One period has no line to draw, so each series keeps a mark. */}
          {count === 1 && at === null && shown.map((line) => <circle key={line.name} cx={x(0)} cy={y(line.values[0]!)} r="4" fill="var(--surface)" stroke={line.color} strokeWidth="2" />)}
          {at !== null && shown.map((line) => <motion.circle key={line.name} r="4.5" fill="var(--surface)" stroke={line.color} strokeWidth="2" initial={{ cx: x(at), cy: y(line.values[at]) }} animate={{ cx: x(at), cy: y(line.values[at]) }} transition={travel} />)}
                <text className={s.axis} x={left} y={diffTop - 10}>Difference</text>
                {gaps.map((gap, j) => {
                  const size = Math.abs(gap) * perUnit
                  return <motion.rect key={labels[j]} className={m.gap} data-tone={good(gap)} data-dim={(at !== null && at !== j) || undefined} rx="3" width={bar} x={x(j) - bar / 2} initial={{ y: zero, height: 0 }} animate={{ y: gap >= 0 ? zero - size : zero, height: size }} transition={morph} />
                })}
                <line className={s.baseline} x1={left} x2={width - 8} y1={zero} y2={zero} />
                {labels.slice(0, count).map((label, j) => (count - 1 - j) % every === 0 && (
                  <text key={label} className={at === j ? s.value : s.axis} x={x(j)} y={HEIGHT - 6} textAnchor="middle">{label}</text>
                ))}
              </svg>
              <Tooltip show={at !== null} x={at === null ? 0 : x(at) + (x(at) > width / 2 ? -slot / 2 : slot / 2)} width={width} instant={keyboard}>
                {at !== null && (
                  <TooltipBody
                    title={labels[at]}
                    rows={[...shown].reverse().map((line) => ({ name: line.name, color: line.color, dashed: line.dashed, value: format(line.values[at]) })).concat({ name: 'Difference', color: '', dashed: false, value: signed(gaps[at]) })}
                  />
                )}
              </Tooltip>
            </>
          )}
        </div>
        <DataTable caption={title} head={['Point', current.name, previous.name, 'Difference']} rows={labels.slice(0, count).map((label, j) => [label, now[j], before[j], gaps[j]])} />
      </figure>
    </ChartCard>
  )
}
