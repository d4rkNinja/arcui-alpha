'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, GitBranch, Play, Plus, Search, Square, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { fade, transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { stepGlyphs, type StepGlyphName } from './workflow-steps-art'
import styles from './workflow-steps.module.css'

export type WorkflowOutput =
  | { type: 'email'; from: string; address: string; subject: string; body: string }
  | { type: 'label'; label: string; confidence: number; reason: string }
  | { type: 'route'; pathId: string }
  | { type: 'message'; author: string; channel: string; time: string; text: string }
  | { type: 'issue'; id: string; title: string; assignee?: string }
  | { type: 'text'; text: string }

/** A built in picture (inbox, assistant, chat, tracker, branch) or your own name and mark. */
export type WorkflowApp = 'inbox' | 'assistant' | 'chat' | 'tracker' | 'branch' | { name: string; mark?: ReactNode }

export interface WorkflowStep {
  id: string
  kind: 'trigger' | 'ai' | 'action' | 'branch'
  app: WorkflowApp
  title: string
  detail?: string
  /** Shown instead of the detail while the step runs. */
  activity?: string
  /** Sample output, shown after the step runs. */
  output?: WorkflowOutput
  /** Sample time the step takes. */
  durationMs?: number
  /** A simulated run fails here on the first attempt. */
  error?: string
  /** A branch carries its paths and must be the last top level step. */
  paths?: { id: string; label: string; steps: WorkflowStep[] }[]
  /** The path a branch takes in a simulated run. */
  defaultPath?: string
}
export type WorkflowCatalogItem = Omit<WorkflowStep, 'id'>
export type FlowStep = WorkflowStep

export const workflowSampleSteps: WorkflowStep[] = [
  {
    id: 'dock',
    kind: 'trigger',
    app: 'inbox',
    title: 'Bike docked',
    detail: 'Station 14, Quay Street',
    durationMs: 210,
    output: { type: 'email', from: 'Dock sensor 14', address: 'dock14@quay-cycles.example', subject: 'Bike QC-0391 docked with a flat rear tyre', body: 'Pressure reads 0.4 bar. The bike was out for 47 minutes and the rider left a note about a hiss near the valve.' },
  },
  {
    id: 'grade',
    kind: 'ai',
    app: 'assistant',
    title: 'Grade the return',
    detail: 'Fine, minor or unsafe',
    activity: 'Reading the sensor',
    durationMs: 780,
    output: { type: 'label', label: 'Unsafe', confidence: 0.88, reason: 'The tyre will not hold pressure, so the next rider could be stranded. Lock the bike out and send it to the workshop.' },
  },
  {
    id: 'lane',
    kind: 'branch',
    app: 'branch',
    title: 'Choose a lane',
    detail: 'By the grade',
    durationMs: 160,
    output: { type: 'route', pathId: 'unsafe' },
    defaultPath: 'unsafe',
    paths: [
      {
        id: 'unsafe',
        label: 'Unsafe',
        steps: [
          { id: 'warn', kind: 'action', app: 'chat', title: 'Warn the depot crew', detail: '#depot-floor, @duty-mechanic', activity: 'Posting the warning', durationMs: 420, output: { type: 'message', author: 'Dock helper', channel: '#depot-floor', time: 'now', text: 'Bike QC-0391 is locked out at station 14 with a flat rear tyre. Collect it on the next van run. @duty-mechanic' } },
          { id: 'ticket', kind: 'action', app: 'tracker', title: 'Raise a workshop ticket', detail: 'Workshop queue, same day', activity: 'Raising the ticket', durationMs: 540, output: { type: 'issue', id: 'WS-2047', title: 'QC-0391 rear tyre will not hold pressure', assignee: 'Workshop' } },
        ],
      },
      {
        id: 'fine',
        label: 'Fine',
        steps: [{ id: 'free', kind: 'action', app: 'chat', title: 'Free the dock slot', detail: 'Station 14', activity: 'Freeing the slot', durationMs: 260, output: { type: 'text', text: 'Slot 14 is open for the next rider.' } }],
      },
    ],
  },
]

