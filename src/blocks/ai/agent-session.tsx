'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Asterisk, Brain, Check, ChevronDown, ClipboardCheck, FileCode, FileText, GitPullRequest, ListChecks, Package, Pencil, RotateCw, Search, Terminal, type LucideIcon } from 'lucide-react'
import { memo, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useStream } from '../../hooks/use-timers'
import { Collapse, Mark, Step, Swap } from '../../components/kit/kit'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { SAMPLE_SCRIPT, useSimulatedRun, type AgentRunState, type ProposedChange, type PullRequest, type RunResult, type RunScript, type RunStep, type StepMark } from './agent-session-script'
import s from './agent-session.module.css'

export type { AgentRunState, ProposedChange, PullRequest, RunResult, RunScript, RunStep } from './agent-session-script'
export { useSimulatedRun } from './agent-session-script'

export interface AgentSessionProps {
  /** What the agent was asked to do. It is the card title. */
  task?: string
  /** The model doing the work. The mark is decorative; the name is read out. */
  model?: { name: string; mark?: ReactNode }
  /** The simulated run. Ignored when `run` is set. */
  script?: RunScript
  /** A live run from your agent runtime. The card renders exactly what you pass. Leave it out to simulate `script`. */
  run?: AgentRunState
  /** Start the simulation once the card is on screen. When false the card shows a Start run button. */
  autoPlay?: boolean
  /** Skip the simulation ahead by this many milliseconds so the card first shows a run in progress. */
  startAtMs?: number
  /** Called when someone approves a change. */
  onApprove?: (change: ProposedChange) => void
  /** Called with the note when someone sends a change back. */
  onReject?: (change: ProposedChange, reason: string) => void
  /** Opens a pull request from the result and returns its number and link. Throw to report a failure. */
  onOpenPullRequest?: () => Promise<PullRequest | void> | PullRequest | void
  /** Called by Restart run. */
  onRestart?: () => void
  /** Class on the root section. */
  className?: string
}

const MARKS: Record<StepMark, LucideIcon> = { think: Brain, read: FileText, search: Search, edit: Pencil, terminal: Terminal, review: ClipboardCheck, npm: Package, typescript: FileCode, github: GitPullRequest }
const VISIBLE = 5
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const STATUS_LABEL = { working: 'Working', waiting: 'Waiting for you', done: 'Done', stopped: 'Stopped', idle: 'Ready' } as const

function stepLabel(step: RunStep): ReactNode {
  if (step.status === 'running') return <><TextShimmer>{step.verb}</TextShimmer>{step.target && <> <span className={s.target}>{step.target}</span></>}</>
  if (step.status === 'waiting') return <>Review {step.doneTarget}</>
  if (step.status === 'rejected') return <>Sent back{step.note ? <span className={s.note}>: {step.note}</span> : null}</>
  return <>{step.doneVerb}{step.doneTarget ? ` ${step.doneTarget}` : ''}</>
}

interface RowProps { step: RunStep; open: boolean; onToggle: (id: string) => void }
const StepRow = memo(function StepRow({ step, open, onToggle }: RowProps) {
  const Icon = MARKS[step.mark]
  const panel = useId()
  const io = step.io ?? { input: `${step.verb} ${step.target ?? ''}`.trim(), output: '' }
  return (
    <>
      <button type="button" className={s.row} data-step={step.id} data-status={step.status} aria-expanded={open} aria-controls={panel} onClick={() => onToggle(step.id)}>
        <span className={s.mark}><Icon size={16} aria-hidden="true" /></span>
        <span className={s.label}><Swap id={step.status}>{stepLabel(step)}</Swap>{step.progress && step.status === 'running' && <span className={s.count}>{step.progress.value} of {step.progress.total}</span>}</span>
        <span className={s.dur}>{step.durationMs !== undefined ? seconds(step.durationMs) : ''}</span>
        <span className={s.slot}>{step.status === 'done' && <Mark size="var(--icon-md)" />}</span>
        <span className={s.slot}><ChevronDown size={16} className={s.chev} aria-hidden="true" /></span>
      </button>
      <Collapse open={open} id={panel}>
        <div className={s.io}>
          <span>Input</span><pre>{io.input}</pre>
          <span>Output</span><pre>{step.status === 'running' ? 'Working…' : io.output || 'No output.'}</pre>
        </div>
      </Collapse>
    </>
  )
})

