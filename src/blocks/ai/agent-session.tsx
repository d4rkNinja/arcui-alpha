'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Brain, Check, ChevronDown, ClipboardCheck, FileCode, FileText, GitPullRequest, ListChecks, Package, Pencil, RotateCw, Search, Terminal, type LucideIcon } from 'lucide-react'
import { memo, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useStream } from '../../hooks/use-timers'
import { Collapse, Mark, Step, Swap } from '../../components/kit/kit'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { assistantMark } from './agent-session-art'
import { SAMPLE_SCRIPT, useSimulatedRun, type AgentRunState, type ProposedChange, type PullRequest, type RunResult, type RunScript, type RunStep, type StepMark } from './agent-session-script'
import { Button } from '../../components/actions/button/button'
import { Textarea } from '../../components/inputs/textarea/textarea'
import s from './agent-session.module.css'

export type { AgentRunState, ProposedChange, PullRequest, RunResult, RunScript, RunStep } from './agent-session-script'
export { useSimulatedRun } from './agent-session-script'

export interface AgentSessionProps {
  /** What the assistant was asked to do. It is the panel title. */
  task?: string
  /** The model doing the work. The mark is decorative; the name is read out. */
  model?: { name: string; mark?: ReactNode }
  /** The simulated run. Ignored when `run` is set. */
  script?: RunScript
  /** A live run from your own agent runtime. The panel shows exactly what you pass. Leave it out to play `script`. */
  run?: AgentRunState
  /** Start the simulation once the panel is on screen. When false a Start run button waits instead. */
  autoPlay?: boolean
  /** Skip the simulation ahead by this many milliseconds so the first view already shows a run underway. */
  startAtMs?: number
  /** Called when someone approves a change. */
  onApprove?: (change: ProposedChange) => void
  /** Called with the note when someone returns a change. */
  onReject?: (change: ProposedChange, reason: string) => void
  /** Hands the result over for review and returns its number and link. Throw to report a failure. */
  onOpenPullRequest?: () => Promise<PullRequest | void> | PullRequest | void
  /** Called by Run again. */
  onRestart?: () => void
  /** Class on the root section. */
  className?: string
}