export const workflowSampleCatalog: WorkflowCatalogItem[] = [
  { kind: 'trigger', app: 'inbox', title: 'Bike docked', detail: 'Any station', durationMs: 250, output: { type: 'text', text: 'A bike was docked.' } },
  { kind: 'trigger', app: { name: 'Hotline' }, title: 'Rider report', detail: 'From the app', durationMs: 300, output: { type: 'text', text: 'A rider sent a report.' } },
  { kind: 'ai', app: 'assistant', title: 'Summarize the report', detail: 'Two sentences', activity: 'Summarizing', durationMs: 700, output: { type: 'text', text: 'Summary of the report in two sentences.' } },
  { kind: 'action', app: 'chat', title: 'Warn the depot crew', detail: '#depot-floor', activity: 'Posting the warning', durationMs: 400, output: { type: 'text', text: 'Posted to #depot-floor.' } },
  { kind: 'action', app: 'tracker', title: 'Raise a workshop ticket', detail: 'Workshop queue', activity: 'Raising the ticket', durationMs: 500, output: { type: 'text', text: 'Workshop ticket raised.' } },
  { kind: 'action', app: { name: 'Vans' }, title: 'Book a van pickup', detail: 'Next run', activity: 'Booking the van', durationMs: 350, output: { type: 'text', text: 'Pickup booked.' } },
  { kind: 'action', app: { name: 'Mailer' }, title: 'Email the rider', detail: 'One reply', activity: 'Sending', durationMs: 450, output: { type: 'text', text: 'Reply sent to the rider.' } },
]

const kindLabel = { trigger: 'Trigger', ai: 'Assistant', action: 'Task', branch: 'Fork' } as const
const ms = (n: number) => (n < 1000 ? `${Math.round(n)}ms` : `${(n / 1000).toFixed(1)}s`)

/* Marks: own drawings from the depot, not brand logos. */
function AppMark({ app }: { app: WorkflowApp }) {
  if (typeof app === 'object') {
    return app.mark ? <span className={styles.mark}>{app.mark}</span> : <span className={cx(styles.mark, styles.letter)} aria-hidden="true">{app.name.charAt(0)}</span>
  }
  if (app === 'branch') return <GitBranch className={styles.mark} size={iconSize.md} aria-hidden="true" />
  const glyph = stepGlyphs[app as StepGlyphName]
  return (
    <svg className={cx(styles.mark, styles.glyph)} viewBox="0 0 16 16" aria-hidden="true" style={{ '--tone': glyph.tone } as CSSProperties}>
      {glyph.paths.map((d) => <path key={d} d={d} />)}
    </svg>
  )
}

function Output({ output }: { output: WorkflowOutput }) {
  if (output.type === 'email')
    return (
      <div className={styles.out}>
        <p className={styles.line}><span className={styles.strong}>{output.from}</span> <span className={styles.mono}>{output.address}</span></p>
        <p className={styles.line}>{output.subject}</p>
        <p className={cx(styles.line, styles.soft)}>{output.body}</p>
      </div>
    )
  if (output.type === 'label')
    return (
      <div className={styles.out}>
        <p className={styles.line}><span className={styles.label}>{output.label}</span> <span className={styles.mono}>{output.confidence.toFixed(2)} confidence</span></p>
        <p className={cx(styles.line, styles.soft)}>{output.reason}</p>
      </div>
    )
  if (output.type === 'message')
    return (
      <div className={styles.out}>
        <p className={styles.line}><span className={styles.strong}>{output.author}</span> <span className={styles.mono}>{output.channel}</span> <span className={styles.mono}>{output.time}</span></p>
        <p className={cx(styles.line, styles.soft)}>{output.text}</p>
      </div>
    )
  if (output.type === 'issue')
    return (
      <div className={styles.out}>
        <p className={styles.line}><span className={styles.strong}>{output.id}</span> <span className={styles.mono}>{output.assignee ?? ''}</span></p>
        <p className={cx(styles.line, styles.soft)}>{output.title}</p>
      </div>
    )
  if (output.type === 'text') return <div className={styles.out}><p className={cx(styles.line, styles.soft)}>{output.text}</p></div>
  return null
}

type Phase = 'idle' | 'running' | 'passed' | 'failed' | 'stopped'
type Result = { ms: number; output?: WorkflowOutput }

const flatten = (steps: WorkflowStep[], pathId: string | null) =>
  steps.flatMap((s) => (s.kind === 'branch' ? [s, ...(s.paths?.find((p) => p.id === pathId)?.steps ?? [])] : [s]))
