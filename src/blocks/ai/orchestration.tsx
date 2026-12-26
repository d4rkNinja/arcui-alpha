'use client'
import { AlertCircle, Check, ChevronDown, Copy, FilePen, FileText, Globe, LoaderCircle, Play, Search, Square, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { ProviderMark, Shimmer, type Provider } from './agent-approvals-marks'
import s from './orchestration.module.css'

export type ToolKind = 'search' | 'fetch' | 'read' | 'write'

export interface LaneTool {
  kind: ToolKind
  /** What the tool was pointed at, such as a query or a URL. */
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
  { id: 'sonnet', name: 'Claude Sonnet 5.5', provider: 'anthropic' },
  { id: 'haiku', name: 'Claude Haiku 5.5', provider: 'anthropic' },
  { id: 'flash', name: 'Gemini 3.8 Flash', provider: 'google' },
  { id: 'luna', name: 'GPT-6 Luna', provider: 'openai' },
]

/** Four sample subtasks with scripted tool calls. Companies, prices and pages are fictional. */
export const samplePlan: OrchestratorSubtask[] = [
  { id: 'notewise', title: 'Notewise seat pricing', instruction: 'Compare Notewise seat pricing and limits with our Team plan', script: { tools: [{ kind: 'search', target: 'notewise pricing per seat 2026', result: '6 results', at: 0, took: 1500 }, { kind: 'fetch', target: 'notewise.io/pricing', at: 1500, took: 1500 }], output: 'Team is $10 per seat on yearly billing and includes unlimited guests', outputAt: 2400, total: 5200, tokens: 14200, cost: 0.034 } },
  { id: 'paperlane', title: 'Paperlane free tier', instruction: 'Check what the Paperlane free tier includes and caps', script: { tools: [{ kind: 'search', target: 'paperlane free plan limits', at: 0, took: 2000 }, { kind: 'fetch', target: 'paperlane.app/help/free-plan', at: 2000, took: 1400 }], output: 'The free plan allows 5 members, 2 GB of storage and 30 days of history', outputAt: 2200, total: 5000, tokens: 19800, cost: 0.002 } },
  { id: 'quillstack', title: 'Quillstack discounts', instruction: 'Find the Quillstack annual discount and trial terms', script: { tools: [{ kind: 'fetch', target: 'quillstack.dev/pricing', at: 0, took: 3800 }], output: 'Annual billing saves 20 percent and the trial runs for 14 days', outputAt: 3000, total: 5200, tokens: 12600, cost: 0.006, failAt: 2200, failMessage: 'The page returned 503 Service Unavailable', retryMs: 2000 } },
  { id: 'driftboard', title: 'Driftboard add-ons', instruction: 'Map the Driftboard business tier and its paid add-ons', script: { tools: [{ kind: 'fetch', target: 'driftboard.app/pricing', at: 0, took: 2600 }, { kind: 'read', target: 'add-ons comparison table', at: 2600, took: 1600 }], output: 'Business is $18 per seat, and SSO is a $4 add-on per seat', outputAt: 2600, total: 5400, tokens: 8400, cost: 0.005 } },
]

const summaryText = 'Notewise is $10 per seat on yearly billing, Paperlane allows 5 members on its free plan, Quillstack saves 20 percent when billed yearly, and Driftboard Business is $18 per seat with SSO as a $4 add-on. Our Team plan needs a closer look at guest seats. These figures are sample data.'

const fallbackScript = (title: string): LaneScript => ({ tools: [{ kind: 'read', target: title, at: 0, took: 2000 }], output: `Finished ${title.toLowerCase()}`, outputAt: 2000, total: 4000, tokens: 6000, cost: 0.004 })

const toolMeta: Record<ToolKind, { label: string; icon: LucideIcon }> = {
  search: { label: 'Web search', icon: Search },
  fetch: { label: 'Fetch page', icon: Globe },
  read: { label: 'Read file', icon: FileText },
  write: { label: 'Write findings', icon: FilePen },
}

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
  return { tokens: Math.round(sc.tokens * progress), cost: sc.cost * progress, tool, shown, text: sc.output.slice(0, chars) }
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
  /** What the lead agent is asked to do. Shown as the card heading. */
  goal?: string
  /** Subtasks the lead plans, in order. */
  plan?: OrchestratorSubtask[]
  /** Worker lanes in order. A subtask lands on the worker named by its workerId, or on the next one. */
  workers?: OrchestratorWorker[]
  /** The lead agent shown at the top of the flow and on the summary. */
  lead?: { name: string; provider: Provider }
  /** Controlled concurrency limit from 1 to 4. Leave it out to let the control own the value. */
  concurrency?: number
  /** Starting limit when uncontrolled. */
  defaultConcurrency?: number
  /** Called when someone picks a new limit. Raising it mid run releases queued lanes at once. */
  onConcurrencyChange?: (value: number) => void
  /** Starts the first run on mount. Never starts on its own with reduced motion. */
  autoStart?: boolean
  /** Called once per finished run with the totals. */
  onComplete?: (result: OrchestratorResult) => void
  /** Class on the root element. */
  className?: string
}

