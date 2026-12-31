'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { cascade, enter, swap } from '../../../design-system/motion/presets'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import { agentColor, clamp, clock, eventsOf, group, logAt, progressAt, runEnd, stateAt, tokensAt, usePlayback, useRun, type LoadStatus, type RunStep } from '../sim/sim'
import { SampleNote, Stat, StateGlyph, StateView, Transport, sim } from '../sim/sim-parts'
import s from './agent-execution-replay.module.css'

export interface AgentExecutionReplayProps {
  /** Seed for the simulated run. The same seed always produces the same run. */
  seed?: number
  /** Number of steps that may run at once in the simulated run. */
  concurrency?: number
  /** Your own steps. Leave out to replay the built in sample run. */
  steps?: RunStep[]
  /** Where the playhead starts, in milliseconds. */
  startAt?: number
  /** Start playing as soon as the item mounts. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the run. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called when a step is picked from the timeline or the event list. */
  onSelect?: (step: RunStep) => void
}

const stateWord = { pending: 'Not started', running: 'Running', done: 'Done', failed: 'Failed' }

/** One agent can run several steps at once, so overlapping steps get their own row inside its lane. */
export function laneRows(steps: RunStep[]) {
  const ends: number[] = []
  const row = new Map<string, number>()
  for (const x of [...steps].sort((a, b) => a.start - b.start)) {
    let at = ends.findIndex((end) => end <= x.start)
    if (at < 0) at = ends.length
    ends[at] = x.end
    row.set(x.id, at)
  }
  return { row, count: Math.max(1, ends.length) }
}

