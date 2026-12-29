'use client'
import { motion } from 'motion/react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import styles from './ai-insight-card.module.css'

const HEIGHT = 156
/** Room above the lines for the numbered markers. */
const HEAD = 36
const EDGE = 12

export interface InsightMarker {
  key: string
  point: number
  show: boolean
  lit: boolean
}

export interface InsightChartProps {
  series: number[]
  previousSeries: number[]
  points: string[]
  legend: { current: string; previous: string }
  label: string
  format: (value: number) => string
  markers: InsightMarker[]
  /** Point held by a driver row, shown when the chart itself is not being read. */
  held: number | null
}

/** A smooth curve through the points that never overshoots them. */
function curve(points: [number, number][]) {
  if (points.length < 2) return ''
  const slopes = points.slice(1).map((p, i) => (p[1] - points[i][1]) / (p[0] - points[i][0]))
  const tangent = points.map((_, i) => {
    const a = slopes[i - 1] ?? slopes[0]
    const b = slopes[i] ?? slopes[slopes.length - 1]
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
  })
  return points.slice(1).reduce((d, p, i) => {
    const from = points[i]
    const step = (p[0] - from[0]) / 3
    return `${d} C${from[0] + step} ${from[1] + tangent[i] * step} ${p[0] - step} ${p[1] - tangent[i + 1] * step} ${p[0]} ${p[1]}`
  }, `M${points[0][0]} ${points[0][1]}`)
}

/** This period against the one before, with numbered markers over the days a driver shows. */
export function InsightChart({ series, previousSeries, points, legend, label, format, markers, held }: InsightChartProps) {
  const reduced = useReducedMotion()
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  const [scrub, setScrub] = useState<number | null>(null)

  useEffect(() => {
    const node = host.current
    if (!node) return
    const measure = () => setWidth(node.clientWidth || 560)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(node)
    return () => watch.disconnect()
  }, [])

  const n = series.length
  const all = [...series, ...previousSeries]
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const span = hi - lo || 1
  const x = (i: number) => EDGE + (n < 2 ? 0 : (i / (n - 1)) * (width - EDGE * 2))
  const y = (v: number) => HEAD + 8 + (1 - (v - lo) / span) * (HEIGHT - HEAD - 20)
  const now = curve(series.map((v, i) => [x(i), y(v)]))
  const was = curve(previousSeries.map((v, i) => [x(i), y(v)]))
  const active = scrub ?? held
  const readout = scrub === null ? '' : `${points[scrub]}: ${format(series[scrub])}, ${legend.previous.toLowerCase()} ${format(previousSeries[scrub])}`

  const onKey = (event: KeyboardEvent) => {
    const at = scrub ?? n - 1
    const to = event.key === 'ArrowRight' ? Math.min(n - 1, at + 1) : event.key === 'ArrowLeft' ? Math.max(0, at - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? n - 1 : event.key === 'Escape' ? null : undefined
    if (to === undefined) return
    event.preventDefault()
    setScrub(to)
  }
  const onPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' && event.buttons === 0) return
    const box = event.currentTarget.getBoundingClientRect()
    setScrub(Math.min(n - 1, Math.max(0, Math.round(((event.clientX - box.left - EDGE) / Math.max(1, box.width - EDGE * 2)) * (n - 1)))))
  }

  return (
    <div className={styles.chart}>
      <div
        ref={host}
        className={styles.plot}
        role="group"
        tabIndex={0}
        aria-label={`${label} chart. Use the arrow keys to read each day.`}
        onKeyDown={onKey}
        onBlur={() => setScrub(null)}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setScrub(null)}
      >
        <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} aria-hidden="true">
          <motion.path className={styles.lineWas} initial={false} animate={{ d: was }} transition={reduced ? transitions.instant : transitions.chart} />
          <motion.path
            key={width === 560 ? 'measure' : 'draw'}
            className={styles.lineNow}
            d={now}
            initial={reduced ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={reduced ? transitions.instant : transitions.chart}
          />
          {markers.map((m) => (
            <g key={m.key} className={styles.marker} data-show={m.show || undefined} data-lit={m.lit || undefined}>
              <line x1={x(m.point)} x2={x(m.point)} y1={HEAD - 8} y2={y(series[m.point] ?? lo) - 6} />
              <circle cx={x(m.point)} cy={y(series[m.point] ?? lo)} r={4} />
            </g>
          ))}
          {active !== null && (
            <g className={styles.cursor}>
              <line x1={x(active)} x2={x(active)} y1={HEAD - 8} y2={HEIGHT} />
              <circle className={styles.cursorWas} cx={x(active)} cy={y(previousSeries[active])} r={4} />
              <circle className={styles.cursorNow} cx={x(active)} cy={y(series[active])} r={5} />
            </g>
          )}
        </svg>
        {markers.map((m, i) => (
          <span key={m.key} className={styles.badge} data-show={m.show || undefined} data-lit={m.lit || undefined} aria-hidden="true" style={{ left: x(m.point) }}>
            {i + 1}
          </span>
        ))}
        {scrub !== null && (
          <div className={styles.tip} aria-hidden="true" data-flip={x(scrub) > width / 2 || undefined} style={{ left: x(scrub) }}>
            <span>{points[scrub]}</span>
            <strong>{format(series[scrub])}</strong>
            <span>{format(previousSeries[scrub])} {legend.previous.toLowerCase()}</span>
          </div>
        )}
      </div>
      <div className={styles.axis} aria-hidden="true">
        <span>{points[0]}</span>
        <span>{points[n - 1]}</span>
      </div>
      <span className={styles.sr} role="status">{readout}</span>
    </div>
  )
}
