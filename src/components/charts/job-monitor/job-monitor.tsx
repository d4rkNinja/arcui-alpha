'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Check, CircleAlert, CircleCheck, CircleX, Clock, Copy, FlaskConical, Flag, Info, Pause, Play, RotateCcw, Save, TriangleAlert, X as XIcon } from 'lucide-react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './job-monitor.module.css'

export type TrainingStatus = 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type TrainingEventKind = 'start' | 'checkpoint' | 'eval' | 'epoch' | 'info' | 'warning' | 'error' | 'done'
export type TrainingEvent = { id: string; kind: TrainingEventKind; label: string; step?: number }
export type LossSample = { step: number; train?: number; val?: number }
export type TrainingMetric = { label: string; value: string; hint?: string }

export type JobMonitorProps = {
  /** Where the job is. Leave it out to play the built in simulation. */
  status?: TrainingStatus
  /** The job or output model name. */
  name?: string
  /** The base model. The mark renders at 24px. */
  model?: { name: string; mark?: ReactNode }
  /** Short facts after the model name, such as LoRA r16. */
  details?: string[]
  /** The training data, shown in the footer. */
  dataset?: { name: string; examples?: number; mark?: ReactNode }
  /** Optimizer steps done. */
  step?: number
  /** Steps in the whole run. Fixes the x axis. */
  totalSteps?: number
  /** Number of epochs. The axis splits into one band and one progress segment per epoch. */
  epochs?: number
  /** Loss samples, oldest first. */
  loss?: LossSample[]
  /** The current learning rate. */
  learningRate?: number
  /** Seconds of training so far. */
  elapsed?: number
  /** Estimated seconds left. */
  eta?: number
  /** The event log, oldest first. The newest three show. */
  events?: TrainingEvent[]
  /** Up to four results that replace the live stats on completion. */
  metrics?: TrainingMetric[]
  /** A line over the empty chart while queued or starting. */
  activity?: string
  /** Why the run failed. */
  error?: string
  /** Shows Pause while running. */
  onPause?: () => void
  /** Shows Resume while paused. */
  onResume?: () => void
  /** Shows Cancel while queued, running or paused. Needs a second press on Confirm cancel. */
  onCancel?: () => void
  /** Shows Retry from checkpoint when the run failed. */
  onRetry?: () => void
  /** Shows Run again after a run completes, fails or is cancelled. */
  onRestart?: () => void
  /** Shows Deploy on completion. */
  onDeploy?: (signal: AbortSignal) => Promise<{ endpoint?: string } | void>
  /** A one-off message for screen readers. */
  notice?: string
  /** Demo only, when status is left out: oom fails once at step 940. */
  scenario?: 'healthy' | 'oom'
  /** Extra class on the card. */
  className?: string
}

/* Marks: small original glyphs. */
export const QwenColorMark = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5 20 7v10l-8 4.5L4 17V7z" fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" /><path d="M12 7.5 16 10v4l-4 2.5L8 14v-4z" fill="var(--series-2)" /></svg>
)
export const MetaColorMark = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="var(--series-1)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M3 16c0-5 3-9 5.5-9S12 12 12 12s1.5-5 3.5-5S21 11 21 16c0 2-1.5 3-3 3-3 0-4-7-6-7s-3 7-6 7c-1.5 0-3-1-3-3z" /></svg>
)
export const HuggingFaceMark = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="var(--tone-amber)" /><circle cx="5.6" cy="6.5" r="1" fill="var(--surface)" /><circle cx="10.4" cy="6.5" r="1" fill="var(--surface)" /><path d="M4.8 9.5c1 2 5.4 2 6.4 0" fill="none" stroke="var(--surface)" strokeWidth="1.3" strokeLinecap="round" /></svg>
)

/* Formatting. */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const fmtDuration = (sec: number) => {
  const t = Math.max(0, Math.round(sec))
  if (t < 60) return `${t}s`
  if (t < 3600) return `${Math.floor(t / 60)}m ${t % 60}s`
  return `${Math.floor(t / 3600)}h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}m`
}
const fmtLoss = (v: number | undefined) => (v === undefined ? '–' : v.toFixed(3))
const fmtInt = (n: number) => n.toLocaleString('en-US')
const fmtLr = (v: number | undefined) => (v === undefined ? '–' : v.toExponential(2))

