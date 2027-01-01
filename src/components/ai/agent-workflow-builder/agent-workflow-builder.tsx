'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Pause, Play, Plus, RefreshCw, RotateCcw, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type KeyboardEvent } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { draw, swap, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { ChipGroup } from '../../inputs/chip-group/chip-group'
import { Input } from '../../inputs/input/input'
import { Switch } from '../../inputs/switch/switch'
import { DropdownMenu } from '../../overlays/dropdown-menu/dropdown-menu'
import { clock, useKeepFocus, type LoadStatus } from '../sim/sim'
import { Meter, SampleNote, StateGlyph, StateView, Swap, sim, type GlyphState } from '../sim/sim-parts'
import s from './agent-workflow-builder.module.css'

export type WorkflowKind = 'prompt' | 'tool' | 'approval'
export interface WorkflowNode {
  id: string
  kind: WorkflowKind
  label: string
  /** Ids of the steps that must finish first. */
  after: string[]
  /** Simulated failure on the first attempt, to try the retry path. */
  flaky?: boolean
}
export type RunState = 'idle' | 'running' | 'waiting' | 'done' | 'failed'
export interface NodeRun { state: RunState; elapsed: number; attempts: number }
export interface WorkflowState { nodes: WorkflowNode[]; runs: Record<string, NodeRun>; made: number }

export const sampleWorkflow: WorkflowNode[] = [
  { id: 'n1', kind: 'prompt', label: 'Read the ticket', after: [] },
  { id: 'n2', kind: 'tool', label: 'Search the codebase', after: ['n1'] },
  { id: 'n3', kind: 'tool', label: 'Run the tests', after: ['n1'], flaky: true },
  { id: 'n4', kind: 'approval', label: 'Approve the plan', after: ['n2', 'n3'] },
  { id: 'n5', kind: 'prompt', label: 'Write the patch', after: ['n4'] },
]

const kinds: Record<WorkflowKind, { name: string; label: string; ms: number }> = {
  prompt: { name: 'Prompt', label: 'New prompt', ms: 1800 },
  tool: { name: 'Tool', label: 'New tool call', ms: 2400 },
  approval: { name: 'Approval', label: 'New approval', ms: 0 },
}
const idle: NodeRun = { state: 'idle', elapsed: 0, attempts: 0 }
const runOf = (st: WorkflowState, id: string) => st.runs[id] ?? idle

/** Would making `id` wait for `dep` close a loop? */
export function createsCycle(nodes: WorkflowNode[], id: string, dep: string): boolean {
  if (id === dep) return true
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const seen = new Set<string>()
  const reaches = (from: string): boolean => {
    if (from === id) return true
    if (seen.has(from)) return false
    seen.add(from)
    return byId.get(from)?.after.some(reaches) ?? false
  }
  return reaches(dep)
}

/** Steps grouped by how deep their longest chain of dependencies is. */
export function stagesOf(nodes: WorkflowNode[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]))
  const memo = new Map<string, number>()
  const depth = (n: WorkflowNode): number => {
    if (!memo.has(n.id)) {
      memo.set(n.id, 0)
      memo.set(n.id, n.after.reduce((m, id) => Math.max(m, byId.has(id) ? depth(byId.get(id)!) + 1 : 0), 0))
    }
    return memo.get(n.id)!
  }
  const out: WorkflowNode[][] = []
  nodes.forEach((n) => (out[depth(n)] ??= []).push(n))
  return out.filter(Boolean)
}

/** Start every idle step whose dependencies are done. Approvals wait for a person instead of running. */
function launch(st: WorkflowState): WorkflowState {
  const runs = { ...st.runs }
  for (const n of st.nodes) {
    const r = runs[n.id] ?? idle
    if (r.state === 'idle' && n.after.every((id) => (runs[id] ?? idle).state === 'done')) runs[n.id] = { state: n.kind === 'approval' ? 'waiting' : 'running', elapsed: 0, attempts: r.attempts + 1 }
  }
  return { ...st, runs }
}

