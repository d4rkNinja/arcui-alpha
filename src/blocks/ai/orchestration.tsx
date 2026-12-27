'use client'
import { AlertCircle, Check, ChevronDown, Copy, LoaderCircle, Play, Square } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Shimmer, type Provider } from './agent-approvals-marks'
import { fanOut, toolGlyph } from './orchestration-art'
import { pieceFor } from './agent-approvals-art'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import s from './orchestration.module.css'

export type ToolKind = 'search' | 'fetch' | 'read' | 'write'

export interface LaneTool {
  kind: ToolKind
  /** What the tool was pointed at, such as a query or a booking. */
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
  /** The line the worker writes. It streams in once the tools have started returning. */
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
  { id: 'tempo', name: 'Tempo 3', provider: 'other' },
  { id: 'castle', name: 'Castlewright 2', provider: 'other' },
  { id: 'fianchetto', name: 'Fianchetto Mini', provider: 'other' },
  { id: 'zwischen', name: 'Zwischenzug S', provider: 'other' },
]

/** Four sample subtasks with scripted tool calls. Players, halls and numbers are fictional. */
export const samplePlan: OrchestratorSubtask[] = [
  { id: 'pairings', title: 'Draw round 6 pairings', instruction: 'Pair the remaining players by score group and avoid repeat pairings', script: { tools: [{ kind: 'search', target: 'round 5 results by score group', result: '9 score groups', at: 0, took: 1500 }, { kind: 'read', target: 'repeat pairings table', at: 1500, took: 1500 }], output: 'Nine score groups and 29 boards, with no repeat pairings in the top four groups', outputAt: 2400, total: 5200, tokens: 14200, cost: 0.034 } },
  { id: 'halls', title: 'Check hall capacity', instruction: 'Check that the east and west halls can seat 29 boards with spacing', script: { tools: [{ kind: 'search', target: 'hall bookings for round 6', at: 0, took: 2000 }, { kind: 'fetch', target: 'east hall floor plan', at: 2000, took: 1400 }], output: 'The east hall seats 20 boards and the west hall seats 12, which leaves three spare', outputAt: 2200, total: 5000, tokens: 19800, cost: 0.002 } },
  { id: 'notices', title: 'Draft player notices', instruction: 'Draft notices for players who have a bye or a colour change', script: { tools: [{ kind: 'fetch', target: 'notice template library', at: 0, took: 3800 }], output: 'Two byes and 11 colour changes need a personal notice', outputAt: 3000, total: 5200, tokens: 12600, cost: 0.006, failAt: 2200, failMessage: 'The notice template library timed out', retryMs: 2000 } },
  { id: 'prizes', title: 'Check prize eligibility', instruction: 'List players who are still eligible for the junior and senior prizes', script: { tools: [{ kind: 'fetch', target: 'federation age records', at: 0, took: 2600 }, { kind: 'read', target: 'prize rules table', at: 2600, took: 1600 }], output: 'Seven juniors and nine seniors are still eligible, and two are within half a point of the lead', outputAt: 2600, total: 5400, tokens: 8400, cost: 0.005 } },
]

const summaryText = 'Round 6 can start on time. The draw has 29 boards across the east and west halls, with two byes and 11 colour changes to announce. Seven juniors and nine seniors remain in the prize race. The notice template library timed out once, so the notices were drafted on the second try. These figures are sample data.'

const fallbackScript = (title: string): LaneScript => ({ tools: [{ kind: 'read', target: title, at: 0, took: 2000 }], output: `Finished ${title.toLowerCase()}`, outputAt: 2000, total: 4000, tokens: 6000, cost: 0.004 })

const toolLabel: Record<ToolKind, string> = { search: 'Search records', fetch: 'Look up booking', read: 'Read sheet', write: 'Write note' }

type LaneStatus = 'planned' | 'queued' | 'running' | 'failed' | 'done' | 'stopped'
interface Lane { status: LaneStatus; lt: number; elapsed: number; retryLeft: number; failedOnce: boolean }
type Phase = 'idle' | 'planning' | 'working' | 'summarizing' | 'done' | 'stopped'
interface RunState { phase: Phase; t: number; planShown: number; lanes: Lane[]; summaryLen: number; wall: number }

