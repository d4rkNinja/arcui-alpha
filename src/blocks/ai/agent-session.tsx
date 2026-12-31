'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Brain, Check, ChevronDown, ClipboardCheck, FileCode, FileText, GitPullRequest, ListChecks, Package, Pencil, Play, RotateCw, Search, Square, Terminal, type LucideIcon } from 'lucide-react'
import { memo, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useKeepFocus } from '../../components/ai/sim/sim'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useStream } from '../../hooks/use-timers'
import { Collapse, Mark } from '../../components/kit/kit'
import { Badge } from '../../components/data-display/badge/badge'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { Button } from '../../components/actions/button/button'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/disclosure/tabs/tabs'
import { ProviderMark } from './agent-approvals-marks'
import { SAMPLE_SCRIPT, useSimulatedRun, type AgentRunState, type ProposedChange, type PullRequest, type RunResult, type RunScript, type RunStep, type StepMark } from './agent-session-script'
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
const STATUS = {
  working: { label: 'Working', tone: 'info' },
  paused: { label: 'Paused', tone: 'neutral' },
  waiting: { label: 'Needs review', tone: 'warning' },
  done: { label: 'Finished', tone: 'success' },
  stopped: { label: 'Stopped', tone: 'danger' },
  idle: { label: 'Not started', tone: 'neutral' },
} as const

function stepLabel(step: RunStep, paused: boolean): ReactNode {
  if (step.status === 'running' && paused) return <>Paused while {step.verb.toLowerCase()}{step.target && <> <span className={s.target}>{step.target}</span></>}</>
  if (step.status === 'running') return <><TextShimmer>{step.verb}</TextShimmer>{step.target && <> <span className={s.target}>{step.target}</span></>}</>
  if (step.status === 'waiting') return <>Review {step.doneTarget}</>
  if (step.status === 'rejected') return <>Sent back{step.note ? <span className={s.note}>: {step.note}</span> : null}</>
  return <>{step.doneVerb}{step.doneTarget ? ` ${step.doneTarget}` : ''}</>
}

interface RowProps { step: RunStep; open: boolean; paused: boolean; onToggle: (id: string) => void }
const StepRow = memo(function StepRow({ step, open, paused, onToggle }: RowProps) {
  const Icon = MARKS[step.mark]
  const panel = useId()
  const io = step.io ?? { input: `${step.verb} ${step.target ?? ''}`.trim(), output: '' }
  return (
    <>
      {/* reuse-ok: the whole step row is one disclosure hit area */}
      <button type="button" className={s.row} data-glide-row="" data-step={step.id} data-status={step.status} aria-expanded={open} aria-controls={panel} onClick={() => onToggle(step.id)}>
        <span className={s.mark}><Icon size={iconSize.md} aria-hidden="true" /></span>
        <span className={s.label}>
          <span key={`-${paused}`} className={s.swap}>{stepLabel(step, paused)}</span>
          {step.progress && step.status === 'running' && <span className={s.count}>{step.progress.value} of {step.progress.total}</span>}
        </span>
        {step.durationMs !== undefined && <span className={s.dur}>{seconds(step.durationMs)}</span>}
        <span className={s.slot}>{step.status === 'done' && <Mark size="var(--icon-md)" />}</span>
        <ChevronDown size={iconSize.md} className={s.chev} aria-hidden="true" />
      </button>
      <Collapse open={open} id={panel}>
        <div className={s.io}>
          <pre aria-label="Request">{io.input}</pre>
          <pre aria-label="Reply">{step.status === 'running' ? 'Still running' : io.output || 'Nothing came back.'}</pre>
        </div>
      </Collapse>
    </>
  )
})

