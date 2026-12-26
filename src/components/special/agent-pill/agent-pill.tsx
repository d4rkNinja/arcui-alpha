'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Asterisk, Check, ExternalLink, FilePen, FileSearch, FlaskConical, GitBranch, Globe, Pause, Play, RotateCcw, Search, ShieldAlert, Square, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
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

const scenarios: Record<'coding' | 'research', Scenario> = {
  coding: {
    agent: { name: 'Claude Sonnet 5.5', mark: <Asterisk size={12} aria-hidden="true" style={{ color: 'var(--tone-rose)' }} /> },
    stages: [
      { id: 'read', active: 'Reading 12 files', done: 'Read 12 files', icon: FileSearch, ms: 1400 },
      { id: 'trace', active: 'Tracing the proration bug', done: 'Traced the proration bug', icon: Search, ms: 1600 },
      { id: 'edit', active: 'Editing src/billing/invoice.ts', done: 'Edited src/billing/invoice.ts', icon: FilePen, ms: 2500 },
      { id: 'tests', active: 'Running tests', done: 'Passed 12 of 12 tests', icon: FlaskConical, ms: 2600, total: 12 },
      { id: 'push', active: 'Pushing the branch', done: 'Pushed the branch', icon: GitBranch, ms: 1200, gate: 'approval' },
    ],
    outcome: '6 files changed',
    request: 'Needs your approval to run git push',
    failure: '',
    initial: 3000,
  },
  research: {
    agent: { name: 'Gemini 4 Argon', mark: <Asterisk size={12} aria-hidden="true" style={{ color: 'var(--link-accent)' }} /> },
    stages: [
      { id: 'search', active: 'Searching vendor pricing pages', done: 'Found 3 pricing pages', icon: Search, ms: 1500 },
      { id: 'fetch', active: 'Fetching 3 pages', done: 'Fetched 3 pages', icon: Globe, ms: 1500, gate: 'fail' },
      { id: 'compare', active: 'Comparing plans', done: 'Compared 9 plans', icon: FlaskConical, ms: 1800 },
      { id: 'write', active: 'Writing the summary', done: 'Wrote the summary', icon: FilePen, ms: 1600 },
    ],
    outcome: '3 vendors compared',
    request: '',
    failure: 'A page timed out · 1 error',
    initial: 2000,
  },
}

type Sim = { clock: number; elapsed: number; resolved: boolean; paused: boolean; stopped: boolean; idle: boolean; note: string }

/** Props the pill takes, produced by the simulation. */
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
  /** Shows Pause in the panel while working. */
  onPause?: () => void
  /** Shows Resume in the panel while paused. */
  onResume?: () => void
  /** Shows Stop in the panel while working or paused. */
  onStop?: () => void
  /** Shows Approve while the status is needs-input. */
  onApprove?: () => void
  /** Shows Deny next to Approve. */
  onDeny?: () => void
  /** Shows Retry when the run failed. */
  onRetry?: () => void
  /** Shows an Open run button in the panel. */
  onOpenRun?: () => void
  /** Milliseconds after done or stopped before the pill settles back to Ready. Null keeps the result. */
  settleAfter?: number | null
  /** Which edge the panel grows from. */
  align?: 'start' | 'center' | 'end'
  /** Controls the panel. */
  expanded?: boolean
  /** Opens the panel on first render when uncontrolled. */
  defaultExpanded?: boolean
  /** Called when the panel opens or closes. */
  onExpandedChange?: (expanded: boolean) => void
  /** How many of the latest steps the panel lists. */
  maxSteps?: number
  /** A one-off message for screen readers. */
  notice?: string
  /** Class on the root element. */
  className?: string
}

/** The scripted runs behind the preview. Nothing runs for real: approvals, retries and Open run only change local state. */
export function useAgentRunSimulation(scenarioId: 'coding' | 'research' = 'coding', startDelay = 900): Required<Pick<AgentPillProps, 'status' | 'activity' | 'steps' | 'elapsedMs' | 'agent'>> & AgentPillProps & { replay: () => void } {
  const sc = scenarios[scenarioId]
  const [sim, setSim] = useState<Sim>({ clock: sc.initial, elapsed: sc.initial, resolved: false, paused: false, stopped: false, idle: false, note: '' })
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
    onPause: () => act({ paused: true }, 'Paused the run'),
    onResume: () => act({ paused: false }, 'Resumed the run'),
    onStop: () => act({ stopped: true, paused: false }, 'Stopped the run'),
    onApprove: gate === 'approval' ? () => act({ resolved: true }, 'Approved. This is a simulation, nothing was pushed') : undefined,
    onDeny: gate === 'approval' ? () => act({ stopped: true, resolved: true }, 'Denied. The run stopped') : undefined,
    onRetry: gate === 'fail' ? () => act({ resolved: true }, 'Retrying. This is a simulation') : undefined,
    onOpenRun: () => act({}, 'Open run is only a simulation here'),
    replay,
  }
}