/** A lead agent splits a goal into a plan, fans the subtasks out to parallel worker lanes and merges what comes back. Simulated with sample data. */
export function Orchestration({ goal = 'Compare our pricing page with four competitors and suggest changes', plan = samplePlan, workers = sampleWorkers, lead = { name: 'Claude Opus 5.5', provider: 'anthropic' }, concurrency: controlled, defaultConcurrency, onConcurrencyChange, autoStart = true, onComplete, className }: OrchestrationProps) {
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
  const statusText = run.phase === 'done' ? `Done. ${kTokens(totals.tokens)} tokens, ${dollars(totals.cost)}. The preview is a simulation.` : run.phase === 'summarizing' ? 'All workers returned. Writing the summary.' : note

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
    setNote(`Concurrency ${value}`)
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const to = e.key === 'ArrowRight' ? Math.min(maxC, limit + 1) : e.key === 'ArrowLeft' ? Math.max(1, limit - 1) : e.key === 'Home' ? 1 : e.key === 'End' ? maxC : 0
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
    <section className={cx(s.root, className)} aria-labelledby={`${uid}-goal`}>
      <header className={s.top}>
        <h3 id={`${uid}-goal`} className={s.goal}>{goal}</h3>
      </header>
      <div className={s.controls}>
        <div className={s.concurrency}>
          <span className={s.concurrencyLabel} id={`${uid}-c`}>Concurrency</span>
          <div className={s.segment} role="radiogroup" aria-labelledby={`${uid}-c`}>
            {Array.from({ length: maxC }, (_, i) => i + 1).map((v) => (
              <button key={v} type="button" role="radio" aria-checked={limit === v} tabIndex={limit === v ? 0 : -1} className={s.segmentOption} onClick={() => pick(v)} onKeyDown={onKey}>
                {limit === v && <motion.span layoutId={`${uid}-seg`} className={s.segmentBg} transition={reduced ? transitions.instant : transitions.morph} />}
                <span className={s.segmentLabel}>{v}</span>
              </button>
            ))}
          </div>
        </div>
        <button type="button" className={s.runButton} onClick={running ? stop : begin}>
          {running ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
          {running ? 'Stop' : run.phase === 'idle' ? 'Run' : 'Run again'}
        </button>
      </div>

      <div className={s.flow}>
        <div className={s.lead}>
          <ProviderMark provider={lead.provider} size="lg" />
          <span className={s.leadName}>{lead.name}</span>
          <span className={s.muted}>Lead</span>
          <span className={s.spacer} />
          {pill}
          <span className={s.elapsed}>{secs(run.t)}</span>
        </div>

        <ol className={s.plan} aria-label="Plan">
          <AnimatePresence initial={false}>
            {plan.slice(0, run.planShown).map((p) => (
              <motion.li key={p.id} initial={reduced ? false : { height: 0 }} animate={{ height: 'auto' }} transition={reduced ? transitions.instant : transitions.collapse}>{p.instruction ?? p.title}</motion.li>
            ))}
          </AnimatePresence>
        </ol>

        <ul className={s.lanes} aria-label="Workers">
          {plan.map((p, i) => {
            const lane = run.lanes[i]
            const sc = scripts[i]
            const w = workerOf(i)
            const v = laneView(sc, lane)
            const meta = toolMeta[v.tool.kind]
            const ToolIcon = meta.icon
            const isOpen = open === p.id
            const visible = (run.phase !== 'planning' && run.phase !== 'idle') || run.planShown > i
            const status =
              lane.status === 'queued' ? `Queued, place ${queuePlace(i)} in line` :
              lane.status === 'planned' ? 'Planned' :
              lane.status === 'stopped' ? 'Stopped' :
              lane.status === 'done' ? 'Returned' :
              lane.status === 'failed' ? `Failed, retrying in ${Math.ceil(lane.retryLeft / 1000)}s` :
              `${meta.label}`
            return (
              <li key={p.id} className={s.lane} data-status={lane.status} data-visible={visible}>
                <div className={s.card}>
                  <button type="button" className={s.laneButton} aria-expanded={isOpen} aria-controls={`${uid}-${p.id}`} onClick={() => setOpen(isOpen ? null : p.id)}>
                    <span className={s.cardTop}>
                      <ProviderMark provider={w.provider} size="sm" />
                      <span className={s.workerName}>{w.name}</span>
                      <span className={s.spacer} />
                      <span className={s.elapsed}>{lane.status === 'planned' || lane.status === 'queued' ? '' : secs(lane.elapsed)}</span>
                    </span>
                    <span className={s.laneTitle}>{p.title}</span>
                    <span className={s.toolLine}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span key={`${lane.status}-${v.tool.target}`} className={s.toolText} initial={reduced ? false : { opacity: 0, y: 2 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                          {lane.status === 'failed' ? (
                            <span className={s.fail}><AlertCircle aria-hidden="true" />{status}</span>
                          ) : lane.status === 'done' ? (
                            <><Check className={s.ok} aria-hidden="true" />Returned</>
                          ) : lane.status === 'running' ? (
                            <><ToolIcon aria-hidden="true" /><Shimmer>{`${meta.label} · ${v.tool.target}`}</Shimmer></>
                          ) : status}
                        </motion.span>
                      </AnimatePresence>
                    </span>
                    <span className={s.output}>
                      {lane.status === 'failed' ? <span className={s.fail}>{sc.failMessage ?? 'The call failed'}</span> : (
                        <>{v.text.slice(0, Math.max(0, v.text.length - 26))}<span className={s.fresh}>{v.text.slice(Math.max(0, v.text.length - 26))}</span></>
                      )}
                    </span>
                    <span className={s.usage}>
                      <span>{kTokens(v.tokens)} tokens <span aria-hidden="true">·</span> {dollars(v.cost)}</span>
                      <ChevronDown className={s.chev} data-open={isOpen} aria-hidden="true" />
                    </span>
                  </button>
                  <Reveal open={isOpen} id={`${uid}-${p.id}`}>
                    <ul className={s.transcript} aria-label={`${p.title} transcript`}>
                      {v.shown.length ? v.shown.map((tl) => {
                        const Icon = toolMeta[tl.kind].icon
                        return (
                          <li key={tl.target} className={s.tool}>
                            <Icon aria-hidden="true" />
                            <span className={s.toolName}><strong>{toolMeta[tl.kind].label}</strong> {tl.target}{tl.result && <span className={s.muted}><br />{tl.result}</span>}</span>
                            <span className={s.elapsed}>{secs(tl.took)}</span>
                          </li>
                        )
                      }) : <li className={s.muted}>No tool calls yet.</li>}
                    </ul>
                  </Reveal>
                </div>
              </li>
            )
          })}
        </ul>

        <div className={s.lead}>
          <ProviderMark provider={lead.provider} size="lg" />
          <span className={s.leadName}>Summary</span>
          <span className={s.spacer} />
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
                  <button type="button" className={s.copy} onClick={copy} aria-label="Copy summary">{copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}</button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{statusText}</span>
    </section>
  )
}
