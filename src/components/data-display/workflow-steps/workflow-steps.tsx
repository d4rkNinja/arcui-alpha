'use client'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, ChevronDown, GitBranch, Play, Plus, Search, Square, X } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { morphFade } from '../../../design-system/motion/motion-tokens'
import { collapse, fade, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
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
    id: 'email',
    kind: 'trigger',
    app: 'inbox',
    title: 'New support email',
    detail: 'support@meridian.dev',
    durationMs: 210,
    output: { type: 'email', from: 'Nadia Karim', address: 'nadia@harborfreight.example', subject: 'Nobody on our team can sign in', body: 'Since this morning all 42 seats are sent back to the login page. We demo to our board on Thursday.' },
  },
  {
    id: 'classify',
    kind: 'ai',
    app: 'assistant',
    title: 'Classify the message',
    detail: 'Urgent, normal or spam',
    activity: 'Reading the email',
    durationMs: 780,
    output: { type: 'label', label: 'Urgent', confidence: 0.94, reason: 'A whole team cannot sign in and there is a deadline this week.' },
  },
  {
    id: 'route',
    kind: 'branch',
    app: 'branch',
    title: 'Route by label',
    detail: 'Two paths',
    durationMs: 160,
    output: { type: 'route', pathId: 'urgent' },
    defaultPath: 'urgent',
    paths: [
      {
        id: 'urgent',
        label: 'Urgent',
        steps: [
          { id: 'alert', kind: 'action', app: 'chat', title: 'Alert the on-call channel', detail: '#support', activity: 'Posting the alert', durationMs: 420, output: { type: 'message', author: 'Support bot', channel: '#support', time: 'now', text: 'Harbor Freight cannot sign in. 42 seats affected. @on-call please take this.' } },
          { id: 'ticket', kind: 'action', app: 'tracker', title: 'Open a ticket', detail: 'Engineering, priority 1', activity: 'Opening the ticket', durationMs: 540, output: { type: 'issue', id: 'SUP-2047', title: 'Sign-in loop for Harbor Freight', assignee: 'Kofi Mensah' } },
        ],
      },
      {
        id: 'rest',
        label: 'Everything else',
        steps: [{ id: 'reply', kind: 'action', app: 'chat', title: 'Send an auto reply', detail: 'Within a minute', activity: 'Sending the reply', durationMs: 260, output: { type: 'text', text: 'Thanks for writing. We answer within one working day.' } }],
      },
    ],
  },
]

export const workflowSampleCatalog: WorkflowCatalogItem[] = [
  { kind: 'trigger', app: 'inbox', title: 'New support email', detail: 'Any inbox', durationMs: 250, output: { type: 'text', text: 'A new email arrived.' } },
  { kind: 'trigger', app: { name: 'Form' }, title: 'Form submitted', detail: 'Contact form', durationMs: 300, output: { type: 'text', text: 'A form was submitted.' } },
  { kind: 'ai', app: 'assistant', title: 'Summarize the thread', detail: 'Two sentences', activity: 'Summarizing', durationMs: 700, output: { type: 'text', text: 'Summary of the thread in two sentences.' } },
  { kind: 'action', app: 'chat', title: 'Post to a channel', detail: '#support', activity: 'Posting', durationMs: 400, output: { type: 'text', text: 'Posted to #support.' } },
  { kind: 'action', app: 'tracker', title: 'Open a ticket', detail: 'Support queue', activity: 'Opening the ticket', durationMs: 500, output: { type: 'text', text: 'Ticket opened.' } },
  { kind: 'action', app: { name: 'CRM' }, title: 'Update the account', detail: 'Add a note', activity: 'Updating', durationMs: 350, output: { type: 'text', text: 'Note added to the account.' } },
  { kind: 'action', app: { name: 'Mailer' }, title: 'Email the customer', detail: 'One reply', activity: 'Sending', durationMs: 450, output: { type: 'text', text: 'Reply sent to the customer.' } },
]

const kindLabel = { trigger: 'Trigger', ai: 'AI step', action: 'Action', branch: 'Branch' } as const
const ms = (n: number) => (n < 1000 ? `${Math.round(n)} ms` : `${(n / 1000).toFixed(1)} s`)

