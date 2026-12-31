'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { agentColor, clamp, clock, runEnd, schedule, stateAt, usePlayback, type LoadStatus, type RunStep } from '../sim/sim'
import { SampleNote, Stat, StateView, Transport, sim } from '../sim/sim-parts'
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

const top = (lane: number) => `calc(${lane} * (var(--control-height-md) + var(--space-1)))`

/** Lay a run out across a pool of workers. Change the number of workers and watch the run stretch or compress. */
export function ParallelExecutionTimeline({ seed = 7, concurrency = 3, maxConcurrency = 4, autoplay = false, status = 'ready', onRetry, onConcurrencyChange }: ParallelExecutionTimelineProps = {}) {
  const reduced = useReducedMotion()
  const max = Math.max(1, maxConcurrency)
  const [lanes, setLanes] = useState(clamp(concurrency, 1, max))
  const steps = useMemo(() => schedule(seed, lanes), [seed, lanes])
  const serialEnd = useMemo(() => runEnd(schedule(seed, 1)), [seed])
  const end = Math.max(1, runEnd(steps))
  const pb = usePlayback({ duration: end, autoplay, initial: Math.round(end * 0.3), step: 33 })
  const t = pb.time
  const work = steps.reduce((n, x) => n + (x.end - x.start), 0)
  const path = useMemo(() => activityPath(steps, end, lanes), [steps, end, lanes])
  const ticks = Array.from({ length: Math.floor((end * 0.95) / 5000) + 1 }, (_, i) => i * 5000)
  const starts = useMemo(() => [...new Set(steps.map((x) => x.start))].sort((a, b) => a - b), [steps])
  const now = steps.filter((x) => stateAt(x, t) === 'running')

  const jump = (dir: 1 | -1) => {
    const target = dir === 1 ? starts.find((v) => v > t + 1) : [...starts].reverse().find((v) => v < t - 1)
    pb.pause()
    pb.seek(target ?? (dir === 1 ? end : 0))
  }
  const plot = useRef<HTMLDivElement>(null)
  const dragging = useRef(false)
  const scrubTo = (clientX: number) => {
    const box = plot.current?.getBoundingClientRect()
    if (box?.width) pb.seek(clamp((clientX - box.left) / box.width, 0, 1) * end)
  }
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    dragging.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    pb.pause()
    scrubTo(e.clientX)
  }
  const release = () => { dragging.current = false }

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
            <Stat label="Against one worker" tone={end < serialEnd ? 'success' : undefined}><InlineCounter value={Math.round((serialEnd / end) * 10) / 10} decimals={1} suffix="x" /></Stat>
            <Stat label="Worker use"><InlineCounter value={Math.round((work / (end * lanes)) * 100)} suffix="%" /></Stat>
            <Stat label="Running now"><InlineCounter value={now.length} /></Stat>
          </dl>
          <Transport playback={pb} label="Timeline clock" marks={starts} onPrev={() => jump(-1)} onNext={() => jump(1)} />
          <div className={s.chart} aria-hidden="true" onPointerDown={down} onPointerMove={(e) => dragging.current && scrubTo(e.clientX)} onPointerUp={release} onPointerCancel={release}>
            <div className={s.axis}>{ticks.map((tick) => <span key={tick} style={{ left: `${(tick / end) * 100}%` }}>{tick / 1000}s</span>)}</div>
            <div className={s.lanes}>
              <AnimatePresence initial={false}>
                {Array.from({ length: lanes }, (_, lane) => (
                  <motion.div key={lane} className={s.lane} {...(reduced ? {} : collapse)}>
                    <span className={s.laneName}>Worker {lane + 1}</span>
                    <span className={s.track} />
                  </motion.div>
                ))}
              </AnimatePresence>
              <div className={s.plot} ref={plot}>
                {steps.map((x) => (
                  <motion.div key={x.id} layout={!reduced} transition={reduced ? { duration: 0 } : transitions.layout} className={s.bar} data-state={stateAt(x, t)}
                    style={{ left: `${(x.start / end) * 100}%`, width: `${((x.end - x.start) / end) * 100}%`, top: top(x.lane), '--agent': agentColor[x.agent] ?? 'var(--accent)' } as CSSProperties}>
                    <motion.span layout={reduced ? false : 'position'} transition={reduced ? { duration: 0 } : transitions.layout}>{x.label}</motion.span>
                  </motion.div>
                ))}
                <span className={s.playhead} style={{ transform: `translateX(${(t / end) * 100}%)` }} />
              </div>
            </div>
            <div className={s.activity}>
              <span className={s.laneName}>At once</span>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                <motion.path className={s.area} initial={false} animate={{ d: path }} transition={reduced ? { duration: 0 } : transitions.layout} />
              </svg>
            </div>
          </div>
          <p className={s.now}><span className={sim.faint}>Now running</span> {now.length ? now.map((x) => x.label).join(', ') : 'Nothing'}</p>
          <ul className={s.schedule} aria-label="Schedule">
            {steps.map((x) => <li key={x.id} data-state={stateAt(x, t)}>{x.label}: worker {x.lane + 1}, {clock(x.start)} to {clock(x.end)}</li>)}
          </ul>
        </div>
      </StateView>
      <SampleNote />
    </section>
  )
}