export type WorkflowAction =
  | { type: 'add'; kind: WorkflowKind; after: string | null }
  | { type: 'remove'; id: string }
  | { type: 'rename'; id: string; label: string }
  | { type: 'after'; id: string; after: string[] }
  | { type: 'flaky'; id: string; flaky: boolean }
  | { type: 'tick'; ms: number }
  | { type: 'decide'; id: string; approve: boolean }
  | { type: 'retry'; id: string }
  | { type: 'reset' }

export function workflowReducer(st: WorkflowState, a: WorkflowAction): WorkflowState {
  switch (a.type) {
    case 'add': {
      const id = `n${st.made + 1}`
      const node: WorkflowNode = { id, kind: a.kind, label: kinds[a.kind].label, after: a.after && st.nodes.some((n) => n.id === a.after) ? [a.after] : [] }
      return { nodes: [...st.nodes, node], made: st.made + 1, runs: {} }
    }
    // Editing the shape of the workflow clears the run: old results would no longer describe it.
    case 'remove': {
      const gone = st.nodes.find((n) => n.id === a.id)
      if (!gone) return st
      // Steps that waited on the removed one now wait on whatever it waited on, so the chain stays connected.
      const nodes = st.nodes.filter((n) => n.id !== a.id).map((n) => (n.after.includes(a.id) ? { ...n, after: [...new Set([...n.after.filter((d) => d !== a.id), ...gone.after])] } : n))
      return { ...st, nodes, runs: {} }
    }
    case 'rename': return { ...st, nodes: st.nodes.map((n) => (n.id === a.id ? { ...n, label: a.label } : n)) }
    case 'after': {
      const after = a.after.filter((dep) => !createsCycle(st.nodes, a.id, dep))
      return { ...st, nodes: st.nodes.map((n) => (n.id === a.id ? { ...n, after } : n)), runs: {} }
    }
    case 'flaky': return { ...st, nodes: st.nodes.map((n) => (n.id === a.id ? { ...n, flaky: a.flaky } : n)), runs: {} }
    case 'tick': {
      const runs = { ...st.runs }
      for (const n of st.nodes) {
        const r = runs[n.id]
        if (r?.state !== 'running') continue
        const elapsed = r.elapsed + a.ms
        if (elapsed < kinds[n.kind].ms) runs[n.id] = { ...r, elapsed }
        else runs[n.id] = { ...r, elapsed: kinds[n.kind].ms, state: n.flaky && r.attempts === 1 ? 'failed' : 'done' }
      }
      return launch({ ...st, runs })
    }
    case 'decide': {
      const r = runOf(st, a.id)
      if (r.state !== 'waiting') return st
      return launch({ ...st, runs: { ...st.runs, [a.id]: { ...r, state: a.approve ? 'done' : 'failed' } } })
    }
    case 'retry': {
      const r = runOf(st, a.id)
      const node = st.nodes.find((n) => n.id === a.id)
      if (r.state !== 'failed' || !node) return st
      return { ...st, runs: { ...st.runs, [a.id]: { state: node.kind === 'approval' ? 'waiting' : 'running', elapsed: 0, attempts: r.attempts + 1 } } }
    }
    case 'reset': return { ...st, runs: {} }
  }
}

export interface AgentWorkflowBuilderProps {
  /** The workflow to start from. */
  steps?: WorkflowNode[]
  /** Shows a loading or error view in place of the builder. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called whenever the steps or their connections change. */
  onChange?: (steps: WorkflowNode[]) => void
  /** Called once when every step of a run has finished. */
  onComplete?: () => void
}

const glyph: Record<RunState, GlyphState> = { idle: 'pending', running: 'running', waiting: 'waiting', done: 'done', failed: 'failed' }
const word: Record<RunState, string> = { idle: 'Not run', running: 'Running', waiting: 'Needs approval', done: 'Done', failed: 'Failed' }
type Edge = { from: string; to: string; d: string }
/** The second line of a node: its kind, then its state once it has one. "Needs approval" already names the kind. */
const stepLine = (n: WorkflowNode, state: RunState) => (state === 'idle' ? kinds[n.kind].name : state === 'waiting' ? word[state] : `${kinds[n.kind].name}, ${word[state]}`)