const TICK = 100
const PLAN_STEP = 350
const freshLane = (): Lane => ({ status: 'planned', lt: 0, elapsed: 0, retryLeft: 0, failedOnce: false })
const initialRun = (n: number, phase: Phase): RunState => ({ phase, t: 0, planShown: phase === 'idle' ? n : 0, lanes: Array.from({ length: n }, freshLane), summaryLen: 0, wall: 0 })

function release(lanes: Lane[], concurrency: number): Lane[] {
  let active = lanes.filter((l) => l.status === 'running' || l.status === 'failed').length
  return lanes.map((l) => {
    if (l.status === 'queued' && active < concurrency) { active += 1; return { ...l, status: 'running' as const } }
    return l
  })
}

function step(r: RunState, scripts: LaneScript[], concurrency: number, summaryLength: number): RunState {
  const n = scripts.length
  if (r.phase === 'planning') {
    const t = r.t + TICK
    const planShown = Math.min(n, Math.floor(t / PLAN_STEP))
    if (planShown >= n && t >= n * PLAN_STEP + PLAN_STEP) {
      return { ...r, t, planShown, phase: 'working', lanes: release(r.lanes.map((l) => ({ ...l, status: 'queued' as const })), concurrency) }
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
    lanes = release(lanes, concurrency)
    if (lanes.every((l) => l.status === 'done')) return { ...r, t, lanes, phase: 'summarizing', wall: t }
    return { ...r, t, lanes }
  }
  if (r.phase === 'summarizing') {
    const summaryLen = Math.min(summaryLength, r.summaryLen + 8)
    return { ...r, t: r.t + TICK, summaryLen, phase: summaryLen >= summaryLength ? 'done' : 'summarizing', wall: r.wall }
  }
  return r
}

const secs = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const kTokens = (n: number) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(1)}k`)
const dollars = (n: number) => `$${n.toFixed(3)}`
const ease = (x: number) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 2

function laneView(sc: LaneScript, l: Lane) {
  const progress = l.status === 'done' ? 1 : ease(l.lt / sc.total)
  const shown = sc.tools.filter((tl) => tl.at <= l.lt)
  const tool = shown[shown.length - 1] ?? sc.tools[0]
  const span = Math.max(1, sc.total - 300 - sc.outputAt)
  const chars = l.lt < sc.outputAt ? 0 : l.status === 'done' ? sc.output.length : Math.min(sc.output.length, Math.floor(((l.lt - sc.outputAt) / span) * sc.output.length))
  const fill = l.status === 'done' ? 1 : Math.min(1, l.lt / sc.total)
  return { tokens: Math.round(sc.tokens * progress), cost: sc.cost * progress, tool, shown, text: sc.output.slice(0, chars), fill }
}

function Art({ svg, className }: { svg: string; className?: string }) {
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}

function Reveal({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export interface OrchestrationProps {
  /** What the lead agent is asked to do. Shown as the block heading. */
  goal?: string
  /** Subtasks the lead plans, in order. */
  plan?: OrchestratorSubtask[]
  /** Worker tracks in order. A subtask lands on the worker named by its workerId, or on the next one. */
  workers?: OrchestratorWorker[]
  /** The lead agent shown beside the plan and on the summary. */
  lead?: { name: string; provider: Provider }
  /** Controlled concurrency limit from 1 to 4. Leave it out to let the control own the value. */
  concurrency?: number
  /** Starting limit when uncontrolled. */
  defaultConcurrency?: number
  /** Called when someone picks a new limit. Raising it mid run releases queued tracks at once. */
  onConcurrencyChange?: (value: number) => void
  /** Starts the first run on mount. Never starts on its own with reduced motion. */
  autoStart?: boolean
  /** Called once per finished run with the totals. */
  onComplete?: (result: OrchestratorResult) => void
  /** Class on the root element. */
  className?: string
}

/** A lead agent splits a tournament task into a plan, hands the pieces to parallel worker tracks and merges what comes back. Simulated with sample data. */
export function Orchestration({ goal = 'Prepare round 6 of the Harbour City Open', plan = samplePlan, workers = sampleWorkers, lead = { name: 'Atlas 5 Chief', provider: 'other' }, concurrency: controlled, defaultConcurrency, onConcurrencyChange, autoStart = true, onComplete, className }: OrchestrationProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const lanesCount = plan.length
  const maxC = Math.min(4, Math.max(1, lanesCount))
  const [own, setOwn] = useState(Math.min(defaultConcurrency ?? maxC, maxC))
  const limit = Math.min(maxC, Math.max(1, controlled ?? own))
  const scripts = plan.map((p) => p.script ?? fallbackScript(p.title))
  const [run, setRun] = useState<RunState>(() => initialRun(lanesCount, autoStart && !reduced ? 'planning' : 'idle'))
  const [open, setOpen] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [note, setNote] = useState('')
  const completed = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const running = run.phase === 'planning' || run.phase === 'working' || run.phase === 'summarizing'
  useInterval(() => setRun((r) => step(r, scripts, limit, summaryText.length)), running ? TICK : null)

  const returned = run.lanes.filter((l) => l.status === 'done').length
  const working = run.lanes.filter((l) => l.status === 'running' || l.status === 'failed').length
  const workerOf = (i: number) => workers.find((w) => w.id === plan[i].workerId) ?? workers[i % workers.length]

  const totals = {
    tokens: run.lanes.reduce((a, l, i) => a + laneView(scripts[i], l).tokens, 0),
    cost: run.lanes.reduce((a, l, i) => a + laneView(scripts[i], l).cost, 0),
    sequential: run.lanes.reduce((a, l) => a + l.elapsed, 0) + PLAN_STEP * lanesCount,
  }

  useEffect(() => {
    if (run.phase === 'done' && !completed.current) {
      completed.current = true
      onComplete?.({ summary: summaryText, tokens: totals.tokens, cost: totals.cost, wallMs: run.wall, sequentialMs: totals.sequential, speedup: totals.sequential / Math.max(1, run.wall) })
    }
  })
  const statusText = run.phase === 'done' ? `Done. ${kTokens(totals.tokens)} tokens, ${dollars(totals.cost)}. The preview is a simulation.` : run.phase === 'summarizing' ? 'All workers returned. Writing the brief.' : note

  const begin = useCallback(() => {
    completed.current = false
    setCopied(false)
    setRun(initialRun(lanesCount, 'planning'))
    setNote('Planning. The preview is a simulation.')
  }, [lanesCount])

  const stop = () => {
    setRun((r) => ({ ...r, phase: 'stopped', lanes: r.lanes.map((l) => (l.status === 'done' ? l : { ...l, status: 'stopped' as const })) }))
    setNote('Stopped')
  }

  const pick = (value: number) => {
    setOwn(value)
    onConcurrencyChange?.(value)
    setRun((r) => (r.phase === 'working' ? { ...r, lanes: release(r.lanes, value) } : r))
    setNote(`Parallel tracks ${value}`)
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? Math.min(maxC, limit + 1) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? Math.max(1, limit - 1) : e.key === 'Home' ? 1 : e.key === 'End' ? maxC : 0
    if (!to) return
    e.preventDefault()
    pick(to)
    e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')[to - 1]?.focus()
  }

  const copy = () => {
    void navigator.clipboard?.writeText(summaryText.slice(0, run.summaryLen)).catch(() => undefined)
    setCopied(true)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1600)
  }

  const pill =
    run.phase === 'planning' ? <span className={s.pill} data-tone="accent"><Shimmer>Planning</Shimmer></span> :
    run.phase === 'working' ? <span className={s.pill} data-tone="accent"><LoaderCircle className={s.spin} aria-hidden="true" />{working} working</span> :
    run.phase === 'summarizing' ? <span className={s.pill} data-tone="accent"><Shimmer>Summarizing</Shimmer></span> :
    run.phase === 'done' ? <span className={s.pill} data-tone="success"><Check aria-hidden="true" />Done</span> :
    run.phase === 'stopped' ? <span className={s.pill}>Stopped</span> :
    <span className={s.pill}>Ready</span>

  const queuePlace = (i: number) => run.lanes.slice(0, i).filter((l) => l.status === 'queued').length + 1

  return (
    <section className={cx(s.root, className)} data-house aria-labelledby={`${uid}-goal`}>
      <header className={s.head}>
        <h3 id={`${uid}-goal`} className={s.goal}>{goal}</h3>
        <div className={s.headTools}>
          <div className={s.concurrency}>
            <span className={s.concurrencyLabel} id={`${uid}-c`}>Parallel tracks</span>
            <div className={s.segment} role="radiogroup" aria-labelledby={`${uid}-c`}>
              <ElasticIndicator selector='[aria-checked="true"]' className={s.segmentBg} />
              {Array.from({ length: maxC }, (_, i) => i + 1).map((v) => (
                <button key={v} type="button" role="radio" aria-checked={limit === v} tabIndex={limit === v ? 0 : -1} className={s.segmentOption} onClick={() => pick(v)} onKeyDown={onKey}>
                  <span className={s.segmentLabel}>{v}</span>
                </button>
              ))}
            </div>
          </div>
          <Button type="button" variant="primary" size="sm" className={s.runButton} onClick={running ? stop : begin}>
            {running ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
            {running ? 'Stop' : run.phase === 'idle' ? 'Run' : 'Run again'}
          </Button>
        </div>
      </header>

      <div className={s.body}>
        <div className={s.margin}>
          <div className={s.lead}>
            <Art svg={pieceFor(lead.name)} className={s.leadGlyph} />
            <span className={s.leadText}>
              <span className={s.leadName}>{lead.name}</span>
              <span className={s.muted}>Coordinator</span>
            </span>
          </div>
          <div className={s.status}>
            {pill}
            <span className={s.elapsed}>{secs(run.t)}</span>
          </div>
          <h4 className={s.marginTitle}>Plan</h4>
          <ol className={s.plan} aria-label="Plan">
            <AnimatePresence initial={false}>
              {plan.slice(0, run.planShown).map((p) => (
                <motion.li key={p.id} initial={reduced ? false : { height: 0 }} animate={{ height: 'auto' }} transition={reduced ? transitions.instant : transitions.collapse}>{p.instruction ?? p.title}</motion.li>
              ))}
            </AnimatePresence>
          </ol>
          {run.planShown === 0 && <Art svg={fanOut} className={s.fanOut} />}
        </div>

        <ul className={s.lanes} aria-label="Workers">
          <GlideHighlight hover="[data-glide-row]" className={s.glide} />
          {plan.map((p, i) => {
            const lane = run.lanes[i]
            const sc = scripts[i]
            const w = workerOf(i)
            const v = laneView(sc, lane)
            const label = toolLabel[v.tool.kind]
            const isOpen = open === p.id
            const visible = (run.phase !== 'planning' && run.phase !== 'idle') || run.planShown > i
            const status =
              lane.status === 'queued' ? `Queued, place ${queuePlace(i)} in line` :
              lane.status === 'planned' ? 'Planned' :
              lane.status === 'stopped' ? 'Stopped' :
              lane.status === 'done' ? 'Returned' :
              lane.status === 'failed' ? `Failed, retrying in ${Math.ceil(lane.retryLeft / 1000)}s` :
              'Working'
            const showTool = lane.status === 'running' || lane.status === 'failed' || lane.status === 'done'
            return (
              <li key={p.id} className={s.lane} data-status={lane.status} data-visible={visible}>
                <button type="button" data-glide-row="" className={s.laneButton} aria-expanded={isOpen} aria-controls={`${uid}-${p.id}`} onClick={() => setOpen(isOpen ? null : p.id)}>
                  <span className={s.laneHead}>
                    <Art svg={pieceFor(w.name)} className={s.glyph} />
                    <span className={s.workerName}>{w.name}</span>
                    <span className={s.chip} data-status={lane.status}>
                      {lane.status === 'failed' && <AlertCircle aria-hidden="true" />}
                      {lane.status === 'done' && <Check aria-hidden="true" />}
                      {status}
                    </span>
                    <span className={s.elapsed}>{lane.status === 'planned' || lane.status === 'queued' ? '' : secs(lane.elapsed)}</span>
                  </span>
                  <span className={s.laneTitle}>{p.title}</span>
                  <span className={s.track} aria-hidden="true">
                    <span className={s.fill} style={{ transform: `scaleX(${v.fill})` }} />
                    {sc.tools.map((tl) => <span key={tl.target} className={s.marker} style={{ left: `${Math.round((tl.at / sc.total) * 100)}%` }} />)}
                  </span>
                  {showTool && (
                    <span className={s.toolLine}>
                      <motion.span key={`${lane.status}-${v.tool.target}`} className={s.toolText} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                        {lane.status === 'done' ? (
                          <>{label} · {v.tool.target}</>
                        ) : lane.status === 'failed' ? (
                          <span className={s.fail}>{sc.failMessage ?? 'The call failed'}</span>
                        ) : (
                          <><Art svg={toolGlyph(v.tool.kind)} className={s.glyph} /><Shimmer>{`${label} · ${v.tool.target}`}</Shimmer></>
                        )}
                      </motion.span>
                    </span>
                  )}
                  {lane.status !== 'failed' && v.text && (
                    <span className={s.output}>{v.text.slice(0, Math.max(0, v.text.length - 26))}<span className={s.fresh}>{v.text.slice(Math.max(0, v.text.length - 26))}</span></span>
                  )}
                  <span className={s.usage}>
                    <span>{kTokens(v.tokens)} tokens <span aria-hidden="true">·</span> {dollars(v.cost)}</span>
                    <ChevronDown className={s.chev} data-open={isOpen} aria-hidden="true" />
                  </span>
                </button>
                <Reveal open={isOpen} id={`${uid}-${p.id}`}>
                  <ul className={s.transcript} aria-label={`${p.title} transcript`}>
                    {v.shown.length ? v.shown.map((tl) => (
                      <li key={tl.target} className={s.tool}>
                        <Art svg={toolGlyph(tl.kind)} className={s.glyph} />
                        <span className={s.toolName}><strong>{toolLabel[tl.kind]}</strong> {tl.target}{tl.result && <span className={s.muted}><br />{tl.result}</span>}</span>
                        <span className={s.elapsed}>{secs(tl.took)}</span>
                      </li>
                    )) : <li className={s.muted}>No tool calls yet.</li>}
                  </ul>
                </Reveal>
              </li>
            )
          })}
        </ul>
      </div>

      <footer className={s.foot}>
        <div className={s.footHead}>
          <Art svg={pieceFor(lead.name)} className={s.glyph} />
          <span className={s.leadName}>Round brief</span>
          <span className={s.pill} data-tone={returned === lanesCount ? 'success' : undefined}>
            {returned === lanesCount ? <Check aria-hidden="true" /> : <span className={s.hollow} aria-hidden="true" />}
            {returned} of {lanesCount} returned
          </span>
        </div>
        <AnimatePresence initial={false}>
          {run.summaryLen > 0 && (
            <motion.div className={s.summary} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
              <p className={s.summaryText}>{summaryText.slice(0, run.summaryLen)}</p>
              {run.phase === 'done' && (
                <div className={s.totals}>
                  <span><strong>{kTokens(totals.tokens)}</strong> tokens</span>
                  <span><strong>{dollars(totals.cost)}</strong></span>
                  <span><strong>{secs(run.wall)}</strong> wall time</span>
                  <span><strong>{secs(totals.sequential)}</strong> in sequence</span>
                  <Button type="button" variant="ghost" size="sm" className={s.copy} onClick={copy} aria-label={`${copied ? 'Copied' : 'Copy'} brief`}>{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}</Button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </footer>
      <span className={s.srOnly} role="status" aria-live="polite">{statusText}</span>
    </section>
  )
}