interface ChangeProps { change: ProposedChange; onApprove: () => void; onReject: (note: string) => void }
/** A compact unified diff with one tab per file and a decision. */
function ChangeCard({ change, onApprove, onReject }: ChangeProps) {
  const id = useId()
  const [file, setFile] = useState(0)
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const rejectBtn = useRef<HTMLButtonElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const tabs = useRef<Array<HTMLButtonElement | null>>([])
  useEffect(() => { if (rejecting) noteRef.current?.focus() }, [rejecting])
  const tabKey = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const n = change.files.length
    const next = e.key === 'ArrowRight' ? (at + 1) % n : e.key === 'ArrowLeft' ? (at + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setFile(next)
    tabs.current[next]?.focus()
  }
  const send = () => { onReject(note.trim() || 'No reason given'); setRejecting(false) }
  return (
    <div className={s.change}>
      <p className={s.changeHead}>{change.summary}</p>
      <div className={s.tabs} role="tablist" aria-label="Changed files">
        {change.files.map((f, i) => (
          <button key={f.path} ref={(el) => { tabs.current[i] = el }} type="button" role="tab" id={`${id}-t${i}`} aria-selected={file === i} aria-controls={`${id}-p${i}`} tabIndex={file === i ? 0 : -1} title={f.path} className={s.tab} onClick={() => setFile(i)} onKeyDown={(e) => tabKey(e, i)}>
            <span>{f.path}</span>
          </button>
        ))}
      </div>
      <div className={s.panels}>
        {change.files.map((f, i) => (
          <div key={f.path} id={`${id}-p${i}`} role="tabpanel" aria-label={f.path} aria-labelledby={`${id}-t${i}`} className={s.pane} data-hidden={file !== i} inert={file !== i ? true : undefined}>
            <div className={s.diff} tabIndex={0} role="region" aria-label={`Diff of ${f.path}`}>
              {f.lines.map((l, j) => (
                <div key={j} className={s.line} data-type={l.type}>
                  <span className={s.gut} aria-hidden="true">{l.old ?? ''}</span>
                  <span className={s.gut} aria-hidden="true">{l.new ?? ''}</span>
                  <span className={s.sign} aria-hidden="true">{l.type === 'add' ? '+' : l.type === 'del' ? '−' : ''}</span>
                  <code>{l.type === 'add' && <span className={s.sr}>Added </span>}{l.type === 'del' && <span className={s.sr}>Removed </span>}{l.text || ' '}</code>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className={s.foot}>
        <Step id={rejecting ? 'note' : 'decide'}>
          {rejecting ? (
            <>
              <label className={s.noteLabel} htmlFor={`${id}-note`}>What should change?</label>
              <textarea
                id={`${id}-note`}
                ref={noteRef}
                className={s.noteInput}
                value={note}
                placeholder="A short note for the agent"
                onChange={(e) => setNote(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
                  else if (e.key === 'Escape') { e.stopPropagation(); setRejecting(false); requestAnimationFrame(() => rejectBtn.current?.focus()) }
                }}
              />
              <div className={s.footRow}>
                <span className={s.grow}>Enter sends it back. Escape cancels.</span>
                <button type="button" className={s.btn} onClick={() => { setRejecting(false); requestAnimationFrame(() => rejectBtn.current?.focus()) }}>Cancel</button>
                <button type="button" className={s.btn} data-primary="true" onClick={send}>Send back</button>
              </div>
            </>
          ) : (
            <div className={s.footRow}>
              <span className={s.grow}>{change.outcome}</span>
              <button ref={rejectBtn} type="button" className={s.btn} onClick={() => setRejecting(true)}>Reject</button>
              <button type="button" className={s.btn} data-primary="true" onClick={onApprove}>Approve</button>
            </div>
          )}
        </Step>
      </div>
    </div>
  )
}

type PrState = 'idle' | 'opening' | 'opened' | 'error'
function ResultCard({ result, onOpen, reduced }: { result: RunResult; onOpen: () => Promise<PullRequest | void> | PullRequest | void; reduced: boolean }) {
  const [pr, setPr] = useState<PrState>('idle')
  const [number, setNumber] = useState<number | null>(null)
  const [simulated, setSimulated] = useState(false)
  const stream = useStream(result.summary, !reduced, 6, 34)
  const shown = reduced ? result.summary : stream.text
  const labels: Record<PrState, string> = { idle: 'Open pull request', opening: 'Opening', opened: `PR #${number ?? ''} opened`, error: 'Try again' }
  const open = async () => {
    setPr('opening')
    try {
      const made = await onOpen()
      setNumber(made?.number ?? 482)
      setSimulated(!made)
      setPr('opened')
    } catch {
      setPr('error')
    }
  }
  return (
    <motion.div className={s.result} {...(reduced ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: transitions.enter })}>
      <p className={s.said}><span className={s.ghost} aria-hidden="true">{result.summary}</span><span>{shown}</span></p>
      <ul className={s.files} aria-label="Files changed">
        {result.files.map((f) => {
          const total = f.additions + f.deletions
          const adds = total ? Math.round((f.additions / total) * 5) : 0
          return (
            <li key={f.path} className={s.file}>
              <FileCode size={16} aria-hidden="true" />
              <code title={f.path}>{f.path}</code>
              <span className={s.stat}><span className={s.plus}>+{f.additions}</span><span className={s.minus}>−{f.deletions}</span><span className={s.blocks} aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} data-k={i < adds ? 'add' : i < 5 && f.deletions ? 'del' : 'none'} />)}</span></span>
            </li>
          )
        })}
      </ul>
      <ul className={s.checks} aria-label="Checks">
        {[result.tests, ...result.checks].map((c) => <li key={c}><Check size={14} aria-hidden="true" />{c}</li>)}
      </ul>
      <div className={s.prRow}>
        <button type="button" className={s.btn} data-primary="true" aria-label={labels[pr]} disabled={pr === 'opening' || pr === 'opened'} onClick={open}>
          <span className={s.prBtn}>
            {(Object.keys(labels) as PrState[]).map((k) => (
              <motion.span key={k} aria-hidden="true" initial={false} animate={{ opacity: k === pr ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.enter}>{k === 'idle' && <GitPullRequest size={16} />}{labels[k]}</motion.span>
            ))}
          </span>
        </button>
        <span className={s.srOnly} role="status" aria-live="polite">{pr === 'opened' ? `Pull request ${number} opened${simulated ? '. This preview only simulates it.' : ''}` : pr === 'error' ? 'Could not open the pull request' : ''}</span>
      </div>
    </motion.div>
  )
}

/** One card following a coding agent: steps stream in, it stops on a diff for approval, then reports what changed. */
export function AgentSession({ task = 'Add rate limiting to the public API', model = { name: 'Claude Sonnet 5.5', mark: <Asterisk size={16} aria-hidden="true" /> }, script = SAMPLE_SCRIPT, run, autoPlay = true, startAtMs = 4300, onApprove, onReject, onOpenPullRequest, onRestart, className }: AgentSessionProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  const titleId = useId()
  const listId = useId()
  const [inView, setInView] = useState(true)
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const [earlier, setEarlier] = useState(false)
  const [folded, setFolded] = useState(false)
  const [focusId, setFocusId] = useState<string | null>(null)
  const [announce, setAnnounce] = useState('')
  const sim = useSimulatedRun(script, { running: !run && inView, autoPlay: autoPlay && !run, startAtMs })
  const state: AgentRunState = run ?? sim.state
  const started = run ? true : sim.started
  const steps = state.steps
  const finished = state.status === 'done'

  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const last = steps[steps.length - 1]
  useEffect(() => {
    if (!started || !last) return
    if (state.status === 'done') setAnnounce(`Run finished. ${state.result?.tests ?? ''}`)
    else if (state.status === 'stopped') setAnnounce('Run stopped')
    else if (last.status === 'waiting') setAnnounce(`Waiting for your approval of ${last.doneTarget ?? 'the change'}`)
    else if (last.status === 'running') setAnnounce(`${last.verb} ${last.target ?? ''}`.trim())
  }, [last?.id, last?.status, state.status]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focusId) return
    root.current?.querySelector<HTMLElement>(`[data-step="${focusId}"]`)?.focus()
    setFocusId(null)
  }, [focusId, steps.length])

  const toggle = (id: string) => setOpen((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const restart = () => { sim.restart(); onRestart?.(); setOpen(new Set()); setEarlier(false); setFolded(false) }
  const status = started ? state.status : 'idle'

  const shown = finished ? (folded ? steps : []) : earlier ? steps : steps.slice(Math.max(0, steps.length - VISIBLE))
  const hiddenCount = steps.length - shown.length
  const showFold = finished ? steps.length > 0 : steps.length > VISIBLE
  const foldOpen = finished ? folded : earlier
  const foldLabel = finished ? `${steps.length} steps · ${seconds(state.elapsedMs)}` : `${hiddenCount > 0 ? hiddenCount : steps.length - VISIBLE} earlier ${(hiddenCount > 0 ? hiddenCount : steps.length - VISIBLE) === 1 ? 'step' : 'steps'}`

  return (
    <section ref={root} className={`${s.card} ${className ?? ''}`} aria-labelledby={titleId}>
      <header className={s.head}>
        <h3 id={titleId} className={s.title}>{task}</h3>
        <button type="button" className={s.iconBtn} aria-label="Restart run" onClick={restart}><RotateCw size={16} aria-hidden="true" /></button>
        <div className={s.meta}>
          <span className={s.model}>{model.mark}<span>{model.name}</span></span>
          <span className={s.right}>
            <span className={s.badge} data-status={status}>
              {status === 'working' && <span className={s.ring} aria-hidden="true" />}
              {status === 'done' && <Check size={14} aria-hidden="true" />}
              {status === 'waiting' && <ClipboardCheck size={14} aria-hidden="true" />}
              <Swap id={status}>{status === 'working' ? <TextShimmer>Working</TextShimmer> : STATUS_LABEL[status]}</Swap>
            </span>
            <span className={s.timer}>{clock(state.elapsedMs)}</span>
          </span>
        </div>
      </header>

      {!started ? (
        <div className={s.start}><button type="button" className={s.btn} data-primary="true" onClick={sim.start}>Start run</button></div>
      ) : (
        <div className={s.body}>
          {showFold && (
            <button type="button" className={s.fold} aria-expanded={foldOpen} aria-controls={listId} onClick={() => (finished ? setFolded(!folded) : setEarlier(!earlier))}>
              <ListChecks size={16} aria-hidden="true" />
              <span>{foldLabel}</span>
              <ChevronDown size={16} className={s.chev} aria-hidden="true" />
            </button>
          )}
          <ol id={listId} className={s.steps} aria-label="Steps">
            <AnimatePresence initial={false}>
              {shown.map((step) => (
                <motion.li key={step.id} className={s.stepWrap} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
                  <StepRow step={step} open={open.has(step.id)} onToggle={toggle} />
                  {step.status === 'waiting' && step.change && (
                    <ChangeCard
                      change={step.change}
                      onApprove={() => { onApprove?.(step.change as ProposedChange); sim.approve(); setFocusId(step.id) }}
                      onReject={(note) => { onReject?.(step.change as ProposedChange, note); sim.reject(note); setFocusId(step.id) }}
                    />
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ol>
        </div>
      )}
      {finished && state.result && (
        <ResultCard result={state.result} reduced={reduced} onOpen={() => onOpenPullRequest?.() ?? new Promise<void>((resolve) => window.setTimeout(resolve, 900))} />
      )}
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