interface ChangeProps { change: ProposedChange; onApprove: () => void; onReject: (note: string) => void }
/** A proposed change: one tab per file, the changed lines, then the decision. */
function ChangeCard({ change, onApprove, onReject }: ChangeProps) {
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const rejectBtn = useRef<HTMLButtonElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (rejecting) noteRef.current?.focus() }, [rejecting])
  const closeNote = () => { setRejecting(false); requestAnimationFrame(() => rejectBtn.current?.focus()) }
  const send = () => { onReject(note.trim() || 'No reason given'); setRejecting(false) }
  return (
    <div className={s.change}>
      <p className={s.changeSummary}>{change.summary}</p>
      <Tabs defaultValue={change.files[0]?.path}>
        <TabsList variant="line" aria-label="Files in this change">
          {change.files.map((f) => <TabsTrigger key={f.path} value={f.path}>{f.path.split('/').pop()}</TabsTrigger>)}
        </TabsList>
        {change.files.map((f) => (
          <TabsContent key={f.path} value={f.path}>
            <div className={s.diff} tabIndex={0} role="region" aria-label={`Lines changed in ${f.path}`}>
              {f.lines.map((l, j) => (
                <div key={j} className={s.line} data-type={l.type}>
                  <span className={s.gut} aria-hidden="true">{l.new ?? l.old}</span>
                  <span className={s.sign} aria-hidden="true">{l.type === 'add' ? '+' : l.type === 'del' ? '-' : ''}</span>
                  <code>{l.type === 'add' && <span className={s.srOnly}>Added </span>}{l.type === 'del' && <span className={s.srOnly}>Removed </span>}{l.text || ' '}</code>
                </div>
              ))}
            </div>
          </TabsContent>
        ))}
      </Tabs>
      <Collapse open={rejecting}>
        <div className={s.noteRow}>
          <Textarea
            ref={noteRef}
            label="What should change?"
            description="Enter sends it back. Escape cancels."
            value={note}
            placeholder="Tell the agent what to fix"
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
              else if (e.key === 'Escape') { e.stopPropagation(); closeNote() }
            }}
          />
        </div>
      </Collapse>
      <div className={s.decide}>
        {rejecting ? (
          <>
            <Button type="button" variant="ghost" onClick={closeNote}>Cancel</Button>
            <Button type="button" variant="primary" onClick={send}>Return with note</Button>
          </>
        ) : (
          <>
            <Button type="button" variant="ghost" ref={rejectBtn} onClick={() => setRejecting(true)}>Send back</Button>
            <Button type="button" variant="primary" onClick={onApprove}>Approve</Button>
          </>
        )}
      </div>
    </div>
  )
}

type PrState = 'idle' | 'loading' | 'success' | 'error'
function ResultCard({ result, onOpen, reduced, simulated }: { result: RunResult; onOpen: () => Promise<PullRequest | void> | PullRequest | void; reduced: boolean; simulated: boolean }) {
  const [pr, setPr] = useState<PrState>('idle')
  const [number, setNumber] = useState<number | null>(null)
  const stream = useStream(result.summary, !reduced, 6, 34)
  const shown = reduced ? result.summary : stream.text
  const open = async () => {
    if (pr === 'success') return
    setPr('loading')
    try {
      const made = await onOpen()
      setNumber(made?.number ?? 128)
      setPr('success')
    } catch {
      setPr('error')
    }
  }
  return (
    <motion.div className={s.result} {...(reduced ? {} : { initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, transition: transitions.enter })}>
      <h4 className={s.resultTitle}>What changed</h4>
      <p className={s.said}><span className={s.ghost} aria-hidden="true">{result.summary}</span><span>{shown}</span></p>
      <ul className={s.files} aria-label="Files touched">
        {result.files.map((f) => (
          <li key={f.path} className={s.file}>
            <FileCode size={iconSize.md} aria-hidden="true" />
            <code title={f.path}>{f.path}</code>
            <span className={s.plus}>+{f.additions}</span>
            <span className={s.minus}>-{f.deletions}</span>
          </li>
        ))}
      </ul>
      <ul className={s.checks} aria-label="Checks">
        {[result.tests, ...result.checks].map((c) => <li key={c}><Check size={iconSize.sm} aria-hidden="true" />{c}</li>)}
      </ul>
      <div className={s.resultFoot}>
        {simulated && <span className={s.sample}>Sample run. No pull request is sent.</span>}
        <Button type="button" variant="primary" className={s.pr} status={pr} successLabel={`Review #${number ?? ''} requested`} errorLabel="Try again" onClick={() => void open()}>
          <GitPullRequest size={iconSize.md} aria-hidden="true" />Request review
        </Button>
      </div>
    </motion.div>
  )
}

