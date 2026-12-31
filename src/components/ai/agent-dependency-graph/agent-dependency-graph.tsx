'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { draw, enter, swap } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { clock, group, logAt, progressAt, runEnd, stateAt, usePlayback, useRun, type LoadStatus, type RunStep } from '../sim/sim'
import { SampleNote, StateGlyph, StateView, Transport, sim } from '../sim/sim-parts'
import s from './agent-dependency-graph.module.css'

export interface AgentDependencyGraphProps {
  /** Seed for the simulated run. */
  seed?: number
  /** Steps that may run at once at the start. Lower it to see the graph serialise. */
  concurrency?: number
  /** Your own steps with `deps`, `start` and `end`. Leave out for the sample run. */
  steps?: RunStep[]
  /** Where the clock starts, as a share of the run from 0 to 1. */
  startAt?: number
  /** Start playing on mount. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the graph. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called when a node is selected. */
  onSelect?: (step: RunStep) => void
}

type Edge = { from: string; to: string; d: string }
const stateWord = { pending: 'Waiting on dependencies', running: 'Running', done: 'Done', failed: 'Failed' }

/** Depth of each step: one more than its deepest dependency. Unknown ids and cycles are ignored. */
export function layersOf(steps: RunStep[]) {
  const byId = new Map(steps.map((x) => [x.id, x]))
  const depth = new Map<string, number>()
  const walk = (x: RunStep): number => {
    const known = depth.get(x.id)
    if (known !== undefined) return known
    depth.set(x.id, 0)
    const d = x.deps.reduce((m, id) => Math.max(m, byId.has(id) ? walk(byId.get(id)!) + 1 : 0), 0)
    depth.set(x.id, d)
    return d
  }
  steps.forEach(walk)
  const out: RunStep[][] = []
  steps.forEach((x) => (out[depth.get(x.id)!] ??= []).push(x))
  return out.filter(Boolean)
}

