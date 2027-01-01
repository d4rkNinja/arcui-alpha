'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { collapse, swap, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { agentColor, clamp, clock, progressAt, runEnd, schedule, stateAt, usePlayback, type LoadStatus, type RunStep } from '../sim/sim'
import { Legend, Meter, SampleNote, Stat, StateGlyph, StateView, Transport, sim } from '../sim/sim-parts'
import s from './parallel-execution-timeline.module.css'

export interface ParallelExecutionTimelineProps {
  /** Seed for the simulated run. */
  seed?: number
  /** Initial number of lanes (workers). */
  concurrency?: number
  /** Largest number of lanes the control offers. */
  maxConcurrency?: number
  /** Start playing on mount. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the timeline. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called when the number of lanes changes. */
  onConcurrencyChange?: (n: number) => void
}

const samples = 60
/** Steps running at once, sampled a fixed number of times so the shape can morph between worker counts. */
export function activityPath(steps: RunStep[], end: number, peak: number) {
  let d = 'M0 100'
  for (let i = 0; i < samples; i++) {
    const t = ((i + 0.5) / samples) * end
    const n = steps.filter((x) => x.start <= t && t < x.end).length
    d += ` L${((i / samples) * 100).toFixed(2)} ${(100 - (n / Math.max(1, peak)) * 100).toFixed(2)} L${(((i + 1) / samples) * 100).toFixed(2)} ${(100 - (n / Math.max(1, peak)) * 100).toFixed(2)}`
  }
  return `${d} L100 100 Z`
}

const top = (lane: number) => `calc(${lane} * (var(--lane) + var(--space-1)))`
const word = { pending: 'Not started', running: 'Running', done: 'Done', failed: 'Failed' }

