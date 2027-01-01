'use client'
import { FastForward, RefreshCw, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import { clamp, clock, rng, useKeepFocus, usePlayback, type LoadStatus } from '../sim/sim'
import { Meter, SampleNote, StateGlyph, StateView, Transport, sim } from '../sim/sim-parts'
import s from './recovery-retry-flow.module.css'

export type FailureMode = 'transient' | 'rate-limited' | 'persistent'

export interface RecoveryRetryFlowProps {
  /** How the primary model fails. */
  mode?: FailureMode
  /** Attempts on the primary model before giving up or falling back. */
  maxAttempts?: number
  /** First backoff delay in milliseconds. It doubles each attempt. */
  baseDelay?: number
  /** Switch to the fallback model when the primary keeps failing. */
  fallback?: boolean
  /** Name of the primary model. */
  primary?: string
  /** Name of the fallback model. */
  fallbackModel?: string
  /** Seed for the jitter added to each delay. */
  seed?: number
  /** Start playing on mount. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the flow. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called with the moment, in milliseconds, at which a call in progress was cancelled. */
  onCancel?: (at: number) => void
}

interface Seg { id: string; kind: 'attempt' | 'backoff' | 'fallback'; label: string; detail: string; start: number; end: number; ok: boolean }
const failure: Record<FailureMode, { code: string; text: string }> = { transient: { code: '503', text: 'Service unavailable' }, 'rate-limited': { code: '429', text: 'Rate limited, retry after 4s' }, persistent: { code: '500', text: 'Internal error' } }

/** Build the whole recovery as a list of timed segments. */
export function buildRecovery({ mode, maxAttempts, baseDelay, fallback, primary, fallbackModel, seed }: Required<Pick<RecoveryRetryFlowProps, 'mode' | 'maxAttempts' | 'baseDelay' | 'fallback' | 'primary' | 'fallbackModel' | 'seed'>>) {
  const draw = rng(seed)
  const segs: Seg[] = []
  let t = 0
  let outcome: 'recovered' | 'fallback' | 'failed' = 'failed'
  let recoveredOn = 0
  for (let n = 1; n <= maxAttempts; n++) {
    const ok = mode === 'transient' && n >= Math.min(3, maxAttempts)
    const ms = 600 + Math.round(draw() * 400)
    segs.push({ id: `a${n}`, kind: 'attempt', label: `Attempt ${n} on ${primary}`, detail: ok ? '200 OK' : `${failure[mode].code} ${failure[mode].text}`, start: t, end: t + ms, ok })
    t += ms
    if (ok) { outcome = 'recovered'; recoveredOn = n; break }
    if (n < maxAttempts || fallback) {
      const jitter = 0.75 + draw() * 0.5
      const delay = Math.min(30000, Math.round(baseDelay * 2 ** (n - 1) * jitter))
      const wait = mode === 'rate-limited' ? Math.max(delay, 4000) : delay
      segs.push({ id: `b${n}`, kind: 'backoff', label: n < maxAttempts ? `Wait before attempt ${n + 1}` : 'Wait before the fallback', detail: `${clock(wait)}${mode === 'rate-limited' ? ', honouring Retry-After' : ', with jitter'}`, start: t, end: t + wait, ok: true })
      t += wait
    }
  }
  if (outcome === 'failed' && fallback) {
    const ms = 900
    segs.push({ id: 'fb', kind: 'fallback', label: `Fallback to ${fallbackModel}`, detail: '200 OK', start: t, end: t + ms, ok: true })
    t += ms
    outcome = 'fallback'
  }
  return { segs, end: t, outcome, recoveredOn }
}

const modes: { value: FailureMode; label: string }[] = [{ value: 'transient', label: 'Transient' }, { value: 'rate-limited', label: 'Rate limited' }, { value: 'persistent', label: 'Persistent' }]

/** Shows a failing call recovering: attempts, exponential backoff with jitter, and a fallback model. Change how it fails and replay. */
export function RecoveryRetryFlow({ mode: modeProp = 'transient', maxAttempts: maxProp = 4, baseDelay = 1000, fallback: fbProp = true, primary = 'Large model', fallbackModel = 'Small model', seed = 9, autoplay = false, status = 'ready', onRetry, onCancel }: RecoveryRetryFlowProps = {}) {
  const [mode, setMode] = useState<FailureMode>(modeProp)
  const [fallback, setFallback] = useState(fbProp)
  const [max, setMax] = useState(clamp(maxProp, 1, 6))
  // Each new try draws new jitter, the way a real retry would.
  const [tries, setTries] = useState(0)
  const [cancelled, setCancelled] = useState<number | null>(null)
  const plan = useMemo(() => buildRecovery({ mode, maxAttempts: max, baseDelay, fallback, primary, fallbackModel, seed: seed + tries }), [mode, max, baseDelay, fallback, primary, fallbackModel, seed, tries])
  const pb = usePlayback({ duration: Math.max(1, plan.end), autoplay, initial: Math.round(plan.end * 0.4), step: 33 })
  const t = pb.time
  const panel = useKeepFocus<HTMLDivElement>()
  const finished = t >= plan.end
  const result = plan.outcome === 'recovered' ? `Recovered on attempt ${plan.recoveredOn}` : plan.outcome === 'fallback' ? `Recovered with ${fallbackModel}` : `Failed after ${max} ${max === 1 ? 'attempt' : 'attempts'}`
  const waiting = plan.segs.find((x) => x.kind === 'backoff' && t >= x.start && t < x.end)
  const longest = Math.max(1, ...plan.segs.filter((x) => x.kind === 'backoff').map((x) => x.end - x.start))
  // A new setting is a new call, so it starts from the first attempt.
  const change = (fn: () => void) => { fn(); setCancelled(null); pb.restart() }
  const stopped = cancelled !== null
  const cancel = () => { pb.pause(); setCancelled(t); onCancel?.(Math.round(t)) }
  const again = () => { setTries((n) => n + 1); setCancelled(null); pb.restart() }
  const jump = (dir: 1 | -1) => {
    const target = dir === 1 ? plan.segs.find((x) => x.start > t + 1)?.start : [...plan.segs].reverse().find((x) => x.start < t - 1)?.start
    pb.pause()
    pb.seek(target ?? (dir === 1 ? plan.end : 0))
  }
  const attemptChoices = Array.from({ length: Math.max(5, clamp(maxProp, 1, 6)) }, (_, i) => String(i + 1))

  return (
    <section className={sim.root} aria-labelledby="rrf-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="rrf-title" className={sim.title}>Recovery and retry</h3>
          <p className={sim.sub}>Choose how the call fails. The agent retries with growing delays, then falls back to another model.</p>
        </div>
      </header>
      <StateView status={status} onRetry={onRetry} error="The flow could not be loaded." rows={4}>
        <div ref={panel} className={sim.stack}>
          <div className={s.opts}>
            <SegmentedControl label="How the call fails" fullWidth value={mode} onValueChange={(v) => change(() => setMode(v as FailureMode))} options={modes} />
            <div className={s.row}>
              <div className={s.attempts}>
                <span aria-hidden="true">Attempts</span>
                <SegmentedControl label="Attempts" value={String(max)} onValueChange={(v) => change(() => setMax(Number(v)))} options={attemptChoices.map((n) => ({ value: n, label: n }))} />
              </div>
              <Switch label="Use a fallback model" checked={fallback} onCheckedChange={(v) => change(() => setFallback(v))} />
            </div>
          </div>
          <Transport playback={pb} label="Recovery clock" disabled={stopped} marks={plan.segs.map((x) => x.start)} alerts={plan.segs.filter((x) => !x.ok).map((x) => x.end)} onPrev={() => jump(-1)} onNext={() => jump(1)} />
          <ol className={s.flow} aria-label="Recovery plan">
            {plan.segs.map((x) => {
              const started = t >= x.start
              const over = t >= x.end
              const state = !started ? 'pending' : !over ? (stopped ? 'failed' : x.kind === 'backoff' ? 'waiting' : 'running') : x.kind === 'attempt' && !x.ok ? 'failed' : 'done'
              const progress = clamp((t - x.start) / Math.max(1, x.end - x.start), 0, 1)
              return (
                <li key={x.id} className={s.step} data-state={state} data-kind={x.kind}>
                  <span className={s.node}><StateGlyph state={state} /></span>
                  <span className={s.text}>
                    <span className={s.label}>{x.label}</span>
                    {x.kind === 'backoff' ? (
                      <>
                        <span className={s.detail}>{over ? `Waited ${x.detail}` : started ? stopped ? 'Cancelled during the wait' : `${clock(x.end - t)} left of ${x.detail}` : stopped ? 'Will not be sent' : x.detail}</span>
                        <Meter value={progress} label={x.label} tone="warning" style={{ width: `${Math.max(12, ((x.end - x.start) / longest) * 100)}%` }} />
                      </>
                    ) : <span className={s.detail}>{over ? x.detail : started ? stopped ? 'Request cancelled' : 'Request in flight' : stopped ? 'Will not be sent' : 'Not sent yet'}</span>}
                  </span>
                  <span className={s.when}>{clock(x.start)}</span>
                </li>
              )
            })}
          </ol>
          <div className={s.result} data-outcome={stopped ? 'failed' : finished ? plan.outcome : undefined}>
            <StateGlyph state={stopped ? 'failed' : !finished ? (pb.playing ? 'running' : 'waiting') : plan.outcome === 'failed' ? 'failed' : 'done'} />
            <p role="status">{stopped ? `Cancelled after ${clock(cancelled)}` : finished ? result : pb.playing ? 'Recovering' : 'Paused'}</p>
            <span className={sim.btnRow}>
              {stopped || (finished && plan.outcome === 'failed') ? (
                <Button size="sm" variant="primary" data-focus-home onClick={again}><RefreshCw size={iconSize.md} aria-hidden="true" />Try again</Button>
              ) : (
                <>
                  <Button size="sm" variant="secondary" disabled={!waiting} onClick={() => waiting && pb.seek(waiting.end)}><FastForward size={iconSize.md} aria-hidden="true" />Skip wait</Button>
                  <Button size="sm" variant="ghost" disabled={finished} onClick={cancel}><X size={iconSize.md} aria-hidden="true" />Cancel</Button>
                </>
              )}
            </span>
          </div>
        </div>
      </StateView>
      <SampleNote />
    </section>
  )
}
