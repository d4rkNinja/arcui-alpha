'use client'
import { AnimatePresence, motion } from 'motion/react'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { Check, ExternalLink, FilePen, FileSearch, FlaskConical, GitBranch, Globe, Minus, Pause, Play, RotateCcw, Search, ShieldAlert, Square, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Popover, PopoverContent, PopoverTrigger } from '../../overlays/popover/popover'
import { agentMarks, type AgentMarkKind } from './agent-pill-art'
import s from './agent-pill.module.css'

export type AgentStatusName = 'idle' | 'working' | 'needs-input' | 'paused' | 'done' | 'failed' | 'stopped'
export type AgentStepStatus = 'pending' | 'active' | 'waiting' | 'done' | 'failed' | 'skipped'
export type AgentStep = { id: string; label: string; icon?: LucideIcon; status: AgentStepStatus; durationMs?: number }
export type AgentActivity = { label: string; icon?: LucideIcon; progress?: { value: number; total: number } }

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`
const spoken = (ms: number) => (ms < 60000 ? `${Math.round(ms / 1000)}s` : `${Math.floor(ms / 60000)}m ${Math.round((ms % 60000) / 1000)}s`)
const dur = (ms: number) => (ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`)

/* ------------------------------------------------------------------ simulation */

type Stage = { id: string; active: string; done: string; icon: LucideIcon; ms: number; gate?: 'approval' | 'fail'; total?: number }
type Scenario = { agent: { name: string; mark: ReactNode }; stages: Stage[]; outcome: string; request: string; failure: string; initial: number }

const agentMark = (kind: AgentMarkKind) => (
  <svg width={iconSize.sm} height={iconSize.sm} viewBox={agentMarks[kind].viewBox} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
    {agentMarks[kind].paths.map((d) => <path key={d} d={d} />)}
  </svg>
)

const scenarios: Record<'coding' | 'research', Scenario> = {
  coding: {
    agent: { name: 'Code agent', mark: agentMark('code') },
    stages: [
      { id: 'read', active: 'Reading the auth middleware', done: 'Read the auth middleware', icon: FileSearch, ms: 1800 },
      { id: 'trace', active: 'Searching for refreshToken', done: 'Traced the early sign-out to refreshToken', icon: Search, ms: 2400 },
      { id: 'edit', active: 'Editing session.ts', done: 'Edited session.ts', icon: FilePen, ms: 3000 },
      { id: 'tests', active: 'Running tests', done: 'Passed 24 tests', icon: FlaskConical, ms: 3600, total: 24 },
      { id: 'push', active: 'Pushing fix/session-expiry', done: 'Pushed fix/session-expiry', icon: GitBranch, ms: 1600, gate: 'approval' },
    ],
    outcome: 'Fix pushed',
    request: 'Push to fix/session-expiry?',
    failure: '',
    initial: 2400,
  },
  research: {
    agent: { name: 'Research agent', mark: agentMark('research') },
    stages: [
      { id: 'search', active: 'Searching pricing pages', done: 'Found 4 pricing pages', icon: Search, ms: 2400 },
      { id: 'fetch', active: 'Reading 4 sources', done: 'Read 4 sources', icon: Globe, ms: 2600, gate: 'fail' },
      { id: 'compare', active: 'Comparing seat limits', done: 'Compared 12 plans', icon: FlaskConical, ms: 3000 },
      { id: 'write', active: 'Writing the summary', done: 'Wrote the summary', icon: FilePen, ms: 2600 },
    ],
    outcome: 'Summary ready',
    request: '',
    failure: 'A source timed out',
    initial: 1200,
  },
}

type Sim = { clock: number; elapsed: number; resolved: boolean; paused: boolean; stopped: boolean; idle: boolean; note: string }

