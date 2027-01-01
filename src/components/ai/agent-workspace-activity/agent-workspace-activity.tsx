'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Lock, LockOpen, Pause, Play, RotateCcw, StepForward } from 'lucide-react'
import { useId, useReducer, useState, type CSSProperties } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { enter, pressIcon, swap, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { agentColor, between, clock, rng, type LoadStatus } from '../sim/sim'
import { SampleNote, StateView, Swap, sim } from '../sim/sim-parts'
import s from './agent-workspace-activity.module.css'

export type ActivityKind = 'read' | 'edit' | 'test' | 'blocked'
export interface ActivityEvent { id: number; at: number; agent: string; file: string; kind: ActivityKind; lines: number }
export interface WorkspaceState { events: ActivityEvent[]; step: number; locked: string[] }

const sampleAgents = ['Planner', 'Researcher', 'Coder', 'Runner']
const sampleFiles = ['src/client.ts', 'src/retry.ts', 'src/types.ts', 'tests/retry.test.ts', 'docs/retries.md']
/** Milliseconds of simulated time between two events. */
const beat = 1400

/** The next thing an agent does, a pure function of the seed, the step number and the files that are locked. */
export function nextEvent(seed: number, step: number, agents: string[], files: string[], locked: string[]): ActivityEvent {
  const draw = rng(seed * 6151 + step * 3571)
  const agent = agents[step % agents.length]
  const file = files[Math.floor(draw() * files.length)]
  const roll = draw()
  const wanted: ActivityKind = agent === 'Runner' ? 'test' : agent === 'Coder' ? (roll < 0.75 ? 'edit' : 'read') : roll < 0.8 ? 'read' : 'edit'
  const kind = wanted === 'edit' && locked.includes(file) ? 'blocked' : wanted
  return { id: step, at: step * beat, agent, file, kind, lines: kind === 'edit' ? between(draw, 2, 38) : 0 }
}

export type WorkspaceAction = { type: 'advance'; seed: number; agents: string[]; files: string[] } | { type: 'lock'; file: string } | { type: 'reset'; seed: number; agents: string[]; files: string[]; count: number }

export function workspaceReducer(st: WorkspaceState, a: WorkspaceAction): WorkspaceState {
  switch (a.type) {
    case 'advance': {
      const event = nextEvent(a.seed, st.step + 1, a.agents, a.files, st.locked)
      return { ...st, step: st.step + 1, events: [...st.events, event].slice(-60) }
    }
    case 'lock': return { ...st, locked: st.locked.includes(a.file) ? st.locked.filter((f) => f !== a.file) : [...st.locked, a.file] }
    case 'reset': return initWorkspace(a.seed, a.agents, a.files, a.count)
  }
}
export function initWorkspace(seed: number, agents: string[], files: string[], count: number): WorkspaceState {
  let st: WorkspaceState = { events: [], step: 0, locked: [] }
  for (let i = 0; i < count; i++) st = workspaceReducer(st, { type: 'advance', seed, agents, files })
  return st
}

const verb: Record<ActivityKind, string> = { read: 'read', edit: 'edited', test: 'ran tests on', blocked: 'was blocked from editing' }
const doing: Record<ActivityKind, string> = { read: 'Reading', edit: 'Editing', test: 'Testing', blocked: 'Blocked on' }

export interface AgentWorkspaceActivityProps {
  /** Seed for the simulated activity. */
  seed?: number
  /** Agents at work, in the order they take turns. */
  agents?: string[]
  /** Files in the workspace. */
  files?: string[]
  /** Events already in the feed when it first shows. */
  initialEvents?: number
  /** Start streaming on mount. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the workspace. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called when a file is locked or unlocked. */
  onLockChange?: (file: string, locked: boolean) => void
}

/** A live view of which agent is in which file. Filter by agent, open a file's history, or lock a file so no agent can edit it. */
export function AgentWorkspaceActivity({ seed = 5, agents = sampleAgents, files = sampleFiles, initialEvents = 9, autoplay = false, status = 'ready', onRetry, onLockChange }: AgentWorkspaceActivityProps = {}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [st, send] = useReducer(workspaceReducer, undefined, () => initWorkspace(seed, agents, files, initialEvents))
  const [live, setLive] = useState(autoplay && !reduced)
  const [rate, setRate] = useState('1')
  const [agent, setAgent] = useState('All')
  const [file, setFile] = useState<string | null>(null)
  const advance = () => send({ type: 'advance', seed, agents, files })
  useInterval(advance, live && agents.length && files.length ? beat / Number(rate) : null)

  const latest = new Map(st.events.map((e) => [e.agent, e]))
  const feed = st.events.filter((e) => (agent === 'All' || e.agent === agent) && (!file || e.file === file)).slice(-30).reverse()
  const changed = (f: string) => st.events.reduce((n, e) => n + (e.file === f ? e.lines : 0), 0)
  const most = Math.max(1, ...files.map(changed))
  const now = st.step * beat
  const reset = () => {
    setLive(false)
    setFile(null)
    setAgent('All')
    send({ type: 'reset', seed, agents, files, count: initialEvents })
  }
  const lock = (f: string) => {
    send({ type: 'lock', file: f })
    onLockChange?.(f, !st.locked.includes(f))
  }

  return (
    <section className={sim.root} aria-labelledby="awa-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="awa-title" className={sim.title}>Workspace activity</h3>
          <p className={sim.sub}>Who is in which file right now. Lock a file and edits to it are refused from then on.</p>
        </div>
      </header>
      <StateView status={status} empty={!agents.length || !files.length} emptyText="No agents are working in this workspace." error="The workspace could not be loaded." onRetry={onRetry} rows={5}>
        <div className={sim.stack}>
          <div className={s.toolbar} role="group" aria-label="Activity stream">
            <Button variant="primary" onClick={() => setLive((v) => !v)}>
              <Swap id={live ? 'pause' : 'play'}>{live ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}</Swap>
              {live ? 'Pause' : 'Go live'}
            </Button>
            <Button variant="secondary" onClick={() => { setLive(false); advance() }}><StepForward size={iconSize.md} aria-hidden="true" />Step</Button>
            <Button variant="ghost" iconOnly aria-label="Reset activity" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
            <SegmentedControl className={s.speed} label="Speed" value={rate} onValueChange={setRate} options={['1', '2', '4'].map((n) => ({ value: n, label: `${n}x` }))} />
          </div>

          {/* Each agent is also the filter for its own events. */}
          <ul className={s.agents} aria-label="Agents now">
            {agents.map((a) => {
              const e = latest.get(a)
              return (
                <li key={a} style={{ '--agent': agentColor[a] ?? 'var(--accent)' } as CSSProperties}>
                  <button type="button" className={s.who} aria-pressed={agent === a} onClick={() => setAgent((v) => (v === a ? 'All' : a))}>
                    <span className={s.avatar} aria-hidden="true">{a.slice(0, 2)}</span>
                    <span className={s.identity}>
                      <span className={s.name}>{a}</span>
                      <span className={s.doing}>
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span key={e ? `${e.kind}:${e.file}` : 'idle'} {...(reduced ? {} : swap(1))}>{e ? `${doing[e.kind]} ${e.file.split('/').pop()}` : 'Waiting'}</motion.span>
                        </AnimatePresence>
                      </span>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          <div className={s.split}>
            <div className={s.column}>
              <h4 className={sim.subtitle}>Files</h4>
              <LayoutGroup id={uid}>
                <ul className={s.files}>
                  {files.map((f) => {
                    const locked = st.locked.includes(f)
                    const here = agents.filter((a) => latest.get(a)?.file === f)
                    return (
                      <li key={f} data-selected={file === f || undefined} data-locked={locked || undefined}>
                        <button type="button" className={s.file} aria-pressed={file === f} onClick={() => setFile((v) => (v === f ? null : f))}>
                          <span className={s.path}>{f}</span>
                          <span className={s.presence}>
                            {/* One mark per agent, shared across rows, so moving to another file is a visible move. */}
                            {here.map((a) => (
                              <motion.span key={a} className={s.avatar} title={a} aria-hidden="true" layoutId={reduced ? undefined : `awa-${a}`} transition={transitions.layout} style={{ '--agent': agentColor[a] ?? 'var(--accent)' } as CSSProperties}>{a.slice(0, 2)}</motion.span>
                            ))}
                            <span className={sim.srOnly}>{here.length ? `In use by ${here.join(', ')}` : 'Nobody here'}</span>
                          </span>
                          <span className={s.bar} aria-hidden="true"><span style={{ transform: `scaleX(${changed(f) / most})` }} /></span>
                          <span className={s.lines}><InlineCounter value={changed(f)} /> lines changed{locked ? ', locked' : ''}</span>
                        </button>
                        <motion.button type="button" className={s.lock} aria-pressed={locked} aria-label={`Lock ${f}`} onClick={() => lock(f)} {...(reduced ? {} : pressIcon)}>
                          <Swap id={locked ? 'locked' : 'open'}>{locked ? <Lock size={iconSize.md} aria-hidden="true" /> : <LockOpen size={iconSize.md} aria-hidden="true" />}</Swap>
                        </motion.button>
                      </li>
                    )
                  })}
                </ul>
              </LayoutGroup>
            </div>
            <div className={s.column}>
              <h4 className={sim.subtitle}>{file ? `History of ${file.split('/').pop()}` : 'Activity'}</h4>
              {agent !== 'All' && <Button size="xs" variant="soft" onClick={() => setAgent('All')}>Only {agent}. Show all</Button>}
              <ol className={s.feed} tabIndex={0} aria-label="Events, newest first">
                <AnimatePresence initial={false} mode="popLayout">
                  {feed.map((e) => (
                    <motion.li key={e.id} data-kind={e.kind} layout={reduced ? false : 'position'} {...(reduced ? {} : { initial: enter.initial, animate: enter.animate, exit: { opacity: 0, transition: transitions.exit }, transition: transitions.layout })}>
                      <span className={s.event}><span>{e.agent}</span> {verb[e.kind]} <code>{e.file.split('/').pop()}</code>{e.lines ? `, ${e.lines} lines` : ''}</span>
                      <span className={s.ago}>{e.at >= now ? 'Now' : `${clock(now - e.at)} ago`}</span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
              {!feed.length && <p className={s.none}>Nothing matches yet.</p>}
            </div>
          </div>
        </div>
      </StateView>
      <SampleNote>Simulated activity. No files are read or changed.</SampleNote>
    </section>
  )
}