const statusMeta: Record<TrainingStatus, { label: string; tone: 'accent' | 'neutral' | 'warning' | 'success' | 'danger'; icon: ReactNode }> = {
  queued: { label: 'Queued', tone: 'neutral', icon: <Clock size={14} aria-hidden="true" /> },
  running: { label: 'Training', tone: 'accent', icon: <span className={s.spinner} aria-hidden="true" /> },
  paused: { label: 'Paused', tone: 'warning', icon: <Pause size={14} aria-hidden="true" /> },
  completed: { label: 'Completed', tone: 'success', icon: <CircleCheck size={14} aria-hidden="true" /> },
  failed: { label: 'Failed', tone: 'danger', icon: <CircleX size={14} aria-hidden="true" /> },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: <XIcon size={14} aria-hidden="true" /> },
}
const eventIcon: Record<TrainingEventKind, ReactNode> = {
  start: <Play size={14} aria-hidden="true" />,
  checkpoint: <Save size={14} aria-hidden="true" />,
  eval: <FlaskConical size={14} aria-hidden="true" />,
  epoch: <Flag size={14} aria-hidden="true" />,
  info: <Info size={14} aria-hidden="true" />,
  warning: <TriangleAlert size={14} aria-hidden="true" />,
  error: <CircleX size={14} aria-hidden="true" />,
  done: <CircleCheck size={14} aria-hidden="true" />,
}

