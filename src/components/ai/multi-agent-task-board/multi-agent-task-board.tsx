'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { ChevronDown, Pause, Play, Plus, Power, RotateCcw } from 'lucide-react'
import { useEffect, useId, useReducer, useRef, useState } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { collapse, fade, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { DropdownMenu } from '../../overlays/dropdown-menu/dropdown-menu'
import { useKeepFocus, between, clock, rng, type LoadStatus } from '../sim/sim'
import { Meter, SampleNote, Stat, StateGlyph, StateView, Swap, sim } from '../sim/sim-parts'
import s from './multi-agent-task-board.module.css'

export interface BoardTask { id: number; title: string; effort: number; left: number; agent: string | null; pin: string | null; state: 'queued' | 'running' | 'done' }
export interface BoardState { tasks: BoardTask[]; time: number; made: number; offline: string[] }
interface Pool { agents: string[]; capacity: number }
type Action = ({ type: 'tick'; ms: number } | { type: 'add'; seed: number } | { type: 'assign'; id: number; agent: string | null } | { type: 'presence'; agent: string } | { type: 'reset'; seed: number; count: number }) & Pool

const titles = ['Summarise the incident thread', 'Draft the migration plan', 'Review the pull request', 'Triage new bug reports', 'Update the changelog', 'Check the dependency audit', 'Write release notes', 'Profile the slow endpoint', 'Label support tickets', 'Reconcile the usage report']
const makeTask = (seed: number, n: number): BoardTask => {
  const draw = rng(seed * 9973 + n * 131)
  const effort = between(draw, 2500, 7000)
  return { id: n, title: titles[(seed + n - 1) % titles.length], effort, left: effort, agent: null, pin: null, state: 'queued' }
}

/** Hand queued work to free agents: a pinned task waits for its agent, the rest go to the least busy one. */
function dispatch(tasks: BoardTask[], { agents, capacity }: Pool, offline: string[]) {
  const next = tasks.map((t) => ({ ...t }))
  const load = (a: string) => next.filter((t) => t.state === 'running' && t.agent === a).length
  for (const t of next) {
    if (t.state !== 'queued') continue
    const free = (t.pin ? [t.pin] : agents).filter((a) => !offline.includes(a) && load(a) < capacity).sort((a, b) => load(a) - load(b))[0]
    if (free) {
      t.state = 'running'
      t.agent = free
    }
  }
  return next
}
export function boardReducer(st: BoardState, a: Action): BoardState {
  switch (a.type) {
    case 'tick': {
      const tasks = st.tasks.map((t) => (t.state === 'running' ? (t.left - a.ms <= 0 ? { ...t, left: 0, state: 'done' as const } : { ...t, left: t.left - a.ms }) : t))
      return { ...st, time: st.time + a.ms, tasks: dispatch(tasks, a, st.offline) }
    }
    case 'add': return { ...st, made: st.made + 1, tasks: dispatch([...st.tasks, makeTask(a.seed, st.made + 1)], a, st.offline) }
    case 'assign': {
      // Moving a running task to someone else hands over what is left of it.
      const tasks = st.tasks.map((t) => (t.id === a.id && t.state !== 'done' ? { ...t, pin: a.agent, ...(t.state === 'running' && a.agent && t.agent !== a.agent ? { state: 'queued' as const, agent: null } : {}) } : t))
      return { ...st, tasks: dispatch(tasks, a, st.offline) }
    }
    case 'presence': {
      const leaving = !st.offline.includes(a.agent)
      const offline = leaving ? [...st.offline, a.agent] : st.offline.filter((x) => x !== a.agent)
      const tasks = leaving ? st.tasks.map((t) => (t.state === 'running' && t.agent === a.agent ? { ...t, state: 'queued' as const, agent: null } : t)) : st.tasks
      return { ...st, offline, tasks: dispatch(tasks, a, offline) }
    }
    // Pass only the pool on: spreading the whole action would carry `type: 'reset'` into the warm-up ticks.
    case 'reset': return initBoard(a.seed, a.count, { agents: a.agents, capacity: a.capacity })
  }
}
export function initBoard(seed: number, count: number, pool: Pool): BoardState {
  let st: BoardState = { tasks: dispatch(Array.from({ length: count }, (_, i) => makeTask(seed, i + 1)), pool, []), time: 0, made: count, offline: [] }
  // Start a little way in, so the first view shows work in progress.
  for (let i = 0; i < 15; i++) st = boardReducer(st, { type: 'tick', ms: 100, ...pool })
  return st
}

export interface MultiAgentTaskBoardProps {
  /** Names of the agents that take work. */
  agents?: string[]
  /** Tasks each agent can run at once. */
  capacity?: number
  /** Tasks on the board at the start. */
  taskCount?: number
  /** Seed for task titles and effort. */
  seed?: number
  /** Start running on mount. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the board. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called when a task finishes. */
  onComplete?: (task: BoardTask) => void
}

const defaultAgents = ['Researcher', 'Coder', 'Reviewer']

/** Tasks are handed to the least busy agent as they free up. Add work, reassign it or take an agent offline and watch the load move. */
export function MultiAgentTaskBoard({ agents = defaultAgents, capacity = 1, taskCount = 7, seed = 4, autoplay = false, status = 'ready', onRetry, onComplete }: MultiAgentTaskBoardProps = {}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const pool = { agents, capacity }
  const [st, send] = useReducer(boardReducer, undefined, () => initBoard(seed, taskCount, pool))
  const [playing, setPlaying] = useState(autoplay && !reduced)
  const [rate, setRate] = useState('1')
  const [showDone, setShowDone] = useState(false)
  const queued = st.tasks.filter((t) => t.state === 'queued')
  const done = st.tasks.filter((t) => t.state === 'done')
  const busy = st.tasks.filter((t) => t.state === 'running').length
  const pending = done.length < st.tasks.length
  // With every agent offline nothing can move, so the clock stops instead of counting idle time.
  const staffed = agents.some((a) => !st.offline.includes(a))
  if (playing && !staffed) setPlaying(false)
  const running = playing && pending && staffed
  const toolbar = useKeepFocus<HTMLDivElement>()
  useInterval(() => send({ type: 'tick', ms: 100 * Number(rate), ...pool }), running ? 100 : null)

  // Report each task that finishes while the board is on screen, once.
  const reported = useRef<Set<number> | null>(null)
  useEffect(() => {
    reported.current ??= new Set(st.tasks.filter((t) => t.state === 'done').map((t) => t.id))
    for (const t of st.tasks) {
      if (t.state === 'done' && !reported.current.has(t.id)) {
        reported.current.add(t.id)
        onComplete?.(t)
      }
    }
  }, [st.tasks, onComplete])

  const reset = () => {
    setPlaying(false)
    reported.current = null
    send({ type: 'reset', seed, count: taskCount, ...pool })
  }

  const assign = (t: BoardTask) => (
    <span className={s.assign}>
      <DropdownMenu
        label={t.pin ?? 'Assign'}
        title={`Assign "${t.title}"`}
        items={[null, ...agents].map((a) => ({ label: a ?? 'Any agent', checked: t.pin === a, onSelect: () => send({ type: 'assign', id: t.id, agent: a, ...pool }) }))}
      />
    </span>
  )
  // A task keeps one layout id in the queue and in a lane, so being handed out is a visible journey from one to the other.
  const move = (t: BoardTask) => (reduced ? {} : { layoutId: `${uid}-task-${t.id}`, transition: transitions.layout, initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: transitions.exit } })
  const doneBy = (a: string) => st.tasks.filter((t) => t.state === 'done' && t.agent === a).length

  return (
    <section className={sim.root} aria-labelledby="mat-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="mat-title" className={sim.title}>Agent task board</h3>
          <p className={sim.sub}>Queued tasks go to the least busy agent. Assign one by hand, or take an agent offline and its work moves on.</p>
        </div>
      </header>
      <StateView status={status} onRetry={onRetry} error="The board could not be loaded." empty={!st.tasks.length} emptyText={<>There are no tasks. <Button size="sm" variant="secondary" onClick={() => send({ type: 'add', seed, ...pool })}>Add task</Button></>} rows={4}>
        <>
          <div className={sim.stack}>
            <div ref={toolbar} className={s.toolbar} role="group" aria-label="Board controls">
              <Button variant="primary" onClick={() => setPlaying((p) => !p)} disabled={!pending || !staffed}>
                <Swap id={running ? 'pause' : 'play'}>{running ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}</Swap>
                {running ? 'Pause' : 'Run'}
              </Button>
              <Button variant="secondary" data-focus-home onClick={() => send({ type: 'add', seed, ...pool })}><Plus size={iconSize.md} aria-hidden="true" />Add task</Button>
              <Button variant="ghost" iconOnly aria-label="Reset board" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
              <SegmentedControl className={s.speed} label="Speed" value={rate} onValueChange={setRate} options={['1', '2', '4'].map((n) => ({ value: n, label: `${n}x` }))} />
            </div>
            <dl className={sim.stats}>
              <Stat label="Done"><InlineCounter value={done.length} /> of {st.tasks.length}</Stat>
              <Stat label="Queued"><InlineCounter value={queued.length} /></Stat>
              <Stat label="Slots busy"><InlineCounter value={busy} /> of {(agents.length - st.offline.length) * capacity}</Stat>
              <Stat label="Elapsed">{clock(st.time)}</Stat>
            </dl>

            <LayoutGroup>
              <ul className={s.agents} aria-label="Agents">
                {agents.map((a) => {
                  const mine = st.tasks.filter((t) => t.state === 'running' && t.agent === a)
                  const off = st.offline.includes(a)
                  return (
                    <li key={a} className={s.agent} data-off={off || undefined}>
                      <span className={s.who}>
                        <StateGlyph state={off ? 'idle' : mine.length ? 'running' : 'waiting'} />
                        <span className={s.identity}>
                          <span className={s.name}>{a}</span>
                          <span className={s.status}>{off ? 'Offline' : mine.length ? 'Working' : 'Idle'}{doneBy(a) ? `, ${doneBy(a)} done` : ''}</span>
                        </span>
                      </span>
                      <ul className={s.slot} aria-label={`${a} is working on`}>
                        <AnimatePresence initial={false} mode="popLayout">
                          {mine.map((t) => (
                            <motion.li key={t.id} className={s.card} {...move(t)}>
                              <span className={s.cardText}>
                                <span className={s.cardTitle}>{t.title}</span>
                                <span className={s.meta}>{clock(t.left)} left</span>
                              </span>
                              {assign(t)}
                              <Meter value={1 - t.left / t.effort} label={`${t.title} progress`} style={{ gridColumn: '1 / -1' }} />
                            </motion.li>
                          ))}
                          {!mine.length && <motion.li key="none" className={s.none} {...(reduced ? {} : fade)}>{off ? 'Takes no work' : 'Waiting for work'}</motion.li>}
                        </AnimatePresence>
                      </ul>
                      <Button className={s.power} size="sm" variant="ghost" iconOnly aria-pressed={!off} aria-label={`${a} online`} title={off ? 'Bring online' : 'Take offline'} onClick={() => send({ type: 'presence', agent: a, ...pool })}><Power size={iconSize.md} aria-hidden="true" /></Button>
                    </li>
                  )
                })}
              </ul>

              <div>
                <h4 className={sim.subtitle}>Queue <span className={sim.faint}>{queued.length}</span></h4>
                <ul className={s.queue} aria-label="Queue">
                  <AnimatePresence initial={false} mode="popLayout">
                    {queued.map((t) => (
                      <motion.li key={t.id} className={s.row} {...move(t)}>
                        <span className={s.rowText}>
                          <span>{t.title}</span>
                          <span className={s.meta}>About {clock(t.left)}{t.pin ? (st.offline.includes(t.pin) ? `, waiting for ${t.pin} to come back` : `, waiting for ${t.pin}`) : ''}</span>
                        </span>
                        {assign(t)}
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                {!queued.length && <p className={s.queueEmpty}>Nothing is queued.</p>}
              </div>
            </LayoutGroup>

            <div>
              <button type="button" className={s.disclose} aria-expanded={showDone} aria-controls={`${uid}-done`} onClick={() => setShowDone((v) => !v)} disabled={!done.length}>
                Finished <span className={sim.faint}>{done.length}</span>
                <ChevronDown className={s.chevron} size={iconSize.md} aria-hidden="true" />
              </button>
              <div id={`${uid}-done`}>
                <AnimatePresence initial={false}>
                  {showDone && done.length > 0 && (
                    <motion.div className={s.clip} {...(reduced ? {} : collapse)}>
                      <ul className={s.queue}>
                        {done.map((t) => (
                          <li key={t.id} className={s.row}>
                            <StateGlyph state="done" />
                            <span className={s.rowText}><span>{t.title}</span><span className={s.meta}>{t.agent}, {clock(t.effort)}</span></span>
                          </li>
                        ))}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
            <p className={sim.srOnly} role="status">{!pending ? 'All tasks are finished.' : !staffed ? 'Every agent is offline, so the run is paused.' : ''}</p>
          </div>
        </>
      </StateView>
      <SampleNote />
    </section>
  )
}