/** Build an agent workflow by adding steps and connecting them, then run it: steps start when what they depend on has finished. */
export function AgentWorkflowBuilder({ steps = sampleWorkflow, status = 'ready', onRetry, onChange, onComplete }: AgentWorkflowBuilderProps = {}) {
  const reduced = useReducedMotion()
  const [st, send] = useReducer(workflowReducer, undefined, (): WorkflowState => ({ nodes: steps, runs: {}, made: steps.length }))
  const [playing, setPlaying] = useState(false)
  const [selected, setSelected] = useState<string | null>(steps[steps.length - 1]?.id ?? null)
  const stages = useMemo(() => stagesOf(st.nodes), [st.nodes])
  const byId = useMemo(() => new Map(st.nodes.map((n) => [n.id, n])), [st.nodes])
  const node = byId.get(selected ?? '')
  const states = st.nodes.map((n) => runOf(st, n.id).state)
  const complete = st.nodes.length > 0 && states.every((x) => x === 'done')
  const active = states.includes('running')
  const waiting = st.nodes.find((n) => runOf(st, n.id).state === 'waiting')
  const failed = st.nodes.find((n) => runOf(st, n.id).state === 'failed')
  const ran = states.some((x) => x !== 'idle')
  const running = playing && !complete
  // Nothing ticks while the run waits on a person or a retry.
  useInterval(() => send({ type: 'tick', ms: 100 }), running && active ? 100 : null)
  // A run stops by itself once nothing can move: finished, or blocked on a person.
  const stuck = ran && !active && !complete
  const blocked = stuck && !!(waiting || failed)
  const toolbar = useRef<HTMLDivElement>(null)
  const panel = useKeepFocus<HTMLDivElement>()
  // Approve, Reject and Retry leave once used, so focus goes back to the run button.
  const toRun = () => toolbar.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })

  const done = useRef(false)
  useEffect(() => {
    if (complete && !done.current) onComplete?.()
    done.current = complete
  }, [complete, onComplete])
  const reportedNodes = useRef(st.nodes)
  useEffect(() => {
    if (reportedNodes.current !== st.nodes) onChange?.(st.nodes)
    reportedNodes.current = st.nodes
  }, [st.nodes, onChange])

  const box = useRef<HTMLDivElement>(null)
  const refs = useRef(new Map<string, HTMLButtonElement>())
  const [edges, setEdges] = useState<Edge[]>([])
  const measure = useCallback(() => {
    const next: Edge[] = []
    for (const n of st.nodes) {
      const to = refs.current.get(n.id)
      for (const dep of n.after) {
        const from = refs.current.get(dep)
        if (!from || !to) continue
        const x1 = from.offsetLeft + from.offsetWidth / 2
        const y1 = from.offsetTop + from.offsetHeight
        const x2 = to.offsetLeft + to.offsetWidth / 2
        const y2 = to.offsetTop
        const k = (y2 - y1) / 2
        next.push({ from: dep, to: n.id, d: `M${x1} ${y1}C${x1} ${y1 + k} ${x2} ${y2 - k} ${x2} ${y2}` })
      }
    }
    setEdges(next)
  }, [st.nodes])
  useLayoutEffect(() => {
    measure()
    const root = box.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    refs.current.forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  }, [measure, status])

  // Removing a step can move others to another row, which remounts them, so focus waits for the new layout.
  const focusAfter = useRef<string | null>(null)
  useLayoutEffect(() => {
    const id = focusAfter.current
    if (id === null) return
    focusAfter.current = null
    const target = id ? refs.current.get(id) : toolbar.current?.querySelector<HTMLButtonElement>('button[aria-haspopup]')
    target?.focus({ preventScroll: true })
  }, [st.nodes])

  const add = (kind: WorkflowKind) => {
    setPlaying(false)
    send({ type: 'add', kind, after: node?.id ?? null })
    setSelected(`n${st.made + 1}`)
  }
  const remove = (id: string) => {
    setPlaying(false)
    const gone = byId.get(id)
    send({ type: 'remove', id })
    const next = gone?.after[0] ?? st.nodes.find((n) => n.id !== id)?.id ?? null
    setSelected(next)
    focusAfter.current = next ?? ''
  }
  const run = () => {
    if (complete || blocked) send({ type: 'reset' })
    send({ type: 'tick', ms: 0 })
    setPlaying(true)
  }
  const retry = (id: string) => {
    send({ type: 'retry', id })
    setPlaying(true)
  }
  const onKey = (e: KeyboardEvent, stage: number, col: number) => {
    const move = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }[e.key]
    if (!move) return
    e.preventDefault()
    const row = stages[stage + move[0]]
    const target = row?.[Math.max(0, Math.min(row.length - 1, col + move[1]))]
    if (target) {
      setSelected(target.id)
      refs.current.get(target.id)?.focus()
    }
  }
  const summary = complete ? 'Workflow finished.' : waiting ? `Waiting for approval: ${waiting.label}.` : failed && !active ? `${failed.label} failed. Retry it to continue.` : running ? 'Running.' : ran ? 'Paused.' : 'Ready to run.'
  const run_ = node ? runOf(st, node.id) : idle

  return (
    <section className={sim.root} aria-labelledby="awb-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="awb-title" className={sim.title}>Workflow builder</h3>
          <p className={sim.sub}>Add a step after the selected one, choose what it waits for, then run it.</p>
        </div>
      </header>
      <StateView status={status} onRetry={onRetry} error="The workflow could not be loaded." rows={5}>
        <div ref={panel} className={sim.stack}>
          <div ref={toolbar} className={s.toolbar} role="group" aria-label="Workflow controls">
            <Button variant="primary" data-focus-home disabled={!st.nodes.length} onClick={() => (running && !stuck ? setPlaying(false) : run())}>
              <Swap id={running && !stuck ? 'pause' : 'play'}>{running && !stuck ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}</Swap>
              {running && !stuck ? 'Pause' : complete || blocked ? 'Rerun' : ran ? 'Resume' : 'Run'}
            </Button>
            <DropdownMenu label="Add step" icon={<Plus size={iconSize.md} aria-hidden="true" />} title={node ? `After "${node.label || 'Untitled'}"` : 'As a first step'}
              items={(Object.keys(kinds) as WorkflowKind[]).map((k) => ({ label: kinds[k].name, onSelect: () => add(k) }))} />
            <Button variant="ghost" iconOnly aria-label="Clear run" disabled={!ran} onClick={() => { setPlaying(false); send({ type: 'reset' }) }}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
          </div>
          <div className={s.summary}>
            <p role="status">{summary}</p>
            {waiting && (
              <span className={sim.btnRow}>
                <Button size="sm" variant="primary" onClick={() => { send({ type: 'decide', id: waiting.id, approve: true }); setPlaying(true); toRun() }}><Check size={iconSize.md} aria-hidden="true" />Approve</Button>
                <Button size="sm" variant="secondary" onClick={() => { send({ type: 'decide', id: waiting.id, approve: false }); toRun() }}><X size={iconSize.md} aria-hidden="true" />Reject</Button>
              </span>
            )}
            {!waiting && failed && <Button size="sm" variant="secondary" onClick={() => { retry(failed.id); toRun() }}><RefreshCw size={iconSize.md} aria-hidden="true" />Retry</Button>}
          </div>
          <div className={s.split}>
            <div className={s.canvas} ref={box} role="group" aria-label="Steps. Arrow keys move between them.">
              <svg className={s.edges} aria-hidden="true">
                {edges.map((e) => (
                  <g key={`${e.from}-${e.to}`} data-hot={e.to === selected || undefined}>
                    <path d={e.d} className={s.edge} />
                    <AnimatePresence initial={false}>
                      {runOf(st, e.from).state === 'done' && <motion.path key="done" d={e.d} className={s.edgeDone} {...(reduced ? {} : { ...draw, exit: { opacity: 0 } })} />}
                    </AnimatePresence>
                  </g>
                ))}
              </svg>
              {stages.map((stage, row) => (
                <div key={row} className={s.stage}>
                  {stage.map((n, col) => {
                    const r = runOf(st, n.id)
                    return (
                      <motion.button key={n.id} type="button" ref={(el: HTMLButtonElement | null) => { if (el) refs.current.set(n.id, el); else refs.current.delete(n.id) }}
                        className={s.node} data-state={r.state} aria-pressed={selected === n.id} aria-label={`${n.label || 'Untitled'}, ${stepLine(n, r.state)}${r.state === 'idle' ? ', not run' : ''}`}
                        tabIndex={(node?.id ?? st.nodes[0]?.id) === n.id ? 0 : -1} onClick={() => setSelected(n.id)} onKeyDown={(e) => onKey(e, row, col)}
                        {...(reduced ? {} : { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: transitions.enter })}>
                        <StateGlyph state={glyph[r.state]} />
                        <span className={s.nodeText}>
                          <span>{n.label || 'Untitled'}</span>{' '}
                          <span className={s.kind}>{stepLine(n, r.state)}</span>
                        </span>
                        {r.state === 'running' && <span className={s.progress} style={{ transform: `scaleX(${r.elapsed / kinds[n.kind].ms})` }} aria-hidden="true" />}
                      </motion.button>
                    )
                  })}
                </div>
              ))}
              {!st.nodes.length && <p className={s.none}>No steps yet. Use Add step to start.</p>}
            </div>
            <div className={s.inspect}>
              <AnimatePresence mode="popLayout" initial={false}>
                {node ? (
                  <motion.div key={node.id} className={s.form} {...(reduced ? {} : swap(1))}>
                    <p className={s.meta}>{kinds[node.kind].name} step. {word[run_.state]}{run_.attempts > 1 ? `, attempt ${run_.attempts}` : ''}{run_.state === 'done' && node.kind !== 'approval' ? ` in ${clock(run_.elapsed)}` : ''}</p>
                    {run_.state === 'running' && <Meter value={run_.elapsed / kinds[node.kind].ms} label={`${node.label} progress`} />}
                    <Input label="Name" value={node.label} maxLength={40} onChange={(e) => send({ type: 'rename', id: node.id, label: e.target.value })} />
                    {st.nodes.some((n) => n.id !== node.id && !createsCycle(st.nodes, node.id, n.id)) ? (
                      <div className={s.field}>
                        <span aria-hidden="true">Waits for</span>
                        <ChipGroup label="Waits for" multiple value={node.after} onValueChange={(after) => { setPlaying(false); send({ type: 'after', id: node.id, after }) }}
                          options={st.nodes.filter((n) => n.id !== node.id && !createsCycle(st.nodes, node.id, n.id)).map((n) => ({ value: n.id, label: n.label || 'Untitled' }))} />
                      </div>
                    ) : <p className={s.meta}>Every other step comes after this one, so it can only start the run.</p>}
                    {node.kind === 'tool' && <Switch label="Fail on the first try" checked={!!node.flaky} onCheckedChange={(flaky) => { setPlaying(false); send({ type: 'flaky', id: node.id, flaky }) }} />}
                    <div><Button size="sm" variant="ghost" onClick={() => remove(node.id)}><Trash2 size={iconSize.md} aria-hidden="true" />Remove step</Button></div>
                  </motion.div>
                ) : <p key="none" className={s.meta}>Select a step to edit it.</p>}
              </AnimatePresence>
            </div>
          </div>
        </div>
      </StateView>
      <SampleNote>Simulated run. No model or tool is called.</SampleNote>
    </section>
  )
}
