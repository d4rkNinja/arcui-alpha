'use client'
import { AlertCircle, Check, ChevronDown, Play, Square } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { collapse, draw, enter, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import type { Provider } from './agent-approvals-marks'
import { ModelMark, type PickerMark } from './model-picker'
import { toolGlyph } from './orchestration-art'
import s from './orchestration.module.css'

export type ToolKind = 'search' | 'fetch' | 'read' | 'write'

export interface LaneTool {
  kind: ToolKind
  /** What the tool was pointed at, such as a query or a file. */
  target: string
  /** A short result line for the transcript. */
  result?: string
  /** Milliseconds after the lane starts. */
  at: number
  /** How long the call takes, in milliseconds. */
  took: number
}

export interface LaneScript {
  tools: LaneTool[]
  /** The line the worker returns. It streams in once the tools have started returning. */
  output: string
  /** Milliseconds after the lane starts when the output begins. */
  outputAt: number
  /** Milliseconds the lane takes from start to return. */
  total: number
  /** Tokens used by the end of the run. */
  tokens: number
  /** Cost in dollars by the end of the run. */
  cost: number
  /** Optional failure: the lane fails here, counts down, then retries. */
  failAt?: number
  failMessage?: string
  retryMs?: number
}

export interface OrchestratorSubtask {
  id: string
  title: string
  /** The line the lead writes in its plan. */
  instruction?: string
  /** The worker that takes it. Defaults to the next worker in order. */
  workerId?: string
  /** The scripted behaviour of the built-in simulation. */
  script?: LaneScript
}

export interface OrchestratorWorker {
  id: string
  name: string
  provider: Provider
  /** The sign shown beside the worker name. */
  mark?: PickerMark
}

export interface OrchestratorResult {
  summary: string
  tokens: number
  cost: number
  wallMs: number
  sequentialMs: number
  speedup: number
}

const sampleWorkers: OrchestratorWorker[] = [
  { id: 'medium', name: 'Atlas Medium', provider: 'other', mark: 'burst' },
  { id: 'code', name: 'Meridian Code', provider: 'other', mark: 'knot' },
  { id: 'mini', name: 'Atlas Mini', provider: 'other', mark: 'burst' },
  { id: 'long', name: 'Northwind Long', provider: 'other', mark: 'wave' },
]

/** Four sample subtasks with scripted tool calls. */
export const samplePlan: OrchestratorSubtask[] = [
  { id: 'errors', title: 'Group the new errors', instruction: 'Group checkout errors logged since release 4.12', script: { tools: [{ kind: 'search', target: 'checkout errors since 4.12', result: '412 events', at: 0, took: 1500 }, { kind: 'read', target: 'error samples', at: 1500, took: 1500 }], output: '96% of 412 errors are one timeout in the payment client', outputAt: 2400, total: 5200, tokens: 14200, cost: 0.034 } },
  { id: 'diff', title: 'Review the release diff', instruction: 'Read what changed in the payments code', script: { tools: [{ kind: 'read', target: 'payments/client.ts', at: 0, took: 2000 }, { kind: 'search', target: 'timeout settings', at: 2000, took: 1400 }], output: 'The payment client timeout dropped from 30 s to 3 s', outputAt: 2600, total: 6200, tokens: 19800, cost: 0.062 } },
  { id: 'latency', title: 'Check payment latency', instruction: 'Compare payment latency before and after the release', script: { tools: [{ kind: 'fetch', target: 'payments p95 dashboard', at: 0, took: 3800 }], output: 'p95 latency is 4.1 s, unchanged since last month', outputAt: 3000, total: 4600, tokens: 8600, cost: 0.006, failAt: 2200, failMessage: 'The metrics API timed out', retryMs: 2000 } },
  { id: 'tickets', title: 'Read support tickets', instruction: 'Read the checkout tickets opened this week', script: { tools: [{ kind: 'search', target: 'tickets tagged checkout', result: '11 tickets', at: 0, took: 2600 }, { kind: 'read', target: 'ticket threads', at: 2600, took: 1600 }], output: '11 tickets report a long spinner, then “Payment failed”', outputAt: 2600, total: 5400, tokens: 12400, cost: 0.012 } },
]

const summaryText = 'Release 4.12 lowered the payment client timeout from 30 s to 3 s. Payment latency has not changed (p95 4.1 s), so most slow payments now fail. Restore the 30 s timeout and add one retry. Figures are sample data.'

/** What each worker contributes. A partial answer is built only from the workers that returned. */
const findings: Record<string, string> = {
  diff: 'Release 4.12 lowered the payment client timeout from 30 s to 3 s.',
  errors: '96% of the new errors are one timeout in the payment client.',
  latency: 'Payment latency has not changed (p95 4.1 s).',
  tickets: '11 support tickets report failed payments.',
}
function partialAnswer(plan: OrchestratorSubtask[], lanes: Lane[]) {
  const missing = plan.filter((_, i) => lanes[i].skipped)
  const known = plan.filter((p, i) => !lanes[i].skipped && findings[p.id]).map((p) => findings[p.id])
  const cause = missing.some((p) => p.id === 'diff') ? 'The cause is not confirmed without the release diff.' : 'Restore the 30 s timeout and add one retry.'
  return [`Partial answer, without "${missing.map((p) => p.title).join('" and "')}".`, ...(plan === samplePlan ? [...known, cause, 'Figures are sample data.'] : [summaryText])].join(' ')
}

const fallbackScript = (title: string): LaneScript => ({ tools: [{ kind: 'read', target: title, at: 0, took: 2000 }], output: `Finished ${title.toLowerCase()}`, outputAt: 2000, total: 4000, tokens: 6000, cost: 0.004 })

const toolLabel: Record<ToolKind, string> = { search: 'Searching', fetch: 'Looking up', read: 'Reading', write: 'Writing' }

type LaneStatus = 'planned' | 'queued' | 'running' | 'failed' | 'done' | 'stopped'
interface Lane { status: LaneStatus; lt: number; elapsed: number; retryLeft: number; failedOnce: boolean; startedAt?: number; /** Stopped on its own: the run finishes without it. */ skipped?: boolean }
type Phase = 'idle' | 'planning' | 'working' | 'summarizing' | 'done' | 'stopped'
interface RunState { phase: Phase; t: number; planShown: number; lanes: Lane[]; summaryLen: number; wall: number; workStart: number; /** Where a stopped run carries on from. */ resumeTo?: Phase }

const TICK = 100
const PLAN_STEP = 350
const freshLane = (): Lane => ({ status: 'planned', lt: 0, elapsed: 0, retryLeft: 0, failedOnce: false })
const initialRun = (n: number, phase: Phase): RunState => ({ phase, t: 0, planShown: phase === 'idle' ? n : 0, lanes: Array.from({ length: n }, freshLane), summaryLen: 0, wall: 0, workStart: 0 })

function release(lanes: Lane[], concurrency: number): Lane[] {
  let active = lanes.filter((l) => l.status === 'running' || l.status === 'failed').length
  return lanes.map((l) => {
    if (l.status === 'queued' && active < concurrency) { active += 1; return { ...l, status: 'running' as const } }
    return l
  })
}
/** Notes when each running lane first started, so its bar can be placed on the shared time axis. */
const stamp = (lanes: Lane[], t: number) => lanes.map((l) => (l.status === 'running' && l.startedAt === undefined ? { ...l, startedAt: t } : l))

function step(r: RunState, scripts: LaneScript[], concurrency: number, summaryLength: number): RunState {
  const n = scripts.length
  if (r.phase === 'planning') {
    const t = r.t + TICK
    const planShown = Math.min(n, Math.floor(t / PLAN_STEP))
    if (planShown >= n && t >= n * PLAN_STEP + PLAN_STEP) {
      return { ...r, t, planShown, phase: 'working', workStart: t, lanes: stamp(release(r.lanes.map((l) => ({ ...l, status: 'queued' as const })), concurrency), t) }
    }
    return { ...r, t, planShown }
  }
  if (r.phase === 'working') {
    const t = r.t + TICK
    let lanes = r.lanes.map((l, i): Lane => {
      const sc = scripts[i]
      if (l.status === 'running') {
        const lt = l.lt + TICK
        const elapsed = l.elapsed + TICK
        if (sc.failAt !== undefined && !l.failedOnce && lt >= sc.failAt) return { ...l, lt: sc.failAt, elapsed, status: 'failed', failedOnce: true, retryLeft: sc.retryMs ?? 2000 }
        if (lt >= sc.total) return { ...l, lt: sc.total, elapsed, status: 'done' }
        return { ...l, lt, elapsed }
      }
      if (l.status === 'failed') {
        const retryLeft = l.retryLeft - TICK
        return retryLeft <= 0 ? { ...l, status: 'running', retryLeft: 0, elapsed: l.elapsed + TICK } : { ...l, retryLeft, elapsed: l.elapsed + TICK }
      }
      return l
    })
    lanes = stamp(release(lanes, concurrency), t)
    if (lanes.every((l) => l.status === 'done' || l.skipped)) return { ...r, t, lanes, phase: 'summarizing', wall: t }
    return { ...r, t, lanes }
  }
  if (r.phase === 'summarizing') {
    const summaryLen = Math.min(summaryLength, r.summaryLen + 8)
    return { ...r, t: r.t + TICK, summaryLen, phase: summaryLen >= summaryLength ? 'done' : 'summarizing' }
  }
  return r
}

const lengthOf = (sc: LaneScript) => sc.total + (sc.failAt !== undefined ? (sc.retryMs ?? 2000) : 0)
/** How long the lanes should take at this limit, so the time axis holds still while they grow. */
function estimate(scripts: LaneScript[], limit: number) {
  const slots = Array.from({ length: limit }, () => 0)
  for (const sc of scripts) slots[slots.indexOf(Math.min(...slots))] += lengthOf(sc)
  return Math.max(...slots)
}

/** Stops every lane that has not returned, keeping how far it got. */
const halt = (r: RunState): RunState => ({ ...r, phase: 'stopped', resumeTo: r.phase, lanes: r.lanes.map((l) => (l.status === 'done' || r.phase === 'planning' ? l : { ...l, status: 'stopped' as const })) })
function carryOn(r: RunState, concurrency: number): RunState {
  const phase = r.resumeTo ?? 'planning'
  if (phase !== 'working') return { ...r, phase, resumeTo: undefined }
  const lanes = r.lanes.map((l) => (l.status !== 'stopped' || l.skipped ? l : { ...l, status: l.retryLeft > 0 ? ('failed' as const) : ('queued' as const) }))
  return { ...r, phase, resumeTo: undefined, lanes: stamp(release(lanes, concurrency), r.t) }
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`
const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 2

function laneView(sc: LaneScript, l: Lane) {
  const progress = l.status === 'done' ? 1 : ease(l.lt / sc.total)
  const shown = sc.tools.filter((tl) => tl.at <= l.lt)
  const tool = shown[shown.length - 1] ?? sc.tools[0]
  const span = Math.max(1, sc.total - 300 - sc.outputAt)
  const chars = l.lt < sc.outputAt ? 0 : l.status === 'done' ? sc.output.length : Math.min(sc.output.length, Math.floor(((l.lt - sc.outputAt) / span) * sc.output.length))
  return { tokens: Math.round(sc.tokens * progress), cost: sc.cost * progress, tool, shown, text: sc.output.slice(0, chars) }
}

function ToolGlyph({ kind }: { kind: ToolKind }) {
  return <span className={s.glyph} aria-hidden="true" dangerouslySetInnerHTML={{ __html: toolGlyph(kind) }} />
}

export interface OrchestrationProps {
  /** What the lead agent is asked to do. Shown as the block heading. */
  goal?: string
  /** Subtasks the lead plans, in order. */
  plan?: OrchestratorSubtask[]
  /** Workers in order. A subtask lands on the worker named by its workerId, or on the next one. */
  workers?: OrchestratorWorker[]
  /** The lead agent that plans and merges. */
  lead?: { name: string; provider: Provider }
  /** Controlled concurrency limit from 1 to 4. Leave it out to let the control own the value. */
  concurrency?: number
  /** Starting limit when uncontrolled. */
  defaultConcurrency?: number
  /** Called when someone picks a new limit. Raising it mid run releases queued workers at once. */
  onConcurrencyChange?: (value: number) => void
  /** Starts the first run on mount. Never starts on its own with reduced motion. */
  autoStart?: boolean
  /** Called once per finished run with the totals. */
  onComplete?: (result: OrchestratorResult) => void
  /** Class on the root element. */
  className?: string
}

/** A lead agent splits a goal into a plan, runs workers in parallel on one shared time axis and merges what comes back. Simulated with sample data. */
export function Orchestration({ goal = 'Find why checkout errors rose after release 4.12', plan = samplePlan, workers = sampleWorkers, lead = { name: 'Atlas Large', provider: 'other' }, concurrency: controlled, defaultConcurrency, onConcurrencyChange, autoStart = true, onComplete, className }: OrchestrationProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const count = plan.length
  const maxC = Math.min(4, Math.max(1, count))
  const [own, setOwn] = useState(Math.min(defaultConcurrency ?? maxC, maxC))
  const limit = Math.min(maxC, Math.max(1, controlled ?? own))
  const scripts = plan.map((p) => p.script ?? fallbackScript(p.title))
  const [run, setRun] = useState<RunState>(() => initialRun(count, autoStart && !reduced ? 'planning' : 'idle'))
  const [open, setOpen] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const completed = useRef(false)

  const running = run.phase === 'planning' || run.phase === 'working' || run.phase === 'summarizing'
  useInterval(() => setRun((r) => step(r, scripts, limit, r.lanes.some((l) => l.skipped) ? partialAnswer(plan, r.lanes).length : summaryText.length)), running ? TICK : null)

  const returned = run.lanes.filter((l) => l.status === 'done').length
  const working = run.lanes.filter((l) => l.status === 'running' || l.status === 'failed').length
  const workerOf = (i: number) => workers.find((w) => w.id === plan[i].workerId) ?? workers[i % workers.length]
  const views = run.lanes.map((l, i) => laneView(scripts[i], l))
  const totals = {
    tokens: views.reduce((a, v) => a + v.tokens, 0),
    cost: views.reduce((a, v) => a + v.cost, 0),
    sequential: run.lanes.reduce((a, l) => a + l.elapsed, 0) + PLAN_STEP * count,
  }
  const axis = Math.max(estimate(scripts, limit), ...run.lanes.map((l) => (l.startedAt === undefined ? 0 : l.startedAt - run.workStart + l.elapsed)))
  const speedup = totals.sequential / Math.max(1, run.wall)

  const answer = run.lanes.some((l) => l.skipped) ? partialAnswer(plan, run.lanes) : summaryText
  useEffect(() => {
    if (run.phase === 'done' && !completed.current) {
      completed.current = true
      onComplete?.({ summary: answer, tokens: totals.tokens, cost: totals.cost, wallMs: run.wall, sequentialMs: totals.sequential, speedup })
    }
  })

  const begin = useCallback(() => {
    completed.current = false
    setRun(initialRun(count, 'planning'))
    setNote('Planning. The run is a simulation.')
  }, [count])
  const stop = () => {
    setRun(halt)
    setNote('Stopped. Resume keeps the work already done.')
  }
  const resume = () => {
    setRun((r) => carryOn(r, limit))
    setNote('Resumed')
  }
  const skip = (i: number) => {
    setRun((r) => {
      const lanes = r.lanes.map((l, j): Lane => (j === i ? { ...l, status: 'stopped', skipped: true, retryLeft: 0 } : l))
      return { ...r, lanes: r.phase === 'working' ? stamp(release(lanes, limit), r.t) : lanes }
    })
    setNote(`Stopped ${plan[i].title}. The answer will say it is missing.`)
  }
  const rerun = (i: number) => {
    completed.current = false
    setRun((r) => {
      // Whatever else was stopped by the Stop button stays stopped; only this worker goes again.
      const lanes = r.lanes.map((l, j): Lane => (j === i ? { ...freshLane(), status: 'queued' } : l.status === 'stopped' ? { ...l, skipped: true } : l))
      return { ...r, phase: 'working', resumeTo: undefined, summaryLen: 0, wall: 0, lanes: stamp(release(lanes, limit), r.t) }
    })
    setNote(`Running ${plan[i].title} again`)
  }
  const pick = (value: number) => {
    setOwn(value)
    onConcurrencyChange?.(value)
    setRun((r) => (r.phase === 'working' ? { ...r, lanes: stamp(release(r.lanes, value), r.t) } : r))
    setNote(`Up to ${value} workers at once`)
  }

  const phaseText = run.phase === 'planning' ? 'Planning' : run.phase === 'working' ? `${working} working` : run.phase === 'summarizing' ? 'Merging results' : run.phase === 'done' ? 'Done' : run.phase === 'stopped' ? 'Stopped' : 'Ready to run'
  const statusText = run.phase === 'done' ? `Done. ${returned} of ${count} returned. The run is a simulation.` : run.phase === 'summarizing' ? 'All workers returned. Merging the results.' : note
  const grow = { ...collapse, transition: reduced ? transitions.instant : collapse.transition }

  return (
    <section className={cx(s.root, className)} data-house aria-labelledby={`${uid}-goal`}>
      <header className={s.head}>
        <div className={s.heading}>
          <h3 id={`${uid}-goal`} className={s.goal}>{goal}</h3>
          <p className={s.sub}>{lead.name} plans the work and merges the results. Simulated run.</p>
        </div>
        <span className={s.control}>
          {run.phase === 'stopped' && <Button type="button" variant="ghost" onClick={begin}>Start over</Button>}
          <Button type="button" variant={running || run.phase === 'done' ? 'secondary' : 'primary'} onClick={running ? stop : run.phase === 'stopped' ? resume : begin}>
            {running ? <Square size={iconSize.xs} aria-hidden="true" fill="currentColor" /> : <Play size={iconSize.sm} aria-hidden="true" />}
            {running ? 'Stop' : run.phase === 'idle' ? 'Run' : run.phase === 'stopped' ? 'Resume' : 'Run again'}
          </Button>
        </span>
      </header>

      <div className={s.bar}>
        <dl className={s.stats}>
          <div><dt>Returned</dt><dd><AnimatedCounter value={returned} suffix={`/${count}`} size="sm" /></dd></div>
          <div><dt>Tokens</dt><dd><AnimatedCounter value={totals.tokens / 1000} decimals={1} suffix="k" size="sm" /></dd></div>
          <div><dt>Cost</dt><dd><AnimatedCounter value={totals.cost} prefix="$" decimals={3} size="sm" /></dd></div>
        </dl>
        <div className={s.limit}>
          <span className={s.limitLabel} aria-hidden="true">At once</span>
          <SegmentedControl label="Workers at once" value={String(limit)} onValueChange={(v) => pick(Number(v))} options={Array.from({ length: maxC }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
        </div>
      </div>

      <div className={s.phase}>
        <span className={s.phaseText} data-tone={run.phase === 'done' ? 'success' : undefined}>
          {run.phase === 'done' && <Check size={iconSize.md} aria-hidden="true" />}
          {running ? <TextShimmer>{phaseText}</TextShimmer> : phaseText}
        </span>
        <span className={s.time}>{secs(run.t)}</span>
      </div>

      <ul className={s.lanes} aria-label="Workers">
        <GlideHighlight hover="[data-glide-row]" className={s.glide} />
        {plan.slice(0, run.phase === 'planning' || run.resumeTo === 'planning' ? run.planShown : count).map((p, i) => {
          const lane = run.lanes[i]
          const sc = scripts[i]
          const w = workerOf(i)
          const v = views[i]
          const isOpen = open === p.id
          const queuePlace = run.lanes.slice(0, i).filter((l) => l.status === 'queued').length + 1
          const start = lane.startedAt === undefined ? 0 : (lane.startedAt - run.workStart) / axis
          const failed = sc.failAt !== undefined && lane.failedOnce && lane.startedAt !== undefined
          return (
            <motion.li key={p.id} className={s.lane} data-status={lane.status} initial={reduced || run.phase !== 'planning' ? false : enter.initial} animate={enter.animate} transition={reduced ? transitions.instant : enter.transition}>
              {/* reuse-ok: the whole worker row (name, status, timeline) is one disclosure hit area */}
              <button type="button" data-glide-row="" className={s.row} aria-expanded={isOpen} aria-controls={`${uid}-${p.id}`} onClick={() => setOpen(isOpen ? null : p.id)}>
                <span className={s.mark}><ModelMark mark={w.mark} size={iconSize.md} /></span>
                <span className={s.main}>
                  <span className={s.title}>{p.title}</span>
                  <span className={s.worker}>{w.name}</span>
                </span>
                <span className={s.side}>
                  {lane.status === 'done' && (
                    <svg className={s.tick} viewBox="0 0 24 24" aria-hidden="true">
                      <motion.path d="M5 13l4 4L19 7" initial={reduced ? false : draw.initial} animate={draw.animate} transition={draw.transition} />
                    </svg>
                  )}
                  <span className={s.time}>{lane.status === 'planned' || lane.status === 'queued' ? '' : secs(lane.elapsed)}</span>
                  <ChevronDown size={iconSize.md} className={s.chevron} data-open={isOpen || undefined} aria-hidden="true" />
                </span>
                <span className={s.line}>
                  {lane.status === 'planned' && <span className={s.quiet}>{p.instruction ?? 'Planned'}</span>}
                  {lane.status === 'queued' && <span className={s.quiet}>Waiting, number {queuePlace} in line</span>}
                  {lane.status === 'stopped' && <span className={s.quiet}>{lane.skipped ? 'Left out of the answer' : 'Stopped before returning'}</span>}
                  {lane.status === 'failed' && <span className={s.fail}><AlertCircle size={iconSize.sm} aria-hidden="true" />{sc.failMessage ?? 'The call failed'}. Retrying in {Math.ceil(lane.retryLeft / 1000)} s</span>}
                  {lane.status === 'running' && (v.text ? <span className={s.output}>{v.text}</span> : <span className={s.quiet}><ToolGlyph kind={v.tool.kind} /><TextShimmer>{`${toolLabel[v.tool.kind]} ${v.tool.target}`}</TextShimmer></span>)}
                  {lane.status === 'done' && <span className={s.output}>{v.text}</span>}
                </span>
                <span className={s.track} aria-hidden="true">
                  <span className={s.fill} style={{ transform: `translateX(${start * 100}%) scaleX(${lane.startedAt === undefined ? 0 : lane.elapsed / axis})` }} />
                  {failed && <span className={s.gap} style={{ transform: `translateX(${(start + sc.failAt! / axis) * 100}%) scaleX(${Math.max(0, Math.min(sc.retryMs ?? 2000, lane.elapsed - sc.failAt!)) / axis})` }} />}
                </span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div id={`${uid}-${p.id}`} className={s.reveal} {...grow}>
                    <ul className={s.transcript} aria-label={`${p.title} transcript`}>
                      {v.shown.length && lane.startedAt !== undefined ? v.shown.map((tl) => (
                        <li key={tl.target} className={s.tool}>
                          <ToolGlyph kind={tl.kind} />
                          <span className={s.toolName}>{toolLabel[tl.kind]} {tl.target}{tl.result && <span className={s.toolResult}>{tl.result}</span>}</span>
                          <span className={s.time}>{secs(tl.took)}</span>
                        </li>
                      )) : <li className={s.toolResult}>No tool calls yet.</li>}
                    </ul>
                    {run.phase !== 'planning' && run.phase !== 'idle' && (
                      <div className={s.laneActions}>
                        {lane.status === 'running' || lane.status === 'queued' || lane.status === 'failed'
                          ? <Button type="button" variant="ghost" size="sm" onClick={() => skip(i)}>Stop this worker</Button>
                          : <Button type="button" variant="soft" size="sm" onClick={() => rerun(i)}>Run this worker again</Button>}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </motion.li>
          )
        })}
      </ul>

      <AnimatePresence initial={false}>
        {run.summaryLen > 0 && (
          <motion.div className={s.reveal} {...grow}>
            <div className={s.result}>
              <div className={s.resultHead}>
                <ModelMark mark="burst" size={iconSize.md} />
                <h4 className={s.resultTitle}>Answer</h4>
                {run.phase === 'done' && <CopyButton value={answer} label="Copy answer" iconOnly variant="plain" />}
              </div>
              <p className={s.summary}>{answer.slice(0, run.summaryLen)}</p>
              {run.phase === 'done' && <p className={s.speed}>{speedup.toFixed(1)}x faster than one at a time ({secs(run.wall)} against {secs(totals.sequential)})</p>}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={s.srOnly} role="status" aria-live="polite">{statusText}</span>
    </section>
  )
}
