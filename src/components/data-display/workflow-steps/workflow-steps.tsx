'use client'
import * as PopoverPrimitive from '@radix-ui/react-popover'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, GitBranch, Play, Plus, Search, Square, X } from 'lucide-react'
import { Fragment, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { fade, transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import styles from './workflow-steps.module.css'

export type WorkflowOutput =
  | { type: 'email'; from: string; address: string; subject: string; body: string }
  | { type: 'label'; label: string; confidence: number; reason: string }
  | { type: 'route'; pathId: string }
  | { type: 'message'; author: string; channel: string; time: string; text: string }
  | { type: 'issue'; id: string; title: string; assignee?: string }
  | { type: 'text'; text: string }

export type WorkflowApp = 'gmail' | 'claude' | 'slack' | 'linear' | 'branch' | { name: string; mark?: ReactNode }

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
  /** Sample duration. */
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
    app: 'gmail',
    title: 'Gmail message',
    detail: 'support@northwind.dev',
    durationMs: 422,
    output: { type: 'email', from: 'Maya Chen', address: 'maya.chen@ledgerline.io', subject: 'SSO sign-in broken for our whole team since this morning', body: 'Since the 2.14 update none of our 42 seats can sign in through Okta. We demo to our board on Thursday and need this fixed before then.' },
  },
  {
    id: 'classify',
    kind: 'ai',
    app: 'claude',
    title: 'Classify with Claude',
    detail: 'Four labels',
    activity: 'Reading the message',
    durationMs: 1100,
    output: { type: 'label', label: 'Urgent', confidence: 0.96, reason: 'Full team lockout after the 2.14 release, 42 seats affected and a board demo on Thursday. Route to on-call now.' },
  },
  {
    id: 'route',
    kind: 'branch',
    app: 'branch',
    title: 'Route by label',
    detail: 'If label is Urgent',
    durationMs: 263,
    output: { type: 'route', pathId: 'urgent' },
    defaultPath: 'urgent',
    paths: [
      {
        id: 'urgent',
        label: 'Urgent',
        steps: [
          { id: 'slack', kind: 'action', app: 'slack', title: 'Post to Slack', detail: '#support \u00b7 @oncall', activity: 'Posting message', durationMs: 633, output: { type: 'message', author: 'Triage bot', channel: '#support', time: 'now', text: 'Urgent from Ledgerline: SSO sign-in fails for all 42 seats since 2.14. Maya Chen is waiting on a reply. @oncall' } },
          { id: 'issue', kind: 'action', app: 'linear', title: 'Create issue', detail: 'Linear \u00b7 Urgent', activity: 'Creating issue', durationMs: 780, output: { type: 'issue', id: 'SUP-482', title: 'SSO sign-in fails for all seats after 2.14', assignee: 'On-call' } },
        ],
      },
      {
        id: 'other',
        label: 'Everything else',
        steps: [{ id: 'digest', kind: 'action', app: 'slack', title: 'Add to daily digest', detail: '#support-digest', activity: 'Adding to digest', durationMs: 340, output: { type: 'text', text: 'Queued for the 9am digest.' } }],
      },
    ],
  },
]

export const workflowSampleCatalog: WorkflowCatalogItem[] = [
  { kind: 'trigger', app: 'gmail', title: 'Gmail message', detail: 'New email', durationMs: 400, output: { type: 'text', text: 'A new email arrived.' } },
  { kind: 'trigger', app: { name: 'Form' }, title: 'Form submitted', detail: 'Any form', durationMs: 300, output: { type: 'text', text: 'A form was submitted.' } },
  { kind: 'ai', app: 'claude', title: 'Summarize with Claude', detail: 'One paragraph', activity: 'Summarizing', durationMs: 900, output: { type: 'text', text: 'Summary of the message in one paragraph.' } },
  { kind: 'action', app: 'slack', title: 'Post to Slack', detail: '#support', activity: 'Posting message', durationMs: 600, output: { type: 'text', text: 'Posted to #support.' } },
  { kind: 'action', app: 'linear', title: 'Create issue', detail: 'Linear', activity: 'Creating issue', durationMs: 700, output: { type: 'text', text: 'Issue created.' } },
  { kind: 'action', app: { name: 'Sheets' }, title: 'Add a row', detail: 'Spreadsheet', activity: 'Adding a row', durationMs: 350, output: { type: 'text', text: 'Row added.' } },
  { kind: 'action', app: { name: 'Mail' }, title: 'Send a reply', detail: 'Email', activity: 'Sending', durationMs: 500, output: { type: 'text', text: 'Reply sent to the sender.' } },
]

