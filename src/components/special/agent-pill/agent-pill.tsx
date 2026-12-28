'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Droplets, ExternalLink, FilePen, FileSearch, FlaskConical, Globe, Pause, Play, RotateCcw, Search, ShieldAlert, Square, Sprout, X, type LucideIcon } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { scoutArt, type ScoutKind } from './agent-pill-art'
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

const scoutMark = (kind: ScoutKind, tone: string) => (
  <svg width="14" height="14" viewBox={scoutArt[kind].viewBox} aria-hidden="true" fill="none" stroke={`var(--${tone})`} strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round">
    {scoutArt[kind].paths.map((d) => <path key={d} d={d} />)}
  </svg>
)

const scenarios: Record<'coding' | 'research', Scenario> = {
  coding: {
    agent: { name: 'Mist keeper', mark: scoutMark('tent', 'tone-rose') },
    stages: [
      { id: 'read', active: 'Reading 8 overnight probe logs', done: 'Read 8 overnight probe logs', icon: FileSearch, ms: 1400 },
      { id: 'trace', active: 'Finding why tent 5 dried out at 03:00', done: 'Found the 03:00 dry spell in tent 5', icon: Search, ms: 1600 },
      { id: 'edit', active: 'Drafting a gentler night mist plan', done: 'Drafted a gentler night mist plan', icon: FilePen, ms: 2500 },
      { id: 'tests', active: 'Replaying the plan against 6 nights', done: 'Replayed 6 of 6 nights', icon: FlaskConical, ms: 2600, total: 6 },
      { id: 'push', active: 'Loading the plan onto the valve box', done: 'Loaded the plan onto the valve box', icon: Droplets, ms: 1200, gate: 'approval' },
    ],
    outcome: '2 tents on the new plan',
    request: 'Waiting for you to approve the valve change',
    failure: '',
    initial: 3000,
  },
  research: {
    agent: { name: 'Spawn buyer', mark: scoutMark('spawn', 'link-accent') },
    stages: [
      { id: 'search', active: 'Looking up spawn growers near the farm', done: 'Found 4 spawn growers', icon: Search, ms: 1500 },
      { id: 'fetch', active: 'Collecting 4 quote sheets', done: 'Collected 4 quote sheets', icon: Globe, ms: 1500, gate: 'fail' },
      { id: 'compare', active: 'Weighing price against colonisation speed', done: 'Ranked 12 spawn lots', icon: FlaskConical, ms: 1800 },
      { id: 'write', active: 'Drafting the order for review', done: 'Drafted the order for review', icon: FilePen, ms: 1600 },
    ],
    outcome: '4 growers ranked',
    request: '',
    failure: 'One grower did not answer in time',
    initial: 2000,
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
  /** Shows Pause in the log footer while working. */
  onPause?: () => void
  /** Shows Resume in the log footer while paused. */
  onResume?: () => void
  /** Shows Stop in the log footer while working or paused. */
  onStop?: () => void
  /** Shows Approve while the status is needs-input. */
  onApprove?: () => void
  /** Shows Deny next to Approve. */
  onDeny?: () => void
  /** Shows Retry when the run failed. */
  onRetry?: () => void
  /** Shows an Open run button in the log footer. */
  onOpenRun?: () => void
  /** Shows a Replay button in the log footer. */
  onReplay?: () => void
  /** Milliseconds after done or stopped before the dock settles back to Ready. Null keeps the result. */
  settleAfter?: number | null
  /** Which edge the dock hugs when the container is wide. */
  align?: 'start' | 'center' | 'end'
  /** Controls the step log. */
  expanded?: boolean
  /** Opens the step log on first render when uncontrolled. */
  defaultExpanded?: boolean
  /** Called when the step log opens or closes. */
  onExpandedChange?: (expanded: boolean) => void
  /** How many of the latest steps the log lists. */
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
    onApprove: gate === 'approval' ? () => act({ resolved: true }, 'Approved. This is a simulation, no valve was changed') : undefined,
    onDeny: gate === 'approval' ? () => act({ stopped: true, resolved: true }, 'Denied. The run stopped') : undefined,
    onRetry: gate === 'fail' ? () => act({ resolved: true }, 'Trying again. This is a simulation') : undefined,
    onOpenRun: () => act({}, 'Open run only shows this note in the preview'),
    onReplay: replay,
    replay,
  }
}

/* ------------------------------------------------------------------ component */

/** A docked status bar for a running scout. The bar shows the current line, a segment per step and the time. A step log opens beneath it. Plays a simulated run when no status is given. */
export function AgentPill(props: AgentPillProps) {
  const sim = useAgentRunSimulation('coding', 900)
  return <AgentPillView {...(props.status ? props : { ...sim, ...stripUndefined(props) })} />
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>
}