/** Props the status dock takes, produced by the simulation. */
export type AgentPillProps = {
  /** The run's state. Leave it out to play the built in simulated run. */
  status?: AgentStatusName
  /** What the agent is doing now, in the present tense. */
  activity?: AgentActivity
  /** Every step of the run, pending ones included. */
  steps?: AgentStep[]
  /** Elapsed run time in milliseconds. Counts up on its own while live when left out. */
  elapsedMs?: number
  /** The model or agent and its mark. */
  agent?: { name: string; mark?: ReactNode }
  /** Shows Pause in the step panel while working. */
  onPause?: () => void
  /** Shows Resume in the step panel while paused. */
  onResume?: () => void
  /** Shows Stop in the step panel while working or paused. */
  onStop?: () => void
  /** Shows Approve while the status is needs-input. */
  onApprove?: () => void
  /** Shows Deny next to Approve. */
  onDeny?: () => void
  /** Shows Retry when the run failed. */
  onRetry?: () => void
  /** Shows an Open run button in the step panel. */
  onOpenRun?: () => void
  /** Shows a Replay button in the step panel. */
  onReplay?: () => void
  /** Milliseconds after done or stopped before the pill settles back to Ready. Null keeps the result. */
  settleAfter?: number | null
  /** Which edge the pill hugs when the container is wide. */
  align?: 'start' | 'center' | 'end'
  /** Controls the step panel. */
  expanded?: boolean
  /** Opens the step panel on first render when uncontrolled. */
  defaultExpanded?: boolean
  /** Called when the step panel opens or closes. */
  onExpandedChange?: (expanded: boolean) => void
  /** How many of the latest steps the panel lists. */
  maxSteps?: number
  /** A one-off message for screen readers. */
  notice?: string
  /** Class on the root element. */
  className?: string
}

/** The scripted runs behind the preview. Nothing runs for real: approvals, retries and Open run only change local state. Pass startIdle when a demo wants the run to wait for a deliberate Start. */
export function useAgentRunSimulation(scenarioId: 'coding' | 'research' = 'coding', startDelay = 900, startIdle = false): Required<Pick<AgentPillProps, 'status' | 'activity' | 'steps' | 'elapsedMs' | 'agent'>> & AgentPillProps & { replay: () => void } {
  const sc = scenarios[scenarioId]
  const [sim, setSim] = useState<Sim>({ clock: startIdle ? 0 : sc.initial, elapsed: startIdle ? 0 : sc.initial, resolved: false, paused: false, stopped: false, idle: startIdle, note: '' })
  const later = useTimeout()

  const starts: number[] = []
  const ends: number[] = []
  let cum = 0
  sc.stages.forEach((st) => { starts.push(cum); cum += st.ms; ends.push(cum) })
  const total = cum
  const gateIndex = sc.stages.findIndex((x) => x.gate)
  const gate = gateIndex >= 0 ? sc.stages[gateIndex].gate : undefined
  const hold = gateIndex < 0 ? Infinity : gate === 'approval' ? starts[gateIndex] : ends[gateIndex]
  const held = !sim.resolved && sim.clock >= hold
  const finished = sim.clock >= total

  let status: AgentStatusName = 'working'
  if (sim.idle) status = 'idle'
  else if (sim.stopped) status = 'stopped'
  else if (sim.paused) status = 'paused'
  else if (finished) status = 'done'
  else if (held) status = gate === 'approval' ? 'needs-input' : 'failed'

  useInterval(() => {
    setSim((p) => {
      const cap = p.resolved ? total : Math.min(total, hold)
      const clock = Math.min(cap, p.clock + 100)
      const live = !p.paused && !p.stopped && !p.idle
      return { ...p, clock, elapsed: live && !(p.clock >= cap) ? p.elapsed + 100 : p.elapsed }
    })
  }, status === 'working' ? 100 : null)

  const steps: AgentStep[] = sc.stages.map((st, i) => {
    let stepStatus: AgentStepStatus = 'pending'
    if (sim.clock >= ends[i] && !(held && st.gate === 'fail' && !sim.resolved)) stepStatus = 'done'
    else if (held && st.gate === 'fail' && i === gateIndex) stepStatus = 'failed'
    else if (held && st.gate === 'approval' && i === gateIndex) stepStatus = 'waiting'
    else if (sim.clock >= starts[i]) stepStatus = 'active'
    if (sim.stopped && (stepStatus === 'active' || stepStatus === 'waiting')) stepStatus = 'skipped'
    return { id: st.id, label: stepStatus === 'done' ? st.done : st.active, icon: st.icon, status: stepStatus, durationMs: stepStatus === 'done' ? st.ms : undefined }
  })
  const activeIndex = Math.max(0, steps.findIndex((x) => x.status === 'active' || x.status === 'waiting' || x.status === 'failed'))
  const cur = sc.stages[activeIndex]
  let activity: AgentActivity = { label: sc.stages[0].active, icon: sc.stages[0].icon }
  if (status === 'idle') activity = { label: 'Ready' }
  else if (status === 'needs-input') activity = { label: sc.request, icon: ShieldAlert }
  else if (status === 'failed') activity = { label: sc.failure, icon: X }
  else if (status === 'done') activity = { label: sc.outcome, icon: Check }
  else if (cur) activity = { label: cur.active, icon: cur.icon, progress: cur.total ? { value: Math.min(cur.total, Math.round(((sim.clock - starts[activeIndex]) / cur.ms) * cur.total)), total: cur.total } : undefined }

  const act = (patch: Partial<Sim>, note: string) => setSim((p) => ({ ...p, ...patch, note }))
  const replay = useCallback(() => {
    setSim({ clock: 0, elapsed: 0, resolved: false, paused: false, stopped: false, idle: true, note: '' })
    later(() => setSim((p) => ({ ...p, idle: false })), startDelay)
  }, [later, startDelay])

  return {
    status, activity, steps, elapsedMs: sim.elapsed, agent: sc.agent, notice: sim.note,
    onPause: () => act({ paused: true }, 'Run paused'),
    onResume: () => act({ paused: false }, 'Run resumed'),
    onStop: () => act({ stopped: true, paused: false }, 'Run stopped'),
    onApprove: gate === 'approval' ? () => act({ resolved: true }, 'Approved. This is a simulation, nothing was pushed') : undefined,
    onDeny: gate === 'approval' ? () => act({ stopped: true, resolved: true }, 'Denied. The run stopped') : undefined,
    onRetry: gate === 'fail' ? () => act({ resolved: true }, 'Trying again. This is a simulation') : undefined,
    onOpenRun: () => act({}, 'Open run only shows this note in the preview'),
    onReplay: replay,
    replay,
  }
}