/** Replay an agent run: scrub or play a timeline, step between events and inspect any step as it was at that moment. */
export function AgentExecutionReplay({ seed = 7, concurrency = 3, steps: supplied, startAt = 9000, autoplay = false, status = 'ready', onRetry, onSelect }: AgentExecutionReplayProps = {}) {
  const reduced = useReducedMotion()
  const steps = useRun(seed, concurrency, supplied)
  const duration = useMemo(() => Math.max(1, runEnd(steps)), [steps])
  const events = useMemo(() => eventsOf(steps), [steps])
  const pb = usePlayback({ duration, autoplay, initial: Math.min(startAt, duration), step: 33 })
  const [pinned, setPinned] = useState<string | null>(null)
  const agents = useMemo(() => [...new Set(steps.map((x) => x.agent))], [steps])
  const t = pb.time
  const passed = events.filter((e) => e.at <= t).length
  const latest = steps.filter((x) => t >= x.start).reduce<RunStep | undefined>((a, b) => (!a || b.start >= a.start ? b : a), undefined)
  const shown = steps.find((x) => x.id === pinned) ?? latest ?? steps[0]

  const pin = (step: RunStep) => {
    setPinned(step.id)
    onSelect?.(step)
  }
  const goTo = (index: number) => {
    const event = events[clamp(index, 0, events.length - 1)]
    if (!event) return
    pb.pause()
    pb.seek(event.at)
    pin(event.step)
  }
  const jump = (dir: 1 | -1) => {
    const target = dir === 1 ? events.find((e) => e.at > t + 1) : [...events].reverse().find((e) => e.at < t - 1)
    pb.pause()
    pb.seek(target ? target.at : dir === 1 ? duration : 0)
    setPinned(null)
  }

  // Dragging anywhere on the timeline scrubs. The scrubber and the event list do the same from the keyboard.
  const plot = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const scrubTo = (clientX: number) => {
    const box = plot.current?.getBoundingClientRect()
    if (box?.width) pb.seek(clamp((clientX - box.left) / box.width, 0, 1) * duration)
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    dragging.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pb.pause()
    scrubTo(e.clientX)
    const id = (e.target as HTMLElement).closest<HTMLElement>('[data-step]')?.dataset.step
    const step = steps.find((x) => x.id === id)
    if (step) pin(step)
    else setPinned(null)
  }

  // Several events can share a moment. The pinned step's event wins, so the row that was clicked stays marked.
  const tied = events.findIndex((e) => e.step.id === pinned && e.at === events[passed - 1]?.at)
  const current = tied >= 0 ? tied : passed - 1
  const cursor = Math.max(0, current)
  // Keep the current event in view inside its own list, never scrolling the page.
  const list = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-current="step"]')
    if (box && row) box.scrollTo?.({ top: Math.max(0, row.offsetTop - box.clientHeight / 2 + row.offsetHeight / 2), behavior: reduced ? 'auto' : 'smooth' })
  }, [current, status, reduced])

  const onEventKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? events.length - 1 : null
    if (to === null) return
    e.preventDefault()
    const next = clamp(to, 0, events.length - 1)
    goTo(next)
    list.current?.querySelectorAll('button')[next]?.focus()
  }

  const failed = steps.filter((x) => stateAt(x, t) === 'failed').length
  const running = steps.filter((x) => stateAt(x, t) === 'running').length
  const finished = steps.filter((x) => ['done', 'failed'].includes(stateAt(x, t))).length

  return (
    <section className={sim.root} aria-labelledby="aer-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="aer-title" className={sim.title}>Agent run replay</h3>
          <p className={sim.sub}>Drag across the timeline or step through events to see the run at that moment.</p>
        </div>
      </header>
      <StateView status={status} empty={!steps.length} emptyText="This run has no steps to replay." error="The run could not be loaded." onRetry={onRetry} rows={6}>
        <div className={sim.stack}>
          <Transport playback={pb} marks={events.map((e) => e.at)} alerts={steps.filter((x) => x.fails).map((x) => x.end)} onPrev={() => jump(-1)} onNext={() => jump(1)} label="Replay controls" />
          <dl className={sim.stats}>
            <Stat label="Steps finished"><InlineCounter value={finished} /> of {steps.length}</Stat>
            <Stat label="Running"><InlineCounter value={running} /></Stat>
            <Stat label="Failed" tone={failed ? 'danger' : undefined}><InlineCounter value={failed} /></Stat>
            <Stat label="Tokens"><InlineCounter value={tokensAt(steps, t)} /></Stat>
          </dl>
          <div className={s.lanes} aria-hidden="true" onPointerDown={down} onPointerMove={(e) => dragging.current && scrubTo(e.clientX)} onPointerUp={() => { dragging.current = false }} onPointerCancel={() => { dragging.current = false }}>
            {agents.map((agent, row) => {
              const mine = steps.filter((x) => x.agent === agent)
              const rows = laneRows(mine)
              return (
                <div key={agent} className={s.laneRow}>
                  <span className={s.laneName} style={{ gridRow: row + 1 }}>{agent}</span>
                  <div className={s.track} style={{ gridRow: row + 1, '--rows': rows.count } as CSSProperties}>
                    {mine.map((x) => (
                      <div key={x.id} className={s.bar} data-step={x.id} data-state={stateAt(x, t)} data-picked={shown?.id === x.id || undefined}
                        style={{ left: `${(x.start / duration) * 100}%`, width: `${((x.end - x.start) / duration) * 100}%`, '--row': rows.row.get(x.id) ?? 0, '--agent': agentColor[agent] ?? 'var(--accent)' } as CSSProperties}>
                        <span className={s.fill} style={{ transform: `scaleX(${progressAt(x, t)})` }} />
                        <span className={s.barText}>{x.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )
            })}
            <div className={s.plot} ref={plot} style={{ gridRow: `1 / span ${Math.max(1, agents.length)}` }}>
              <span className={s.playhead} style={{ transform: `translateX(${(t / duration) * 100}%)` }} />
            </div>
          </div>
          <div className={s.split}>
            <div className={s.column}>
              <h4 className={sim.subtitle} id="aer-events">Events</h4>
              <ol className={s.events} ref={list} aria-labelledby="aer-events">
                <GlideHighlight hover="li" className={s.glide} />
                <ElasticIndicator selector='[aria-current="step"]' className={s.current} />
                {events.map((e, i) => (
                  <li key={`${e.step.id}-${e.type}`} aria-current={i === current ? 'step' : undefined} data-past={e.at <= t || undefined}>
                    <button type="button" className={s.event} tabIndex={i === cursor ? 0 : -1} onClick={() => goTo(i)} onKeyDown={(k) => onEventKey(k, i)}>
                      <span className={s.at}>{clock(e.at)}</span>
                      <span className={s.what}>{e.type === 'start' ? 'Started' : e.step.fails ? 'Failed' : 'Finished'} {e.step.label.toLowerCase()}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </div>
            {shown && (
              <div className={s.column}>
                <div className={s.detailHead}>
                  <StateGlyph state={stateAt(shown, t)} />
                  <h4 className={sim.subtitle}>{shown.label}</h4>
                  <span className={sim.faint}>{stateWord[stateAt(shown, t)]}</span>
                  <AnimatePresence initial={false}>
                    {pinned && (
                      <motion.span className={s.follow} {...(reduced ? {} : enter)}>
                        <Button size="xs" variant="ghost" onClick={() => setPinned(null)}>Follow playhead</Button>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <div className={s.detail}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div key={shown.id} className={s.detailIn} {...(reduced ? {} : swap(1))}>
                      <dl className={s.facts}>
                        <div><dt>Agent</dt><dd>{shown.agent}</dd></div>
                        <div><dt>Tool</dt><dd>{shown.tool ?? 'None'}</dd></div>
                        <div><dt>Ran</dt><dd>{clock(shown.start)} to {clock(shown.end)}</dd></div>
                        <div><dt>Tokens so far</dt><dd>{group(Math.round(shown.tokens * progressAt(shown, t)))}</dd></div>
                        <div><dt>Waited on</dt><dd>{shown.deps.length ? shown.deps.map((id) => steps.find((x) => x.id === id)?.label ?? id).join(', ') : 'Nothing'}</dd></div>
                      </dl>
                      <ul className={s.log} aria-label="Output">
                        <AnimatePresence initial={false}>
                          {logAt(shown, t).map((line, i) => <motion.li key={line} {...(reduced ? {} : { ...enter, transition: cascade(i) })}>{line}</motion.li>)}
                        </AnimatePresence>
                        {!logAt(shown, t).length && <li className={sim.faint}>No output yet</li>}
                      </ul>
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>
        </div>
      </StateView>
      <SampleNote />
    </section>
  )
}