const kindLabel = { trigger: 'Trigger', ai: 'AI', action: 'Action', branch: 'Branch' } as const
const ms = (n: number) => (n < 1000 ? `${Math.round(n)}ms` : `${(n / 1000).toFixed(1)}s`)

/* Marks: generic glyphs, not brand logos. */
function AppMark({ app }: { app: WorkflowApp }) {
  if (typeof app === 'object') {
    return app.mark ? <span className={styles.mark}>{app.mark}</span> : <span className={cx(styles.mark, styles.letter)} aria-hidden="true">{app.name.charAt(0)}</span>
  }
  if (app === 'gmail')
    return (
      <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true">
        <rect x="1.5" y="3" width="13" height="10" rx="2" fill="none" stroke="var(--danger)" strokeWidth="1.6" />
        <path d="M2 4.5 8 9l6-4.5" fill="none" stroke="var(--danger)" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    )
  if (app === 'claude')
    return (
      <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true" style={{ color: 'var(--tone-amber)' }}>
        {[0, 45, 90, 135].map((a) => <line key={a} x1="8" y1="1.5" x2="8" y2="14.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" transform={`rotate(${a} 8 8)`} />)}
      </svg>
    )
  if (app === 'slack')
    return (
      <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true">
        <rect x="6" y="1" width="2.6" height="7" rx="1.3" fill="var(--tone-sky)" />
        <rect x="8" y="6" width="7" height="2.6" rx="1.3" fill="var(--tone-teal)" />
        <rect x="7.4" y="8" width="2.6" height="7" rx="1.3" fill="var(--tone-rose)" />
        <rect x="1" y="7.4" width="7" height="2.6" rx="1.3" fill="var(--tone-amber)" />
      </svg>
    )
  if (app === 'linear')
    return (
      <svg className={styles.mark} viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="7" fill="var(--tone-violet)" />
        <path d="M3 10.5 5.5 13M3 7.5 8.5 13M4 4.5 11.5 12" stroke="var(--surface)" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    )
  return <GitBranch className={styles.mark} size={16} aria-hidden="true" />
}

