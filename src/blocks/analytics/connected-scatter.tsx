'use client'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { Pause, RotateCcw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { Button } from '../../components/actions/button/button'
import { Panel, Pill } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { cx } from '../../utilities/cx'
import { scatterMonths, scatterSeries, scatterXAxis, scatterYAxis, type ScatterAxis, type ScatterPoint, type ScatterSeries } from './connected-scatter-data'
import s from './connected-scatter.module.css'

export interface ConnectedScatterProps {
  /** Series to switch between. Every series needs the same number of points so the path can morph. */
  series?: ScatterSeries[]
  /** Id of the series shown first. Defaults to the first. */
  defaultSeries?: string
  /** Horizontal axis. */
  xAxis?: ScatterAxis
  /** Vertical axis. */
  yAxis?: ScatterAxis
  /** Slope of the reference line y = ratio times x. The region above it is shaded as healthy. */
  targetRatio?: number
  /** Month labels, one per point. */
  months?: string[]
  /** Formats values in the readout, tooltip and axes. */
  formatValue?: (value: number) => string
  /** Heading of the block. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Called with the month index whenever the head settles on a month. */
  onMonthChange?: (index: number) => void
  /** Class on the root element. */
  className?: string
}

const whole = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const SAMPLES = 24
const PAD = { l: 52, r: 14, t: 10, b: 46 }

type Px = [number, number]
interface Geometry { d: string; samples: { x: number; y: number; len: number }[]; fracs: number[] }

/** Catmull-Rom curve through the points, sampled so the head can ride the real curve. */
function geometry(pts: Px[]): Geometry {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  const samples: Geometry['samples'] = [{ x: pts[0][0], y: pts[0][1], len: 0 }]
  const fracs = [0]
  let total = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]
    const c1: Px = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: Px = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += `C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
    for (let k = 1; k <= SAMPLES; k++) {
      const t = k / SAMPLES, u = 1 - t
      const x = u ** 3 * p1[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t ** 3 * p2[0]
      const y = u ** 3 * p1[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t ** 3 * p2[1]
      const prev = samples[samples.length - 1]
      total += Math.hypot(x - prev.x, y - prev.y)
      samples.push({ x, y, len: total })
    }
    fracs.push(total)
  }
  return { d, samples, fracs: fracs.map((f) => (total ? f / total : 0)) }
}

function headAt(g: Geometry, frac: number) {
  const total = g.samples[g.samples.length - 1].len
  const target = Math.min(1, Math.max(0, frac)) * total
  let lo = 0, hi = g.samples.length - 1
  while (lo < hi - 1) { const mid = (lo + hi) >> 1; if (g.samples[mid].len <= target) lo = mid; else hi = mid }
  const a = g.samples[lo], b = g.samples[hi]
  const k = b.len > a.len ? (target - a.len) / (b.len - a.len) : 0
  return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) }
}

function Num({ value, format }: { value: number; format: (n: number) => string }) {
  const reduced = useReducedMotion()
  const mv = useMotionValue(value)
  const text = useTransform(mv, format)
  useEffect(() => {
    if (reduced) { mv.set(value); return }
    const c = animate(mv, value, spring.roll)
    return () => c.stop()
  }, [value, reduced, mv])
  return <motion.span>{text}</motion.span>
}

const ratioText = (n: number) => `${n.toFixed(1)}x`

/** Monthly acquisition cost against lifetime value, traced over time with a scrubber, a replay and a shaded 3x target line. */
export function ConnectedScatter({
  series = scatterSeries, defaultSeries, xAxis = scatterXAxis, yAxis = scatterYAxis, targetRatio = 3, months = scatterMonths, formatValue = whole,
  title = 'CAC and LTV by channel', description = 'Monthly acquisition cost and 12 month lifetime value. Sample data.', onMonthChange, className,
}: ConnectedScatterProps) {
  const reduced = useReducedMotion()
  const [channel, setChannel] = useState(defaultSeries ?? series[0].id)
  const current = series.find((x) => x.id === channel) ?? series[0]
  const count = current.points.length
  const [at, setAt] = useState(count - 1)
  const [playing, setPlaying] = useState(false)
  const [hover, setHover] = useState<number | null>(null)
  const [note, setNote] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)

  useEffect(() => {
    const node = box.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const narrow = width < 480
  const height = narrow ? 300 : 330
  const pw = width - PAD.l - PAD.r
  const ph = height - PAD.t - PAD.b
  const px = (x: number) => PAD.l + ((x - xAxis.min) / (xAxis.max - xAxis.min)) * pw
  const py = (y: number) => PAD.t + (1 - (y - yAxis.min) / (yAxis.max - yAxis.min)) * ph

  // Morph: every point moves from where it was drawn to the new series.
  const mix = useMotionValue(1)
  const [mixed, setMixed] = useState(1)
  useMotionValueEvent(mix, 'change', setMixed)
  const from = useRef<ScatterPoint[]>(current.points)
  const shown = useMemo<ScatterPoint[]>(() => current.points.map((p, i) => ({ x: lerp(from.current[i].x, p.x, mixed), y: lerp(from.current[i].y, p.y, mixed) })), [current, mixed])
  const shownRef = useRef(shown)
  shownRef.current = shown

  const geo = geometry(shown.map((p): Px => [px(p.x), py(p.y)]))
  const finalGeo = geometry(current.points.map((p): Px => [px(p.x), py(p.y)]))

  const head = useMotionValue(finalGeo.fracs[at])
  const [headFrac, setHeadFrac] = useState(head.get())
  useMotionValueEvent(head, 'change', setHeadFrac)
  const headTarget = finalGeo.fracs[at]
  useEffect(() => {
    if (reduced) { head.set(headTarget); return }
    const c = animate(head, headTarget, spring.smooth)
    return () => c.stop()
  }, [headTarget, reduced, head])
  const h = headAt(geo, headFrac)

  // Intro: the first time the chart scrolls into view the head travels every month and the path draws in behind it.
  const inView = useInView(box, { once: true, amount: 0.4 })
  const introduced = useRef(false)
  useEffect(() => {
    if (!inView || introduced.current) return
    introduced.current = true
    if (reduced) return
    head.set(0)
    setAt(0)
    setPlaying(true)
  }, [inView, reduced, head])

  const settled = useRef(at)
  useEffect(() => {
    if (playing || settled.current === at) return
    settled.current = at
    onMonthChange?.(at)
  }, [at, playing, onMonthChange])

  const last = count - 1
  useInterval(() => { if (at >= last) setPlaying(false); else setAt(at + 1) }, playing ? 420 : null)
  useEffect(() => {
    if (playing && at >= last) { const stop = window.setTimeout(() => setPlaying(false), 500); return () => window.clearTimeout(stop) }
  }, [playing, at, last])

  const point = current.points[at]
  const first = current.points[0]
  const ratio = point.y / point.x
  const healthy = ratio >= targetRatio
  const delta = (v: number, base: number) => `${v - base >= 0 ? '+' : '\u2212'}${formatValue(Math.abs(v - base))}`
  const summary = `${months[at]}: ${xAxis.name} ${formatValue(point.x)}, ${yAxis.name} ${formatValue(point.y)}, ${ratio.toFixed(1)}x, ${healthy ? 'above' : 'below'} the ${targetRatio}x target`

  useEffect(() => { if (!playing) setNote(summary) }, [summary, playing])

  const pick = (id: string) => {
    if (id === channel) return
    from.current = shownRef.current
    setPlaying(false)
    setChannel(id)
    if (reduced) mix.set(1)
    else { mix.set(0); animate(mix, 1, spring.smooth) }
  }
  const replay = () => {
    if (playing) { setPlaying(false); return }
    setAt(0)
    setPlaying(true)
  }

  // Healthy zone: above the line y = ratio * x, clipped to the plot.
  const yAtMaxX = Math.min(yAxis.max, targetRatio * xAxis.max)
  const xAtMinY = Math.max(xAxis.min, yAxis.min / targetRatio)
  const zone = `M${px(xAxis.min)} ${py(yAxis.min)}L${px(xAtMinY)} ${py(yAxis.min)}L${px(xAxis.max)} ${py(yAtMaxX)}L${px(xAxis.max)} ${py(yAxis.max)}L${px(xAxis.min)} ${py(yAxis.max)}Z`
  const xTicks: number[] = []
  for (let v = xAxis.min; v <= xAxis.max; v += xAxis.step) xTicks.push(v)
  const yTicks: number[] = []
  for (let v = yAxis.min; v <= yAxis.max; v += yAxis.step) yTicks.push(v)
  const kLabel = (v: number) => `$${v / 1000}k`

  const angle = (i: number) => {
    const a = geo.samples[i * SAMPLES + SAMPLES / 2 - 1], b = geo.samples[i * SAMPLES + SAMPLES / 2 + 1]
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  }
  const mid = (i: number) => geo.samples[i * SAMPLES + SAMPLES / 2]
  const lineEnd = { x: px(xAxis.max), y: py(yAtMaxX) }
  const lineAngle = (Math.atan2(py(yAtMaxX) - py(yAxis.min), px(xAxis.max) - px(xAtMinY)) * 180) / Math.PI
  const labelOnLeft = h.x - PAD.l > 90
  const quarters = [0, 3, 6, 9, 12, last].filter((q) => q <= last)
  const progress = last ? (at / last) * 100 : 0

  return (
    <Panel
      className={cx(s.root, className)}
      title={title}
      description={description}
      actions={<SegmentedControl label="Channel" value={channel} onValueChange={pick} options={series.map((x) => ({ value: x.id, label: x.name }))} />}
    >
      <dl className={s.readout}>
        <div className={s.cell}><dt>Month</dt><dd><Swap text={months[at]} /></dd><dd className={s.sub}>{at + 1} of {count}</dd></div>
        <div className={s.cell}><dt>{xAxis.name}</dt><dd><Num value={point.x} format={formatValue} /></dd><dd className={s.sub}>{at === 0 ? 'Starting month' : `${delta(point.x, first.x)} vs. ${months[0]}`}</dd></div>
        <div className={s.cell}><dt>{yAxis.name}</dt><dd><Num value={point.y} format={formatValue} /></dd><dd className={s.sub}>{at === 0 ? 'Starting month' : `${delta(point.y, first.y)} vs. ${months[0]}`}</dd></div>
        <div className={s.cell}><dt>{yAxis.name} to {xAxis.name}</dt><dd><Num value={ratio} format={ratioText} /></dd><dd className={s.sub}><Pill tone={healthy ? 'success' : 'warning'}>{healthy ? 'Above' : 'Below'} {targetRatio}x target</Pill></dd></div>
      </dl>

      <div className={s.legend}>
        <span>{yAxis.title}</span>
        <span className={s.keys} aria-hidden="true">
          <span><i className={s.kLine} />{current.name}, in time order</span>
          <span><i className={s.kDash} />LTV = {targetRatio}x CAC</span>
          <span><i className={s.kZone} />Healthy zone</span>
        </span>
      </div>

      <div ref={box} className={s.chart}>
        <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${current.name}: ${xAxis.title} against ${yAxis.title} by month, ${months[0]} to ${months[last]}. ${summary}`}>
          <path d={zone} className={s.zone} />
          {yTicks.map((v) => <g key={v}><line x1={PAD.l} x2={px(xAxis.max)} y1={py(v)} y2={py(v)} className={s.grid} /><text x={PAD.l - 10} y={py(v)} dy="0.32em" textAnchor="end" className={s.tickText}>{kLabel(v)}</text></g>)}
          {xTicks.map((v, i) => (narrow && i % 2 ? null : <text key={v} x={px(v)} y={PAD.t + ph + 18} textAnchor={px(v) + 24 > width ? 'end' : 'middle'} className={s.tickText}>{formatValue(v)}</text>))}
          <text x={px(xAxis.max)} y={height - 6} textAnchor="end" className={s.axisTitle}>{xAxis.title}</text>
          <text x={PAD.l + 8} y={PAD.t + 16} className={s.zoneLabel}>Healthy, above {targetRatio}x</text>
          <line x1={px(xAtMinY)} y1={py(yAxis.min)} x2={lineEnd.x} y2={lineEnd.y} className={s.target} />
          {!narrow && <text transform={`translate(${lineEnd.x - 14} ${lineEnd.y + 14}) rotate(${lineAngle})`} textAnchor="end" className={s.targetText}>{targetRatio}x CAC</text>}

          {/* guides from the head to both axes */}
          <line x1={PAD.l} x2={h.x} y1={h.y} y2={h.y} className={s.guide} />
          <line x1={h.x} x2={h.x} y1={h.y} y2={PAD.t + ph} className={s.guide} />

          <path d={geo.d} className={s.future} />
          <path d={geo.d} pathLength={1} strokeDasharray={`${headFrac} 2`} className={s.path} />
          {shown.slice(0, -1).map((_, i) => (
            <path key={`a${i}`} d="M-3 -3L2 0L-3 3" transform={`translate(${mid(i).x} ${mid(i).y}) rotate(${angle(i)})`} className={s.arrow} data-on={i + 1 <= at ? '' : undefined} />
          ))}
          {shown.map((p, i) => <circle key={i} cx={px(p.x)} cy={py(p.y)} r={2.5} className={s.dotPoint} data-on={i <= at ? '' : undefined} />)}
          {!narrow && current.notes?.map((n) => {
            const p = shown[n.index]
            const left = n.side === 'left'
            return <text key={n.index} x={px(p.x) + (left ? -10 : 0)} y={py(p.y) + (left ? 4 : -10)} textAnchor={left ? 'end' : 'middle'} className={s.noteText} style={{ opacity: n.index <= at ? 1 : 0 }}>{n.text}</text>
          })}
          <text x={px(shown[0].x) - 10} y={py(shown[0].y) + 4} textAnchor="end" className={s.noteText}>{months[0]}</text>

          <circle cx={h.x} cy={h.y} r={11} className={s.halo} />
          <circle cx={h.x} cy={h.y} r={5} className={s.head} />
          {at > 0 && <text x={labelOnLeft ? h.x - 14 : h.x + 14} y={h.y + 4} textAnchor={labelOnLeft ? 'end' : 'start'} className={s.headLabel}>{months[at]}</text>}

          {shown.map((p, i) => <circle key={`h${i}`} cx={px(p.x)} cy={py(p.y)} r={9} className={s.hit} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onClick={() => { setPlaying(false); setAt(i) }} />)}
          {hover !== null && (
            <text x={Math.min(Math.max(px(shown[hover].x), PAD.l + 70), width - 70)} y={py(shown[hover].y) - 14} textAnchor="middle" className={s.tipText}>
              {months[hover]}: {formatValue(current.points[hover].x)}, {formatValue(current.points[hover].y)}
            </text>
          )}
        </svg>
      </div>

      <div className={s.scrub}>
        <Button variant="secondary" onClick={replay} aria-label={playing ? 'Pause replay' : 'Replay from the start'}>
          {playing ? <Pause size={16} aria-hidden="true" /> : <RotateCcw size={16} aria-hidden="true" />}
          {playing ? 'Pause' : 'Replay'}
        </Button>
        <div className={s.rail}>
          <input
            className={s.range}
            type="range"
            min={0}
            max={last}
            step={1}
            value={at}
            aria-label="Month"
            aria-valuetext={summary}
            style={{ ['--p' as string]: `${progress}%` } as CSSProperties}
            onChange={(e) => { setPlaying(false); setAt(Number(e.target.value)) }}
            onKeyDown={(e) => { if (e.key === 'PageUp') { e.preventDefault(); setAt(Math.min(last, at + 3)) } else if (e.key === 'PageDown') { e.preventDefault(); setAt(Math.max(0, at - 3)) } }}
          />
          <div className={s.quarters} aria-hidden="true">
            {quarters.map((q) => <span key={q} style={{ left: `${(q / last) * 100}%` }} data-edge={q === 0 ? 'start' : q === last ? 'end' : undefined}>{months[q].startsWith('Jan') || q === 0 || q === last ? months[q] : months[q].slice(0, 3)}</span>)}
          </div>
        </div>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </Panel>
  )
}

function Swap({ text }: { text: string }) {
  return <span key={text} className={s.swap}>{text}</span>
}