const MARKS: Record<StepMark, LucideIcon> = { think: Brain, read: FileText, search: Search, edit: Pencil, terminal: Terminal, review: ClipboardCheck, npm: Package, typescript: FileCode, github: GitPullRequest }
const VISIBLE = 5
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`
const ordinal = (n: number) => String(n + 1).padStart(2, '0')
const STATUS_LABEL = { working: 'In progress', waiting: 'Needs your call', done: 'Finished', stopped: 'Stopped', idle: 'Not started' } as const

function stepLabel(step: RunStep): ReactNode {
  if (step.status === 'running') return <><TextShimmer>{step.verb}</TextShimmer>{step.target && <> <span className={s.target}>{step.target}</span></>}</>
  if (step.status === 'waiting') return <>Decide on {step.doneTarget}</>
  if (step.status === 'rejected') return <>Returned with a note{step.note ? <span className={s.note}>: {step.note}</span> : null}</>
  return <>{step.doneVerb}{step.doneTarget ? ` ${step.doneTarget}` : ''}</>
}

interface RowProps { step: RunStep; index: number; open: boolean; onToggle: (id: string) => void }
const StepRow = memo(function StepRow({ step, index, open, onToggle }: RowProps) {
  const Icon = MARKS[step.mark]
  const panel = useId()
  const io = step.io ?? { input: `${step.verb} ${step.target ?? ''}`.trim(), output: '' }
  return (
    <>
      {/* reuse-ok: the whole step row is one disclosure hit area laid out as a ledger grid */}
      <button type="button" className={s.row} data-step={step.id} data-status={step.status} aria-expanded={open} aria-controls={panel} onClick={() => onToggle(step.id)}>
        <span className={s.index} aria-hidden="true">{ordinal(index)}</span>
        <span className={s.mark}><Icon size={iconSize.md} aria-hidden="true" /></span>
        <span className={s.label}><Swap id={step.status}>{stepLabel(step)}</Swap>{step.progress && step.status === 'running' && <span className={s.count}>{step.progress.value} of {step.progress.total}</span>}</span>
        <span className={s.dur}>{step.durationMs !== undefined ? seconds(step.durationMs) : ''}</span>
        <span className={s.slot}>{step.status === 'done' && <Mark size="var(--icon-md)" />}</span>
        <span className={s.slot}><ChevronDown size={iconSize.md} className={s.chev} aria-hidden="true" /></span>
      </button>
      <Collapse open={open} id={panel}>
        <dl className={s.io}>
          <dt>Request</dt><dd><pre>{io.input}</pre></dd>
          <dt>Reply</dt><dd><pre>{step.status === 'running' ? 'Still running' : io.output || 'Nothing came back.'}</pre></dd>
        </dl>
      </Collapse>
    </>
  )
})

interface ChangeProps { change: ProposedChange; onApprove: () => void; onReject: (note: string) => void }
/** A proposed change: a side index of files, the lines changed in the chosen file, and the decision in the header. */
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
    const forward = e.key === 'ArrowDown' || e.key === 'ArrowRight'
    const back = e.key === 'ArrowUp' || e.key === 'ArrowLeft'
    const next = forward ? (at + 1) % n : back ? (at + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setFile(next)
    tabs.current[next]?.focus()
  }
  const closeNote = () => { setRejecting(false); requestAnimationFrame(() => rejectBtn.current?.focus()) }
  const send = () => { onReject(note.trim() || 'No reason given'); setRejecting(false) }
  return (
    <div className={s.change}>
      <div className={s.changeHead}>
        <p className={s.changeSummary}>{change.summary}</p>
        <div className={s.decide}>
          <Step id={rejecting ? 'note' : 'decide'}>
            {rejecting ? (
              <div className={s.btnRow}>
                <Button type="button" variant="ghost" size="sm" onClick={closeNote}>Cancel</Button>
                <Button type="button" variant="primary" size="sm" onClick={send}>Return with note</Button>
              </div>
            ) : (
              <div className={s.btnRow}>
                <Button variant="danger" size="sm" ref={rejectBtn} type="button" onClick={() => setRejecting(true)}>Send back</Button>
                <Button type="button" variant="primary" size="sm" onClick={onApprove}>Approve</Button>
              </div>
            )}
          </Step>
        </div>
      </div>
      <Collapse open={rejecting}>
        <div className={s.noteRow}>
          <Textarea
            ref={noteRef}
            label="What should change?"
            description="Enter returns the change. Escape cancels."
            value={note}
            placeholder="Tell the assistant what to fix"
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
              else if (e.key === 'Escape') { e.stopPropagation(); closeNote() }
            }}
          />
        </div>
      </Collapse>
      <div className={s.changeBody}>
        {/* reuse-ok: vertical file index with two line entries; Tabs and SegmentedControl only lay out a horizontal row */}
        <div className={s.fileIndex} role="tablist" aria-label="Files in this change" aria-orientation="vertical">
          {change.files.map((f, i) => (
            // reuse-ok: a whole two line file row is one tab
            <button key={f.path} ref={(el) => { tabs.current[i] = el }} type="button" role="tab" id={`${id}-t${i}`} aria-selected={file === i} aria-controls={`${id}-p${i}`} tabIndex={file === i ? 0 : -1} title={f.path} className={s.tab} onClick={() => setFile(i)} onKeyDown={(e) => tabKey(e, i)}>
              <span>{f.path}</span>
              <small>{f.status === 'added' ? 'New file' : 'Edited'}</small>
            </button>
          ))}
          <p className={s.outcome}>{change.outcome}</p>
        </div>
        <div className={s.panels}>
          {change.files.map((f, i) => (
            <div key={f.path} id={`${id}-p${i}`} role="tabpanel" aria-label={f.path} aria-labelledby={`${id}-t${i}`} className={s.pane} data-hidden={file !== i} inert={file !== i ? true : undefined}>
              <div className={s.diff} tabIndex={0} role="region" aria-label={`Lines changed in ${f.path}`}>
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
  const labels: Record<PrState, string> = { idle: 'Request review', opening: 'Requesting', opened: `Review #${number ?? ''} requested`, error: 'Try again' }
  const open = async () => {
    setPr('opening')
    try {
      const made = await onOpen()
      setNumber(made?.number ?? 31)
      setSimulated(!made)
      setPr('opened')
    } catch {
      setPr('error')
    }
  }
  return (
    <motion.div className={s.result} {...(reduced ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: transitions.enter })}>
      <div className={s.resultMain}>
        <h4 className={s.resultTitle}>What changed</h4>
        <p className={s.said}><span className={s.ghost} aria-hidden="true">{result.summary}</span><span>{shown}</span></p>
        <ul className={s.files} aria-label="Files touched">
          {result.files.map((f) => {
            const total = f.additions + f.deletions
            const adds = total ? Math.round((f.additions / total) * 5) : 0
            return (
              <li key={f.path} className={s.file}>
                <FileCode size={iconSize.md} aria-hidden="true" />
                <code title={f.path}>{f.path}</code>
                <span className={s.stat}><span className={s.plus}>+{f.additions}</span><span className={s.minus}>−{f.deletions}</span><span className={s.blocks} aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <i key={i} data-k={i < adds ? 'add' : f.deletions ? 'del' : 'none'} />)}</span></span>
              </li>
            )
          })}
        </ul>
      </div>
      <div className={s.resultSide}>
        <ul className={s.checks} aria-label="Checks">
          {[result.tests, ...result.checks].map((c) => <li key={c}><Check size={iconSize.sm} aria-hidden="true" />{c}</li>)}
        </ul>
        <Button type="button" variant="primary" size="sm" className={s.btn} aria-label={labels[pr]} disabled={pr === 'opening' || pr === 'opened'} onClick={open}>
          <span className={s.prBtn}>
            {(Object.keys(labels) as PrState[]).map((k) => (
              <motion.span key={k} aria-hidden="true" initial={false} animate={{ opacity: k === pr ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.enter}>{k === 'idle' && <GitPullRequest size={iconSize.md} />}{labels[k]}</motion.span>
            ))}
          </span>
        </Button>
        <span className={s.srOnly} role="status" aria-live="polite">{pr === 'opened' ? `Review request ${number} sent${simulated ? '. This preview only simulates it.' : ''}` : pr === 'error' ? 'Could not request the review' : ''}</span>
      </div>
    </motion.div>
  )
}