/** One card following a coding agent: steps stream in, it stops on a change for your decision, then reports what changed. */
export function AgentSession({ task = 'Add rate limiting to the public API', model = { name: 'Atlas Large', mark: <ProviderMark provider="anthropic" size="sm" /> }, script = SAMPLE_SCRIPT, run, autoPlay = true, startAtMs = 4300, onApprove, onReject, onOpenPullRequest, onRestart, className }: AgentSessionProps) {
  const reduced = useReducedMotion()
  const root = useRef<HTMLElement>(null)
  // Approve and Return with note leave once used, so keyboard focus moves to the run controls instead of the page.
  const hold = useKeepFocus<HTMLElement>()
  const setRoot = useCallback((el: HTMLElement | null) => {
    root.current = el
    hold(el)
  }, [hold])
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
    else if (state.status === 'paused') setAnnounce('Run paused. Resume carries on from this step.')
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
  const status = STATUS[started ? state.status : 'idle']
  const live = !run && started
  const paused = state.status === 'paused'
  // The script knows how long it is; a live run does not, so it shows no bar.
  const complete = steps.filter((x) => x.status === 'done').length
  const share = finished ? 1 : Math.min(1, complete / script.steps.length)

  const shown = finished ? (folded ? steps : []) : earlier ? steps : steps.slice(Math.max(0, steps.length - VISIBLE))
  const showFold = finished ? steps.length > 0 : steps.length > VISIBLE
  const foldOpen = finished ? folded : earlier
  const olderCount = steps.length - VISIBLE
  const foldLabel = finished ? `All ${steps.length} steps in ${seconds(state.elapsedMs)}` : `${olderCount} earlier ${olderCount === 1 ? 'step' : 'steps'}`

  return (
    <section ref={setRoot} className={`${s.card} ${className ?? ''}`} data-house="" aria-labelledby={titleId}>
      <header className={s.head}>
        <h3 id={titleId} className={s.title}>{task}</h3>
        <span className={s.control}>
          {paused && <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Run again" onClick={restart}><RotateCw size={iconSize.md} aria-hidden="true" /></Button>}
          {live && (state.status === 'working' || paused) ? (
            <Button type="button" variant={paused ? 'primary' : 'secondary'} size="sm" onClick={paused ? sim.resume : sim.pause}>
              {paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" />}
              {paused ? 'Resume' : 'Stop'}
            </Button>
          ) : (
            <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Run again" onClick={restart}><RotateCw size={iconSize.md} aria-hidden="true" /></Button>
          )}
        </span>
        <div className={s.meta}>
          <span className={s.model}>{model.mark}<span>{model.name}</span></span>
          <Badge tone={status.tone} dot pulse={started && state.status === 'working'}>{status.label}</Badge>
          <span className={s.timer} aria-label="Elapsed time">{clock(state.elapsedMs)}</span>
        </div>
        {live && (
          // reuse-ok: a bare run bar under the header; Progress draws a label and value this header already shows
          <span className={s.progress} role="progressbar" aria-label="Run progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} data-status={state.status}>
            <i style={{ transform: `scaleX(${share})` }} />
          </span>
        )}
      </header>

      {!started ? (
        <div className={s.start}>
          <p className={s.startText}>The agent has not started. Its steps will appear here.</p>
          <Button type="button" variant="primary" onClick={sim.start}>Start run</Button>
        </div>
      ) : (
        <div className={s.body}>
          <GlideHighlight hover="[data-glide-row]" className={s.glide} />
          {showFold && (
            // reuse-ok: a full width, left aligned row that folds the older steps
            <button type="button" className={s.fold} data-glide-row="" aria-expanded={foldOpen} aria-controls={listId} onClick={() => (finished ? setFolded(!folded) : setEarlier(!earlier))}>
              <ListChecks size={iconSize.md} aria-hidden="true" />
              <span>{foldLabel}</span>
              <ChevronDown size={iconSize.md} className={s.chev} aria-hidden="true" />
            </button>
          )}
          <ol id={listId} className={s.steps} aria-label="Run steps">
            <AnimatePresence initial={false}>
              {shown.map((step) => (
                <motion.li key={step.id} style={{ overflow: 'hidden' }} {...(reduced ? fade : collapse)}>
                  <StepRow step={step} open={open.has(step.id)} paused={paused && step.status === 'running'} onToggle={toggle} />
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
        <ResultCard result={state.result} reduced={reduced} simulated={!onOpenPullRequest} onOpen={() => onOpenPullRequest?.() ?? new Promise<void>((resolve) => window.setTimeout(resolve, 900))} />
      )}
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
