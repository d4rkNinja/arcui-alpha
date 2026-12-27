'use client'
import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { motion } from 'motion/react'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { transitions } from '../design-system/motion/presets'
import { compact } from '../utilities/cx'
import { dayLabel, formatMetric, metricMeta } from './analytics-dashboard-data'
import type { MetricId } from './analytics-dashboard-data'
import styles from './analytics-dashboard-chart.module.css'

export interface MetricChartProps {
  /** Daily values to draw. */
  days: number[]
  /** Daily values of the previous period, drawn when compare is on. */
  before: number[]
  /** Day index of the first value, used for date labels. */
  start: number
  /** Which metric the values belong to. */
  metric: MetricId
  /** Draws the previous period as a dashed line. */
  compare: boolean
  /** Called with the first and last index of a span the user chose to zoom into. */
  onZoom: (first: number, last: number) => void
}

const W = 600
const H = 200

function niceTop(max: number): { top: number; step: number } {
  const target = (max * 1.15) / 3
  const exp = 10 ** Math.floor(Math.log10(target || 1))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * exp).find((s) => s >= target) ?? exp * 10
  return { top: Math.ceil((max * 1.15) / step) * step, step }
}

function smooth(points: { x: number; y: number }[]): string {
  return points.reduce((d, p, i, all) => {
    if (i === 0) return `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    const q = all[i - 1]
    const mid = ((q.x + p.x) / 2).toFixed(1)
    return `${d} C ${mid} ${q.y.toFixed(1)}, ${mid} ${p.y.toFixed(1)}, ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
  }, '')
}

function tick(metric: MetricId, v: number): string {
  if (metric === 'bounce') return `${v}%`
  if (metric === 'duration') return `${Math.round(v / 60)}m`
  return v === 0 ? '0' : compact(v)
}

/** One metric over time: hover or arrow keys inspect a day, drag or Shift with the arrows picks a span, Enter or release zooms. */
export function MetricChart({ days, before, start, metric, compare, onZoom }: MetricChartProps) {
  const reduced = useReducedMotion()
  const box = useRef<HTMLDivElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null)
  const [span, setSpan] = useState<{ from: number; to: number } | null>(null)
  const n = days.length
  const last = Math.max(0, n - 1)
  const peak = Math.max(...days, ...(compare ? before : []), 1)
  const { top, step } = niceTop(peak)
  const x = (i: number) => (n < 2 ? W / 2 : (i / last) * W)
  const y = (v: number) => H - (v / top) * H
  const points = days.map((v, i) => ({ x: x(i), y: y(v) }))
  const line = smooth(points)
  const area = `${line} L ${W} ${H} L 0 ${H} Z`
  const prior = compare ? smooth(before.map((v, i) => ({ x: x(i), y: y(v) }))) : ''
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const labelIdx = Array.from(new Set([0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * last))))
  const meta = metricMeta[metric]

  const indexAt = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect()
    if (!rect || rect.width === 0) return 0
    return Math.round(Math.min(1, Math.max(0, (clientX - rect.left) / rect.width)) * last)
  }
  const shown = span ?? drag
  const lo = shown ? Math.min(shown.from, shown.to) : 0
  const hi = shown ? Math.max(shown.from, shown.to) : 0
  const active = hover !== null && hover <= last ? hover : null

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const i = indexAt(e.clientX)
    setDrag({ from: i, to: i })
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const i = indexAt(e.clientX)
    setHover(i)
    if (drag) setDrag({ from: drag.from, to: i })
  }
  const onUp = () => {
    if (drag && Math.abs(drag.to - drag.from) >= 2) onZoom(Math.min(drag.from, drag.to), Math.max(drag.from, drag.to))
    setDrag(null)
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (dir) {
      e.preventDefault()
      const at = Math.min(last, Math.max(0, (hover ?? last) + dir))
      setHover(at)
      if (e.shiftKey) setSpan((s) => ({ from: s?.from ?? hover ?? last, to: at }))
      else setSpan(null)
    } else if (e.key === 'Enter' && span && Math.abs(span.to - span.from) >= 1) {
      e.preventDefault()
      onZoom(Math.min(span.from, span.to), Math.max(span.from, span.to))
      setSpan(null)
    } else if (e.key === 'Escape') {
      setSpan(null)
      setHover(null)
    } else if (e.key === 'Home') { e.preventDefault(); setHover(0) } else if (e.key === 'End') { e.preventDefault(); setHover(last) }
  }

  const pct = active === null ? 0 : n < 2 ? 50 : (active / last) * 100
  const flip = pct > 70
  const draw = reduced ? transitions.instant : transitions.chart

  return (
    <div className={styles.wrap}>
      <div className={styles.axis} aria-hidden="true">
        {ticks.map((t) => <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>{tick(metric, t)}</span>)}
      </div>
      <div
        ref={box}
        className={styles.plot}
        tabIndex={0}
        role="group"
        aria-roledescription="chart"
        aria-label={`${meta.label} for each day. Left and right arrows move between days. Hold Shift to mark a span, then press Enter to zoom in.`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={() => setDrag(null)}
        onPointerLeave={() => { if (!drag) setHover(null) }}
        onBlur={() => { setSpan(null); setHover(null) }}
        onKeyDown={onKey}
      >
        <svg className={styles.svg} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {ticks.map((t) => <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} className={styles.grid} vectorEffect="non-scaling-stroke" />)}
          {compare ? <motion.path className={styles.prior} fill="none" vectorEffect="non-scaling-stroke" initial={false} animate={{ d: prior }} transition={draw} /> : null}
          <motion.path key={`a${n}`} className={styles.area} initial={reduced ? false : { opacity: 0, d: area }} animate={{ opacity: 1, d: area }} transition={draw} />
          <motion.path key={`l${n}`} className={styles.line} fill="none" vectorEffect="non-scaling-stroke" initial={reduced ? false : { opacity: 0, d: line }} animate={{ opacity: 1, d: line }} transition={draw} />
          {shown && hi > lo ? <rect x={x(lo)} y="0" width={x(hi) - x(lo)} height={H} className={styles.selection} /> : null}
        </svg>
        {active !== null && !drag ? (
          <>
            <span className={styles.guide} style={{ left: `${pct}%` }} aria-hidden="true" />
            <span className={styles.dot} style={{ left: `${pct}%`, top: `${(points[active].y / H) * 100}%` }} aria-hidden="true" />
            <span className={flip ? `${styles.tip} ${styles.tipLeft}` : styles.tip} style={{ left: `${pct}%` }} aria-hidden="true">
              <span className={styles.tipDay}>{dayLabel(start + active)}</span>
              <span className={styles.tipValue}>{formatMetric(metric, days[active])}</span>
              {compare && before[active] !== undefined ? <span className={styles.tipPrior}>Previous {formatMetric(metric, before[active])}</span> : null}
            </span>
          </>
        ) : null}
        <span className={styles.srOnly} role="status">
          {active === null ? '' : `${dayLabel(start + active)}: ${formatMetric(metric, days[active])}`}
          {span && span.from !== span.to ? `. Marked ${dayLabel(start + lo)} to ${dayLabel(start + hi)}. Press Enter to zoom in.` : ''}
        </span>
      </div>
      <div className={styles.dates} aria-hidden="true">
        {labelIdx.map((i) => <span key={i} style={{ left: `${(i / (last || 1)) * 100}%` }}>{dayLabel(start + i)}</span>)}
      </div>
    </div>
  )
}
