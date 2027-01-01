'use client'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform } from 'motion/react'
import { Pause, RotateCcw } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react'
import { iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { Button } from '../../components/actions/button/button'
import { Slider } from '../../components/inputs/slider/slider'
import { Pill } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { cx } from '../../utilities/cx'
import { scatterMonths, scatterSeries, scatterXAxis, scatterYAxis, type ScatterAxis, type ScatterPoint, type ScatterSeries } from './connected-scatter-data'
import s from './connected-scatter.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export interface ConnectedScatterProps {
  /** Series to switch between. Every series needs the same number of points so the path can morph. */
  series?: ScatterSeries[]
  /** Id of the series shown first. Defaults to the first. */
  defaultSeries?: string
  /** Horizontal axis. */
  xAxis?: ScatterAxis
  /** Vertical axis. */
  yAxis?: ScatterAxis
  /** Slope of the target line y = ratio times x. The area above it is shaded. */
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
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const thousands = (v: number) => `${v < 0 ? '\u2212' : ''}$${Math.round(Math.abs(v))}K`
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const SAMPLES = 24
const PAD = { l: 44, r: 12, t: 12, b: 28 }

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

const ratioText = (n: number) => `${n.toFixed(2)}x`

/** Two metrics traced month by month along one path: a readout that counts along, a scrubber and replay, a channel switch that morphs the path, and a shaded zone above the target ratio. Sample data. */
/** Rebuilds when records arrive or go away, so nothing seeded from the placeholder data survives. */
export function ConnectedScatter(props: ConnectedScatterProps) {
  return <ScatterView key={props.series?.length === 0 ? 'blank' : 'data'} {...props} />
}

function ScatterView({ status = 'ready', onRetry,
  series: input = scatterSeries, defaultSeries, xAxis = scatterXAxis, yAxis = scatterYAxis, targetRatio = 1.2, months = scatterMonths, formatValue = thousands,
  title = 'Acquisition efficiency', description = 'Monthly spend against the net new ARR it brought in, by channel. Sample data.', onMonthChange, className,
}: ConnectedScatterProps) {
  const reduced = useReducedMotion()
  const blank = !input.length || !input[0].points.length
  const series = blank ? scatterSeries : input
  const headId = useId()
  const clipId = `${useId().replace(/:/g, '')}-clip`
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
  }, [blank])

  const narrow = width < 480
  const height = narrow ? 300 : 384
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
  const above = ratio >= targetRatio
  const zoneText = above ? `Above ${targetRatio}x target` : `Below ${targetRatio}x target`
  const delta = (v: number, base: number) => `${v - base >= 0 ? '+' : '\u2212'}${formatValue(Math.abs(v - base))} since ${months[0]}`
  const summary = `${months[at]}: ${xAxis.name} ${formatValue(point.x)}, ${yAxis.name} ${formatValue(point.y)}, ${ratio.toFixed(2)}x. ${zoneText}`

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

  // The target line y = r * x passes through the origin and is clipped to the plot; the zone above it is shaded.
  const goal = { x1: px(xAxis.min), y1: py(targetRatio * xAxis.min), x2: px(xAxis.max), y2: py(targetRatio * xAxis.max) }
  const zone = `M${goal.x1} ${goal.y1}L${goal.x2} ${goal.y2}L${goal.x2} ${Math.min(goal.y2, PAD.t)}L${goal.x1} ${Math.min(goal.y2, PAD.t)}Z`
  const xTicks: number[] = []
  for (let v = xAxis.min; v <= xAxis.max; v += xAxis.step) xTicks.push(v)
  const yTicks: number[] = []
  for (let v = yAxis.min; v <= yAxis.max; v += yAxis.step) yTicks.push(v)

  const angle = (i: number) => {
    const a = geo.samples[i * SAMPLES + SAMPLES / 2 - 1], b = geo.samples[i * SAMPLES + SAMPLES / 2 + 1]
    return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  }
  const mid = (i: number) => geo.samples[i * SAMPLES + SAMPLES / 2]
  const labelOnLeft = h.x - PAD.l > 90

  // Press or drag anywhere on the plot to move the head to the nearest month.
  const scrub = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left, y = event.clientY - rect.top
    let best = 0, distance = Infinity
    shown.forEach((p, i) => {
      const d = Math.hypot(px(p.x) - x, py(p.y) - y)
      if (d < distance) { distance = d; best = i }
    })
    return best
  }

  return (
    <section className={cx(s.root, className)} data-house="" aria-labelledby={headId}>
      <header className={s.head1}>
        <div className={s.titles}>
          <h3 id={headId} className={s.heading}>{title}</h3>
          {description && <p className={s.desc}>{description}</p>}
        </div>
        <SegmentedControl label="Channel" value={channel} onValueChange={pick} options={series.map((x) => ({ value: x.id, label: x.name }))} />
      </header>

      <BlockState status={status} blank={blank} onRetry={onRetry} subject="spend and revenue" className={s.data} emptyTitle="No months to plot yet" emptyDescription="Each channel appears after its first month of spend.">
      <dl className={s.readout}>
        <div><dt>Month</dt><dd>{months[at]}</dd><dd className={s.sub}>{at + 1} of {count}</dd></div>
        <div><dt>{xAxis.name}</dt><dd><Num value={point.x} format={formatValue} /></dd><dd className={s.sub}>{at === 0 ? 'First month' : delta(point.x, first.x)}</dd></div>
        <div><dt>{yAxis.name}</dt><dd><Num value={point.y} format={formatValue} /></dd><dd className={s.sub}>{at === 0 ? 'First month' : delta(point.y, first.y)}</dd></div>
        <div><dt>Return on spend</dt><dd><Num value={ratio} format={ratioText} /></dd><dd className={s.sub}><Pill tone={above ? 'success' : 'warning'}>{zoneText}</Pill></dd></div>
      </dl>

      <div className={s.plot}>
        <ul className={s.keys} aria-label="Chart key">
          <li><i className={s.kLine} />{current.name}, in time order</li>
          <li><i className={s.kGoal} />{targetRatio}x return</li>
          <li><i className={s.kZone} />Above target</li>
        </ul>
        <div ref={box} className={s.chart}>
          <svg
            width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img"
            aria-label={`${current.name}: ${xAxis.title} against ${yAxis.title} by month, ${months[0]} to ${months[last]}. ${summary}`}
            onPointerDown={(event) => { setPlaying(false); setHover(null); setAt(scrub(event)); event.currentTarget.setPointerCapture(event.pointerId) }}
            onPointerMove={(event) => { const i = scrub(event); if (event.currentTarget.hasPointerCapture(event.pointerId)) { setHover(null); setAt(i) } else if (event.pointerType === 'mouse') setHover(i) }}
            onPointerLeave={() => setHover(null)}
          >
            <defs><clipPath id={clipId}><rect x={PAD.l} y={PAD.t} width={pw} height={ph} /></clipPath></defs>
            <g clipPath={`url(#${clipId})`}><path d={zone} className={s.zone} /></g>
            {yTicks.map((v) => <g key={v}><line x1={PAD.l} x2={px(xAxis.max)} y1={py(v)} y2={py(v)} className={s.grid} /><text x={PAD.l - 8} y={py(v)} dy="0.32em" textAnchor="end" className={s.tickText}>{formatValue(v)}</text></g>)}
            {xTicks.map((v, i) => (width < 340 && (xTicks.length - 1 - i) % 2 ? null : <text key={v} x={px(v)} y={PAD.t + ph + 18} textAnchor={i === xTicks.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'} className={s.tickText}>{formatValue(v)}</text>))}
            <g clipPath={`url(#${clipId})`}><line {...goal} className={s.goal} /></g>

            <line x1={PAD.l} x2={h.x} y1={h.y} y2={h.y} className={s.guide} />
            <line x1={h.x} x2={h.x} y1={h.y} y2={PAD.t + ph} className={s.guide} />

            <path d={geo.d} className={s.future} />
            <path d={geo.d} pathLength={1} strokeDasharray={`${headFrac} 2`} className={s.path} />
            {shown.slice(0, -1).map((_, i) => (i % 2 ? null : (
              <path key={`a${i}`} d="M-3 -4L3 0L-3 4" transform={`translate(${mid(i).x} ${mid(i).y}) rotate(${angle(i)})`} className={s.arrow} data-on={i + 1 <= at ? '' : undefined} />
            )))}
            {shown.map((p, i) => <circle key={i} cx={px(p.x)} cy={py(p.y)} r={hover === i ? 6 : 3.5} className={s.dotPoint} data-on={i <= at ? '' : undefined} />)}
            {!narrow && current.notes?.map((n) => {
              const p = shown[n.index]
              const left = n.side === 'left'
              return <text key={n.index} x={px(p.x) + (left ? -10 : 0)} y={py(p.y) + (left ? 4 : -12)} textAnchor={left ? 'end' : 'middle'} className={s.noteText} style={{ opacity: n.index <= at ? 1 : 0 }}>{n.text}</text>
            })}
            {at > 2 && <text x={px(shown[0].x) - 8} y={py(shown[0].y) + 18} textAnchor="middle" className={s.noteText}>{months[0]}</text>}

            <circle cx={h.x} cy={h.y} r={13} className={s.halo} />
            <circle cx={h.x} cy={h.y} r={6} className={s.head} />
            <text x={labelOnLeft ? h.x - 16 : h.x + 16} y={h.y + 4} textAnchor={labelOnLeft ? 'end' : 'start'} className={s.headLabel}>{months[at]}</text>
          </svg>
          {hover !== null && hover !== at && (
            <div className={s.tip} aria-hidden="true" data-flip={px(shown[hover].x) > width / 2 || undefined} style={{ left: px(shown[hover].x), top: py(shown[hover].y) }}>
              <strong>{months[hover]}</strong>
              <span>{xAxis.name} {formatValue(current.points[hover].x)}</span>
              <span>{yAxis.name} {formatValue(current.points[hover].y)}</span>
            </div>
          )}
        </div>
        <p className={s.axisTitle}>{yAxis.title} (up) against {xAxis.title.toLowerCase()} (across)</p>
      </div>

      <div className={s.transport}>
        <Button variant="secondary" onClick={replay} aria-label={playing ? 'Pause replay' : 'Replay from the start'}>
          {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : <RotateCcw size={iconSize.md} aria-hidden="true" />}
          {playing ? 'Pause' : 'Replay'}
        </Button>
        <div className={s.scrubber}>
          <Slider label="Month shown" min={0} max={last} largeStep={3} value={at} showValue={false} bubble={false} format={(v) => months[v]} onValueChange={(v) => { setPlaying(false); setAt(v) }} />
          <p className={s.ends} aria-hidden="true"><span>{months[0]}</span><span>{months[last]}</span></p>
        </div>
      </div>
      </BlockState>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}