/* ------------------------------------------------------------------ component */

function Ring({ status, reduced }: { status: AgentStatusName; reduced: boolean }) {
  const closed = status === 'done' || status === 'failed' || status === 'stopped'
  return (
    <svg className={s.ring} viewBox="0 0 24 24" aria-hidden="true" data-status={status} data-reduced={reduced || undefined}>
      <circle className={s.track} cx="12" cy="12" r="10.5" />
      <circle className={cx(s.arc, closed && s.closed)} cx="12" cy="12" r="10.5" pathLength="100" />
    </svg>
  )
}

/** A live status pill for a running agent that opens into the steps so far. Plays a simulated run when no status is given. */
export function AgentPill(props: AgentPillProps) {
  const sim = useAgentRunSimulation('coding', 900)
  return <AgentPillView {...(props.status ? props : { ...sim, ...stripUndefined(props) })} />
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/** The presentational pill, driven entirely by props. */
export function AgentPillView({ status = 'idle', activity = { label: 'Ready' }, steps = [], elapsedMs, agent = { name: 'Agent' }, onPause, onResume, onStop, onApprove, onDeny, onRetry, onOpenRun, settleAfter = 4000, align = 'center', expanded, defaultExpanded = false, onExpandedChange, maxSteps = 5, notice, className }: AgentPillProps) {
  const reduced = useReducedMotion()
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const [inner, setInner] = useState(defaultExpanded)
  const open = expanded ?? inner
  const [settled, setSettled] = useState(false)
  const [ownElapsed, setOwnElapsed] = useState(0)
  const [opened, setOpened] = useState(false)
  const later = useTimeout()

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

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); toggleRef.current?.focus() } }
    const onDown = (e: PointerEvent) => { if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [open, setOpen])

  const shown: AgentStatusName = settled ? 'idle' : status
  const doneCount = steps.filter((x) => x.status === 'done').length
  const Icon = activity.icon

  let label = activity.label
  if (shown === 'idle') label = 'Ready'
  else if (shown === 'paused') label = `Paused · ${activity.label}`
  else if (shown === 'done') label = `Done in ${spoken(elapsed)}${activity.label ? ` · ${activity.label}` : ''}`
  else if (shown === 'stopped') label = `Stopped after ${mmss(elapsed)}`
  const progress = activity.progress && shown === 'working' ? `${activity.progress.value} of ${activity.progress.total}` : ''
  const announce = `${agent.name}: ${label}`
  const showTime = !((shown === 'needs-input' && onApprove) || (shown === 'failed' && onRetry)) && shown !== 'idle'
  const visible = steps.filter((x) => x.status !== 'pending').slice(-maxSteps)

  const openRun = () => { onOpenRun?.(); setOpened(true); later(() => setOpened(false), 1600) }
  const spring = reduced ? { duration: 0 } : transitions.layout
  const shape = { borderRadius: 'var(--radius-pill)' } as const
  const pillRadius = { borderRadius: 'var(--radius-surface)' } as const

  return (
    <div ref={rootRef} className={cx(s.root, className)} data-align={align}>
      <motion.div layout className={s.surface} data-open={open || undefined} data-status={shown} style={open ? pillRadius : shape} transition={spring}>
        <motion.div layout="position" className={s.row} transition={spring}>
          <button ref={toggleRef} type="button" className={s.toggle} aria-expanded={open} aria-controls={`${id}-panel`} onClick={() => setOpen(!open)}>
            <span className={s.mark}>
              <Ring status={shown} reduced={reduced} />
              <span className={s.glyph}>
                <AnimatePresence mode="popLayout" initial={false}>
                  {shown === 'done' ? <motion.span key="done" {...glyphMotion(reduced)}><Check size={12} aria-hidden="true" /></motion.span>
                    : shown === 'failed' ? <motion.span key="failed" {...glyphMotion(reduced)}><X size={12} aria-hidden="true" /></motion.span>
                    : shown === 'needs-input' ? <motion.span key="input" {...glyphMotion(reduced)}><i className={s.dot} /></motion.span>
                    : <motion.span key="mark" {...glyphMotion(reduced)}>{agent.mark ?? <Asterisk size={12} aria-hidden="true" />}</motion.span>}
                </AnimatePresence>
              </span>
            </span>
            <span className={s.activity} data-working={shown === 'working' || undefined}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={label} className={s.roll} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8 }} transition={reduced ? { duration: 0 } : { duration: duration.standard, ease: easing.enter }}>
                  {Icon && shown !== 'idle' && <Icon className={s.activityIcon} size={14} aria-hidden="true" />}
                  <span className={s.text}>{label}</span>
                  {progress && <span className={s.count}>{progress}</span>}
                </motion.span>
              </AnimatePresence>
            </span>
            {showTime && <span className={s.time}>{mmss(elapsed)}</span>}
            <span className={s.sr}>{`, ${agent.name}${showTime ? ', elapsed time' : ''}`}</span>
          </button>
          {shown === 'needs-input' && (onDeny || onApprove) && (
            <span className={s.inline}>
              {onDeny && <button type="button" className={cx(s.chip)} onClick={onDeny} aria-label="Deny"><X size={14} aria-hidden="true" /><span className={s.lbl}>Deny</span></button>}
              {onApprove && <button type="button" className={cx(s.chip, s.accent)} onClick={onApprove} aria-label="Approve"><Check size={14} aria-hidden="true" /><span className={s.lbl}>Approve</span></button>}
            </span>
          )}
          {shown === 'failed' && onRetry && <span className={s.inline}><button type="button" className={cx(s.chip, s.accent)} onClick={onRetry} aria-label="Retry"><RotateCcw size={14} aria-hidden="true" /><span className={s.lbl}>Retry</span></button></span>}
        </motion.div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="panel" id={`${id}-panel`} className={s.panel} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1, transition: reduced ? { duration: 0 } : { duration: duration.standard, delay: duration.instant, ease: easing.enter } }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: duration.exit } }}>
              {steps.length > 0 && (
                <>
                  <ol className={s.steps}>
                    <AnimatePresence initial={false}>
                      {visible.map((st) => {
                        const SI = st.icon
                        return (
                          <motion.li key={st.id} layout={reduced ? false : 'position'} className={s.step} data-status={st.status} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.spring}>
                            {SI ? <SI size={14} aria-hidden="true" /> : <span className={s.bullet} />}
                            <span className={s.stepLabel}>{st.label}</span>
                            <span className={s.stepMeta}>{st.durationMs ? dur(st.durationMs) : st.status === 'active' ? 'now' : st.status === 'waiting' ? 'waiting' : st.status === 'failed' ? 'failed' : st.status === 'skipped' ? 'skipped' : ''}</span>
                          </motion.li>
                        )
                      })}
                    </AnimatePresence>
                  </ol>
                  <div className={s.segments} role="progressbar" aria-label="Run progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} aria-valuetext={`${doneCount} of ${steps.length} steps finished`}>
                    {steps.map((st) => <span key={st.id} className={s.segment}><motion.span className={s.segFill} initial={false} animate={{ scaleX: st.status === 'done' ? 1 : 0 }} transition={reduced ? { duration: 0 } : transitions.spring} /></span>)}
                  </div>
                </>
              )}
              <div className={s.actions}>
                {(shown === 'working' || shown === 'paused') && (shown === 'working' ? onPause : onResume) && (
                  <button type="button" className={s.action} onClick={shown === 'working' ? onPause : onResume}>
                    {shown === 'working' ? <Pause size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}{shown === 'working' ? 'Pause' : 'Resume'}
                  </button>
                )}
                {(shown === 'working' || shown === 'paused') && onStop && <button type="button" className={s.action} onClick={onStop}><Square size={14} aria-hidden="true" />Stop</button>}
                {shown === 'needs-input' && onDeny && <button type="button" className={s.action} onClick={onDeny}><X size={14} aria-hidden="true" />Deny</button>}
                <span className={s.spacer} />
                {onOpenRun && <button type="button" className={s.action} onClick={openRun} aria-label="Open run">{opened ? <Check size={14} aria-hidden="true" /> : <ExternalLink size={14} aria-hidden="true" />}<span className={s.lbl}>Open run</span></button>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      <div className={s.sr} role="status" aria-live="polite">{announce}{notice ? `. ${notice}` : ''}</div>
    </div>
  )
}