const firstPath = (steps: WorkflowStep[]) => {
  const b = steps.find((s) => s.kind === 'branch')
  return b ? (b.defaultPath ?? b.paths?.[0]?.id ?? null) : null
}

export interface WorkflowStepsProps {
  /** Workflow name in the header band. */
  title?: string
  /** One line of context under the name. */
  description?: string
  /** Controlled steps. Pair with onStepsChange. */
  steps?: WorkflowStep[]
  /** Initial steps when uncontrolled. */
  defaultSteps?: WorkflowStep[]
  /** Called after a step is added or removed. */
  onStepsChange?: (steps: WorkflowStep[]) => void
  /** Entries for the add step drawer. Pass an empty array to hide it. */
  catalog?: WorkflowCatalogItem[]
  /** Runs one step for real and returns its output. Throw to fail the step. Without it, runs are simulated. */
  onRunStep?: (step: WorkflowStep, context: { signal: AbortSignal; previous: Record<string, WorkflowOutput>; attempt: number }) => Promise<WorkflowOutput | void>
  /** Called when a test run passes or stops on a failed step. */
  onRunComplete?: (result: { status: 'passed' | 'failed'; durationMs: number; outputs: Record<string, WorkflowOutput>; failedStepId?: string }) => void
  /** Shows three skeleton steps. */
  loading?: boolean
  /** Plays a test run while the sheet is in view and repeats it until someone interacts. */
  autoPlay?: boolean
  /** Shows the add step drawer and the remove buttons. */
  editable?: boolean
  /** Opens already running, with this many steps done. Used by the preview. */
  defaultProgress?: number
  /** Class on the root element. */
  className?: string
}

