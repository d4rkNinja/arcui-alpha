'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus, Pause, Play } from 'lucide-react'
import { useInterval } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Pill } from '../../kit/kit'
import { ChartState, chartStyles } from '../core/chart'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import styles from './streaming-chart.module.css'

function LiveDelta({ change, goodDirection = 'up' }: { change: number; goodDirection?: 'up' | 'down' }) {
  const Arrow = change === 0 ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <Pill tone={change === 0 ? 'neutral' : change > 0 === (goodDirection === 'up') ? 'success' : 'danger'}>
      <Arrow size={iconSize.sm} aria-hidden="true" />
      {`${change > 0 ? '+' : ''}${change}% vs average`}
    </Pill>
  )
}

export interface StreamPoint {
  /** Time of the reading in milliseconds, ascending. */
  t: number
  /** Measured value. */
  value: number
  /** A short tag flags the reading as out of the ordinary. */
  anomaly?: string
}

export interface StreamingChartProps {
  /** Readings in ascending time, newest last. Leave it out to run the sample press feed. */
  points?: StreamPoint[]
  /** Card title. */
  title?: string
  /** One line about what the readings are. */
  description?: string
  /** What is measured. Names the chart, the readout and the table. */
  label?: string
  /** Unit written after values. */
  unit?: string
  /** Span of time first on screen, in milliseconds. */
  windowMs?: number
  /** Range switch options in milliseconds. Fewer than two hides the switch. */
  windows?: number[]
  /** Which way is good news for the change against the average in view. */
  goodDirection?: 'up' | 'down'
  /** Usual gap between readings in milliseconds. The view trails the newest reading by this much. */
  interval?: number
  /** Plot height in pixels. */
  height?: number
  /** Formats values in the readout, tooltip and table. */
  formatValue?: (value: number) => string
  /** Formats times in the tooltip and table. */
  formatTime?: (t: number) => string
  /** Controlled hold. */
  paused?: boolean
  /** Starting hold when uncontrolled. */
  defaultPaused?: boolean
  /** Called when the stream button or Space switches the hold. */
  onPausedChange?: (paused: boolean) => void
  /** Hold the view while the pointer rests on the plot. */
  pauseOnHover?: boolean
  /** Fixed floor of the value axis. */
  min?: number
  /** Fixed ceiling of the value axis. */
  max?: number
  /** Text shown before the first reading. */
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

const AXIS = 40
const BOTTOM = 26
const STEP = 500
const SURGE = [232, 318, 412, 396, 224]
/** The sample feed starts in the early afternoon, so clock times read like a real log. */
const SAMPLE_START = 14 * 3600_000

/** Deterministic noise in [-1, 1] for a reading index. */
const wobble = (i: number) => Math.sin(i * 1.7) * 0.6 + Math.sin(i * 0.53 + 1) * 0.4

/** Sample p95 latency: a slow drift with ripples, one surge in view and a rare later timeout. */
function simulate(i: number, surgeAt: number): StreamPoint {
  const base = 156 + Math.sin(i / 23) * 18 + wobble(i) * 7
  const offset = i - surgeAt
  const surge = offset >= 0 && offset < SURGE.length ? SURGE[offset] : null
  const later = i > 260 && i % 53 === 0
  const value = Math.round(later ? 372 + wobble(i) * 24 : surge ?? base)
  const anomaly = later ? 'Timeout' : offset === 2 ? 'Spike' : undefined
  return { t: i * STEP, value, anomaly }
}

const initialSim = () => Array.from({ length: 241 }, (_, i) => simulate(i, 205))
/** Monotone cubic path through screen points, so the line never overshoots a reading. */
function smooth(pts: Array<[number, number]>): string {
  const n = pts.length
  if (n === 0) return ''
  if (n === 1) return `M${pts[0][0]},${pts[0][1]}`
  const dx: number[] = []
  const m: number[] = []
  for (let i = 0; i < n - 1; i++) {
    dx.push(pts[i + 1][0] - pts[i][0])
    m.push((pts[i + 1][1] - pts[i][1]) / (dx[i] || 1))
  }
  const tan: number[] = [m[0]]
  for (let i = 1; i < n - 1; i++) tan.push(m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2)
  tan.push(m[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (m[i] === 0) { tan[i] = 0; tan[i + 1] = 0; continue }
    const a = tan[i] / m[i]
    const b = tan[i + 1] / m[i]
    const s = a * a + b * b
    if (s > 9) { const k = 3 / Math.sqrt(s); tan[i] = k * a * m[i]; tan[i + 1] = k * b * m[i] }
  }
  let d = `M${pts[0][0]},${pts[0][1]}`
  for (let i = 0; i < n - 1; i++) {
    const h = dx[i] / 3
    d += `C${pts[i][0] + h},${pts[i][1] + tan[i] * h} ${pts[i + 1][0] - h},${pts[i + 1][1] - tan[i + 1] * h} ${pts[i + 1][0]},${pts[i + 1][1]}`
  }
  return d
}

const niceStep = (span: number) => {
  const raw = span / 3
  const pow = 10 ** Math.floor(Math.log10(raw))
  const f = raw / pow
  return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * pow
}

const pad2 = (n: number) => String(n).padStart(2, '0')
const clock = (t: number) => { const s = Math.floor(t / 1000); return `${pad2(Math.floor(s / 3600) % 24)}:${pad2(Math.floor(s / 60) % 60)}:${pad2(s % 60)}` }

/** Value at time `at`, linearly interpolated between neighbouring readings. */
function valueAt(data: StreamPoint[], at: number): number {
  let lo = 0
  let hi = data.length - 1
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (data[mid].t <= at) lo = mid; else hi = mid }
  const a = data[lo]
  const b = data[hi]
  if (at <= a.t || b.t === a.t) return a.value
  if (at >= b.t) return b.value
  return a.value + ((b.value - a.value) * (at - a.t)) / (b.t - a.t)
}

function domainFor(data: StreamPoint[], view: number, windowMs: number, min?: number, max?: number): [number, number] {
  let lo = Infinity
  let hi = -Infinity
  for (const p of data) if (p.t >= view - windowMs - 1 && p.t <= view + 1) { lo = Math.min(lo, p.value); hi = Math.max(hi, p.value) }
  if (!Number.isFinite(lo)) { lo = 0; hi = 1 }
  if (data.length) hi = Math.max(hi, valueAt(data, view))
  const autoLo = Math.max(0, lo * 0.4)
  const autoHi = hi * 1.35
  return [min ?? autoLo, max ?? Math.max(autoHi, autoLo + 1)]
}

/** A live line that scrolls as readings arrive, holds still to be read, and marks every flagged reading. */
export function StreamingChart({
  points,
  title = 'API latency',
  description = 'p95 on the checkout service',
  label = 'Latency',
  unit = 'ms',
  windowMs: initialWindow = 30000,
  windows = [30000, 60000, 120000],
  goodDirection = 'down',
  interval = STEP,
  height = 240,
  formatValue = (v: number) => String(Math.round(v)),
  formatTime = points ? clock : (t: number) => clock(t + SAMPLE_START),
  paused: pausedProp,
  defaultPaused = false,
  onPausedChange,
  pauseOnHover = true,
  min,
  max,
  emptyLabel = 'No readings yet',
  className, loading = false,
}: StreamingChartProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [sim, setSim] = useState<StreamPoint[]>(initialSim)
  const [pausedState, setPausedState] = useState(defaultPaused)
  const paused = pausedProp ?? pausedState
  const [hover, setHover] = useState(false)
  const [focused, setFocused] = useState(false)
  const [reading, setReading] = useState<number | null>(null)
  const [width, setWidth] = useState(420)
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const [span, setSpan] = useState(initialWindow)
  const windowMs = span
  const data = points ?? sim
  const holding = paused || (pauseOnHover && hover) || focused || reading !== null
  const lastT = data.length ? data[data.length - 1].t : 0

  const [frame, setFrame] = useState(() => ({ view: lastT, lo: 0, hi: 1, ready: false }))
  const dataRef = useRef(data)
  const arrival = useRef(0)
  const holdRef = useRef(holding)
  const gliding = useRef(false)
  const visible = useRef(true)
  const live = useRef(frame)

  useEffect(() => {
    dataRef.current = data
    arrival.current = performance.now()
  }, [data])
  useEffect(() => {
    if (holdRef.current && !holding) gliding.current = true
    holdRef.current = holding
  }, [holding])

  useInterval(() => setSim((d) => { const last = d[d.length - 1]; const i = last ? Math.round(last.t / STEP) + 1 : 0; return [...d.slice(-240), simulate(i, 205)] }), points || paused ? null : interval)

  useEffect(() => {
    const el = node
    if (!el) return
    const measure = () => setWidth(Math.max(120, el.clientWidth))
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    const io = new IntersectionObserver(([entry]) => { visible.current = entry?.isIntersecting ?? true })
    io.observe(el)
    return () => { ro.disconnect(); io.disconnect() }
  }, [node])

  useEffect(() => {
    if (reduced) return
    let raf = 0
    const step = (now: number) => {
      raf = requestAnimationFrame(step)
      const d = dataRef.current
      if (!d.length || !visible.current || document.hidden) return
      const cur = live.current
      const newest = d[d.length - 1].t
      const target = newest - interval + Math.min(now - arrival.current, interval)
      let view = cur.view
      if (!holdRef.current) {
        if (gliding.current) {
          view += (target - view) * 0.14
          if (Math.abs(target - view) < interval * 0.02) { view = target; gliding.current = false }
        } else view = target
      }
      const [tl, th] = domainFor(d, view, windowMs, min, max)
      const ease = cur.ready ? 0.1 : 1
      const next = { view, lo: cur.lo + (tl - cur.lo) * ease, hi: cur.hi + (th - cur.hi) * ease, ready: true }
      if (Math.abs(next.view - cur.view) < 0.01 && Math.abs(next.lo - cur.lo) < 0.01 && Math.abs(next.hi - cur.hi) < 0.01) return
      live.current = next
      setFrame(next)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [reduced, interval, windowMs, min, max])

  const staticDomain = useMemo(() => domainFor(data, lastT, windowMs, min, max), [data, lastT, windowMs, min, max])
  const view = reduced || !frame.ready ? (reduced ? lastT : frame.view) : frame.view
  const [lo, hi] = reduced || !frame.ready ? staticDomain : [frame.lo, frame.hi]

  const plotW = Math.max(60, width - AXIS)
  const x = (t: number) => plotW - ((view - t) / windowMs) * plotW
  const y = (v: number) => height - ((v - lo) / (hi - lo || 1)) * height

  const shown = useMemo(() => data.filter((p) => p.t >= view - windowMs - interval * 2 && p.t <= view), [data, view, windowMs, interval])
  const screen = useMemo(() => {
    const pts: Array<[number, number]> = shown.map((p) => [x(p.t), y(p.value)])
    if (data.length && (!shown.length || shown[shown.length - 1].t < view)) pts.push([plotW, y(valueAt(data, view))])
    return pts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown, data, view, lo, hi, plotW, height, windowMs])
  const line = smooth(screen)
  const area = screen.length > 1 ? `${line}L${screen[screen.length - 1][0]},${height}L${screen[0][0]},${height}Z` : ''
  const head = screen.length ? screen[screen.length - 1] : null

  const step = niceStep(hi - lo)
  const ticks: number[] = []
  // A flat or tiny range gives steps below one; a tick whose label repeats the one under it is left out.
  for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) {
    const tick = Number(v.toFixed(6))
    if (v > lo + (hi - lo) * 0.05 && (!ticks.length || formatValue(tick) !== formatValue(ticks[ticks.length - 1]!))) ticks.push(tick)
  }
  const spanS = windowMs / 1000
  const every = spanS / (width < 320 ? 3 : 6)
  const stamps = Array.from({ length: Math.round(spanS / every) + 1 }, (_, i) => -spanS + i * every)

  const visiblePts = data.filter((p) => p.t >= view - windowMs && p.t <= view)
  const latest = data.length ? valueAt(data, view) : 0
  const picked = reading !== null ? visiblePts[clamp(reading, 0, visiblePts.length - 1)] : undefined
  const shownValue = picked?.value ?? latest
  const flagged = data.filter((p) => p.anomaly)
  const lastFlag = flagged[flagged.length - 1]
  const average = visiblePts.length ? visiblePts.reduce((sum, p) => sum + p.value, 0) / visiblePts.length : 0
  const table = data.slice(-20)
  const floor = visiblePts.length ? Math.min(...visiblePts.map((p) => p.value)) : 0
  const ceiling = visiblePts.length ? Math.max(...visiblePts.map((p) => p.value)) : 0

  const setPaused = useCallback((next: boolean) => {
    if (pausedProp === undefined) setPausedState(next)
    onPausedChange?.(next)
  }, [pausedProp, onPausedChange])

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = visiblePts.length
    if (!n) return
    const at = reading ?? n - 1
    const move = (i: number) => { e.preventDefault(); setReading(clamp(i, 0, n - 1)) }
    if (e.key === 'ArrowLeft') move(at - 1)
    else if (e.key === 'ArrowRight') move(at + 1)
    else if (e.key === 'PageUp') move(at - 10)
    else if (e.key === 'PageDown') move(at + 10)
    else if (e.key === 'Home') move(0)
    else if (e.key === 'End') move(n - 1)
    else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setPaused(!paused) }
    else if (e.key === 'Escape') { setReading(null); setPaused(false) }
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!visiblePts.length || !pauseOnHover) return
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    let best = 0
    let dist = Infinity
    visiblePts.forEach((p, i) => { const dd = Math.abs(x(p.t) - px); if (dd < dist) { dist = dd; best = i } })
    setReading(best)
  }

  const cursor = picked ? { cx: x(picked.t), cy: y(picked.value) } : null
  const empty = data.length === 0
  const delta = average ? (shownValue - average) / average : 0
  const options = windows.includes(initialWindow) ? windows : [initialWindow, ...windows]
  const spanName = (ms: number) => (ms < 60000 ? `${ms / 1000} sec` : `${ms / 60000} min`)

  return (
    <ChartCard
      title={title}
      detail={description}
      className={className}
      actions={windows.length > 1 && <SegmentedControl label={`${title} time span`} value={String(windowMs)} onValueChange={(v) => { setSpan(Number(v)); setReading(null) }} options={options.map((ms) => ({ value: String(ms), label: spanName(ms) }))} />}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        // Printed in place: the reading changes several times a second, and rolling digits would never come to rest.
        figure={formatValue(shownValue)}
        unit={unit}
        goodDirection={goodDirection}
        // A live figure changes in place: the crossfading change chip would print the old and new text over each other on
        // every reading.
        badge={average ? <LiveDelta change={Math.round(delta * 100)} goodDirection={goodDirection} /> : undefined}
        caption={picked ? `At ${formatTime(picked.t)}${picked.anomaly ? `, ${picked.anomaly.toLowerCase()}` : ''}` : holding ? 'Held' : 'Right now'}
      />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} shape="line" height={height + BOTTOM} message={emptyLabel} /> : (
        <div
          ref={setNode}
          className={styles.plot}
          style={{ height: height + BOTTOM }}
          tabIndex={0}
          role="group"
          aria-label={`${label} plot. Left and right arrows step through readings, Space pauses the view.`}
          aria-describedby={`${uid}-table`}
          onKeyDown={onKey}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && setFocused(true)}
          onBlur={() => { setFocused(false); setReading(null) }}
          onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(true)}
          onPointerMove={onMove}
          onPointerLeave={(e) => { if (e.pointerType !== 'mouse') return; setHover(false); setReading(null) }}
          onPointerDown={onMove}
        >
          <svg className={styles.svg} width={width} height={height + BOTTOM} aria-hidden="true">
            <defs>
              <clipPath id={`${uid}-clip`}><rect x={0} y={-8} width={plotW + 8} height={height + 8} /></clipPath>
            </defs>
            {ticks.map((v) => (
              <g key={v}>
                <line className={styles.grid} x1={0} x2={plotW} y1={y(v)} y2={y(v)} />
                <text className={styles.tick} x={width} y={y(v) + 4} textAnchor="end">{formatValue(v)}</text>
              </g>
            ))}
            <line className={styles.base} x1={0} x2={plotW} y1={height} y2={height} />
            {stamps.map((s, i) => (
              <text key={s} className={styles.tick} x={clamp(plotW + (s / spanS) * plotW, 0, plotW)} y={height + 20} textAnchor={i === 0 ? 'start' : i === stamps.length - 1 ? 'end' : 'middle'}>
                {s === 0 ? 'now' : `${Math.round(s)}s`.replace('-', '\u2212')}
              </text>
            ))}
            <g clipPath={`url(#${uid}-clip)`}>
              {area && <path className={styles.area} d={area} />}
              <path className={styles.line} d={line} />
            </g>
            {shown.filter((p) => p.anomaly && p.t <= view && p.t >= view - windowMs).map((p) => (
              <g key={p.t} className={cx(styles.pop, reduced && styles.still)} style={{ transform: `translate(${x(p.t)}px, ${y(p.value)}px)` }}>
                <circle className={styles.marker} r={5} />
                <text className={styles.tag} y={-12} textAnchor="middle">{p.anomaly}</text>
              </g>
            ))}
            {head && !cursor && <circle className={styles.dot} cx={head[0]} cy={head[1]} r={5} />}
            {cursor && (
              <g>
                <line className={styles.cross} x1={cursor.cx} x2={cursor.cx} y1={0} y2={height} />
                <circle className={styles.dot} cx={cursor.cx} cy={cursor.cy} r={5} />
              </g>
            )}
          </svg>
        </div>
      )}
      {!loading && !empty && (
        <div className={styles.foot}>
          <button type="button" className={styles.status} aria-pressed={paused} onClick={() => setPaused(!paused)}>
            {paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
            {paused ? 'Paused' : 'Live'}
          </button>
          <span className={styles.facts}>
            {formatValue(floor)} to {formatValue(ceiling)} {unit} in view
            {lastFlag && `. Last ${(lastFlag.anomaly ?? 'flag').toLowerCase()} at ${formatTime(lastFlag.t)}`}
          </span>
        </div>
      )}
      <div role="status" aria-live="polite" className={chartStyles.srTable}>
        {picked ? `${formatTime(picked.t)}: ${formatValue(picked.value)} ${unit}${picked.anomaly ? `, ${picked.anomaly}` : ''}` : lastFlag ? `Flagged reading: ${lastFlag.anomaly ?? ''} at ${formatValue(lastFlag.value)} ${unit}` : ''}
      </div>
      <table id={`${uid}-table`} className={chartStyles.srTable}>
        <caption>{label}, most recent readings</caption>
        <thead><tr><th scope="col">Clock</th><th scope="col">{label}</th><th scope="col">Flag</th></tr></thead>
        <tbody>
          {table.map((p) => (
            <tr key={p.t}><td>{formatTime(p.t)}</td><td>{formatValue(p.value)} {unit}</td><td>{p.anomaly ?? ''}</td></tr>
          ))}
        </tbody>
      </table>
    </ChartCard>
  )
}

export { StreamingChartDemo } from './streaming-chart-demo'