const glyphMotion = (reduced: boolean) => ({
  initial: reduced ? false : { opacity: 0, scale: 0.8 },
  animate: { opacity: 1, scale: 1 },
  exit: reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, scale: 0.8 },
  transition: reduced ? { duration: 0 } : transitions.press,
  style: { display: 'grid', placeItems: 'center' },
}) as const

/** The pill with the Coding and Research scenarios and a Replay button, as in the preview. */
export function AgentPillDemo() {
  const [scenario, setScenario] = useState<'coding' | 'research'>('coding')
  return <DemoRun key={scenario} scenario={scenario} onScenario={setScenario} />
}

function DemoRun({ scenario, onScenario }: { scenario: 'coding' | 'research'; onScenario: (v: 'coding' | 'research') => void }) {
  const sim = useAgentRunSimulation(scenario, 900)
  return (
    <div className={s.demo}>
      <div className={s.stage}><AgentPillView {...sim} /></div>
      <div className={s.controls}>
        <SegmentedControl label="Scenario" value={scenario} onValueChange={(v) => onScenario(v as 'coding' | 'research')} options={[{ value: 'coding', label: 'Coding' }, { value: 'research', label: 'Research' }]} />
        <button type="button" className={s.replay} onClick={sim.replay}><RotateCcw size={14} aria-hidden="true" />Replay</button>
      </div>
    </div>
  )
}