function Output({ output }: { output: WorkflowOutput }) {
  if (output.type === 'email')
    return (
      <div className={styles.out}>
        <p className={styles.line}><span className={styles.strong}>{output.from}</span> <span className={styles.mono}>{output.address}</span></p>
        <p className={styles.line}>{output.subject}</p>
        <p className={cx(styles.line, styles.clip, styles.soft)}>{output.body}</p>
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
  /** Workflow name in the header. */
  title?: string
  /** One line of context under the name. */
  description?: string
  /** Controlled steps. Pair with onStepsChange. */
  steps?: WorkflowStep[]
  /** Initial steps when uncontrolled. */
  defaultSteps?: WorkflowStep[]
  /** Called after a step is added or removed. */
  onStepsChange?: (steps: WorkflowStep[]) => void
  /** Entries for the add step menu. Pass an empty array to hide the menu. */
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

/** An automation on a single rail: a test run glides down it and opens each step's output. */
export function WorkflowSteps({
  title = 'Support triage',
  description = 'On new email',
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

  const setSteps = (next: WorkflowStep[]) => {
    if (stepsProp === undefined) setInner(next)
    onStepsChange?.(next)
  }

  const start = () => {
    attempts.current = {}
    setResults({})
    setFailedId(null)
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
  const add = (item: WorkflowCatalogItem) => {
    counter.current += 1
    const step: WorkflowStep = { ...item, id: `added-${counter.current}` }
    const last = steps[steps.length - 1]
    if (last?.kind === 'branch' && last.paths) {
      const target = pathId ?? last.paths[0]?.id
      setSteps(steps.map((s) => (s === last ? { ...s, paths: s.paths?.map((p) => (p.id === target ? { ...p, steps: [...p.steps, step] } : p)) } : s)))
    } else setSteps([...steps, step])
    setMenu(false)
    setQuery('')
    setAnnounce(`${item.title} added`)
  }

  const running = phase === 'running'
  const addTarget = activePath?.label
  const triggers = catalog.filter((c) => c.kind === 'trigger')
  const options = (steps.length === 0 ? triggers : catalog.filter((c) => c.kind !== 'trigger')).filter((c) => `${c.title} ${c.detail ?? ''}`.toLowerCase().includes(query.toLowerCase()))

  const footer = (() => {
    if (running) return { icon: <Play size={14} aria-hidden="true" className={styles.accentIcon} />, text: 'Running test' }
    if (phase === 'passed') return { icon: <Check size={14} aria-hidden="true" className={styles.okIcon} />, text: `Test passed in ${ms(total)}` }
    if (phase === 'failed') return { icon: <AlertCircle size={14} aria-hidden="true" className={styles.badIcon} />, text: `Failed at ${flat.find((s) => s.id === failedId)?.title ?? 'a step'}` }
    if (phase === 'stopped') return { icon: <Square size={12} aria-hidden="true" />, text: 'Stopped, nothing was sent' }
    return { icon: <Play size={14} aria-hidden="true" />, text: 'Not run yet' }
  })()

  const menuKeys = (e: KeyboardEvent<HTMLElement>) => {
    const target = e.target as HTMLElement
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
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
          <Button variant="secondary" onClick={stop}><Square size={12} aria-hidden="true" />Stop</Button>
        ) : (
          <Button disabled={loading || flat.length === 0} onClick={() => { setTouched(true); start() }}><Play size={14} aria-hidden="true" />Test run</Button>
        )}
      </header>

      {loading ? (
        <div className={styles.skeletons} aria-hidden="true">
          {[0, 1, 2].map((i) => <span key={i} className={styles.skeleton}><i /><b /></span>)}
        </div>
      ) : steps.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.muted}>Pick what starts this workflow.</p>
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
        <ol className={styles.steps}>
          {flat.map((s, i) => {
            const result = results[s.id]
            const isRunning = running && cursor === i
            const isFailed = failedId === s.id && phase === 'failed'
            const nextDone = flat[i + 1] && results[flat[i + 1].id]
            const filled = !!result && (nextDone || (running && cursor === i + 1) || phase !== 'running' || cursor > i)
            const travel = !!result && running && cursor === i + 1
            const state = isRunning ? 'running' : isFailed ? 'failed' : result ? 'done' : 'idle'
            return (
              <li key={s.id} className={styles.step} data-state={state}>
                {i < flat.length - 1 && (
                  <span className={styles.connector} aria-hidden="true">
                    <span className={styles.fill} data-on={filled || undefined} />
                    {travel && !reduced && <span className={styles.traveler} />}
                  </span>
                )}
                <span className={styles.icon}><AppMark app={s.app} /></span>
                <div className={styles.main}>
                  <span className={styles.name}>{s.title}</span>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={isRunning && s.activity ? 'activity' : 'detail'} className={cx(styles.detail, isRunning && styles.shimmer)} {...(reduced ? {} : fade)}>
                      {isRunning && s.activity ? s.activity : s.detail}
                    </motion.span>
                  </AnimatePresence>
                </div>
                <div className={styles.status} role="status" aria-label={`${s.title}: ${state === 'idle' ? 'not run' : state}`}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={state} className={styles.statusInner} {...(reduced ? {} : fade)}>
                      {state === 'running' && (<><span className={styles.spin} aria-hidden="true" />Running</>)}
                      {state === 'done' && result && (<><Check size={14} aria-hidden="true" className={styles.okIcon} />{ms(result.ms)}</>)}
                      {state === 'failed' && (<><AlertCircle size={14} aria-hidden="true" className={styles.badIcon} />Failed</>)}
                      {state === 'idle' && kindLabel[s.kind]}
                    </motion.span>
                  </AnimatePresence>
                  {editable && s.kind !== 'trigger' && !running && (
                    <button type="button" className={styles.remove} aria-label={`Remove ${s.title}`} onClick={() => remove(s.id)}><X size={14} aria-hidden="true" /></button>
                  )}
                </div>
                <div className={styles.body}>
                  <AnimatePresence initial={false}>
                    {result?.output && s.kind !== 'branch' && (
                      <motion.div key="out" initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={transitions.collapse} className={styles.outWrap}>
                        <Output output={result.output} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {isFailed && (
                    <div className={styles.fail} role="alert">
                      <span>{s.error ?? 'The step failed.'}</span>
                      <Button size="sm" variant="secondary" onClick={() => retry(s.id)}>Retry</Button>
                    </div>
                  )}
                  {s.kind === 'branch' && s.paths && (
                    <div className={styles.tabs} role="tablist" aria-label={`${s.title} paths`}>
                      {s.paths.map((p) => (
                        <button key={p.id} type="button" role="tab" aria-selected={pathId === p.id} className={styles.tab} disabled={running} onClick={() => setPathId(p.id)}>
                          {p.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}

      <footer className={styles.foot}>
        <span className={styles.footStatus}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={footer.text} className={styles.footInner} {...(reduced ? {} : fade)}>{footer.icon}{footer.text}</motion.span>
          </AnimatePresence>
        </span>
        {editable && !loading && steps.length > 0 && catalog.length > 0 && (
          <PopoverPrimitive.Root open={menu} onOpenChange={(o) => { setMenu(o); if (!o) setQuery('') }}>
            <PopoverPrimitive.Trigger asChild>
              <button type="button" className={styles.add} disabled={running}>
                <Plus size={16} aria-hidden="true" />
                {addTarget ? `Add to ${addTarget}` : 'Add step'}
              </button>
            </PopoverPrimitive.Trigger>
            <PopoverPrimitive.Portal>
              <PopoverPrimitive.Content className={styles.menu} side="top" align="end" sideOffset={8} onKeyDown={menuKeys}>
                <label className={styles.search}>
                  <Search size={14} aria-hidden="true" />
                  <input aria-label="Search steps" placeholder="Add a step" value={query} onChange={(e) => setQuery(e.target.value)} />
                </label>
                <ul className={styles.options} aria-label="Steps">
                  {options.map((c, i) => (
                    <Fragment key={c.title + (c.detail ?? '')}>
                      <li>
                        <button type="button" data-option className={styles.option} onClick={() => add(c)}>
                          <AppMark app={c.app} />
                          <span className={styles.optionName}>{c.title}</span>
                          <span className={styles.muted}>{c.detail}</span>
                          {i < 9 && <kbd className={styles.kbd}>{i + 1}</kbd>}
                        </button>
                      </li>
                    </Fragment>
                  ))}
                  {options.length === 0 && <li className={cx(styles.muted, styles.none)}>No matching steps</li>}
                </ul>
              </PopoverPrimitive.Content>
            </PopoverPrimitive.Portal>
          </PopoverPrimitive.Root>
        )}
      </footer>
      <p id={`${uid}-live`} className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

type Scenario = 'passes' | 'fails' | 'loading' | 'empty'
const failingSteps: WorkflowStep[] = workflowSampleSteps.map((s) => (s.id === 'classify' ? { ...s, error: 'Claude did not answer within 8 seconds.' } : s))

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