/** A live dependency graph of an agent run. Nodes change state as the clock advances; select one to see what it waited for. */
export function AgentDependencyGraph({ seed = 7, concurrency = 3, steps: supplied, startAt = 0.3, autoplay = false, status = 'ready', onRetry, onSelect }: AgentDependencyGraphProps = {}) {
  const reduced = useReducedMotion()
  const [workers, setWorkers] = useState(Math.min(3, Math.max(1, concurrency)))
  const steps = useRun(seed, workers, supplied)
  const duration = Math.max(1, runEnd(steps))
  const pb = usePlayback({ duration, autoplay, initial: Math.round(duration * startAt), step: 50 })
  const t = pb.time
  const layers = useMemo(() => layersOf(steps), [steps])
  const byId = useMemo(() => new Map(steps.map((x) => [x.id, x])), [steps])
  const [pinned, setPinned] = useState<string | null>(null)
  const latest = steps.filter((x) => t >= x.start).reduce<RunStep | undefined>((a, b) => (!a || b.start >= a.start ? b : a), undefined)
  const shown = byId.get(pinned ?? '') ?? latest ?? steps[0]
  const [focusId, setFocusId] = useState<string | null>(null)
  const tabbable = byId.has(focusId ?? '') ? focusId : steps[0]?.id

  // Edges follow the nodes' layout offsets, which stay correct while anything is being transformed.
  const box = useRef<HTMLDivElement>(null)
  const nodes = useRef(new Map<string, HTMLButtonElement>())
  const [edges, setEdges] = useState<Edge[]>([])
  const measure = useCallback(() => {
    const next: Edge[] = []
    for (const x of steps) {
      const to = nodes.current.get(x.id)
      for (const dep of x.deps) {
        const from = nodes.current.get(dep)
        if (!from || !to) continue
        const x1 = from.offsetLeft + from.offsetWidth / 2
        const y1 = from.offsetTop + from.offsetHeight
        const x2 = to.offsetLeft + to.offsetWidth / 2
        const y2 = to.offsetTop
        const k = (y2 - y1) / 2
        next.push({ from: dep, to: x.id, d: `M${x1} ${y1}C${x1} ${y1 + k} ${x2} ${y2 - k} ${x2} ${y2}` })
      }
    }
    setEdges((prev) => (prev.length === next.length && prev.every((e, i) => e.d === next[i].d && e.to === next[i].to) ? prev : next))
  }, [steps])
  useLayoutEffect(() => {
    measure()
    const root = box.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    return () => ro.disconnect()
  }, [measure, status])

  /** The pinned step and everything it depends on, directly or not. */
  const path = useMemo(() => {
    if (!pinned || !byId.has(pinned)) return null
    const seen = new Set<string>()
    const walk = (id: string) => {
      if (seen.has(id)) return
      seen.add(id)
      byId.get(id)?.deps.forEach(walk)
    }
    walk(pinned)
    return seen
  }, [pinned, byId])

  const pick = (x: RunStep) => {
    setPinned((p) => (p === x.id ? null : x.id))
    onSelect?.(x)
  }
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, row: number, col: number) => {
    if (e.key === 'Escape') return setPinned(null)
    const move = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key]
    if (!move) return
    e.preventDefault()
    const layer = layers[row + move[0]]
    const target = layer?.[Math.max(0, Math.min(layer.length - 1, col + move[1]))]
    if (target) nodes.current.get(target.id)?.focus()
  }

  const count = (state: string) => steps.filter((x) => stateAt(x, t) === state).length
  const dependents = shown ? steps.filter((x) => x.deps.includes(shown.id)) : []
  const names = (list: (RunStep | undefined)[]) => list.map((x) => x?.label).filter(Boolean).join(', ')

  return (
    <section className={sim.root} aria-labelledby="adg-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="adg-title" className={sim.title}>Dependency graph</h3>
          <p className={sim.sub}>A step starts when everything above it has finished and a worker is free. Select a step to trace its path.</p>
        </div>
        {!supplied && (
          <div className={s.workers}>
            <span className={sim.faint} aria-hidden="true">Workers</span>
            <SegmentedControl label="Workers" value={String(workers)} onValueChange={(v) => setWorkers(Number(v))} options={['1', '2', '3'].map((n) => ({ value: n, label: n }))} />
          </div>
        )}
      </header>
      <StateView status={status} empty={!steps.length} emptyText="This run has no steps." error="The graph could not be loaded." onRetry={onRetry} rows={5}>
        <div className={sim.stack}>
          <Transport playback={pb} label="Graph clock" />
          <div className={s.split}>
            <div className={s.column}>
              <p className={s.tally}>
                <span><InlineCounter value={count('done')} /> done</span>
                <span><InlineCounter value={count('running')} /> running</span>
                <span><InlineCounter value={count('failed')} /> failed</span>
                <span><InlineCounter value={count('pending')} /> waiting</span>
              </p>
              <div className={s.graph} ref={box} data-playing={pb.playing || undefined} role="group" aria-label="Steps and their dependencies. Arrow keys move between steps.">
                <svg className={s.edges} aria-hidden="true">
                  {edges.map((e) => {
                    const from = byId.get(e.from)
                    const to = byId.get(e.to)
                    if (!from || !to) return null
                    const satisfied = t >= from.end
                    const flowing = satisfied && stateAt(to, t) === 'running'
                    return (
                      <g key={`${e.from}-${e.to}`} className={s.edgeGroup} data-dim={(path && !(path.has(e.from) && path.has(e.to))) || undefined}>
                        <path d={e.d} className={s.edge} />
                        <AnimatePresence initial={false}>
                          {satisfied && <motion.path key="done" d={e.d} className={s.edgeDone} {...(reduced ? {} : { ...draw, exit: { opacity: 0 } })} />}
                        </AnimatePresence>
                        {flowing && <path d={e.d} className={s.flow} />}
                      </g>
                    )
                  })}
                </svg>
                {layers.map((layer, row) => (
                  <div key={row} className={s.layer}>
                    {layer.map((x, col) => {
                      const state = stateAt(x, t)
                      return (
                        <button key={x.id} type="button" ref={(el) => { if (el) nodes.current.set(x.id, el); else nodes.current.delete(x.id) }}
                          className={s.node} data-state={state} data-shown={shown?.id === x.id || undefined} data-dim={(path && !path.has(x.id)) || undefined}
                          aria-pressed={pinned === x.id} aria-label={`${x.label}, ${stateWord[state]}`} tabIndex={tabbable === x.id ? 0 : -1}
                          onClick={() => pick(x)} onFocus={() => setFocusId(x.id)} onKeyDown={(e) => onKey(e, row, col)}>
                          <StateGlyph state={state} />
                          <span className={s.nodeTitle}>{x.label}</span>
                          <span className={s.progress} data-on={state === 'running' || undefined} style={{ transform: `scaleX(${progressAt(x, t)})` }} aria-hidden="true" />
                        </button>
                      )
                    })}
                  </div>
                ))}
              </div>
            </div>
            {shown && (
              <div className={s.inspect}>
                <div className={s.inspectHead}>
                  <h4 className={sim.subtitle}>{shown.label}</h4>
                  <span className={sim.faint}>{stateWord[stateAt(shown, t)]}</span>
                  <AnimatePresence initial={false}>
                    {pinned && (
                      <motion.span className={s.follow} {...(reduced ? {} : enter)}>
                        <Button size="xs" variant="ghost" onClick={() => setPinned(null)}>Follow the run</Button>
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>
                <div className={s.detail}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.div key={shown.id} className={s.detailIn} {...(reduced ? {} : swap(1))}>
                      <dl className={s.facts}>
                        <dt>Waited on</dt><dd>{shown.deps.length ? names(shown.deps.map((id) => byId.get(id))) : 'Nothing, it starts the run'}</dd>
                        <dt>Unblocks</dt><dd>{dependents.length ? names(dependents) : 'Nothing, it ends the run'}</dd>
                        <dt>Agent</dt><dd>{shown.agent}</dd>
                        <dt>Scheduled</dt><dd>{clock(shown.start)} to {clock(shown.end)}</dd>
                        <dt>Tokens</dt><dd>{group(Math.round(shown.tokens * progressAt(shown, t)))}</dd>
                      </dl>
                      <ul className={s.log} aria-label="Output">
                        {logAt(shown, t).map((line) => <li key={line}>{line}</li>)}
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