/** Crossfade in a reserved cell: out fast, in with a 2px rise. */
function Fade({ id, children }: { id: string | number; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.cell}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={id} className={s.cellIn} initial={{ opacity: 0, y: reduced ? 0 : 2 }} animate={{ opacity: 1, y: 0, transition: { duration: reduced ? 0 : duration.standard, ease: [...easing.enter] } }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}>
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/* Chart geometry. */
const PAD_L = 34
const PAD_R = 6
const PAD_T = 8
const PLOT_H = 184
const BAR_Y = PAD_T + PLOT_H + 12
const SVG_H = BAR_Y + 30
type Pt = { step: number; y: number }

function trace(pts: Pt[], head: number, X: (v: number) => number, Y: (v: number) => number) {
  let d = ''
  let at = -1
  for (let i = 0; i < pts.length; i += 1) {
    if (pts[i].step > head) break
    d += `${d ? 'L' : 'M'}${X(pts[i].step).toFixed(1)} ${Y(pts[i].y).toFixed(1)}`
    at = i
  }
  let end: { x: number; y: number } | null = at >= 0 ? { x: X(pts[at].step), y: Y(pts[at].y) } : null
  const next = pts[at + 1]
  if (next && at >= 0 && head > pts[at].step) {
    const t = (head - pts[at].step) / (next.step - pts[at].step)
    end = { x: X(head), y: Y(pts[at].y + (next.y - pts[at].y) * t) }
    d += `L${end.x.toFixed(1)} ${end.y.toFixed(1)}`
  }
  return { d, end }
}

const DEFAULT_MODEL = { name: 'Qwen3.8 Max', mark: <QwenColorMark /> }

/** A fine-tuning job card: live train and validation loss over a fixed step axis that doubles as epoch progress, stats, events, controls and a Deploy result. */
export function JobMonitor(props: JobMonitorProps) {
  const [visible, setVisible] = useState(true)
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])
  const simulated = props.status === undefined
  const sim = useTrainingRunSimulation({ scenario: props.scenario ?? 'healthy', active: simulated && visible })
  const p: JobMonitorProps = simulated ? { ...sim, ...stripUndefined(props) } : props

  const reduced = useReducedMotion()
  const status = p.status ?? 'running'
  const total = Math.max(1, p.totalSteps ?? 1)
  const epochs = Math.max(1, p.epochs ?? 1)
  const step = clamp(p.step ?? 0, 0, total)
  const loss = useMemo(() => p.loss ?? [], [p.loss])
  const events = p.events ?? []
  const model = p.model ?? DEFAULT_MODEL
  const name = p.name ?? 'Fine-tuning job'

  /* Series: raw train, smoothed train and validation. */
  const series = useMemo(() => {
    const trainRaw = loss.filter((l) => l.train !== undefined).map((l) => ({ step: l.step, v: l.train as number }))
    let ema = 0
    const smooth: Pt[] = trainRaw.map((q, i) => { ema = i === 0 ? q.v : ema + (q.v - ema) * 0.22; return { step: q.step, y: ema } })
    const raw: Pt[] = trainRaw.map((q) => ({ step: q.step, y: q.v }))
    const val: Pt[] = loss.filter((l) => l.val !== undefined).map((l) => ({ step: l.step, y: l.val as number }))
    const last = Math.max(raw.at(-1)?.step ?? 0, val.at(-1)?.step ?? 0)
    return { raw, smooth, val, last, trainRaw }
  }, [loss])
  const seedKey = loss.slice(0, 3).map((l) => Math.max(l.train ?? 0, l.val ?? 0)).join(',')
  const yMax = useMemo(() => {
    const m = Math.max(0, ...loss.slice(0, 3).map((l) => Math.max(l.train ?? 0, l.val ?? 0)))
    return m ? Math.ceil(m * 1.08 * 10) / 10 : 2.2
    // The axis is fixed from the first samples so nothing rescales mid-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey])

  const [w, setW] = useState(560)
  const chartRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = chartRef.current
    if (!node) return
    const measure = () => setW(Math.max(200, Math.round(node.clientWidth)))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])
  const plotW = w - PAD_L - PAD_R
  const X = useCallback((v: number) => PAD_L + (v / total) * plotW, [total, plotW])
  const Y = useCallback((v: number) => PAD_T + (1 - v / yMax) * PLOT_H, [yMax])

  /* Imperative drawing: paths and fills are written on animation frames without React renders. */
  const rawEl = useRef<SVGPathElement>(null)
  const trainEl = useRef<SVGPathElement>(null)
  const valEl = useRef<SVGPathElement>(null)
  const headEl = useRef<SVGLineElement>(null)
  const dotEl = useRef<SVGCircleElement>(null)
  const fillEls = useRef<Array<SVGRectElement | null>>([])
  const head = useRef<number | null>(null)
  const prog = useRef<number | null>(null)
  const geo = useRef({ X, Y, series, total, epochs, empty: loss.length === 0 })
  useEffect(() => { geo.current = { X, Y, series, total, epochs, empty: loss.length === 0 } })

  const draw = useCallback(() => {
    const g = geo.current
    const h = head.current ?? 0
    const pr = prog.current ?? 0
    const a = trace(g.series.raw, h, g.X, g.Y)
    const b = trace(g.series.smooth, h, g.X, g.Y)
    const c = trace(g.series.val, h, g.X, g.Y)
    rawEl.current?.setAttribute('d', a.d)
    trainEl.current?.setAttribute('d', b.d)
    valEl.current?.setAttribute('d', c.d)
    const hx = g.X(h)
    if (headEl.current) { headEl.current.setAttribute('x1', hx.toFixed(1)); headEl.current.setAttribute('x2', hx.toFixed(1)); headEl.current.style.opacity = g.empty ? '0' : '1' }
    if (dotEl.current) {
      if (b.end && !g.empty) { dotEl.current.setAttribute('cx', b.end.x.toFixed(1)); dotEl.current.setAttribute('cy', b.end.y.toFixed(1)); dotEl.current.style.opacity = '1' } else dotEl.current.style.opacity = '0'
    }
    const per = g.total / g.epochs
    for (let i = 0; i < g.epochs; i += 1) {
      const el = fillEls.current[i]
      if (!el) continue
      const full = Number(el.dataset.full ?? 0)
      el.setAttribute('width', (full * clamp((pr - i * per) / per, 0, 1)).toFixed(1))
    }
  }, [])

  useEffect(() => {
    const target = series.last
    const goal = step
    const jump = reduced || head.current === null || prog.current === null || target < (head.current ?? 0) || goal < (prog.current ?? 0)
    if (jump) { head.current = target; prog.current = goal; draw(); return }
    let raf = 0
    let prev = performance.now()
    const frame = (now: number) => {
      const k = 1 - Math.exp(-(now - prev) / (duration.standard * 1000 * 0.67))
      prev = now
      head.current = (head.current ?? 0) + (target - (head.current ?? 0)) * k
      prog.current = (prog.current ?? 0) + (goal - (prog.current ?? 0)) * k
      const settled = Math.abs(target - (head.current ?? 0)) < 0.05 && Math.abs(goal - (prog.current ?? 0)) < 0.05
      if (settled) { head.current = target; prog.current = goal }
      draw()
      if (!settled) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [series, step, reduced, draw])
  useEffect(() => { draw() }, [w, yMax, total, epochs, draw])

  /* Inspect a sample with the arrow keys or by dragging. */
  const [inspect, setInspect] = useState<number | null>(null)
  const count = series.trainRaw.length
  const sample = inspect !== null && inspect < count ? series.trainRaw[inspect] : null
  const valNear = (st: number) => { let v: number | undefined; for (const q of series.val) { if (q.step <= st) v = q.y; else break } return v }
  const shownTrain = sample ? sample.v : series.trainRaw.at(-1)?.v
  const shownVal = sample ? valNear(sample.step) : series.val.at(-1)?.y
  const shownStep = sample ? sample.step : step
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!count) return
    const cur = inspect ?? count - 1
    const jump = e.shiftKey ? 10 : 1
    if (e.key === 'ArrowLeft') setInspect(clamp(cur - jump, 0, count - 1))
    else if (e.key === 'ArrowRight') setInspect(clamp(cur + jump, 0, count - 1))
    else if (e.key === 'Home') setInspect(0)
    else if (e.key === 'End') setInspect(count - 1)
    else if (e.key === 'Escape') setInspect(null)
    else return
    e.preventDefault()
  }
  const onPointer = (e: PointerEvent<HTMLDivElement>) => {
    if (!count) return
    const r = e.currentTarget.getBoundingClientRect()
    const st = ((e.clientX - r.left - PAD_L) / plotW) * total
    let best = 0
    series.trainRaw.forEach((q, i) => { if (Math.abs(q.step - st) < Math.abs(series.trainRaw[best].step - st)) best = i })
    setInspect(best)
  }

  /* Controls. */
  const [confirming, setConfirming] = useState(false)
  const laterCancel = useTimeout()
  const laterCopy = useTimeout()
  const cancelPress = () => {
    if (confirming) { setConfirming(false); p.onCancel?.() } else { setConfirming(true); laterCancel(() => setConfirming(false), 3000) }
  }
  useEffect(() => { setConfirming(false) }, [status])

  const [deploy, setDeploy] = useState<{ state: 'idle' | 'loading' | 'done' | 'error'; endpoint?: string; message?: string }>({ state: 'idle' })
  const deployCtl = useRef<AbortController | null>(null)
  useEffect(() => { if (status !== 'completed') { deployCtl.current?.abort(); setDeploy({ state: 'idle' }) } }, [status])
  useEffect(() => () => deployCtl.current?.abort(), [])
  const runDeploy = async () => {
    if (!p.onDeploy) return
    deployCtl.current?.abort()
    const ctl = new AbortController()
    deployCtl.current = ctl
    setDeploy({ state: 'loading' })
    try {
      const res = (await p.onDeploy(ctl.signal)) as { endpoint?: string } | undefined
      if (!ctl.signal.aborted) setDeploy({ state: 'done', endpoint: res?.endpoint })
    } catch (err) {
      if (!ctl.signal.aborted) setDeploy({ state: 'error', message: err instanceof Error && err.message ? err.message : 'Deploy failed.' })
    }
  }
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try { await navigator.clipboard?.writeText(deploy.endpoint ?? '') } catch { /* clipboard unavailable */ }
    setCopied(true)
    laterCopy(() => setCopied(false), 1600)
  }

  /* Announcements: status changes only, never every step. */
  const [live, setLive] = useState('')
  const first = useRef(true)
  useEffect(() => {
    if (first.current) { first.current = false; return }
    setLive(`${statusMeta[status].label}${simulated ? '. Simulated run.' : ''}`)
  }, [status, simulated])
  useEffect(() => { if (p.notice) setLive(p.notice) }, [p.notice])
  useEffect(() => { if (deploy.state === 'done') setLive('Deployed'); else if (deploy.state === 'error') setLive(deploy.message ?? 'Deploy failed') }, [deploy])

  const startingUp = status === 'running' && loss.length === 0
  const badge = startingUp ? { label: 'Starting up', tone: 'accent' as const, icon: statusMeta.running.icon } : statusMeta[status]
  const per = total / epochs
  const epochNow = status === 'completed' ? epochs : clamp(Math.floor(step / per) + 1, 1, epochs)
  const stats: TrainingMetric[] = status === 'completed'
    ? (p.metrics ?? [
        { label: 'Final train loss', value: fmtLoss(series.trainRaw.at(-1)?.v) },
        { label: 'Validation loss', value: fmtLoss(series.val.at(-1)?.y) },
        { label: 'Steps', value: fmtInt(total) },
        { label: 'Duration', value: p.elapsed === undefined ? '–' : fmtDuration(p.elapsed) },
      ]).slice(0, 4)
    : [
        { label: 'Epoch', value: `${epochNow} of ${epochs}` },
        { label: 'Learning rate', value: fmtLr(p.learningRate) },
        { label: 'Elapsed', value: p.elapsed === undefined ? '–' : fmtDuration(p.elapsed) },
        { label: 'ETA', value: p.eta === undefined ? '–' : `${status === 'queued' ? 'About ' : ''}${fmtDuration(p.eta)}` },
      ]
  const shownEvents = events.slice(-3).reverse()
  const yTicks = Array.from({ length: Math.floor(yMax) + 1 }, (_, i) => i)
  const bands = Array.from({ length: epochs }, (_, i) => i)
  const cancellable = status === 'queued' || status === 'running' || status === 'paused'
  const inspectX = sample ? X(sample.step) : null
  const chartLabel = `Loss chart, ${sample ? `step ${fmtInt(sample.step)}` : 'latest step'}: train ${fmtLoss(shownTrain)}, validation ${fmtLoss(shownVal)}. Use the arrow keys to inspect steps.`
  const row = { display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' } as const

  return (
    <div ref={rootRef} className={cx(s.shell, p.className)}>
     <div className={s.root}>
      <header className={s.head}>
        <span className={s.mark}>{model.mark}</span>
        <div className={s.who}>
          <h3 className={s.name}>{name}</h3>
          <p className={s.sub}>{[model.name, ...(p.details ?? [])].join(' · ')}</p>
        </div>
        <span className={s.badge} data-tone={badge.tone}>
          <Fade id={badge.label}><span className={s.badgeIn}>{badge.icon}{badge.label}</span></Fade>
        </span>
      </header>

      <div className={s.legendRow}>
        <div className={s.legend}>
          <span className={s.key}><i className={s.swatch} />Train <b>{fmtLoss(shownTrain)}</b></span>
          <span className={s.key}><i className={s.swatch} data-s="val" /><span className={s.long}>Validation</span><span className={s.short}>Val</span> <b>{fmtLoss(shownVal)}</b></span>
        </div>
        <span className={s.stepText}>Step {fmtInt(Math.round(shownStep))} / {fmtInt(total)}</span>
      </div>

      <div
        ref={chartRef}
        className={s.chart}
        role="group"
        tabIndex={0}
        aria-label={chartLabel}
        onKeyDown={onKey}
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setInspect(null)}
        onBlur={() => setInspect(null)}
      >
        <svg viewBox={`0 0 ${w} ${SVG_H}`} width={w} height={SVG_H} aria-hidden="true" style={{ height: SVG_H }}>
          {yTicks.map((t) => (
            <g key={t}>
              <line className={s.grid} x1={PAD_L} x2={w - PAD_R} y1={Y(t)} y2={Y(t)} />
              <text className={s.axis} x={PAD_L - 10} y={Y(t) + 4} textAnchor="end">{t.toFixed(1)}</text>
            </g>
          ))}
          {bands.slice(1).map((i) => <line key={i} className={s.divider} x1={X(i * per)} x2={X(i * per)} y1={PAD_T} y2={PAD_T + PLOT_H} />)}
          <path ref={rawEl} className={s.raw} d="" />
          <path ref={valEl} className={s.val} d="" />
          <path ref={trainEl} className={s.train} d="" />
          <line ref={headEl} className={s.headLine} x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={PAD_T + PLOT_H} style={{ opacity: 0 }} />
          <circle ref={dotEl} className={s.dot} r="4" cx={PAD_L} cy={Y(0)} style={{ opacity: 0 }} />
          {inspectX !== null && <line className={s.inspect} x1={inspectX} x2={inspectX} y1={PAD_T} y2={PAD_T + PLOT_H} />}
          {bands.map((i) => {
            const x0 = X(i * per) + (i ? 2 : 0)
            const x1 = X((i + 1) * per) - (i < epochs - 1 ? 2 : 0)
            return (
              <g key={i}>
                <rect x={x0} y={BAR_Y} width={x1 - x0} height="4" rx="2" fill="var(--border)" />
                <rect ref={(el) => { fillEls.current[i] = el }} data-full={x1 - x0} x={x0} y={BAR_Y} width="0" height="4" rx="2" fill="var(--accent)" />
                <text className={s.axis} x={x0} y={BAR_Y + 22}>Epoch {i + 1}</text>
              </g>
            )
          })}
        </svg>
        {(status === 'queued' || startingUp) && <div className={s.activity}>{p.activity ?? (startingUp ? 'Starting up' : 'Waiting for compute')}</div>}
      </div>

      <dl className={s.stats}>
        {stats.map((m) => (
          <div key={m.label} className={s.stat}>
            <dt><Fade id={m.label}>{m.label}</Fade></dt>
            <dd><Fade id={`${m.label}${m.value}`}>{m.value}{m.hint && <span className={s.hint}>{m.hint}</span>}</Fade></dd>
          </div>
        ))}
      </dl>

      <ul className={s.events} aria-label="Recent events">
        <AnimatePresence initial={false} mode="popLayout">
          {shownEvents.map((e) => (
            <motion.li key={e.id} layout="position" className={s.event} data-kind={e.kind} initial={{ opacity: 0, y: reduced ? 0 : -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.layout}>
              <span className={s.eventIcon}>{eventIcon[e.kind]}</span>
              <span className={s.eventText}>{e.label}</span>
              {e.step !== undefined && <span className={s.eventStep}>Step {fmtInt(e.step)}</span>}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>

      <footer className={s.foot}>
        <div className={s.ctx} data-tone={status === 'failed' ? 'danger' : deploy.state === 'done' ? 'success' : undefined}>
          <Fade id={status === 'failed' ? 'error' : deploy.state === 'done' ? 'deployed' : deploy.state === 'error' ? 'derr' : 'dataset'}>
            {status === 'failed' && p.error ? (
              <span style={row}><CircleAlert size={14} aria-hidden="true" /><span>{p.error}</span></span>
            ) : deploy.state === 'done' ? (
              <span style={row}><CircleCheck size={14} aria-hidden="true" /><span>Deployed{deploy.endpoint ? ` to ${deploy.endpoint}` : ''}</span>{deploy.endpoint && <button type="button" className={s.copy} aria-label="Copy endpoint" onClick={() => void copy()}>{copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}</button>}</span>
            ) : deploy.state === 'error' ? (
              <span style={{ ...row, color: 'var(--danger)' }}><CircleAlert size={14} aria-hidden="true" /><span>{deploy.message}</span></span>
            ) : p.dataset ? (
              <span style={row}>{p.dataset.mark}<span>{p.dataset.name}</span>{p.dataset.examples !== undefined && <em>{fmtInt(p.dataset.examples)} examples</em>}</span>
            ) : <span />}
          </Fade>
        </div>
        <div className={s.actions}>
          {cancellable && p.onCancel && (
            <button type="button" className={s.btn} data-v={confirming ? 'danger' : undefined} onClick={cancelPress}><XIcon size={16} aria-hidden="true" />{confirming ? 'Confirm cancel' : 'Cancel'}</button>
          )}
          {status === 'running' && p.onPause && <button type="button" className={s.btn} onClick={p.onPause}><Pause size={16} aria-hidden="true" />Pause</button>}
          {status === 'paused' && p.onResume && <button type="button" className={s.btn} data-v="primary" onClick={p.onResume}><Play size={16} aria-hidden="true" />Resume</button>}
          {status === 'failed' && p.onRetry && <button type="button" className={s.btn} data-v="primary" onClick={p.onRetry}><RotateCcw size={16} aria-hidden="true" />Retry from checkpoint</button>}
          {(status === 'completed' || status === 'failed' || status === 'cancelled') && p.onRestart && <button type="button" className={s.btn} onClick={p.onRestart}><RotateCcw size={16} aria-hidden="true" />Run again</button>}
          {status === 'completed' && p.onDeploy && deploy.state !== 'done' && (
            <button type="button" className={s.btn} data-v="primary" aria-busy={deploy.state === 'loading'} onClick={() => { if (deploy.state !== 'loading') void runDeploy() }}>
              {deploy.state === 'loading' ? <span className={s.spinner} aria-hidden="true" /> : null}{deploy.state === 'error' ? 'Retry deploy' : deploy.state === 'loading' ? 'Deploying' : 'Deploy'}
            </button>
          )}
        </div>
      </footer>
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
     </div>
    </div>
  )
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/* ---------- Simulation ---------- */
const TOTAL = 1860
const EPOCHS = 3
const SECONDS_PER_STEP = 191 / 317
const noise = (n: number) => { const h = Math.sin(n * 12.9898) * 43758.5453; return h - Math.floor(h) - 0.5 }
const trainAt = (st: number) => 0.25 + 1.8 * Math.exp(-st / 330) + noise(st) * 0.05
const valAt = (st: number) => 0.37 + 1.6 * Math.exp(-st / 330) + noise(st + 5000) * 0.03
const lrAt = (st: number) => 2.04e-4 * (0.1 + 0.9 * 0.5 * (1 + Math.cos((Math.PI * st) / TOTAL)))
const accuracy = [0.71, 0.78, 0.84, 0.87, 0.89, 0.91]

type SimState = { status: TrainingStatus; step: number; loss: LossSample[]; events: TrainingEvent[]; error?: string; oomHit: boolean; queueLeft: number; seq: number }
const evt = (seq: number, kind: TrainingEventKind, label: string, step?: number): TrainingEvent => ({ id: `e${seq}`, kind, label, step })
const initialSim = (): SimState => {
  const loss: LossSample[] = []
  for (let st = 0; st <= 310; st += 10) loss.push({ step: st, train: trainAt(st), val: st % 20 === 0 ? valAt(st) : undefined })
  loss.push({ step: 317, train: 0.906, val: 0.983 })
  return { status: 'running', step: 317, loss, events: [evt(0, 'start', 'Training started on 8× H200', 0), evt(1, 'eval', `Eval: ${accuracy[0]} accuracy`, 310)], oomHit: false, queueLeft: 0, seq: 2 }
}

function advance(state: SimState, scenario: 'healthy' | 'oom'): SimState {
  if (state.status === 'queued') {
    const left = state.queueLeft - 1
    if (left > 0) return { ...state, queueLeft: left }
    return { ...state, status: 'running', queueLeft: 0, events: [evt(state.seq, 'start', 'Training started on 8× H200', 0)], seq: state.seq + 1 }
  }
  if (state.status !== 'running') return state
  const from = state.step
  let step = Math.min(TOTAL, from + 14)
  const events = [...state.events]
  let seq = state.seq
  const push = (kind: TrainingEventKind, label: string, at: number) => { events.push(evt(seq, kind, label, at)); seq += 1 }
  if (scenario === 'oom' && !state.oomHit && step >= 940) {
    step = 940
    push('error', 'Out of memory on GPU 3', 940)
    return { ...state, status: 'failed', step, loss: [...state.loss, { step, train: trainAt(step) }], events, error: 'CUDA out of memory on GPU 3. Retry from the last checkpoint at step 620.', oomHit: true, seq }
  }
  for (let b = 310; b <= TOTAL; b += 310) {
    if (from < b && step >= b) {
      push('eval', `Eval: ${accuracy[b / 310 - 1]} accuracy`, b)
      if (b % 620 === 0) { push('checkpoint', 'Checkpoint saved', b); if (b < TOTAL) push('epoch', `Epoch ${b / 620} complete`, b) }
    }
  }
  const idx = Math.round(step / 14)
  const loss = [...state.loss, { step, train: trainAt(step), val: idx % 2 === 0 || step >= TOTAL ? valAt(step) : undefined }]
  if (step >= TOTAL) { push('done', 'Training finished', TOTAL); return { ...state, status: 'completed', step, loss, events, seq } }
  return { ...state, step, loss, events, seq }
}

/** The hook behind the demo: returns every JobMonitor prop for a simulated run. */
export function useTrainingRunSimulation({ scenario = 'healthy', active = true }: { scenario?: 'healthy' | 'oom'; active?: boolean } = {}): JobMonitorProps {
  const [state, setState] = useState<SimState>(initialSim)
  useInterval(() => setState((cur) => advance(cur, scenario)), active && (state.status === 'running' || state.status === 'queued') ? 500 : null)
  const set = (status: TrainingStatus) => setState((cur) => ({ ...cur, status }))
  const restart = () => setState((cur) => ({ status: 'queued', step: 0, loss: [], events: [], oomHit: scenario === 'oom' ? cur.oomHit : false, queueLeft: 5, seq: cur.seq + 1 }))
  const retry = () => setState((cur) => ({
    ...cur, status: 'running', step: 620, error: undefined,
    loss: cur.loss.filter((l) => l.step <= 620),
    events: [...cur.events, evt(cur.seq, 'info', 'Resumed from checkpoint', 620)], seq: cur.seq + 1,
  }))
  const deploy = useCallback((signal: AbortSignal) => new Promise<{ endpoint?: string }>((resolve, reject) => {
    const id = window.setTimeout(() => resolve({ endpoint: 'api.arcwork.example/v1/support-triage-v3' }), 1200)
    signal.addEventListener('abort', () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  }), [])
  const queued = state.status === 'queued'
  return {
    status: state.status,
    name: 'support-triage-v3',
    model: { name: 'Qwen3.8 Max', mark: <QwenColorMark /> },
    details: ['LoRA r16', '8× H200'],
    dataset: { name: 'arcwork/support-tickets-oct', examples: 48210, mark: <HuggingFaceMark /> },
    step: state.step,
    totalSteps: TOTAL,
    epochs: EPOCHS,
    loss: state.loss,
    learningRate: queued ? undefined : lrAt(state.step),
    elapsed: Math.round(state.step * SECONDS_PER_STEP),
    eta: queued ? 1120 : Math.round((TOTAL - state.step) * SECONDS_PER_STEP),
    events: state.events,
    error: state.error,
    activity: queued ? 'Waiting for 8× H200 · 2nd in queue' : undefined,
    onPause: () => set('paused'),
    onResume: () => set('running'),
    onCancel: () => set('cancelled'),
    onRetry: retry,
    onRestart: restart,
    onDeploy: deploy,
  }
}

/** The preview: the simulated run with a switch between a healthy run and an out of memory failure. */
export function JobMonitorDemo(props: JobMonitorProps) {
  const [scenario, setScenario] = useState<'healthy' | 'oom'>('healthy')
  return (
    <div className={s.demo}>
      <JobMonitor key={scenario} {...props} scenario={scenario} />
      <SegmentedControl label="Scenario" value={scenario} onValueChange={(v) => setScenario(v === 'oom' ? 'oom' : 'healthy')} options={[{ value: 'healthy', label: 'Healthy run' }, { value: 'oom', label: 'Out of memory' }]} />
    </div>
  )
}