/* Marks: line drawings for kinds of app, not brand logos. */
function AppMark({ app }: { app: WorkflowApp }) {
  if (typeof app === 'object') {
    return app.mark ? <span className={styles.mark}>{app.mark}</span> : <span className={cx(styles.mark, styles.letter)} aria-hidden="true">{app.name.charAt(0)}</span>
  }
  if (app === 'branch') return <GitBranch className={styles.mark} size={iconSize.md} aria-hidden="true" />
  return (
    <svg className={cx(styles.mark, styles.glyph)} viewBox="0 0 16 16" aria-hidden="true">
      {stepGlyphs[app as StepGlyphName].paths.map((d) => <path key={d} d={d} />)}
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
        <p className={styles.line}><span className={styles.label}>{output.label}</span> <span className={styles.mono}>{Math.round(output.confidence * 100)}% sure</span></p>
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
  /** Workflow name. */
  title?: string
  /** One line of context under the name. */
  description?: string
  /** Controlled steps. Pair with onStepsChange. */
  steps?: WorkflowStep[]
  /** Initial steps when uncontrolled. */
  defaultSteps?: WorkflowStep[]
  /** Called after a step is added or removed. */
  onStepsChange?: (steps: WorkflowStep[]) => void
  /** Entries for the add step menu. Pass an empty array to hide it. */
  catalog?: WorkflowCatalogItem[]
  /** Runs one step for real and returns its output. Throw to fail the step. Without it, runs are simulated. */
  onRunStep?: (step: WorkflowStep, context: { signal: AbortSignal; previous: Record<string, WorkflowOutput>; attempt: number }) => Promise<WorkflowOutput | void>
  /** Called when a test run passes or stops on a failed step. */
  onRunComplete?: (result: { status: 'passed' | 'failed'; durationMs: number; outputs: Record<string, WorkflowOutput>; failedStepId?: string }) => void
  /** Shows three skeleton steps. */
  loading?: boolean
  /** Plays a test run while the card is in view and repeats it until someone interacts. */
  autoPlay?: boolean
  /** Shows the add step menu and the remove buttons. */
  editable?: boolean
  /** Opens already running, with this many steps done. Used by the preview. */
  defaultProgress?: number
  /** Class on the root element. */
  className?: string
}

/** A trigger, an AI step, a branch and actions on one rail. A test run travels down it and opens each result in place; steps are added from a small command menu. */
export function WorkflowSteps({
  title = 'Support triage',
  description = 'Runs on every new support email',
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
  const [openSteps, setOpenSteps] = useState<Record<string, boolean>>({})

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
    setOpenSteps({})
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
    return { icon: <Play size={iconSize.sm} aria-hidden="true" />, text: 'Simulated, nothing is sent' }
  })()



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

  // The newest result stays open so a run can be followed; anything can be opened again.
  const latestId = [...flat].reverse().find((x) => x.kind !== 'branch' && results[x.id]?.output)?.id

  const row = (s: WorkflowStep, next: WorkflowStep | undefined) => {
    const st = stateOf(s.id)
    const off = !flat.some((x) => x.id === s.id)
    const result = results[s.id]
    const expandable = !!result?.output && s.kind !== 'branch'
    const expanded = (expandable && (openSteps[s.id] ?? s.id === latestId)) || st === 'failed'
    const travel = !!next && running && flat[cursor]?.id === next.id
    return (
      <div className={styles.step} data-state={st} data-off={off || undefined}>
        <span className={styles.rail} aria-hidden="true">
          <span className={styles.dot}><AppMark app={s.app} /></span>
          {next && (
            <span className={styles.link}>
              <span className={styles.fill} data-on={(!!result && flat.some((x) => x.id === next.id)) || undefined} />
              {travel && !reduced && <span className={styles.traveler} />}
            </span>
          )}
        </span>
        <div className={styles.body}>
          <div className={styles.line} data-row="">
            <button
              type="button"
              className={styles.node}
              aria-expanded={expandable ? expanded : undefined}
              onClick={() => expandable && setOpenSteps((o) => ({ ...o, [s.id]: !expanded }))}
            >
              <span className={styles.label_}>
                <span className={styles.name}>{s.title}</span>
                <span className={cx(styles.detail, st === 'running' && styles.shimmer)}>
                  {st === 'running' && s.activity ? s.activity : (s.detail ?? kindLabel[s.kind])}
                </span>
              </span>
              <span className={styles.status}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={st} className={styles.statusInner} {...morphFade(reduced)}>
                    {st === 'running' && <span className={styles.spin} aria-hidden="true" />}
                    {st === 'done' && <Check size={iconSize.sm} aria-hidden="true" className={styles.okIcon} />}
                    {st === 'failed' && <AlertCircle size={iconSize.sm} aria-hidden="true" className={styles.badIcon} />}
                    {st === 'idle' ? kindLabel[s.kind] : statusText(s.id)}
                  </motion.span>
                </AnimatePresence>
              </span>
              <ChevronDown size={iconSize.md} aria-hidden="true" className={styles.chevron} data-open={expanded || undefined} data-none={!expandable || undefined} />
            </button>
            {editable && s.kind !== 'trigger' && s.kind !== 'branch' && !running ? (
              <button type="button" className={styles.remove} aria-label={`Remove ${s.title}`} onClick={() => remove(s.id)}><X size={iconSize.sm} aria-hidden="true" /></button>
            ) : editable ? <span className={styles.removeSpace} aria-hidden="true" /> : null}
          </div>
          <AnimatePresence initial={false}>
            {expanded && (
              <motion.div key="out" className={styles.outWrap} {...(reduced ? {} : collapse)}>
                {st === 'failed' ? (
                  <div className={styles.fail} role="alert">
                    <span>{s.error ?? 'The step failed.'}</span>
                    <Button size="sm" variant="secondary" onClick={() => retry(s.id)}>Retry</Button>
                  </div>
                ) : result?.output ? <Output output={result.output} /> : null}
              </motion.div>
            )}
          </AnimatePresence>
          {s.paths && (
            <div className={styles.routes} role="group" aria-label={`${s.title} paths`}>
              <ElasticIndicator selector='[aria-pressed="true"]' className={styles.pill} />
              {s.paths.map((p) => (
                <button key={p.id} type="button" className={styles.path} aria-pressed={pathId === p.id} disabled={running} onClick={() => setPathId(p.id)}>{p.label}</button>
              ))}
            </div>
          )}
        </div>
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

  return (
    <section
      ref={rootRef}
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
        {running ? (
          <Button variant="secondary" onClick={stop}><Square size={iconSize.xs} aria-hidden="true" />Stop</Button>
        ) : (
          <Button disabled={loading || flat.length === 0} onClick={() => { setTouched(true); start() }}><Play size={iconSize.sm} aria-hidden="true" />Test run</Button>
        )}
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
        <div className={styles.flow}>
          <GlideHighlight hover="[data-row]" className={styles.highlight} />
          <ol className={styles.chain} aria-label="Main chain">
            {steps.map((s, i) => (
              <li key={s.id}>{row(s, steps[i + 1] ?? activePath?.steps[0])}</li>
            ))}
          </ol>
          {/* One path leaves at once and the next fades in after it, so two paths are never read on top of each other. */}
          <AnimatePresence initial={false} mode="popLayout">
            {activePath && (
              <motion.ol key={activePath.id} className={styles.chain} data-lane="" aria-label={`${activePath.label} path`} {...(reduced ? {} : { ...fade, exit: { opacity: 0, transition: transitions.instant }, transition: { ...transitions.enter, delay: duration.instant } })}>
                <AnimatePresence initial={false} mode="popLayout">
                  {activePath.steps.map((s, i) => (
                    <motion.li key={s.id} {...(reduced ? {} : { ...fade, exit: { opacity: 0, transition: transitions.instant } })}>{row(s, activePath.steps[i + 1])}</motion.li>
                  ))}
                </AnimatePresence>
              </motion.ol>
            )}
          </AnimatePresence>
        </div>
      )}

      <footer className={styles.foot}>
        <p className={styles.footNote}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={runState.text} className={styles.runInner} {...morphFade(reduced)}>{runState.icon}{runState.text}</motion.span>
          </AnimatePresence>
        </p>
        {editable && !loading && steps.length > 0 && catalog.length > 0 && (
          <Button ref={addRef} type="button" variant="ghost" size="sm" disabled={running} aria-expanded={menu} aria-controls={menu ? `${uid}-drawer` : undefined} onClick={() => (menu ? closeMenu(false) : setMenu(true))}>
            <Plus size={iconSize.md} aria-hidden="true" className={styles.addIcon} data-open={menu || undefined} />
            {addTarget ? `Add to ${addTarget}` : 'Add step'}
          </Button>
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
const failingSteps: WorkflowStep[] = workflowSampleSteps.map((s) => (s.id === 'classify' ? { ...s, error: 'The assistant did not answer within 8 seconds.' } : s))

/** The preview: the card with a switch between a passing run, a failing run, loading and an empty flow. */
export function WorkflowStepsDemo() {
  const [scenario, setScenario] = useState<Scenario>('passes')
  const [touched, setTouched] = useState(false)
  return (
    <div className={styles.demo}>
      <SegmentedControl
        label="Scenario"
        value={scenario}
        onValueChange={(v) => { setTouched(true); setScenario(v as Scenario) }}
        options={[{ value: 'passes', label: 'Passes' }, { value: 'fails', label: 'Fails' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'Empty' }]}
      />
      {scenario === 'passes' && <WorkflowSteps key="passes" defaultProgress={touched ? undefined : 4} />}
      {scenario === 'fails' && <WorkflowSteps key="fails" defaultSteps={failingSteps} />}
      {scenario === 'loading' && <WorkflowSteps key="loading" loading />}
      {scenario === 'empty' && <WorkflowSteps key="empty" defaultSteps={[]} />}
    </div>
  )
}