/** The presentational dock, driven entirely by props. */
export function AgentPillView({ status = 'idle', activity = { label: 'Ready' }, steps = [], elapsedMs, agent = { name: 'Agent' }, onPause, onResume, onStop, onApprove, onDeny, onRetry, onOpenRun, onReplay, settleAfter = 4000, align = 'center', expanded, defaultExpanded = false, onExpandedChange, maxSteps = 5, notice, className }: AgentPillProps) {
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
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && rootRef.current?.contains(document.activeElement)) { setOpen(false); toggleRef.current?.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, setOpen])

  const shown: AgentStatusName = settled ? 'idle' : status
  const doneCount = steps.filter((x) => x.status === 'done').length
  const Icon = activity.icon

  let label = activity.label
  if (shown === 'idle') label = 'Ready'
  else if (shown === 'paused') label = `Paused: ${activity.label}`
  else if (shown === 'done') label = `Done in ${spoken(elapsed)}${activity.label ? `, ${activity.label}` : ''}`
  else if (shown === 'stopped') label = `Stopped after ${mmss(elapsed)}`
  const progress = activity.progress && shown === 'working' ? `${activity.progress.value} of ${activity.progress.total}` : ''
  const announce = `${agent.name}: ${label}`
  const decision = (shown === 'needs-input' && !!(onApprove || onDeny)) || (shown === 'failed' && !!onRetry)
  const showTime = shown !== 'idle'
  const visible = steps.filter((x) => x.status !== 'pending').slice(-maxSteps)

  const openRun = () => { onOpenRun?.(); setOpened(true); later(() => setOpened(false), 1600) }
  const canPause = shown === 'working' && !!onPause
  const canResume = shown === 'paused' && !!onResume
  const canStop = (shown === 'working' || shown === 'paused') && !!onStop
  const hasActions = canPause || canResume || canStop || !!onOpenRun || !!onReplay
  const gone = reduced ? { duration: 0 } : { duration: duration.standard, ease: easing.enter }

  return (
    <div ref={rootRef} data-house="" className={cx(s.root, className)} data-align={align}>
      <section className={s.surface} data-status={shown} aria-label={`${agent.name} status`}>
        <div className={s.bar}>
          <span className={s.stripe} aria-hidden="true" />
          <div className={s.main}>
            <span className={s.who}>
              <span className={s.mark} aria-hidden="true">{agent.mark ?? <Sprout size={iconSize.sm} />}</span>
              <span className={s.name}>{agent.name}</span>
              {showTime && <span className={s.time}>{mmss(elapsed)}<span className={s.sr}>, elapsed time</span></span>}
            </span>
            <span className={s.activity} data-working={shown === 'working' || undefined}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={label} className={s.roll} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -8 }} transition={gone}>
                  {Icon && shown !== 'idle' && <Icon className={s.activityIcon} size={iconSize.sm} aria-hidden="true" />}
                  <span className={s.text}>{label}</span>
                  {progress && <span className={s.count}>{progress}</span>}
                </motion.span>
              </AnimatePresence>
            </span>
          </div>
          {steps.length > 0 && (
            <button ref={toggleRef} type="button" className={s.toggle} aria-expanded={open} aria-controls={`${id}-log`} onClick={() => setOpen(!open)}>
              <span>{open ? 'Hide steps' : 'Show steps'}</span>
              <span className={s.tally}>{doneCount}/{steps.length}</span>
              <ChevronDown className={s.chevron} size={iconSize.sm} aria-hidden="true" />
            </button>
          )}
        </div>
        {steps.length > 0 && (
          <div className={s.meter} role="progressbar" aria-label="Run progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={doneCount} aria-valuetext={`${doneCount} of ${steps.length} steps finished`}>
            {steps.map((st) => <span key={st.id} className={s.seg} data-status={st.status} />)}
          </div>
        )}
        {decision && (
          <div className={s.decision}>
            <span className={s.ask}>{shown === 'failed' ? 'This step did not finish' : 'Your answer is needed'}</span>
            <span className={s.inline}>
              {shown === 'needs-input' && onDeny && <button type="button" className={s.chip} onClick={onDeny}><X size={iconSize.sm} aria-hidden="true" />Deny</button>}
              {shown === 'needs-input' && onApprove && <button type="button" className={cx(s.chip, s.accent)} onClick={onApprove}><Check size={iconSize.sm} aria-hidden="true" />Approve</button>}
              {shown === 'failed' && onRetry && <button type="button" className={cx(s.chip, s.accent)} onClick={onRetry}><RotateCcw size={iconSize.sm} aria-hidden="true" />Retry</button>}
            </span>
          </div>
        )}
        <AnimatePresence initial={false}>
          {open && steps.length > 0 && (
            <motion.div key="log" id={`${id}-log`} className={s.log} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1, transition: gone }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0, transition: { duration: duration.exit } }}>
              <ol className={s.steps} aria-label="Steps so far">
                <AnimatePresence initial={false}>
                  {visible.map((st) => {
                    const SI = st.icon
                    return (
                      <motion.li key={st.id} layout={reduced ? false : 'position'} className={s.step} data-status={st.status} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.spring}>
                        <span className={s.meta}>{st.durationMs ? dur(st.durationMs) : st.status === 'active' ? 'running' : st.status === 'waiting' ? 'needs you' : st.status === 'failed' ? 'failed' : st.status === 'skipped' ? 'skipped' : ''}</span>
                        <span className={s.icon} aria-hidden="true">{SI ? <SI size={14} /> : <span className={s.bullet} />}</span>
                        <span className={s.stepLabel}>{st.label}</span>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ol>
              {hasActions && (
                <div className={s.actions}>
                  {canPause && <button type="button" className={s.action} onClick={onPause}><Pause size={iconSize.sm} aria-hidden="true" />Pause</button>}
                  {canResume && <button type="button" className={s.action} onClick={onResume}><Play size={iconSize.sm} aria-hidden="true" />Resume</button>}
                  {canStop && <button type="button" className={s.action} onClick={onStop}><Square size={iconSize.sm} aria-hidden="true" />Stop</button>}
                  <span className={s.spacer} />
                  {onReplay && <button type="button" className={s.action} onClick={onReplay}><RotateCcw size={iconSize.sm} aria-hidden="true" />Replay</button>}
                  {onOpenRun && <button type="button" className={s.action} onClick={openRun}>{opened ? <Check size={iconSize.sm} aria-hidden="true" /> : <ExternalLink size={iconSize.sm} aria-hidden="true" />}Open run</button>}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
      <div className={s.sr} role="status" aria-live="polite">{announce}{notice ? `. ${notice}` : ''}</div>
    </div>
  )
}

/** The preview: a farm operations fragment where the status dock belongs. The run waits for Start, so the resting scene is still. */
export function AgentPillDemo() {
  const [scenario, setScenario] = useState<'coding' | 'research'>('coding')
  const selectId = useId()
  const titleId = useId()
  const change = (e: ChangeEvent<HTMLSelectElement>) => setScenario(e.target.value === 'research' ? 'research' : 'coding')
  return (
    <div data-house="" className={s.demo}>
      <section className={s.demoPanel} aria-labelledby={titleId}>
        <header className={s.demoHead}>
          <div className={s.demoHeading}>
            <h3 id={titleId} className={s.demoTitle}>Greenhouse operations</h3>
            <p className={s.demoSub}>North house · overnight check</p>
          </div>
          <div className={s.picker}>
            <label htmlFor={selectId} className={s.pickerLabel}>Run type</label>
            <select id={selectId} className={s.select} value={scenario} onChange={change}>
              <option value="coding">Night mist fix</option>
              <option value="research">Spawn order</option>
            </select>
          </div>
        </header>
        <ul className={s.watchList} aria-label="House status">
          <li className={s.watchRow}><span className={s.watchDot} data-tone="ok" aria-hidden="true" /><span className={s.watchName}>Tent 4</span><span className={s.watchNote}>Humidity steady after the 02:40 misting</span></li>
          <li className={s.watchRow}><span className={s.watchDot} data-tone="warn" aria-hidden="true" /><span className={s.watchName}>Tent 5</span><span className={s.watchNote}>Dry spell flagged in the 03:00 probe log</span></li>
          <li className={s.watchRow}><span className={s.watchDot} data-tone="ok" aria-hidden="true" /><span className={s.watchName}>Tent 6</span><span className={s.watchNote}>Next probe reading due at 05:30</span></li>
        </ul>
        <DemoRun key={scenario} scenario={scenario} />
        <p className={s.sampleNote}>Sample simulation. Controls change only this preview.</p>
      </section>
    </div>
  )
}

function DemoRun({ scenario }: { scenario: 'coding' | 'research' }) {
  const sim = useAgentRunSimulation(scenario, 500, true)
  const [started, setStarted] = useState(false)
  const start = () => {
    setStarted(true)
    sim.replay()
  }
  return (
    <div className={s.runPanel}>
      <div className={s.runBar}>
        <div className={s.runCopy}>
          <span className={s.runTitle}>Overnight agent run</span>
          <span className={s.runHint}>Open the step log while it works, then answer its request.</span>
        </div>
        <button type="button" className={s.runButton} onClick={start}>
          <Play size={iconSize.sm} aria-hidden="true" />
          {started ? 'Restart run' : 'Start simulation'}
        </button>
      </div>
      <AgentPillView {...sim} steps={started ? sim.steps : []} align="start" settleAfter={null} />
    </div>
  )
}