/** One panel following a workshop assistant: steps stream into a numbered ledger, it stops on a change for your decision, then reports what changed. */
export function AgentSession({ task = 'Cap how many puppets one member can borrow', model = { name: 'Tassel 3 Large', mark: <img src={assistantMark} alt="" width={16} height={16} /> }, script = SAMPLE_SCRIPT, run, autoPlay = true, startAtMs = 4300, onApprove, onReject, onOpenPullRequest, onRestart, className }: AgentSessionProps) {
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
    else if (last.status === 'waiting') setAnnounce(`Your decision is needed on ${last.doneTarget ?? 'the change'}`)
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
  const olderCount = hiddenCount > 0 ? hiddenCount : steps.length - VISIBLE
  const foldLabel = finished ? `All ${steps.length} steps, ${seconds(state.elapsedMs)} in total` : `Show ${olderCount} older ${olderCount === 1 ? 'step' : 'steps'}`

  return (
    <section ref={root} className={`${s.card} ${className ?? ''}`} data-house="" aria-labelledby={titleId}>
      <header className={s.head}>
        <h3 id={titleId} className={s.title}>{task}</h3>
        <Button type="button" variant="ghost" size="sm" className={s.restart} aria-label="Run again" onClick={restart}><RotateCw size={iconSize.sm} aria-hidden="true" />Run again</Button>
      </header>

      <div className={s.layout}>
        <dl className={s.margin}>
          <div className={s.fact}>
            <dt>Model</dt>
            <dd className={s.model}>{model.mark}<span>{model.name}</span></dd>
          </div>
          <div className={s.fact}>
            <dt>Status</dt>
            <dd>
              <span className={s.badge} data-status={status}>
                {status === 'working' && <span className={s.track} aria-hidden="true"><i /></span>}
                {status === 'done' && <Check size={iconSize.sm} aria-hidden="true" />}
                {status === 'waiting' && <ClipboardCheck size={iconSize.sm} aria-hidden="true" />}
                <Swap id={status}>{status === 'working' ? <TextShimmer>In progress</TextShimmer> : STATUS_LABEL[status]}</Swap>
              </span>
            </dd>
          </div>
          <div className={s.fact}>
            <dt>Time on the clock</dt>
            <dd className={s.timer}>{clock(state.elapsedMs)}</dd>
          </div>
          <div className={s.fact}>
            <dt>Steps so far</dt>
            <dd className={s.timer}>{steps.length}</dd>
          </div>
        </dl>

        <div className={s.main}>
          {!started ? (
            <div className={s.start}>
              <p className={s.startText}>The assistant has not begun. Its steps will list here.</p>
              <Button type="button" variant="primary" size="sm" onClick={sim.start}>Start run</Button>
            </div>
          ) : (
            <div className={s.body}>
              {showFold && (
                // reuse-ok: a full width, left aligned ledger row that folds the older steps
                <button type="button" className={s.fold} aria-expanded={foldOpen} aria-controls={listId} onClick={() => (finished ? setFolded(!folded) : setEarlier(!earlier))}>
                  <ListChecks size={iconSize.md} aria-hidden="true" />
                  <span>{foldLabel}</span>
                  <ChevronDown size={iconSize.md} className={s.chev} aria-hidden="true" />
                </button>
              )}
              <ol id={listId} className={s.steps} aria-label="Run steps">
                <AnimatePresence initial={false}>
                  {shown.map((step) => (
                    <motion.li key={step.id} className={s.stepWrap} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
                      <StepRow step={step} index={steps.indexOf(step)} open={open.has(step.id)} onToggle={toggle} />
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
        </div>
      </div>
      {finished && state.result && (
        <ResultCard result={state.result} reduced={reduced} onOpen={() => onOpenPullRequest?.() ?? new Promise<void>((resolve) => window.setTimeout(resolve, 900))} />
      )}
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
