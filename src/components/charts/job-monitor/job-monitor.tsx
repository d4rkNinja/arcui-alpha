'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Check, CircleAlert, CircleCheck, Copy, FlaskConical, Flag, Info, Pause, Play, RotateCcw, Save, TriangleAlert, CircleX } from 'lucide-react'
import { DatasetMark, ModelMark, NetworkMark } from './job-monitor-art'
import { fade, transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Pill, type Tone } from '../../kit/kit'
import { ChartState, chartStyles as cs, DataTable, useWidth } from '../core/chart'
import { areaPath, linePath, niceTicks } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import s from './job-monitor.module.css'

export type TrainingStatus = 'queued' | 'running' | 'paused' | 'completed' | 'failed' | 'cancelled'
export type TrainingEventKind = 'start' | 'checkpoint' | 'eval' | 'epoch' | 'info' | 'warning' | 'error' | 'done'
export type TrainingEvent = { id: string; kind: TrainingEventKind; label: string; step?: number }
export type LossSample = { step: number; train?: number; val?: number }
export type TrainingMetric = { label: string; value: string; hint?: string }

export type JobMonitorProps = {
  /** Where the run is. Leave it out to play the built in simulation. */
  status?: TrainingStatus
  /** The run name. */
  name?: string
  /** The base model being trained. The mark renders at 24px. */
  model?: { name: string; mark?: ReactNode }
  /** Short facts after the model name, such as the method. */
  details?: string[]
  /** The training data behind the run. */
  dataset?: { name: string; examples?: number; mark?: ReactNode }
  /** Steps done. */
  step?: number
  /** Steps in the whole run. Fixes the x axis. */
  totalSteps?: number
  /** Number of epochs. The axis and the progress bar split into one band per epoch. */
  epochs?: number
  /** Samples, oldest first. `train` is drawn as a line, `val` as a second line with a dot at each evaluation. */
  loss?: LossSample[]
  /** The current learning rate. */
  learningRate?: number
  /** Seconds the run has taken. */
  elapsed?: number
  /** Estimated seconds left. */
  eta?: number
  /** The run log, oldest first. The newest three show. */
  events?: TrainingEvent[]
  /** Up to four results that replace the live figures when the run finishes. */
  metrics?: TrainingMetric[]
  /** A line over the empty chart while the run waits or warms up. */
  activity?: string
  /** Why the run stopped. */
  error?: string
  /** Shows Pause while training. */
  onPause?: () => void
  /** Shows Resume while paused. */
  onResume?: () => void
  /** Shows Cancel while queued, training or paused. Needs a second press on Confirm cancel. */
  onCancel?: () => void
  /** Shows Resume from checkpoint when the run failed. */
  onRetry?: () => void
  /** Shows Run again after a run finishes, fails or is cancelled. */
  onRestart?: () => void
  /** Shows Deploy to staging when the run finishes. */
  onDeploy?: (signal: AbortSignal) => Promise<{ endpoint?: string } | void>
  /** A one-off message for screen readers. */
  notice?: string
  /** Demo only, when status is left out: oom stops the run once at step 690, out of memory. */
  scenario?: 'healthy' | 'oom'
  /** Extra class on the card. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

/* Marks: small original drawings kept under the old export names. */
export const QwenColorMark = ModelMark
export const MetaColorMark = NetworkMark
export const HuggingFaceMark = DatasetMark

/* Formatting. */
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const fmtDuration = (sec: number) => {
  const t = Math.max(0, Math.round(sec))
  if (t < 60) return `${t}s`
  if (t < 3600) return `${Math.floor(t / 60)}m ${t % 60}s`
  return `${Math.floor(t / 3600)}h ${String(Math.floor((t % 3600) / 60)).padStart(2, '0')}m`
}
const fmtLoss = (v: number | undefined) => (v === undefined ? '-' : v.toFixed(2))
const fmtInt = (n: number) => n.toLocaleString('en-US')
const fmtRate = (v: number | undefined) => (v === undefined ? '-' : v.toExponential(1))

const statusMeta: Record<TrainingStatus, { label: string; tone: Tone }> = {
  queued: { label: 'Queued', tone: 'neutral' },
  running: { label: 'Training', tone: 'accent' },
  paused: { label: 'Paused', tone: 'warning' },
  completed: { label: 'Finished', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}
const eventIcon: Record<TrainingEventKind, typeof Play> = { start: Play, checkpoint: Save, eval: FlaskConical, epoch: Flag, info: Info, warning: TriangleAlert, error: CircleX, done: CircleCheck }

const PLOT_H = 188
const SVG_H = PLOT_H + 28
const DEFAULT_MODEL = { name: 'Northbeam Small 3B', mark: <ModelMark /> }

/** A training run monitor under the current loss: train and validation lines on a fixed step axis, progress by epoch, live figures, a short run log and the controls that fit the run's state. */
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
  const sim = useTrainingRunSimulation({ scenario: props.scenario ?? 'healthy', active: simulated && visible && !props.loading })
  const p: JobMonitorProps = simulated ? { ...sim, ...stripUndefined(props) } : props

  const reduced = useReducedMotion()
  const status = p.status ?? 'running'
  const total = Math.max(1, p.totalSteps ?? 1)
  const epochs = Math.max(1, p.epochs ?? 1)
  const step = clamp(p.step ?? 0, 0, total)
  const loss = useMemo(() => p.loss ?? [], [p.loss])
  const events = p.events ?? []
  const model = p.model ?? DEFAULT_MODEL
  const name = p.name ?? 'Training run'

  const train = useMemo(() => loss.filter((l) => l.train !== undefined).map((l) => ({ step: l.step, v: l.train as number })), [loss])
  const val = useMemo(() => loss.filter((l) => l.val !== undefined).map((l) => ({ step: l.step, v: l.val as number })), [loss])
  /* The axis is fixed from the first samples so nothing rescales mid-run. */
  const ticks = niceTicks(0, Math.max(0, ...loss.slice(0, 3).map((l) => Math.max(l.train ?? 0, l.val ?? 0))) * 1.05 || 3, 3)
  const yMax = ticks[ticks.length - 1]

  const [chartRef, w] = useWidth(560)
  const left = 32
  const plotW = Math.max(10, w - left - 8)
  const X = (v: number) => left + (v / total) * plotW
  const Y = (v: number) => 8 + (1 - clamp(v, 0, yMax) / yMax) * (PLOT_H - 8)
  const trainPts = train.map((q) => [X(q.step), Y(q.v)] as [number, number])
  const valPts = val.map((q) => [X(q.step), Y(q.v)] as [number, number])

  /* Inspect a sample with the arrow keys or by pointer. */
  const [inspect, setInspect] = useState<number | null>(null)
  const count = train.length
  const sample = inspect !== null && inspect < count ? train[inspect] : null
  const valNear = (at: number) => { let v: number | undefined; for (const q of val) { if (q.step <= at) v = q.v; else break } return v }
  const shownTrain = sample ? sample.v : train.at(-1)?.v
  const shownVal = sample ? valNear(sample.step) : val.at(-1)?.v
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
    const at = ((e.clientX - r.left - left) / plotW) * total
    let best = 0
    train.forEach((q, i) => { if (Math.abs(q.step - at) < Math.abs(train[best].step - at)) best = i })
    setInspect(best)
  }

  /* Controls. */
  const [confirming, setConfirming] = useState(false)
  const laterCancel = useTimeout()
  const laterCopy = useTimeout()
  const cancelRun = () => {
    if (confirming) { setConfirming(false); p.onCancel?.() } else { setConfirming(true); laterCancel(() => setConfirming(false), 3000) }
  }
  useEffect(() => { setConfirming(false) }, [status])

  const [deploy, setDeploy] = useState<{ state: 'idle' | 'loading' | 'done' | 'error'; endpoint?: string; message?: string }>({ state: 'idle' })
  const deployCtl = useRef<AbortController | null>(null)
  useEffect(() => { if (status !== 'completed') { deployCtl.current?.abort(); setDeploy({ state: 'idle' }) } }, [status])
  useEffect(() => () => deployCtl.current?.abort(), [])
  const runDeploy = async () => {
    if (!p.onDeploy || deploy.state === 'loading' || deploy.state === 'done') return
    deployCtl.current?.abort()
    const ctl = new AbortController()
    deployCtl.current = ctl
    setDeploy({ state: 'loading' })
    try {
      const res = (await p.onDeploy(ctl.signal)) as { endpoint?: string } | undefined
      if (!ctl.signal.aborted) setDeploy({ state: 'done', endpoint: res?.endpoint })
    } catch (err) {
      if (!ctl.signal.aborted) setDeploy({ state: 'error', message: err instanceof Error && err.message ? err.message : 'The deploy failed.' })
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
  useEffect(() => { if (deploy.state === 'done') setLive('Deployed to staging'); else if (deploy.state === 'error') setLive(deploy.message ?? 'The deploy failed') }, [deploy])

  const startingUp = status === 'running' && loss.length === 0
  const badge = startingUp ? { label: 'Starting', tone: 'accent' as Tone } : statusMeta[status]
  const per = total / epochs
  const epochNow = status === 'completed' ? epochs : clamp(Math.floor(step / per) + 1, 1, epochs)
  const parts = Array.from({ length: epochs }, (_, i) => ({ i, pct: Math.round(clamp((step - i * per) / per, 0, 1) * 100) }))
  const stats: TrainingMetric[] = status === 'completed'
    ? (p.metrics ?? [
        { label: 'Final loss', value: fmtLoss(train.at(-1)?.v) },
        { label: 'Validation loss', value: fmtLoss(val.at(-1)?.v) },
        { label: 'Steps', value: fmtInt(total) },
        { label: 'Run time', value: p.elapsed === undefined ? '-' : fmtDuration(p.elapsed) },
      ]).slice(0, 4)
    : [
        { label: 'Validation loss', value: fmtLoss(shownVal) },
        { label: 'Learning rate', value: fmtRate(p.learningRate) },
        { label: 'Run time', value: p.elapsed === undefined ? '-' : fmtDuration(p.elapsed) },
        { label: 'Time left', value: p.eta === undefined || status === 'failed' || status === 'cancelled' ? '-' : `${status === 'queued' ? 'About ' : ''}${fmtDuration(p.eta)}` },
      ]
  const shownEvents = events.slice(-3).reverse()
  const cancellable = status === 'queued' || status === 'running' || status === 'paused'
  const ended = status === 'completed' || status === 'failed' || status === 'cancelled'
  const inspectX = sample ? X(sample.step) : null
  const relative = train.length > 1 && shownTrain !== undefined ? percentChange(shownTrain, train[0].v) : null
  // Whole percents, so the chip does not rewrite itself on every sample.
  const change = relative && { change: relative.change, text: `${Math.round(relative.change * 100)}%` }
  const chartLabel = `Loss chart, ${sample ? `step ${fmtInt(sample.step)}` : 'latest sample'}: training ${fmtLoss(shownTrain)}, validation ${fmtLoss(shownVal)}. Use the arrow keys to inspect samples.`

  return (
    <div ref={rootRef} className={s.shell}>
      <ChartCard
        className={p.className}
        title={name}
        detail={[model.name, ...(p.details ?? [])].join(', ')}
        actions={<span className={s.badge}><Pill tone={badge.tone}>{status === 'running' && <span className={s.spinner} aria-hidden="true" />}<AnimatePresence mode="wait" initial={false}><motion.span key={badge.label} {...fade} exit={{ opacity: 0, transition: transitions.instant }}>{badge.label}</motion.span></AnimatePresence></Pill></span>}
      >
        <ChartHeadline
          loading={props.loading}
          // Printed in place: the loss changes about every second, and rolling digits would rarely be at rest to read.
          figure={shownTrain === undefined ? '-' : shownTrain.toFixed(2)}
          value={shownTrain}
          unit="training loss"
          change={change}
          goodDirection="down"
          caption={sample ? `Step ${fmtInt(sample.step)} of ${fmtInt(total)}` : `Step ${fmtInt(Math.round(step))} of ${fmtInt(total)}, epoch ${epochNow} of ${epochs}`}
        />
        {props.loading ? <ChartState state="loading" height={SVG_H} /> : (
          <>
            <div className={s.chartBlock}>
              <ul className={s.key} aria-hidden="true">
                <li><i className={s.swatch} />Training</li>
                <li><i className={s.swatch} data-s="val" />Validation</li>
              </ul>
              <div ref={chartRef} className={s.chart} role="group" tabIndex={0} aria-label={chartLabel} onKeyDown={onKey} onPointerMove={onPointer} onPointerDown={onPointer} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setInspect(null) }} onBlur={() => setInspect(null)}>
                <svg viewBox={`0 0 ${w} ${SVG_H}`} height={SVG_H} aria-hidden="true">
                  {ticks.map((t) => (
                    <g key={t}>
                      <line className={t === 0 ? cs.baseline : cs.grid} x1={left} x2={w - 8} y1={Y(t)} y2={Y(t)} />
                      <text className={cs.axis} x={left - 8} y={Y(t)} dy="0.32em" textAnchor="end">{t}</text>
                    </g>
                  ))}
                  {parts.slice(1).map((e) => <line key={e.i} className={s.divider} x1={X(e.i * per)} x2={X(e.i * per)} y1={8} y2={PLOT_H} />)}
                  {trainPts.length > 1 && <path className={s.area} d={areaPath(trainPts, trainPts.map(([x]) => [x, PLOT_H] as [number, number]))} />}
                  {trainPts.length > 0 && <path className={s.line} d={linePath(trainPts)} />}
                  {valPts.length > 0 && <path className={s.valLine} d={linePath(valPts)} />}
                  {valPts.map(([x, y], i) => <motion.circle key={val[i].step} className={s.valDot} cx={x} cy={y} r="3.5" {...fade} />)}
                  {trainPts.length > 0 && inspectX === null && <circle className={s.headDot} cx={trainPts.at(-1)![0]} cy={trainPts.at(-1)![1]} r="5" />}
                  {sample && inspectX !== null && (
                    <>
                      <line className={cs.cross} x1={inspectX} x2={inspectX} y1={8} y2={PLOT_H} />
                      <circle className={s.headDot} cx={inspectX} cy={Y(sample.v)} r="5" />
                    </>
                  )}
                  {parts.map((e) => (
                    <text key={e.i} className={cs.axis} x={X((e.i + 0.5) * per)} y={SVG_H - 6} textAnchor="middle">{plotW / epochs > 64 ? `Epoch ${e.i + 1}` : e.i + 1}</text>
                  ))}
                </svg>
                {(status === 'queued' || startingUp) && <div className={s.activity}>{p.activity ?? (startingUp ? 'Loading the model' : 'Waiting for a machine')}</div>}
              </div>
            </div>

            <ol className={s.epochs} aria-label="Progress by epoch">
              {parts.map((e) => (
                <li key={e.i} data-tone={status === 'failed' && e.i === epochNow - 1 ? 'danger' : undefined}>
                  <span className={s.track} aria-hidden="true"><span className={s.fill} style={{ transform: `scaleX(${e.pct / 100})` }} /></span>
                  <span className={s.sr}>Epoch {e.i + 1}, {e.pct} percent</span>
                </li>
              ))}
            </ol>

            <dl className={s.stats}>
              {stats.map((m) => (
                <div key={m.label}>
                  <dt>{m.label}</dt>
                  <dd>{m.value}{m.hint && <span className={s.hint}>{m.hint}</span>}</dd>
                </div>
              ))}
            </dl>

            <AnimatePresence initial={false}>
              {status === 'failed' && p.error && (
                <motion.p key="error" className={s.alert} {...fade}><CircleAlert size={iconSize.md} aria-hidden="true" /><span>{p.error}</span></motion.p>
              )}
              {deploy.state === 'error' && (
                <motion.p key="deploy-error" className={s.alert} {...fade}><CircleAlert size={iconSize.md} aria-hidden="true" /><span>{deploy.message}</span></motion.p>
              )}
              {deploy.state === 'done' && (
                <motion.p key="deployed" className={s.alert} data-tone="success" {...fade}>
                  <CircleCheck size={iconSize.md} aria-hidden="true" />
                  <span>Deployed to staging{deploy.endpoint ? ` at ${deploy.endpoint}` : ''}</span>
                  {deploy.endpoint && <Button size="sm" variant="ghost" iconOnly aria-label="Copy endpoint" onClick={() => void copy()}>{copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}</Button>}
                </motion.p>
              )}
            </AnimatePresence>

            <ul className={s.events} aria-label="Recent log entries">
              <AnimatePresence initial={false} mode="popLayout">
                {shownEvents.map((e) => {
                  const Icon = eventIcon[e.kind]
                  return (
                    <motion.li key={e.id} layout={reduced ? false : 'position'} className={s.event} data-kind={e.kind} initial={{ opacity: 0, y: reduced ? 0 : -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.layout}>
                      <Icon className={s.eventIcon} size={iconSize.md} aria-hidden="true" />
                      <span className={s.eventText}>{e.label}</span>
                      <span className={s.eventStep}>{e.step !== undefined ? `Step ${fmtInt(e.step)}` : ''}</span>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>

            <div className={s.foot}>
              {p.dataset && (
                <span className={s.dataset}>{p.dataset.mark}<span>{p.dataset.name}{p.dataset.examples !== undefined && <span className={s.hint}>{fmtInt(p.dataset.examples)} examples</span>}</span></span>
              )}
              <div className={s.actions} role="group" aria-label="Run controls">
                {cancellable && p.onCancel && <Button variant={confirming ? 'danger' : 'ghost'} onClick={cancelRun}>{confirming ? 'Confirm cancel' : 'Cancel'}</Button>}
                {status === 'running' && p.onPause && <Button variant="secondary" onClick={p.onPause}><Pause size={iconSize.md} aria-hidden="true" />Pause</Button>}
                {status === 'paused' && p.onResume && <Button variant="primary" onClick={p.onResume}><Play size={iconSize.md} aria-hidden="true" />Resume</Button>}
                {ended && p.onRestart && <Button variant={status === 'cancelled' ? 'secondary' : 'ghost'} onClick={p.onRestart}><RotateCcw size={iconSize.md} aria-hidden="true" />Run again</Button>}
                {status === 'failed' && p.onRetry && <Button variant="primary" onClick={p.onRetry}>Resume from checkpoint</Button>}
                {status === 'completed' && p.onDeploy && (
                  <Button variant="primary" status={deploy.state === 'loading' ? 'loading' : deploy.state === 'done' ? 'success' : deploy.state === 'error' ? 'error' : 'idle'} successLabel="Deployed" errorLabel="Retry deploy" onClick={() => void runDeploy()}>Deploy to staging</Button>
                )}
              </div>
            </div>
            <DataTable caption={`${name}: loss by step`} head={['Step', 'Training loss', 'Validation loss']} rows={loss.map((l) => [l.step, fmtLoss(l.train), fmtLoss(l.val)])} />
          </>
        )}
        <div className={s.sr} role="status" aria-live="polite">{live}</div>
      </ChartCard>
    </div>
  )
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/* ---------- Simulation ---------- */
const TOTAL = 1200
const EPOCHS = 4
const SECONDS_PER_STEP = 0.46
const BATCH = 30
const noise = (n: number) => { const h = Math.sin(n * 12.9898) * 43758.5453; return h - Math.floor(h) - 0.5 }
const trainAt = (st: number) => Math.max(0.2, 0.62 + 1.9 * Math.exp(-st / 360) + noise(st) * 0.16)
const valAt = (st: number) => Math.max(0.25, 0.81 + 1.75 * Math.exp(-st / 390) + noise(st + 5000) * 0.07)
const rateAt = (st: number) => 2e-5 * Math.min(1, 0.2 + st / 200) * (1 - 0.8 * (st / TOTAL))
const accuracy = ['71% accepted', '78% accepted', '82% accepted', '84% accepted']

type SimState = { status: TrainingStatus; step: number; loss: LossSample[]; events: TrainingEvent[]; error?: string; oomHit: boolean; queueLeft: number; seq: number }
const evt = (seq: number, kind: TrainingEventKind, label: string, step?: number): TrainingEvent => ({ id: `e${seq}`, kind, label, step })
const initialSim = (): SimState => {
  const loss: LossSample[] = []
  for (let st = 0; st <= 450; st += BATCH) loss.push({ step: st, train: trainAt(st), val: st % 90 === 0 ? valAt(st) : undefined })
  return { status: 'running', step: 450, loss, events: [evt(0, 'start', 'Run started', 0), evt(1, 'eval', `Evaluation: ${accuracy[0]}`, 300), evt(2, 'checkpoint', 'Checkpoint saved', 300)], oomHit: false, queueLeft: 0, seq: 3 }
}

function advance(state: SimState, scenario: 'healthy' | 'oom'): SimState {
  if (state.status === 'queued') {
    const left = state.queueLeft - 1
    if (left > 0) return { ...state, queueLeft: left }
    return { ...state, status: 'running', queueLeft: 0, events: [evt(state.seq, 'start', 'Run started', 0)], seq: state.seq + 1 }
  }
  if (state.status !== 'running') return state
  const from = state.step
  let step = Math.min(TOTAL, from + BATCH)
  const events = [...state.events]
  let seq = state.seq
  const push = (kind: TrainingEventKind, label: string, at: number) => { events.push(evt(seq, kind, label, at)); seq += 1 }
  if (scenario === 'oom' && !state.oomHit && step >= 690) {
    step = 690
    push('error', 'GPU ran out of memory', 690)
    return { ...state, status: 'failed', step, loss: [...state.loss, { step, train: trainAt(step) }], events, error: 'The GPU ran out of memory at step 690. Resume from the checkpoint at step 600.', oomHit: true, seq }
  }
  for (let b = 300; b <= TOTAL; b += 300) {
    if (from < b && step >= b) {
      if (b < TOTAL) push('epoch', `Epoch ${b / 300} finished`, b)
      push('eval', `Evaluation: ${accuracy[b / 300 - 1]}`, b)
      push('checkpoint', 'Checkpoint saved', b)
    }
  }
  const loss = [...state.loss, { step, train: trainAt(step), val: step % 90 === 0 || step >= TOTAL ? valAt(step) : undefined }]
  if (step >= TOTAL) { push('done', 'Run finished', TOTAL); return { ...state, status: 'completed', step, loss, events, seq } }
  return { ...state, step, loss, events, seq }
}

/** The hook behind the demo: returns every JobMonitor prop for a simulated training run. */
export function useTrainingRunSimulation({ scenario = 'healthy', active = true }: { scenario?: 'healthy' | 'oom'; active?: boolean } = {}): JobMonitorProps {
  const [state, setState] = useState<SimState>(initialSim)
  useInterval(() => setState((cur) => advance(cur, scenario)), active && (state.status === 'running' || state.status === 'queued') ? 600 : null)
  const set = (status: TrainingStatus) => setState((cur) => ({ ...cur, status }))
  const restart = () => setState((cur) => ({ status: 'queued', step: 0, loss: [], events: [], oomHit: scenario === 'oom' ? cur.oomHit : false, queueLeft: 4, seq: cur.seq + 1 }))
  const retry = () => setState((cur) => ({
    ...cur, status: 'running', step: 600, error: undefined,
    loss: cur.loss.filter((l) => l.step <= 600),
    events: [...cur.events, evt(cur.seq, 'info', 'Resumed from checkpoint', 600)], seq: cur.seq + 1,
  }))
  const deploy = useCallback((signal: AbortSignal) => new Promise<{ endpoint?: string }>((resolve, reject) => {
    const id = window.setTimeout(() => resolve({ endpoint: 'staging.example.com/models/support-replies' }), 1200)
    signal.addEventListener('abort', () => { window.clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }, { once: true })
  }), [])
  const queued = state.status === 'queued'
  return {
    status: state.status,
    name: 'Support reply drafts',
    model: { name: 'Northbeam Small 3B', mark: <ModelMark /> },
    details: ['LoRA fine-tune'],
    dataset: { name: 'resolved-tickets-2025', examples: 48200, mark: <DatasetMark /> },
    step: state.step,
    totalSteps: TOTAL,
    epochs: EPOCHS,
    loss: state.loss,
    learningRate: queued ? undefined : rateAt(state.step),
    elapsed: Math.round(state.step * SECONDS_PER_STEP),
    eta: queued ? 640 : Math.round((TOTAL - state.step) * SECONDS_PER_STEP),
    events: state.events,
    error: state.error,
    activity: queued ? 'Waiting for a GPU. Third in line' : undefined,
    onPause: () => set('paused'),
    onResume: () => set('running'),
    onCancel: () => set('cancelled'),
    onRetry: retry,
    onRestart: restart,
    onDeploy: deploy,
  }
}

/** The preview: the monitor on a simulated run, with one row to choose how the run goes. */
export function JobMonitorDemo(props: JobMonitorProps) {
  const [view, setView] = useState('healthy')
  const scenario = view === 'oom' ? 'oom' : 'healthy'
  return (
    <div className={s.demo} data-house="">
      <JobMonitor key={scenario} {...props} scenario={scenario} loading={view === 'loading' || props.loading} />
      <div className={s.states}>
        <span>Simulated run</span>
        <SegmentedControl label="Simulate" value={view} onValueChange={setView} options={[{ value: 'healthy', label: 'Healthy' }, { value: 'oom', label: 'Out of memory' }, { value: 'loading', label: 'Loading' }]} />
      </div>
    </div>
  )
}