/* ------------------------------------------------------------------ component */

/** A compact live status pill for a running agent: its mark in a live ring, the current activity and the elapsed time, opening into the steps so far. Plays a simulated run when no status is given. */
export function AgentPill(props: AgentPillProps) {
  const sim = useAgentRunSimulation('coding', 900)
  return <AgentPillView {...(props.status ? props : { ...sim, ...stripUndefined(props) })} />
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/** The width of the pill's content, so the surface can spring to it when the activity changes. */
function useContentWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState<number>()
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    const observer = new ResizeObserver(() => setWidth(node.offsetWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

const stepNote: Record<AgentStepStatus, string> = { pending: 'queued', active: 'running', waiting: 'needs you', done: 'done', failed: 'failed', skipped: 'skipped' }

/** The presentational pill, driven entirely by props. */
export function AgentPillView({ status = 'idle', activity = { label: 'Ready' }, steps = [], elapsedMs, agent = { name: 'Agent' }, onPause, onResume, onStop, onApprove, onDeny, onRetry, onOpenRun, onReplay, settleAfter = 4000, align = 'center', expanded, defaultExpanded = false, onExpandedChange, maxSteps = 5, notice, className }: AgentPillProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(defaultExpanded)
  const hasSteps = steps.length > 0
  const open = (expanded ?? inner) && hasSteps
  const [settled, setSettled] = useState(false)
  const [ownElapsed, setOwnElapsed] = useState(0)
  const [opened, setOpened] = useState(false)
  const later = useTimeout()
  const [trackRef, width] = useContentWidth()

  const setOpen = useCallback((v: boolean) => { setInner(v); onExpandedChange?.(v) }, [onExpandedChange])

  const ended = status === 'done' || status === 'stopped'
  useEffect(() => {
    setSettled(false)
    if (!ended || settleAfter === null) return
    const t = window.setTimeout(() => setSettled(true), settleAfter)
    return () => window.clearTimeout(t)
  }, [ended, status, settleAfter])
  const live = status === 'working' || status === 'needs-input'
  useInterval(() => setOwnElapsed((v) => v + 250), elapsedMs === undefined && live ? 250 : null)
  const elapsed = elapsedMs ?? ownElapsed

  const shown: AgentStatusName = settled ? 'idle' : status
  const doneCount = steps.filter((x) => x.status === 'done').length
  const activeIndex = steps.findIndex((x) => x.status === 'active' || x.status === 'waiting' || x.status === 'failed')
  const stepAt = Math.max(1, activeIndex >= 0 ? activeIndex + 1 : Math.min(doneCount, steps.length))
  const Icon = activity.icon

  let label = activity.label
  if (shown === 'idle') label = 'Ready'
  else if (shown === 'paused') label = 'Paused'
  else if (shown === 'done') label = activity.label ? `${activity.label} in ${spoken(elapsed)}` : `Done in ${spoken(elapsed)}`
  else if (shown === 'stopped') label = 'Stopped'
  const progress = activity.progress && shown === 'working' ? activity.progress : undefined
  const announce = `${agent.name}: ${label}`
  const decision = (shown === 'needs-input' && !!(onApprove || onDeny)) || (shown === 'failed' && !!onRetry)
  const showTime = shown !== 'idle' && shown !== 'done' && !decision
  const visible = steps.filter((x) => x.status !== 'pending').slice(-maxSteps)
  const share = shown === 'done' || shown === 'failed' || shown === 'needs-input' ? 1 : steps.length ? doneCount / steps.length : 0

  const openRun = () => { onOpenRun?.(); setOpened(true); later(() => setOpened(false), 1600) }
  const canPause = shown === 'working' && !!onPause
  const canResume = shown === 'paused' && !!onResume
  const canStop = (shown === 'working' || shown === 'paused') && !!onStop
  const hasActions = canPause || canResume || canStop || !!onOpenRun || !!onReplay
  const gone = reduced ? { duration: 0 } : { duration: duration.standard, ease: easing.enter }

  const face = (
    <>
      <span className={s.mark} data-live={shown === 'working' || undefined} aria-hidden="true">
        <svg className={s.ring} viewBox="0 0 32 32">
          <circle className={s.rail} cx="16" cy="16" r="15" />
          {shown !== 'idle' && <circle className={s.arc} cx="16" cy="16" r="15" pathLength={100} strokeDasharray={`${shown === 'working' ? 28 : Math.round(share * 100)} 100`} />}
        </svg>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={shown === 'done' ? 'done' : 'mark'} className={s.glyph} initial={reduced ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }} transition={reduced ? { duration: 0 } : transitions.spring}>
            {shown === 'done' ? <Check size={iconSize.sm} /> : agent.mark ?? <FileSearch size={iconSize.sm} />}
          </motion.span>
        </AnimatePresence>
      </span>
      <span className={s.activity}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={label} className={s.roll} initial={reduced ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -10, transition: { duration: duration.instant } }} transition={reduced ? gone : { ...gone, delay: duration.instant }}>
            {Icon && shown === 'working' && <Icon className={s.activityIcon} size={iconSize.sm} aria-hidden="true" />}
            <span className={s.text}>{label}</span>
            {progress && <span className={s.count}>{progress.value}/{progress.total}</span>}
          </motion.span>
        </AnimatePresence>
      </span>
      {showTime && <span className={s.time}>{mmss(elapsed)}<span className={s.sr}> elapsed</span></span>}
    </>
  )

  return (
    <div data-house="" className={cx(s.root, className)} data-align={align}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverPrimitive.Anchor asChild>
          <motion.div
            className={s.surface}
            data-status={shown}
            data-open={open || undefined}
            role="group"
            aria-label={`${agent.name} status`}
            initial={false}
            animate={{ width: width ?? 'auto' }}
            transition={reduced || width === undefined ? { duration: 0 } : transitions.layout}
          >
            <div ref={trackRef} className={s.track} data-decision={decision || undefined}>
              {hasSteps
                ? <PopoverTrigger className={s.bar}>{face}</PopoverTrigger>
                : <div className={s.bar}>{face}</div>}
              {decision && (
                <span className={s.answer}>
                  {shown === 'needs-input' && onDeny && <Button size="sm" variant="ghost" iconOnly className={s.round} aria-label="Deny" title="Deny" onClick={onDeny}><X size={iconSize.sm} aria-hidden="true" /></Button>}
                  {shown === 'needs-input' && onApprove && <Button size="sm" className={s.round} onClick={onApprove}><Check size={iconSize.sm} aria-hidden="true" />Approve</Button>}
                  {shown === 'failed' && onRetry && <Button size="sm" className={s.round} onClick={onRetry}><RotateCcw size={iconSize.sm} aria-hidden="true" />Retry</Button>}
                </span>
              )}
            </div>
          </motion.div>
        </PopoverPrimitive.Anchor>
        {hasSteps && (
          <PopoverContent className={s.panel} align={align} sideOffset={8} aria-label={`${agent.name} run details`} data-house="">
            <div className={s.head}>
              <p className={s.name}>{agent.name}</p>
              <p className={s.stepAt}>Step {stepAt} of {steps.length}</p>
            </div>
            <div className={s.meter} role="progressbar" aria-label="Run progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} aria-valuetext={`${doneCount} of ${steps.length} steps finished`}>
              {steps.map((st) => <span key={st.id} className={s.seg} data-status={st.status} />)}
            </div>
            <ol className={s.steps} aria-label="Steps so far">
              <AnimatePresence initial={false}>
                {visible.map((st) => {
                  const StepIcon = st.status === 'done' ? Check : st.status === 'failed' ? X : st.status === 'skipped' ? Minus : st.status === 'waiting' ? ShieldAlert : undefined
                  return (
                    <motion.li key={st.id} className={s.step} data-status={st.status} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter }}>
                      <span className={s.icon} aria-hidden="true">{StepIcon ? <StepIcon size={iconSize.sm} /> : <span className={s.spinner} />}</span>
                      <span className={s.stepLabel}>{st.label}</span>
                      <span className={s.meta}>{st.durationMs ? dur(st.durationMs) : stepNote[st.status]}</span>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ol>
            {hasActions && (
              <div className={s.actions}>
                {canPause && <Button size="sm" variant="soft" onClick={onPause}><Pause size={iconSize.sm} aria-hidden="true" />Pause</Button>}
                {canResume && <Button size="sm" variant="soft" onClick={onResume}><Play size={iconSize.sm} aria-hidden="true" />Resume</Button>}
                {canStop && <Button size="sm" variant="ghost" onClick={onStop}><Square size={iconSize.sm} aria-hidden="true" />Stop</Button>}
                <span className={s.spacer} />
                {onReplay && <Button size="sm" variant="ghost" onClick={onReplay}><RotateCcw size={iconSize.sm} aria-hidden="true" />Replay</Button>}
                {onOpenRun && <Button size="sm" variant="ghost" onClick={openRun}>{opened ? <Check size={iconSize.sm} aria-hidden="true" /> : <ExternalLink size={iconSize.sm} aria-hidden="true" />}Open run</Button>}
              </div>
            )}
          </PopoverContent>
        )}
      </Popover>
      <div className={s.sr} role="status" aria-live="polite">{announce}{notice ? `. ${notice}` : ''}</div>
    </div>
  )
}

/** The preview: one status pill, a sample run picker and replay. */
export function AgentPillDemo() {
  const [scenario, setScenario] = useState<'coding' | 'research'>('coding')
  const [take, setTake] = useState(0)
  return (
    <div data-house="" className={s.demo}>
      <DemoRun key={`${scenario}-${take}`} scenario={scenario} />
      <div className={s.demoControls}>
        <SegmentedControl label="Sample run" value={scenario} onValueChange={(v) => setScenario(v === 'research' ? 'research' : 'coding')} options={[{ value: 'coding', label: 'Coding' }, { value: 'research', label: 'Research' }]} />
        <Button variant="soft" size="sm" onClick={() => setTake((v) => v + 1)}><RotateCcw size={iconSize.sm} aria-hidden="true" />Replay</Button>
      </div>
      <p className={s.sampleNote}>Simulated run. Select the pill to see its steps.</p>
    </div>
  )
}

function DemoRun({ scenario }: { scenario: 'coding' | 'research' }) {
  const sim = useAgentRunSimulation(scenario, 500)
  return (
    <div className={s.demoStage}>
      <AgentPillView {...sim} onReplay={undefined} settleAfter={null} />
    </div>
  )
}
