'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Check, CircleAlert, CircleCheck, CircleX, Clock, Copy, FlaskConical, Flag, Info, Pause, Play, RotateCcw, Save, TriangleAlert, X as XIcon } from 'lucide-react'
import { OrderLedger, PaperReel, PlatenPress } from './job-monitor-art'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './job-monitor.module.css'
import { ChartFrame } from '../core/chart'

export type TrainingStatus = 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type TrainingEventKind = 'start' | 'checkpoint' | 'eval' | 'epoch' | 'info' | 'warning' | 'error' | 'done'
export type TrainingEvent = { id: string; kind: TrainingEventKind; label: string; step?: number }
export type LossSample = { step: number; train?: number; val?: number }
export type TrainingMetric = { label: string; value: string; hint?: string }

export type JobMonitorProps = {
  /** Where the run is. Leave it out to play the built in simulation. */
  status?: TrainingStatus
  /** The run or order name. */
  name?: string
  /** The press doing the work. The mark renders at 24px. */
  model?: { name: string; mark?: ReactNode }
  /** Short facts after the press name, such as the stock and the ink. */
  details?: string[]
  /** The order behind the run, shown in the side column. */
  dataset?: { name: string; examples?: number; mark?: ReactNode }
  /** Sheets done, in the unit of the x axis. */
  step?: number
  /** Sheets in the whole run. Fixes the x axis. */
  totalSteps?: number
  /** Number of forms. The axis splits into one band and one progress row per form. */
  epochs?: number
  /** Samples, oldest first. `train` is the spoilage percent drawn as one bar per sample. `val` is the proof reject percent drawn as a stepped line. */
  loss?: LossSample[]
  /** The current press speed in sheets a minute. */
  learningRate?: number
  /** Seconds the press has run. */
  elapsed?: number
  /** Estimated seconds left. */
  eta?: number
  /** The run log, oldest first. The newest four show. */
  events?: TrainingEvent[]
  /** Up to four results that replace the live figures when the run finishes. */
  metrics?: TrainingMetric[]
  /** A line over the empty chart while the run waits or warms up. */
  activity?: string
  /** Why the run halted. */
  error?: string
  /** Shows Pause while printing. */
  onPause?: () => void
  /** Shows Resume while paused. */
  onResume?: () => void
  /** Shows Cancel while waiting, printing or paused. Needs a second press on Confirm cancel. */
  onCancel?: () => void
  /** Shows Restart from last stack when the run halted. */
  onRetry?: () => void
  /** Shows Run again after a run finishes, halts or is cancelled. */
  onRestart?: () => void
  /** Shows Send to bindery when the run finishes. */
  onDeploy?: (signal: AbortSignal) => Promise<{ endpoint?: string } | void>
  /** A one-off message for screen readers. */
  notice?: string
  /** Demo only, when status is left out: oom halts the run once at sheet 690 with a paper jam. */
  scenario?: 'healthy' | 'oom'
  /** Extra class on the root. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/* Marks: small original drawings kept under the old export names. */
export const QwenColorMark = PlatenPress
export const MetaColorMark = PaperReel
export const HuggingFaceMark = OrderLedger

/* Formatting. */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const fmtDuration = (sec: number) => {
  const t = Math.max(0, Math.round(sec))
  if (t < 60) return `${t}s`
  if (t < 3600) return `${Math.floor(t / 60)}m ${t % 60}s`
  return `${Math.floor(t / 3600)}h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}m`
}
const fmtLoss = (v: number | undefined) => (v === undefined ? '–' : `${v.toFixed(1)}%`)
const fmtInt = (n: number) => n.toLocaleString('en-US')
const fmtSpeed = (v: number | undefined) => (v === undefined ? '–' : `${Math.round(v)} sheets a min`)
const formName = (i: number) => `Form ${String.fromCharCode(65 + (i % 26))}`

const statusMeta: Record<TrainingStatus, { label: string; tone: 'accent' | 'neutral' | 'warning' | 'success' | 'danger'; icon: ReactNode }> = {
  queued: { label: 'Waiting', tone: 'neutral', icon: <Clock size={iconSize.sm} aria-hidden="true" /> },
  running: { label: 'Printing', tone: 'accent', icon: <span className={s.spinner} aria-hidden="true" /> },
  paused: { label: 'Paused', tone: 'warning', icon: <Pause size={iconSize.sm} aria-hidden="true" /> },
  completed: { label: 'Finished', tone: 'success', icon: <CircleCheck size={iconSize.sm} aria-hidden="true" /> },
  failed: { label: 'Halted', tone: 'danger', icon: <CircleX size={iconSize.sm} aria-hidden="true" /> },
  cancelled: { label: 'Cancelled', tone: 'neutral', icon: <XIcon size={iconSize.sm} aria-hidden="true" /> },
}
const eventIcon: Record<TrainingEventKind, ReactNode> = {
  start: <Play size={iconSize.sm} aria-hidden="true" />,
  checkpoint: <Save size={iconSize.sm} aria-hidden="true" />,
  eval: <FlaskConical size={iconSize.sm} aria-hidden="true" />,
  epoch: <Flag size={iconSize.sm} aria-hidden="true" />,
  info: <Info size={iconSize.sm} aria-hidden="true" />,
  warning: <TriangleAlert size={iconSize.sm} aria-hidden="true" />,
  error: <CircleX size={iconSize.sm} aria-hidden="true" />,
  done: <CircleCheck size={iconSize.sm} aria-hidden="true" />,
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
const PAD_L = 30
const PAD_R = 6
const PAD_T = 8
const PLOT_H = 150
const SVG_H = PAD_T + PLOT_H + 24

const DEFAULT_MODEL = { name: 'Platen press 2', mark: <QwenColorMark /> }

/** A press run monitor: spoilage as one bar per bundle with the proof reject rate as a stepped line over a fixed sheet axis, a run log under it, and a side column holding the order, the controls, the figures and one progress row per form. Controls and the hand off to the bindery sit in the side column. */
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
  const name = p.name ?? 'Press run'

  /* Series: bars for spoilage, a held line for the proof reject rate. */
  const series = useMemo(() => {
    const bars = loss.filter((l) => l.train !== undefined).map((l) => ({ step: l.step, v: l.train as number }))
    const checks = loss.filter((l) => l.val !== undefined).map((l) => ({ step: l.step, v: l.val as number }))
    const last = Math.max(bars.at(-1)?.step ?? 0, checks.at(-1)?.step ?? 0)
    const gaps = bars.slice(1).map((b, i) => b.step - bars[i].step).filter((g) => g > 0).sort((a, b) => a - b)
    const unit = gaps.length ? gaps[Math.floor(gaps.length / 2)] : total / 40
    return { bars, checks, last, unit }
  }, [loss, total])
  const seedKey = loss.slice(0, 3).map((l) => Math.max(l.train ?? 0, l.val ?? 0)).join(',')
  const yMax = useMemo(() => {
    const m = Math.max(0, ...loss.slice(0, 3).map((l) => Math.max(l.train ?? 0, l.val ?? 0)))
    return m ? Math.max(2, Math.ceil(m * 1.1)) : 8
    // The axis is fixed from the first samples so nothing rescales mid-run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedKey])

  const [w, setW] = useState(420)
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
  const X = (v: number) => PAD_L + (v / total) * plotW
  const Y = (v: number) => PAD_T + (1 - clamp(v, 0, yMax) / yMax) * PLOT_H
  const barW = Math.max(2, X(series.unit) - X(0) - 2)

  const stepped = useMemo(() => {
    let d = ''
    let prevY = 0
    series.checks.forEach((c, i) => {
      const x = PAD_L + (c.step / total) * plotW
      const y = PAD_T + (1 - clamp(c.v, 0, yMax) / yMax) * PLOT_H
      d += i === 0 ? `M${x.toFixed(1)} ${y.toFixed(1)}` : `H${x.toFixed(1)}V${y.toFixed(1)}`
      prevY = y
    })
    if (series.checks.length) d += `H${(PAD_L + (series.last / total) * plotW).toFixed(1)}`
    return { d, prevY }
  }, [series, total, plotW, yMax])

  /* Inspect a bar with the arrow keys or by pointer. */
  const [inspect, setInspect] = useState<number | null>(null)
  const count = series.bars.length
  const sample = inspect !== null && inspect < count ? series.bars[inspect] : null
  const checkNear = (st: number) => { let v: number | undefined; for (const q of series.checks) { if (q.step <= st) v = q.v; else break } return v }
  const shownTrain = sample ? sample.v : series.bars.at(-1)?.v
  const shownVal = sample ? checkNear(sample.step) : series.checks.at(-1)?.v
  const shownStep = sample ? sample.step : step
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!count) return
    const cur = inspect ?? count - 1
    const jump = e.shiftKey ? 5 : 1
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
    series.bars.forEach((q, i) => { if (Math.abs(q.step - st) < Math.abs(series.bars[best].step - st)) best = i })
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
      if (!ctl.signal.aborted) setDeploy({ state: 'error', message: err instanceof Error && err.message ? err.message : 'The hand off failed.' })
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
  useEffect(() => { if (deploy.state === 'done') setLive('Sent to the bindery'); else if (deploy.state === 'error') setLive(deploy.message ?? 'The hand off failed') }, [deploy])

  const startingUp = status === 'running' && loss.length === 0
  const badge = startingUp ? { label: 'Warming up', tone: 'accent' as const, icon: statusMeta.running.icon } : statusMeta[status]
  const per = total / epochs
  const formNow = status === 'completed' ? epochs : clamp(Math.floor(step / per) + 1, 1, epochs)
  const stats: TrainingMetric[] = status === 'completed'
    ? (p.metrics ?? [
        { label: 'Final spoilage', value: fmtLoss(series.bars.at(-1)?.v) },
        { label: 'Proof reject', value: fmtLoss(series.checks.at(-1)?.v) },
        { label: 'Sheets', value: fmtInt(total) },
        { label: 'Run time', value: p.elapsed === undefined ? '–' : fmtDuration(p.elapsed) },
      ]).slice(0, 4)
    : [
        { label: 'Now printing', value: formName(formNow - 1) },
        { label: 'Press speed', value: fmtSpeed(p.learningRate) },
        { label: 'Run time', value: p.elapsed === undefined ? '–' : fmtDuration(p.elapsed) },
        { label: 'Time left', value: p.eta === undefined ? '–' : `${status === 'queued' ? 'About ' : ''}${fmtDuration(p.eta)}` },
      ]
  const shownEvents = events.slice(-4).reverse()
  const yTicks = [0, yMax / 2, yMax]
  const forms = Array.from({ length: epochs }, (_, i) => ({ i, pct: Math.round(clamp((step - i * per) / per, 0, 1) * 100) }))
  const cancellable = status === 'queued' || status === 'running' || status === 'paused'
  const inspectX = sample ? X(sample.step) : null
  const chartLabel = `Spoilage chart, ${sample ? `sheet ${fmtInt(sample.step)}` : 'latest bundle'}: spoilage ${fmtLoss(shownTrain)}, proof reject ${fmtLoss(shownVal)}. Use the arrow keys to inspect bundles.`
  const ctxKey = status === 'failed' ? 'error' : deploy.state === 'done' ? 'deployed' : deploy.state === 'error' ? 'derr' : 'dataset'
  const hasActions = (cancellable && p.onCancel) || (status === 'running' && p.onPause) || (status === 'paused' && p.onResume) || (status === 'failed' && p.onRetry) || ((status === 'completed' || status === 'failed' || status === 'cancelled') && p.onRestart) || (status === 'completed' && p.onDeploy && deploy.state !== 'done')

  return (
    <ChartFrame loading={props.loading} shape="bars"><div ref={rootRef} data-house="" className={cx(s.shell, p.className)}>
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

      <div className={s.body}>
        <div className={s.main}>
          <div className={s.band}>
            <span className={s.key}><i className={s.swatch} />Spoilage per bundle <b>{fmtLoss(shownTrain)}</b></span>
            <span className={s.key}><i className={s.swatch} data-s="val" />Proof reject <b>{fmtLoss(shownVal)}</b></span>
            <span className={s.stepText}>Sheet {fmtInt(Math.round(shownStep))} of {fmtInt(total)}</span>
          </div>
          <div className={s.plot}>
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
                    <text className={s.axis} x={PAD_L - 6} y={Y(t) + 4} textAnchor="end">{Math.round(t)}%</text>
                  </g>
                ))}
                {forms.slice(1).map((f) => <line key={f.i} className={s.divider} x1={X(f.i * per)} x2={X(f.i * per)} y1={PAD_T} y2={PAD_T + PLOT_H} />)}
                {series.bars.map((b, i) => (
                  <motion.rect
                    key={b.step}
                    className={s.bar}
                    x={X(b.step) - barW / 2}
                    y={Y(b.v)}
                    width={barW}
                    height={Math.max(1, Y(0) - Y(b.v))}
                    data-dim={inspect !== null && inspect !== i}
                    initial={reduced ? false : { scaleY: 0 }}
                    animate={{ scaleY: 1 }}
                    transition={transitions.chart}
                  />
                ))}
                {stepped.d && <path className={s.hold} d={stepped.d} />}
                <line className={s.headLine} x1={0} x2={0} y1={PAD_T} y2={PAD_T + PLOT_H} style={{ transform: `translateX(${X(step).toFixed(1)}px)`, opacity: loss.length ? 1 : 0 }} />
                {inspectX !== null && <line className={s.inspect} x1={inspectX} x2={inspectX} y1={PAD_T} y2={PAD_T + PLOT_H} />}
                {forms.map((f) => (
                  <text key={f.i} className={s.axis} x={(X(f.i * per) + X((f.i + 1) * per)) / 2} y={PAD_T + PLOT_H + 18} textAnchor="middle">{formName(f.i)}</text>
                ))}
              </svg>
              {(status === 'queued' || startingUp) && <div className={s.activity}>{p.activity ?? (startingUp ? 'Warming up the press' : 'Waiting for the press')}</div>}
            </div>
          </div>

          <h4 className={s.logHead}>Run log</h4>
          <ul className={s.events} aria-label="Recent log entries">
            <AnimatePresence initial={false} mode="popLayout">
              {shownEvents.map((e) => (
                <motion.li key={e.id} layout="position" className={s.event} data-kind={e.kind} initial={{ opacity: 0, y: reduced ? 0 : -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.layout}>
                  <span className={s.eventIcon}>{eventIcon[e.kind]}</span>
                  <span className={s.eventText}>{e.label}</span>
                  <span className={s.eventStep}>{e.step !== undefined ? `Sheet ${fmtInt(e.step)}` : ''}</span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>

        <aside className={s.side} aria-label="Run controls and figures">
          {hasActions && (
            <div className={s.actions} role="group" aria-label="Run controls">
              {cancellable && p.onCancel && (
                <button type="button" className={s.btn} data-v={confirming ? 'danger' : undefined} onClick={cancelPress}><XIcon size={iconSize.md} aria-hidden="true" />{confirming ? 'Confirm cancel' : 'Cancel'}</button>
              )}
              {status === 'running' && p.onPause && <button type="button" className={s.btn} onClick={p.onPause}><Pause size={iconSize.md} aria-hidden="true" />Pause</button>}
              {status === 'paused' && p.onResume && <button type="button" className={s.btn} data-v="primary" onClick={p.onResume}><Play size={iconSize.md} aria-hidden="true" />Resume</button>}
              {status === 'failed' && p.onRetry && <button type="button" className={s.btn} data-v="primary" onClick={p.onRetry}><RotateCcw size={iconSize.md} aria-hidden="true" />Restart from last stack</button>}
              {(status === 'completed' || status === 'failed' || status === 'cancelled') && p.onRestart && <button type="button" className={s.btn} onClick={p.onRestart}><RotateCcw size={iconSize.md} aria-hidden="true" />Run again</button>}
              {status === 'completed' && p.onDeploy && deploy.state !== 'done' && (
                <button type="button" className={s.btn} data-v="primary" aria-busy={deploy.state === 'loading'} onClick={() => { if (deploy.state !== 'loading') void runDeploy() }}>
                  {deploy.state === 'loading' ? <span className={s.spinner} aria-hidden="true" /> : null}{deploy.state === 'error' ? 'Retry hand off' : deploy.state === 'loading' ? 'Sending' : 'Send to bindery'}
                </button>
              )}
            </div>
          )}
          <div className={s.ctx} data-tone={status === 'failed' ? 'danger' : deploy.state === 'done' ? 'success' : undefined}>
            <Fade id={ctxKey}>
              {status === 'failed' && p.error ? (
                <span className={s.ctxRow}><CircleAlert size={iconSize.sm} aria-hidden="true" /><span>{p.error}</span></span>
              ) : deploy.state === 'done' ? (
                <span className={s.ctxRow}><CircleCheck size={iconSize.sm} aria-hidden="true" /><span>Sent to the bindery{deploy.endpoint ? ` at ${deploy.endpoint}` : ''}</span>{deploy.endpoint && <button type="button" className={s.copy} aria-label="Copy bindery address" onClick={() => void copy()}>{copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}</button>}</span>
              ) : deploy.state === 'error' ? (
                <span className={s.ctxRow} data-tone="danger"><CircleAlert size={iconSize.sm} aria-hidden="true" /><span>{deploy.message}</span></span>
              ) : p.dataset ? (
                <span className={s.ctxRow}>{p.dataset.mark}<span>{p.dataset.name}</span>{p.dataset.examples !== undefined && <em>{fmtInt(p.dataset.examples)} copies</em>}</span>
              ) : <span />}
            </Fade>
          </div>
          <dl className={s.stats}>
            {stats.map((m) => (
              <div key={m.label} className={s.stat}>
                <dt><Fade id={m.label}>{m.label}</Fade></dt>
                <dd><Fade id={`${m.label}${m.value}`}>{m.value}{m.hint && <span className={s.hint}>{m.hint}</span>}</Fade></dd>
              </div>
            ))}
          </dl>
          <ol className={s.forms} aria-label="Progress by form">
            {forms.map((f) => (
              <li key={f.i} className={s.form} data-now={status !== 'completed' && f.i === formNow - 1}>
                <span className={s.formName}>{formName(f.i)}</span>
                <span className={s.formTrack} aria-hidden="true"><span className={s.formFill} style={{ transform: `scaleX(${f.pct / 100})` }} /></span>
                <span className={s.formPct}>{f.pct}%</span>
              </li>
            ))}
          </ol>
        </aside>
      </div>
      <div className={s.sr} role="status" aria-live="polite">{live}</div>
     </div>
    </div></ChartFrame>
  )
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/* ---------- Simulation ---------- */
const TOTAL = 1200
const EPOCHS = 4
const SECONDS_PER_STEP = 0.46
const BUNDLE = 30
const noise = (n: number) => { const h = Math.sin(n * 12.9898) * 43758.5453; return h - Math.floor(h) - 0.5 }
const spoilAt = (st: number) => Math.max(0.4, 1.1 + 5.6 * Math.exp(-st / 380) + noise(st) * 0.7)
const rejectAt = (st: number) => Math.max(0.3, 0.8 + 4.4 * Math.exp(-st / 380) + noise(st + 5000) * 0.3)
const speedAt = (st: number) => 90 + 70 * (1 - Math.exp(-st / 300))
const cleanRate = ['93% clean', '95% clean', '97% clean', '98% clean']

type SimState = { status: TrainingStatus; step: number; loss: LossSample[]; events: TrainingEvent[]; error?: string; oomHit: boolean; queueLeft: number; seq: number }
const evt = (seq: number, kind: TrainingEventKind, label: string, step?: number): TrainingEvent => ({ id: `e${seq}`, kind, label, step })
const initialSim = (): SimState => {
  const loss: LossSample[] = []
  for (let st = 0; st <= 330; st += BUNDLE) loss.push({ step: st, train: spoilAt(st), val: st % 90 === 0 ? rejectAt(st) : undefined })
  return { status: 'running', step: 330, loss, events: [evt(0, 'start', 'Run started on platen press 2', 0), evt(1, 'eval', `Proof check: ${cleanRate[0]}`, 300)], oomHit: false, queueLeft: 0, seq: 2 }
}

function advance(state: SimState, scenario: 'healthy' | 'oom'): SimState {
  if (state.status === 'queued') {
    const left = state.queueLeft - 1
    if (left > 0) return { ...state, queueLeft: left }
    return { ...state, status: 'running', queueLeft: 0, events: [evt(state.seq, 'start', 'Run started on platen press 2', 0)], seq: state.seq + 1 }
  }
  if (state.status !== 'running') return state
  const from = state.step
  let step = Math.min(TOTAL, from + BUNDLE)
  const events = [...state.events]
  let seq = state.seq
  const push = (kind: TrainingEventKind, label: string, at: number) => { events.push(evt(seq, kind, label, at)); seq += 1 }
  if (scenario === 'oom' && !state.oomHit && step >= 690) {
    step = 690
    push('error', 'Paper jam at the folder', 690)
    return { ...state, status: 'failed', step, loss: [...state.loss, { step, train: spoilAt(step) }], events, error: 'Paper jam at the folder. Restart from the last counted stack at sheet 600.', oomHit: true, seq }
  }
  for (let b = 300; b <= TOTAL; b += 300) {
    if (from < b && step >= b) {
      push('eval', `Proof check: ${cleanRate[b / 300 - 1]}`, b)
      if (b % 600 === 0) push('checkpoint', 'Stack counted and tied', b)
      if (b < TOTAL) push('epoch', `${formName(b / 300 - 1)} printed`, b)
    }
  }
  const loss = [...state.loss, { step, train: spoilAt(step), val: step % 90 === 0 || step >= TOTAL ? rejectAt(step) : undefined }]
  if (step >= TOTAL) { push('done', 'Run finished', TOTAL); return { ...state, status: 'completed', step, loss, events, seq } }
  return { ...state, step, loss, events, seq }
}

/** The hook behind the demo: returns every JobMonitor prop for a simulated press run. */
export function useTrainingRunSimulation({ scenario = 'healthy', active = true }: { scenario?: 'healthy' | 'oom'; active?: boolean } = {}): JobMonitorProps {
  const [state, setState] = useState<SimState>(initialSim)
  useInterval(() => setState((cur) => advance(cur, scenario)), active && (state.status === 'running' || state.status === 'queued') ? 600 : null)
  const set = (status: TrainingStatus) => setState((cur) => ({ ...cur, status }))
  const restart = () => setState((cur) => ({ status: 'queued', step: 0, loss: [], events: [], oomHit: scenario === 'oom' ? cur.oomHit : false, queueLeft: 4, seq: cur.seq + 1 }))
  const retry = () => setState((cur) => ({
    ...cur, status: 'running', step: 600, error: undefined,
    loss: cur.loss.filter((l) => l.step <= 600),
    events: [...cur.events, evt(cur.seq, 'info', 'Restarted from the last counted stack', 600)], seq: cur.seq + 1,
  }))
  const deploy = useCallback((signal: AbortSignal) => new Promise<{ endpoint?: string }>((resolve, reject) => {
    const id = window.setTimeout(() => resolve({ endpoint: 'bindery.fenwick-mill.example/jobs/harvest-almanac' }), 1200)
    signal.addEventListener('abort', () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  }), [])
  const queued = state.status === 'queued'
  return {
    status: state.status,
    name: 'Harvest almanac, plate section',
    model: { name: 'Platen press 2', mark: <PlatenPress /> },
    details: ['Ivory 120 gsm', 'Green and umber ink'],
    dataset: { name: 'Order 5208, Fenwick Mill', examples: 12600, mark: <OrderLedger /> },
    step: state.step,
    totalSteps: TOTAL,
    epochs: EPOCHS,
    loss: state.loss,
    learningRate: queued ? undefined : speedAt(state.step),
    elapsed: Math.round(state.step * SECONDS_PER_STEP),
    eta: queued ? 640 : Math.round((TOTAL - state.step) * SECONDS_PER_STEP),
    events: state.events,
    error: state.error,
    activity: queued ? 'Waiting for platen press 2. Third in line' : undefined,
    onPause: () => set('paused'),
    onResume: () => set('running'),
    onCancel: () => set('cancelled'),
    onRetry: retry,
    onRestart: restart,
    onDeploy: deploy,
  }
}

/** The preview: a small switch above the monitor that picks a smooth shift or a jam at the folder. */
export function JobMonitorDemo(props: JobMonitorProps) {
  const [scenario, setScenario] = useState<'healthy' | 'oom'>('healthy')
  return (
    <div className={s.demo}>
      <SegmentedControl label="Simulate" value={scenario} onValueChange={(v) => setScenario(v === 'oom' ? 'oom' : 'healthy')} options={[{ value: 'healthy', label: 'Smooth shift' }, { value: 'oom', label: 'Jam at the folder' }]} />
      <JobMonitor key={scenario} {...props} scenario={scenario} />
    </div>
  )
}