/** Lay a run out across a pool of workers. Change the number of workers and watch the run stretch or compress. */
export function ParallelExecutionTimeline({ seed = 7, concurrency = 3, maxConcurrency = 4, autoplay = false, status = 'ready', onRetry, onConcurrencyChange }: ParallelExecutionTimelineProps = {}) {
  const reduced = useReducedMotion()
  const max = Math.max(1, maxConcurrency)
  const [lanes, setLanes] = useState(clamp(concurrency, 1, max))
  const steps = useMemo(() => schedule(seed, lanes), [seed, lanes])
  const serialEnd = useMemo(() => Math.max(1, runEnd(schedule(seed, 1))), [seed])
  const end = Math.max(1, runEnd(steps))
  // One scale for every pool size, so a bigger pool visibly ends sooner instead of rescaling to fill the row.
  const scale = Math.max(serialEnd, end)
  const pb = usePlayback({ duration: end, autoplay, initial: Math.round(end * 0.3), step: 33 })
  const t = pb.time
  const work = steps.reduce((n, x) => n + (x.end - x.start), 0)
  const path = useMemo(() => activityPath(steps, end, lanes), [steps, end, lanes])
  const ticks = Array.from({ length: Math.floor((scale * 0.95) / 5000) + 1 }, (_, i) => i * 5000)
  const starts = useMemo(() => [...new Set(steps.map((x) => x.start))].sort((a, b) => a - b), [steps])
  const order = useMemo(() => [...steps].sort((a, b) => a.start - b.start || a.lane - b.lane), [steps])
  const now = steps.filter((x) => stateAt(x, t) === 'running')
  const [pinned, setPinned] = useState<string | null>(null)
  const shown = steps.find((x) => x.id === pinned) ?? now[0] ?? order.filter((x) => x.start <= t).pop() ?? order[0]

  const jump = (dir: 1 | -1) => {
    const target = dir === 1 ? starts.find((v) => v > t + 1) : [...starts].reverse().find((v) => v < t - 1)
    pb.pause()
    pb.seek(target ?? (dir === 1 ? end : 0))
  }
  const plot = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const scrubTo = (clientX: number) => {
    const box = plot.current?.getBoundingClientRect()
    if (box?.width) pb.seek(clamp((clientX - box.left) / box.width, 0, 1) * scale)
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    // A press on a bar selects it; a press anywhere else on the chart scrubs.
    if (e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    dragging.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pb.pause()
    scrubTo(e.clientX)
  }
  const release = () => { dragging.current = false }
  const bars = useRef(new Map<string, HTMLButtonElement>())
  const onKey = (e: KeyboardEvent, id: string) => {
    if (e.key === 'Escape') return setPinned(null)
    const at = order.findIndex((x) => x.id === id)
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? order.length - 1 : null
    if (to === null) return
    e.preventDefault()
    const next = order[clamp(to, 0, order.length - 1)]
    setPinned(next.id)
    bars.current.get(next.id)?.focus()
  }
  const tabbable = shown?.id ?? order[0]?.id
  const saved = serialEnd - end

  return (
    <section className={sim.root} aria-labelledby="pet-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="pet-title" className={sim.title}>Parallel execution</h3>
          <p className={sim.sub}>A step runs once its dependencies finish and a worker is free. Change the pool and compare.</p>
        </div>
        <div className={s.pool}>
          <span className={sim.faint} aria-hidden="true">Workers</span>
          <SegmentedControl label="Workers" value={String(lanes)} onValueChange={(v) => { setLanes(Number(v)); onConcurrencyChange?.(Number(v)) }} options={Array.from({ length: max }, (_, i) => ({ value: String(i + 1), label: String(i + 1) }))} />
        </div>
      </header>
      <StateView status={status} empty={!steps.length} emptyText="No steps were scheduled." error="The schedule could not be loaded." onRetry={onRetry} rows={5}>
        <div className={sim.stack}>
          <dl className={sim.stats}>
            <Stat label="Run time"><InlineCounter value={Math.round(end / 100) / 10} decimals={1} suffix="s" /></Stat>
            <Stat label="Time saved" tone={saved > 0 ? 'success' : undefined}><InlineCounter value={Math.round(saved / 100) / 10} decimals={1} suffix="s" /></Stat>
            <Stat label="Worker use"><InlineCounter value={Math.round((work / (end * lanes)) * 100)} suffix="%" /></Stat>
            <Stat label="Running"><InlineCounter value={now.length} /></Stat>
          </dl>
          <Transport playback={pb} label="Timeline clock" marks={starts} onPrev={() => jump(-1)} onNext={() => jump(1)} />
          <div className={s.chart} role="group" aria-label="Timeline. Arrow keys move between steps." onPointerDown={down} onPointerMove={(e) => dragging.current && scrubTo(e.clientX)} onPointerUp={release} onPointerCancel={release}>
            <div className={s.axis} aria-hidden="true">{ticks.map((tick) => <span key={tick} style={{ left: `${(tick / scale) * 100}%` }}>{tick / 1000}s</span>)}</div>
            <div className={s.lanes}>
              <AnimatePresence initial={false}>
                {Array.from({ length: lanes }, (_, lane) => (
                  <motion.div key={lane} className={s.lane} aria-hidden="true" {...(reduced ? {} : collapse)}>
                    <span className={s.laneName}>Worker {lane + 1}</span>
                    <span className={s.track} />
                  </motion.div>
                ))}
              </AnimatePresence>
              <div className={s.plot} ref={plot}>
                {steps.map((x) => {
                  const state = stateAt(x, t)
                  return (
                    <motion.button key={x.id} type="button" ref={(el: HTMLButtonElement | null) => { if (el) bars.current.set(x.id, el); else bars.current.delete(x.id) }}
                      className={s.bar} data-state={state} data-failed={x.fails && state === 'failed' ? '' : undefined}
                      aria-label={`${x.label}, worker ${x.lane + 1}, ${clock(x.start)} to ${clock(x.end)}, ${word[state]}`}
                      aria-pressed={pinned === x.id} tabIndex={tabbable === x.id ? 0 : -1}
                      onClick={() => setPinned((p) => (p === x.id ? null : x.id))} onKeyDown={(e) => onKey(e, x.id)}
                      initial={false} animate={{ left: `${(x.start / scale) * 100}%`, width: `${((x.end - x.start) / scale) * 100}%`, top: top(x.lane) }}
                      transition={reduced ? { duration: 0 } : transitions.layout}
                      style={{ '--agent': agentColor[x.agent] ?? 'var(--accent)' } as CSSProperties}>
                      <span className={s.fill} style={{ transform: `scaleX(${progressAt(x, t)})` }} aria-hidden="true" />
                      <span className={s.barText} aria-hidden="true">{x.label}</span>
                    </motion.button>
                  )
                })}
                <motion.span className={s.finish} aria-hidden="true" initial={false} animate={{ left: `${(end / scale) * 100}%` }} transition={reduced ? { duration: 0 } : transitions.layout} />
                <span className={s.playhead} style={{ transform: `translateX(${(t / scale) * 100}%)` }} aria-hidden="true" />
              </div>
            </div>
            <div className={s.activity} aria-hidden="true">
              <span className={s.laneName}>At once</span>
              <span className={s.curve}>
                <motion.svg viewBox="0 0 100 100" preserveAspectRatio="none" initial={false} animate={{ scaleX: end / scale }} transition={reduced ? { duration: 0 } : transitions.layout}>
                  <motion.path className={s.area} initial={false} animate={{ d: path }} transition={reduced ? { duration: 0 } : transitions.layout} />
                </motion.svg>
              </span>
            </div>
          </div>
          <Legend label="Agents" items={[...new Set(steps.map((x) => x.agent))].map((a) => ({ name: a, color: agentColor[a] ?? 'var(--accent)' }))} />
          {shown && (
            <div className={s.detail}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={shown.id} className={s.detailIn} {...(reduced ? {} : swap(1))}>
                  <p className={s.detailHead}>
                    <StateGlyph state={stateAt(shown, t)} />
                    <span className={s.name}>{shown.label}</span>
                    <span className={sim.faint}>{word[stateAt(shown, t)]}{pinned ? ', pinned' : ''}</span>
                  </p>
                  <Meter value={progressAt(shown, t)} label={`${shown.label} progress`} tone={stateAt(shown, t) === 'failed' ? 'danger' : stateAt(shown, t) === 'done' ? 'success' : undefined} />
                  <p className={s.facts}>{shown.agent} on worker {shown.lane + 1}, {clock(shown.start)} to {clock(shown.end)}. {shown.deps.length ? `Waited on ${shown.deps.map((id) => steps.find((x) => x.id === id)?.label.toLowerCase()).join(' and ')}.` : 'Starts the run.'}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          )}
          <ul className={sim.srOnly} aria-label="Schedule">
            {steps.map((x) => <li key={x.id}>{x.label}: worker {x.lane + 1}, {clock(x.start)} to {clock(x.end)}</li>)}
          </ul>
        </div>
      </StateView>
      <SampleNote />
    </section>
  )
}