/** An automation drawn as a node diagram: the main chain runs left to right, a fork opens one lane per route, and a detail pane under the diagram shows whichever node is chosen or running. */
export function WorkflowSteps({
  title = 'Bike return triage',
  description = 'When a bike is docked at a station',
  steps: stepsProp,
  defaultSteps = workflowSampleSteps,
  onStepsChange,
  catalog = workflowSampleCatalog,
  onRunStep,
  onRunComplete,
  loading = false,
  autoPlay = true,
  editable = true,
  defaultProgress,
  className,
}: WorkflowStepsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const rootRef = useRef<HTMLElement>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const counter = useRef(0)
  const attempts = useRef<Record<string, number>>({})
  const [inner, setInner] = useState(defaultSteps)
  const steps = stepsProp ?? inner
  const [pathId, setPathId] = useState<string | null>(() => firstPath(steps))
  const [phase, setPhase] = useState<Phase>(() => (defaultProgress !== undefined ? 'running' : 'idle'))
  const [cursor, setCursor] = useState(() => (defaultProgress !== undefined ? defaultProgress : -1))
  const [results, setResults] = useState<Record<string, Result>>(() => {
    if (defaultProgress === undefined) return {}
    const list = flatten(steps, firstPath(steps))
    const out: Record<string, Result> = {}
    list.slice(0, defaultProgress).forEach((s) => (out[s.id] = { ms: s.durationMs ?? 400, output: s.output }))
    return out
  })
  const [failedId, setFailedId] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)
  const [inView, setInView] = useState(true)
  const [announce, setAnnounce] = useState('')
  const [menu, setMenu] = useState(false)
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)

  const flat = useMemo(() => flatten(steps, pathId), [steps, pathId])
  const branch = steps.find((s) => s.kind === 'branch')
  const activePath = branch?.paths?.find((p) => p.id === pathId)
  const total = Object.values(results).reduce((sum, r) => sum + r.ms, 0)

  useEffect(() => {
    const node = rootRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => entry && setInView(entry.isIntersecting))
    io.observe(node)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (menu) searchRef.current?.focus()
  }, [menu])

  const setSteps = (next: WorkflowStep[]) => {
    if (stepsProp === undefined) setInner(next)
    onStepsChange?.(next)
  }

  const start = () => {
    attempts.current = {}
    setResults({})
    setFailedId(null)
    setChosen(null)
    setCursor(0)
    setPhase('running')
    setAnnounce('Test run started. This preview is simulated.')
  }
  const stop = () => {
    setTouched(true)
    setPhase('stopped')
    setAnnounce('Stopped, nothing was sent')
  }
  const retry = (id: string) => {
    const i = flat.findIndex((s) => s.id === id)
    attempts.current[id] = (attempts.current[id] ?? 0) + 1
    setFailedId(null)
    setCursor(i)
    setPhase('running')
  }

  // One step at a time. A real runner is awaited, a simulated one waits a moment.
  useEffect(() => {
    if (phase !== 'running' || loading) return
    const step = flat[cursor]
    if (!step) {
      setPhase('passed')
      return
    }
    const attempt = (attempts.current[step.id] ?? 0) + 1
    const controller = new AbortController()
    let timer = 0
    const succeed = (output: WorkflowOutput | undefined, took: number) => {
      const nextResults = { ...results, [step.id]: { ms: took, output } }
      setResults(nextResults)
      let nextFlat = flat
      if (step.kind === 'branch') {
        const routed = output?.type === 'route' ? output.pathId : (step.defaultPath ?? step.paths?.[0]?.id ?? null)
        setPathId(routed)
        nextFlat = flatten(steps, routed)
      }
      setAnnounce(`${step.title} finished`)
      if (cursor + 1 >= nextFlat.length) {
        setPhase('passed')
        setAnnounce('Test passed')
        const outputs: Record<string, WorkflowOutput> = {}
        Object.entries(nextResults).forEach(([k, v]) => v.output && (outputs[k] = v.output))
        onRunComplete?.({ status: 'passed', durationMs: Object.values(nextResults).reduce((s, r) => s + r.ms, 0), outputs })
      } else setCursor(cursor + 1)
    }
    const fail = (message: string) => {
      setFailedId(step.id)
      setPhase('failed')
      setAnnounce(`${step.title} failed: ${message}`)
      const outputs: Record<string, WorkflowOutput> = {}
      Object.entries(results).forEach(([k, v]) => v.output && (outputs[k] = v.output))
      onRunComplete?.({ status: 'failed', durationMs: total, outputs, failedStepId: step.id })
    }
    if (onRunStep) {
      const previous: Record<string, WorkflowOutput> = {}
      Object.entries(results).forEach(([k, v]) => v.output && (previous[k] = v.output))
      const began = performance.now()
      onRunStep(step, { signal: controller.signal, previous, attempt }).then(
        (out) => !controller.signal.aborted && succeed(out ?? step.output, Math.round(performance.now() - began)),
        (err: unknown) => !controller.signal.aborted && fail(err instanceof Error ? err.message : 'The step failed'),
      )
    } else {
      const sample = step.durationMs ?? 400
      timer = window.setTimeout(() => {
        if (step.error && attempt === 1) fail(step.error)
        else succeed(step.output, sample)
      }, reduced ? 250 : 500 + sample * 0.6)
    }
    return () => {
      controller.abort()
      window.clearTimeout(timer)
    }
  }, [phase, cursor, loading])

  // Play on its own while in view and repeat until someone interacts.
  useEffect(() => {
    if (!autoPlay || touched || !inView || loading || flat.length === 0) return
    if (phase === 'running' || phase === 'stopped') return
    const id = window.setTimeout(start, phase === 'idle' ? 700 : 2800)
    return () => window.clearTimeout(id)
  }, [autoPlay, touched, inView, loading, phase, flat.length])

  const remove = (id: string) => {
    const strip = (list: WorkflowStep[]): WorkflowStep[] =>
      list.filter((s) => s.id !== id).map((s) => (s.paths ? { ...s, paths: s.paths.map((p) => ({ ...p, steps: strip(p.steps) })) } : s))
    setSteps(strip(steps))
    if (chosen === id) setChosen(null)
    setAnnounce('Step removed')
  }
  const closeMenu = (refocus: boolean) => {
    setMenu(false)
    setQuery('')
    if (refocus) addRef.current?.focus()
  }
  const add = (item: WorkflowCatalogItem) => {
    counter.current += 1
    const step: WorkflowStep = { ...item, id: `added-${counter.current}` }
    const last = steps[steps.length - 1]
    if (last?.kind === 'branch' && last.paths) {
      const target = pathId ?? last.paths[0]?.id
      setSteps(steps.map((s) => (s === last ? { ...s, paths: s.paths?.map((p) => (p.id === target ? { ...p, steps: [...p.steps, step] } : p)) } : s)))
    } else setSteps([...steps, step])
    closeMenu(true)
    setAnnounce(`${item.title} added`)
  }

  const running = phase === 'running'
  const addTarget = activePath?.label
  const triggers = catalog.filter((c) => c.kind === 'trigger')
  const options = (steps.length === 0 ? triggers : catalog.filter((c) => c.kind !== 'trigger')).filter((c) => `${c.title} ${c.detail ?? ''}`.toLowerCase().includes(query.toLowerCase()))

  const runState = (() => {
    if (running) return { icon: <Play size={iconSize.sm} aria-hidden="true" className={styles.accentIcon} />, text: 'Running test' }
    if (phase === 'passed') return { icon: <Check size={iconSize.sm} aria-hidden="true" className={styles.okIcon} />, text: `Test passed in ${ms(total)}` }
    if (phase === 'failed') return { icon: <AlertCircle size={iconSize.sm} aria-hidden="true" className={styles.badIcon} />, text: `Failed at ${flat.find((s) => s.id === failedId)?.title ?? 'a step'}` }
    if (phase === 'stopped') return { icon: <Square size={iconSize.xs} aria-hidden="true" />, text: 'Stopped, nothing was sent' }
    return { icon: <Play size={iconSize.sm} aria-hidden="true" />, text: 'Not run yet' }
  })()

  // Numbers: the chain counts on, each lane restarts after the fork.
  const numbers = useMemo(() => {
    const out: Record<string, number> = {}
    steps.forEach((s, i) => { out[s.id] = i + 1 })
    steps.forEach((s) => s.paths?.forEach((p) => p.steps.forEach((x, j) => { out[x.id] = steps.length + j + 1 })))
    return out
  }, [steps])
  const everyStep = useMemo(() => steps.flatMap((s) => [s, ...(s.paths?.flatMap((p) => p.steps) ?? [])]), [steps])

  const autoId = running ? flat[cursor]?.id : (failedId ?? [...flat].reverse().find((x) => results[x.id])?.id ?? flat[0]?.id)
  const selId = chosen && everyStep.some((x) => x.id === chosen) ? chosen : autoId
  const sel = everyStep.find((x) => x.id === selId)
  const selOnRoute = !!sel && flat.some((x) => x.id === sel.id)

  const stateOf = (id: string): 'running' | 'failed' | 'done' | 'idle' => {
    if (!flat.some((x) => x.id === id)) return 'idle'
    if (running && flat[cursor]?.id === id) return 'running'
    if (failedId === id && phase === 'failed') return 'failed'
    return results[id] ? 'done' : 'idle'
  }
  const statusText = (id: string) => {
    const st = stateOf(id)
    if (st === 'running') return 'Running'
    if (st === 'failed') return 'Failed'
    if (st === 'done') return ms(results[id].ms)
    return 'Waiting'
  }

  const link = (from: WorkflowStep, to: WorkflowStep | undefined) => {
    const on = !!results[from.id] && !!to && flat.some((x) => x.id === to.id)
    const travel = on && !!to && running && flat[cursor]?.id === to.id
    return (
      <span className={styles.link} aria-hidden="true">
        <span className={styles.fill} data-on={on || undefined} />
        {travel && !reduced && <span className={styles.traveler} />}
      </span>
    )
  }

  const node = (s: WorkflowStep) => {
    const st = stateOf(s.id)
    const off = !flat.some((x) => x.id === s.id)
    return (
      <div className={styles.nodeBox} data-state={st} data-off={off || undefined} data-picked={selId === s.id || undefined}>
        <button type="button" className={styles.node} aria-pressed={selId === s.id} onClick={() => setChosen(s.id)}>
          <span className={styles.nodeTop}>
            <span className={styles.number}>{String(numbers[s.id]).padStart(2, '0')}</span>
            <span className={styles.kind}>{kindLabel[s.kind]}</span>
          </span>
          <span className={styles.nameRow}>
            <AppMark app={s.app} />
            <span className={styles.name}>{s.title}</span>
          </span>
          <span className={styles.status}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={st} className={styles.statusInner} {...(reduced ? {} : fade)}>
                {st === 'running' && <span className={styles.spin} aria-hidden="true" />}
                {st === 'done' && <Check size={iconSize.sm} aria-hidden="true" className={styles.okIcon} />}
                {st === 'failed' && <AlertCircle size={iconSize.sm} aria-hidden="true" className={styles.badIcon} />}
                {statusText(s.id)}
              </motion.span>
            </AnimatePresence>
          </span>
        </button>
        {editable && s.kind !== 'trigger' && !running && (
          <button type="button" className={styles.remove} aria-label={`Remove ${s.title}`} onClick={() => remove(s.id)}><X size={iconSize.sm} aria-hidden="true" /></button>
        )}
      </div>
    )
  }

  const menuKeys = (e: KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closeMenu(true)
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-option]'))
      const at = items.indexOf(document.activeElement as HTMLElement)
      const next = e.key === 'ArrowDown' ? at + 1 : at - 1
      if (next < 0) e.currentTarget.querySelector<HTMLElement>('input')?.focus()
      else items[Math.min(items.length - 1, next)]?.focus()
    } else if (/^[1-9]$/.test(e.key) && (target.tagName !== 'INPUT' || query === '')) {
      const item = options[Number(e.key) - 1]
      if (item) {
        e.preventDefault()
        add(item)
      }
    }
  }

  const selState = sel ? stateOf(sel.id) : 'idle'
  const selResult = sel ? results[sel.id] : undefined

  return (
    <section
      ref={rootRef}
      data-house=""
      className={cx(styles.card, className)}
      aria-label={title}
      aria-busy={loading || undefined}
      onPointerDown={() => setTouched(true)}
      onKeyDown={() => setTouched(true)}
    >
      <header className={styles.head}>
        <div className={styles.headText}>
          <h3 className={styles.title}>{title}</h3>
          <p className={styles.desc}>{description}</p>
        </div>
        <div className={styles.headAside}>
          <span className={styles.runState}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={runState.text} className={styles.runInner} {...(reduced ? {} : fade)}>{runState.icon}{runState.text}</motion.span>
            </AnimatePresence>
          </span>
          {running ? (
            <Button variant="secondary" onClick={stop}><Square size={iconSize.xs} aria-hidden="true" />Stop</Button>
          ) : (
            <Button disabled={loading || flat.length === 0} onClick={() => { setTouched(true); start() }}><Play size={iconSize.sm} aria-hidden="true" />Test run</Button>
          )}
        </div>
      </header>

      {loading ? (
        <div className={styles.skeletons} aria-hidden="true">
          {[0, 1, 2].map((i) => <span key={i} className={styles.skeleton}><i /><b /></span>)}
        </div>
      ) : steps.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.muted}>Choose what starts this workflow.</p>
          <ul className={styles.picks}>
            {triggers.map((t) => (
              <li key={t.title}>
                <button type="button" className={styles.pick} onClick={() => add(t)}>
                  <AppMark app={t.app} />
                  <span>{t.title}</span>
                  <span className={styles.muted}>{t.detail}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <div className={styles.graph}>
            <ol className={styles.chain} aria-label="Main chain">
              {steps.map((s, i) => (
                <li key={s.id} className={styles.cell}>
                  {node(s)}
                  {i < steps.length - 1 && link(s, steps[i + 1])}
                </li>
              ))}
            </ol>
            {branch?.paths && (
              <div className={styles.lanes} role="group" aria-label={`${branch.title} routes`}>
                {branch.paths.map((p) => {
                  const live = pathId === p.id
                  return (
                    <div key={p.id} className={styles.lane} data-live={live || undefined}>
                      <div className={styles.laneHead}>
                        <span className={styles.fork} aria-hidden="true">
                          <span className={styles.fill} data-on={(live && !!results[branch.id]) || undefined} />
                        </span>
                        <button type="button" className={styles.path} aria-pressed={live} disabled={running} onClick={() => setPathId(p.id)}>
                          {p.label}
                        </button>
                      </div>
                      <ol className={styles.laneSteps} aria-label={`${p.label} route`}>
                        {p.steps.map((s, i) => (
                          <li key={s.id} className={styles.cell}>
                            {node(s)}
                            {i < p.steps.length - 1 && link(s, p.steps[i + 1])}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <section className={styles.pane} aria-label="Step detail">
            <AnimatePresence mode="wait" initial={false}>
              {sel && (
                <motion.div key={sel.id} className={styles.paneInner} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }} transition={reduced ? transitions.instant : transitions.page}>
                  <div className={styles.paneHead}>
                    <AppMark app={sel.app} />
                    <h4 className={styles.paneTitle}>{sel.title}</h4>
                    <span className={styles.kind}>{kindLabel[sel.kind]}</span>
                    {chosen && <button type="button" className={styles.follow} onClick={() => setChosen(null)}>Follow the run</button>}
                  </div>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.p key={selState === 'running' && sel.activity ? 'activity' : 'detail'} className={cx(styles.detail, selState === 'running' && styles.shimmer)} {...(reduced ? {} : fade)}>
                      {selState === 'running' && sel.activity ? sel.activity : sel.detail}
                    </motion.p>
                  </AnimatePresence>
                  {!selOnRoute && <p className={styles.soft}>This route is not selected, so the step does not run.</p>}
                  <AnimatePresence initial={false}>
                    {selResult?.output && sel.kind !== 'branch' && (
                      <motion.div key="out" initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitions.collapse} className={styles.outWrap}>
                        <Output output={selResult.output} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {sel.kind === 'branch' && selResult && activePath && <p className={styles.soft}>Took the {activePath.label} route.</p>}
                  {selState === 'failed' && (
                    <div className={styles.fail} role="alert">
                      <span>{sel.error ?? 'The step failed.'}</span>
                      <Button size="sm" variant="secondary" onClick={() => retry(sel.id)}>Retry</Button>
                    </div>
                  )}
                  {selState === 'idle' && selOnRoute && !selResult && <p className={styles.soft}>Waiting for a test run.</p>}
                </motion.div>
              )}
            </AnimatePresence>
          </section>
        </>
      )}

      <footer className={styles.foot}>
        <p className={styles.footNote}>Sample run. Nothing is sent.</p>
        {editable && !loading && steps.length > 0 && catalog.length > 0 && (
          <button ref={addRef} type="button" className={styles.add} disabled={running} aria-expanded={menu} aria-controls={`${uid}-drawer`} onClick={() => (menu ? closeMenu(false) : setMenu(true))}>
            <Plus size={iconSize.md} aria-hidden="true" className={styles.addIcon} />
            {addTarget ? `Add to ${addTarget}` : 'Add step'}
          </button>
        )}
      </footer>
      <AnimatePresence initial={false}>
        {menu && editable && !loading && steps.length > 0 && (
          <motion.div key="drawer" id={`${uid}-drawer`} className={styles.drawer} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitions.collapse}>
            <div className={styles.menu} onKeyDown={menuKeys}>
              <label className={styles.search}>
                <Search size={iconSize.sm} aria-hidden="true" />
                <input ref={searchRef} aria-label="Search steps" placeholder="Find a step" value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <ul className={styles.options} aria-label="Steps">
                {options.map((c, i) => (
                  <li key={c.title + (c.detail ?? '')}>
                    <button type="button" data-option className={styles.option} onClick={() => add(c)}>
                      <AppMark app={c.app} />
                      <span className={styles.optionName}>{c.title}</span>
                      <span className={styles.muted}>{c.detail}</span>
                      {i < 9 && <kbd className={styles.kbd}>{i + 1}</kbd>}
                    </button>
                  </li>
                ))}
                {options.length === 0 && <li className={cx(styles.muted, styles.none)}>No matching steps</li>}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <p id={`${uid}-live`} className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

type Scenario = 'passes' | 'fails' | 'loading' | 'empty'
const failingSteps: WorkflowStep[] = workflowSampleSteps.map((s) => (s.id === 'grade' ? { ...s, error: 'The assistant did not answer within 8 seconds.' } : s))

/** The preview: the sheet with a switch between a passing run, a failing run, loading and an empty flow. */
export function WorkflowStepsDemo() {
  const [scenario, setScenario] = useState<Scenario>('passes')
  const [touched, setTouched] = useState(false)
  return (
    <div className={styles.demo}>
      <SegmentedControl
        label="Scenario"
        value={scenario}
        onValueChange={(v) => { setTouched(true); setScenario(v as Scenario) }}
        options={[{ value: 'passes', label: 'Clean run' }, { value: 'fails', label: 'Stalls' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Blank' }]}
      />
      {scenario === 'passes' && <WorkflowSteps key="passes" defaultProgress={touched ? undefined : 4} />}
      {scenario === 'fails' && <WorkflowSteps key="fails" defaultSteps={failingSteps} />}
      {scenario === 'loading' && <WorkflowSteps key="loading" loading />}
      {scenario === 'empty' && <WorkflowSteps key="empty" defaultSteps={[]} />}
    </div>
  )
}
