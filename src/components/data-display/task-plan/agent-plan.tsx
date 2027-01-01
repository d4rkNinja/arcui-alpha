'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react'
import { CircleCheck, ClipboardCheck, FileText, Gauge, GripVertical, Pause, Pencil, Phone, Play, Plus, Search, Send, Sparkles, SquareTerminal, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { morphFade } from '../../../design-system/motion/motion-tokens'
import { collapse, draw, fade, transitions } from '../../../design-system/motion/presets'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { InlineCounter } from '../../kit/kit'
import styles from './agent-plan.module.css'

export type AgentPlanState = 'pending' | 'active' | 'done' | 'failed' | 'skipped'
export type AgentPlanStatus = 'draft' | 'running' | 'paused' | 'done'

export interface AgentPlanStep {
  id: string
  title: string
  state?: AgentPlanState
  /** Short activity lines. The first word (Read, Checked, Wrote, Looked, Ran, Called, Sent, Measured) picks the icon. */
  substeps?: string[]
  /** A short label such as "Added by the assistant". */
  note?: string
  /** Why a failed step failed. */
  error?: string
  /** Seconds a finished step took. */
  duration?: number
}

export interface AgentPlanAction {
  type: 'retry' | 'skip'
  step: AgentPlanStep
}

export const sampleSteps: AgentPlanStep[] = [
  { id: 'read', title: 'Read the current invoice code' },
  { id: 'events', title: 'Add a usage events table' },
  { id: 'meter', title: 'Meter API calls per workspace' },
  { id: 'lines', title: 'Calculate invoice lines from usage' },
  { id: 'backfill', title: 'Backfill last month in staging' },
  { id: 'notify', title: 'Draft the email to workspace admins' },
]

const simSubsteps: Record<string, string[]> = {
  read: ['Read billing/invoice.ts', 'Found 3 places that set a price'],
  events: ['Wrote the migration', 'Checked it against staging'],
  meter: ['Read middleware/auth.ts', 'Wrote the usage recorder'],
  lines: ['Wrote billing/usage-lines.ts', 'Checked the rounding rules'],
  backfill: ['Called the staging job', 'Measured 41,208 events'],
  notify: ['Read the earlier announcements', 'Wrote a draft for review'],
}
const simDuration: Record<string, number> = { read: 14, events: 48, meter: 36, lines: 52, backfill: 94, notify: 24 }
const simFailure: Record<string, string> = { backfill: '3 workspaces have no usage events' }
const suggestions = ['Show current usage on the billing page', 'Alert admins at 80 percent of the limit', 'Write down how to roll this back']
const inserted: AgentPlanStep = { id: 'dedupe', title: 'Ignore events that arrive twice', note: 'Added by the assistant', state: 'pending' }
const stateWord: Record<AgentPlanState, string> = { pending: 'Waiting', active: 'In progress', done: 'Done', failed: 'Failed', skipped: 'Skipped' }
const defaultSummary = 'Usage billing works in staging and last month’s totals match the old invoices.'
const fmt = (seconds: number) => {
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  return m ? `${m}m ${s}s` : `${s}s`
}
const stateOf = (s: AgentPlanStep): AgentPlanState => s.state ?? 'pending'
const finished = (s: AgentPlanStep) => stateOf(s) === 'done' || stateOf(s) === 'skipped'

function ActivityIcon({ line }: { line: string }) {
  const verb = line.split(' ')[0]
  const props = { size: iconSize.xs, 'aria-hidden': true } as const
  if (verb === 'Read') return <FileText {...props} />
  if (verb === 'Checked') return <ClipboardCheck {...props} />
  if (verb === 'Wrote') return <Pencil {...props} />
  if (verb === 'Looked' || verb === 'Found') return <Search {...props} />
  if (verb === 'Ran') return <SquareTerminal {...props} />
  if (verb === 'Called') return <Phone {...props} />
  if (verb === 'Sent') return <Send {...props} />
  if (verb === 'Measured') return <Gauge {...props} />
  return <span className={styles.dot} aria-hidden="true" />
}

function Marker({ state, paused, reduced, number }: { state: AgentPlanState; paused: boolean; reduced: boolean; number: number }) {
  return (
    <span className={styles.badge} data-state={state} aria-hidden="true">
      {state === 'done' && (
        <svg width="10" height="10" viewBox="0 0 10 10">
          <motion.path d="M2 5.2 4.2 7.4 8 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...(reduced ? {} : draw)} />
        </svg>
      )}
      {state === 'failed' && <svg width="10" height="10" viewBox="0 0 10 10"><path d="M5 2v3.4M5 7.6v.1" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>}
      {state === 'active' && <span className={styles.arc} data-paused={paused || undefined} />}
      {(state === 'pending' || state === 'active' || state === 'skipped') && number}
    </span>
  )
}
interface RowProps {
  step: AgentPlanStep
  index: number
  total: number
  mode: 'draft' | 'run'
  paused: boolean
  reduced: boolean
  hintId: string
  shown?: string
  streaming: boolean
  onRename: (id: string, title: string) => void
  onMove: (id: string, delta: number, focus: 'title' | 'grip') => void
  onRemove: (id: string) => void
  onDragEnd: () => void
  onAction?: (a: AgentPlanAction) => void
}

function Row({ step, index, total, mode, paused, reduced, hintId, shown, streaming, onRename, onMove, onRemove, onDragEnd, onAction }: RowProps) {
  const controls = useDragControls()
  const [buffer, setBuffer] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const start = useRef('')
  const state = stateOf(step)
  const draft = mode === 'draft'
  const value = shown ?? buffer ?? step.title

  const cancelled = useRef(false)
  const commit = () => {
    const skip = cancelled.current
    cancelled.current = false
    if (!skip && buffer !== null && buffer.trim() !== step.title) onRename(step.id, buffer.trim())
    setBuffer(null)
  }
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      commit()
      onMove(step.id, e.key === 'ArrowUp' ? -1 : 1, 'title')
    } else if (e.key === 'Enter') {
      e.preventDefault()
      commit()
    } else if (e.key === 'Escape') {
      cancelled.current = true
      e.currentTarget.blur()
    } else if (e.key === 'Backspace' && value === '') {
      e.preventDefault()
      onRemove(step.id)
    }
  }
  const gripKeys = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      onMove(step.id, e.key === 'ArrowUp' ? -1 : 1, 'grip')
    }
  }
  const label = step.title || 'new step'
  return (
    <Reorder.Item
      as="li"
      value={step.id}
      className={cx(styles.row, step.note && styles.wash)}
      data-step={step.id}
      data-state={state}
      data-dragging={dragging || undefined}
      dragListener={false}
      dragControls={controls}
      drag={draft ? 'y' : false}
      onDragStart={() => setDragging(true)}
      onDragEnd={() => { setDragging(false); onDragEnd() }}
      initial={reduced ? false : { opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
      transition={transitions.collapse}
    >
      <div className={styles.line}>
        <span className={styles.lead}>
          {draft ? (
            <button type="button" className={styles.grip} data-focus="grip" aria-label={`Move ${label}, step ${index + 1} of ${total}`} onPointerDown={(e) => controls.start(e)} onKeyDown={gripKeys}>
              <span className={styles.badge} data-state="pending" aria-hidden="true">{index + 1}</span>
              <GripVertical className={styles.gripIcon} size={iconSize.md} aria-hidden="true" />
            </button>
          ) : <Marker state={state} paused={paused} reduced={reduced} number={index + 1} />}
        </span>
        {draft ? (
          // The hidden copy behind the textarea sizes the cell, so long steps wrap instead of being cut off.
          <span className={styles.grow} data-value={value || 'What should happen here'}>
            <textarea
              rows={1}
              className={styles.field}
              data-focus="title"
              aria-label={`Step ${index + 1}`}
              aria-describedby={hintId}
              placeholder="What should happen here"
              value={value}
              readOnly={streaming}
              maxLength={120}
              onFocus={() => { start.current = step.title; setBuffer(step.title) }}
              onChange={(e) => setBuffer(e.target.value.replace(/\n/g, ' '))}
              onBlur={commit}
              onKeyDown={keys}
            />
          </span>
        ) : (
          <span className={styles.title}>
            <span className={styles.srOnly}>{stateWord[state]}: </span>
            {step.title}
          </span>
        )}
        <span className={styles.trail}>
          {draft ? (
            <button type="button" className={styles.remove} aria-label={`Remove ${label}`} onClick={() => onRemove(step.id)}>
              <X size={iconSize.sm} aria-hidden="true" />
            </button>
          ) : state === 'skipped' ? <span className={styles.time}>Skipped</span>
            : step.duration !== undefined && state === 'done' && <motion.span className={styles.time} {...(reduced ? {} : fade)}>{fmt(step.duration)}</motion.span>}
        </span>
      </div>
      {!draft && (
        <div className={styles.details}>
          <AnimatePresence initial={false}>
            {(state === 'done' || state === 'skipped' ? [] : step.substeps ?? []).map((line) => (
              <motion.div key={line} className={styles.activity} {...(reduced ? {} : collapse)}>
                <ActivityIcon line={line} />
                <span>{line}</span>
              </motion.div>
            ))}
          </AnimatePresence>
          {step.note && (
            <div className={styles.note}>
              <Sparkles size={iconSize.xs} aria-hidden="true" />
              <span>{step.note}</span>
            </div>
          )}
          <AnimatePresence initial={false}>
            {state === 'failed' && (
              <motion.div className={styles.clip} {...(reduced ? {} : collapse)}>
                <div className={styles.failure} role="group" aria-label={`${step.title} failed`}>
                  <span className={styles.errorText}>Failed{step.error ? `: ${step.error}` : ''}</span>
                  <span className={styles.actions}>
                    <Button size="sm" variant="secondary" onClick={() => onAction?.({ type: 'retry', step })}>Try again</Button>
                    <Button size="sm" variant="ghost" onClick={() => onAction?.({ type: 'skip', step })}>Skip</Button>
                  </span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}    </Reorder.Item>
  )
}

export interface AgentPlanProps {
  /** The plan. A new array replaces the plan on screen. */
  steps?: AgentPlanStep[]
  /** Pass it to drive the plan from your agent. Leave it out to run the built-in simulation. */
  status?: AgentPlanStatus
  /** What the plan is for. */
  goal?: string
  /** The assistant that wrote the plan. */
  model?: { name: string; mark?: ReactNode }
  /** One line shown after the total time when the plan finishes. */
  summary?: string
  /** Called by Start the work with the final steps. */
  onApprove?: (steps: AgentPlanStep[]) => void
  /** Called after each draft edit. */
  onChange?: (steps: AgentPlanStep[]) => void
  /** Called when a failed step is tried again or skipped. */
  onStepAction?: (action: AgentPlanAction) => void
  /** Called by Suggest a step. */
  onKeepPlanning?: () => void
  /** Called by Pause (true) and Resume (false). */
  onPauseChange?: (paused: boolean) => void
  /** Class on the root element. */
  className?: string
}

/** The plan an assistant writes before it acts: edit, reorder or add steps while it is a draft, start the work, then follow it as a live checklist where a failed step asks for a decision. Simulated when no status is passed. */
export function AgentPlan({
  steps = sampleSteps,
  status,
  goal = 'Move billing to usage based pricing',
  model = { name: 'Assistant' },
  summary,
  onApprove,
  onChange,
  onStepAction,
  onKeepPlanning,
  onPauseChange,
  className,
}: AgentPlanProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const hintId = `${uid}-hint`
  const root = useRef<HTMLElement>(null)
  const counter = useRef(0)
  const nextSuggestion = useRef(0)
  const insertedOnce = useRef(false)
  const failed = useRef(new Set<string>())
  const pendingFocus = useRef<{ id: string; kind: 'title' | 'grip' | 'pause' } | null>(null)
  const controlled = status !== undefined

  const [list, setList] = useState<AgentPlanStep[]>(steps)
  const [seen, setSeen] = useState(steps)
  if (seen !== steps) {
    setSeen(steps)
    setList(steps)
  }
  const [own, setOwn] = useState<AgentPlanStatus>('draft')
  const current: AgentPlanStatus = status ?? own
  const [announce, setAnnounce] = useState('')
  const [stream, setStream] = useState<{ id: string; full: string[]; n: number } | null>(null)

  const draft = current === 'draft'
  const paused = current === 'paused'
  const total = list.length
  const done = list.filter(finished).length
  const totalTime = list.reduce((sum, s) => sum + (s.state === 'done' ? (s.duration ?? 0) : 0), 0)

  // Focus follows the action.
  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    const scope = root.current
    if (!scope) return
    const el = target.kind === 'pause' ? scope.querySelector<HTMLElement>('[data-focus="pause"]') : scope.querySelector<HTMLElement>(`[data-step="${CSS.escape(target.id)}"] [data-focus="${target.kind}"]`)
    if (el) {
      pendingFocus.current = null
      el.focus()
    }
  })

  const update = (next: AgentPlanStep[], notify = true) => {
    setList(next)
    if (notify) onChange?.(next)
  }
  const rename = (id: string, title: string) => update(list.map((s) => (s.id === id ? { ...s, title } : s)))
  const move = useCallback(
    (id: string, delta: number, focus: 'title' | 'grip') => {
      const from = list.findIndex((s) => s.id === id)
      const to = from + delta
      if (from < 0 || to < 0 || to >= list.length) return
      const next = [...list]
      const [item] = next.splice(from, 1)
      next.splice(to, 0, item)
      pendingFocus.current = { id, kind: focus }
      setList(next)
      onChange?.(next)
      setAnnounce(`${item.title || 'Step'} moved to position ${to + 1} of ${next.length}`)
    },
    [list, onChange],
  )
  const remove = (id: string) => {
    const i = list.findIndex((s) => s.id === id)
    const neighbour = list[i - 1] ?? list[i + 1]
    if (neighbour) pendingFocus.current = { id: neighbour.id, kind: 'title' }
    update(list.filter((s) => s.id !== id))
    setAnnounce(`Step ${i + 1} removed`)
  }
  const addStep = () => {
    counter.current += 1
    const step: AgentPlanStep = { id: `new-${counter.current}`, title: '' }
    pendingFocus.current = { id: step.id, kind: 'title' }
    update([...list, step], false)
    setAnnounce('Step added')
  }

  // Keep planning streams one suggested step in before the last one.
  const keepPlanning = () => {
    onKeepPlanning?.()
    if (controlled) return
    const text = suggestions[nextSuggestion.current % suggestions.length]
    nextSuggestion.current += 1
    counter.current += 1
    const step: AgentPlanStep = { id: `suggest-${counter.current}`, title: '' }
    const at = Math.max(0, list.length - 1)
    setList([...list.slice(0, at), step, ...list.slice(at)])
    setStream({ id: step.id, full: text.split(' '), n: 0 })
    setAnnounce('The assistant is suggesting another step')
  }
  useInterval(() => {
    if (!stream) return
    const n = reduced ? stream.full.length : stream.n + 2
    if (n >= stream.full.length) {
      const title = stream.full.join(' ')
      const next = list.map((s) => (s.id === stream.id ? { ...s, title } : s))
      setStream(null)
      update(next)
      setAnnounce(`Suggested step added: ${title}`)
    } else setStream({ ...stream, n })
  }, stream ? 34 : null)

  const approve = () => {
    const final = list
      .map((s) => ({ ...s, title: s.title.trim() }))
      .filter((s) => s.title)
      .map((s, i) => ({ ...s, state: (controlled ? s.state : i === 0 ? 'active' : 'pending') as AgentPlanState }))
    if (!final.length) return
    onApprove?.(final)
    pendingFocus.current = { id: '', kind: 'pause' }
    if (!controlled) {
      setList(final)
      setOwn('running')
      insertedOnce.current = false
      failed.current.clear()
    }
    setAnnounce('Work started. This preview simulates the assistant.')
  }
  const togglePause = () => {
    const next = !paused
    onPauseChange?.(next)
    if (!controlled) setOwn(next ? 'paused' : 'running')
    setAnnounce(next ? 'Paused' : 'Resumed')
  }
  const action = (a: AgentPlanAction) => {
    onStepAction?.(a)
    pendingFocus.current = { id: '', kind: 'pause' }
    if (controlled) return
    let activated = false
    const next = list.map((s) => {
      if (s.id === a.step.id) return a.type === 'retry' ? { ...s, state: 'active' as const, error: undefined, substeps: [] } : { ...s, state: 'skipped' as const, error: undefined }
      if (a.type === 'skip' && !activated && stateOf(s) === 'pending') {
        activated = true
        return { ...s, state: 'active' as const }
      }
      return s
    })
    setList(next)
    if (a.type === 'skip' && !activated && next.every((s) => stateOf(s) !== 'active')) setOwn('done')
    setAnnounce(a.type === 'retry' ? 'Trying the step again' : 'Step skipped')
  }
  const startOver = () => {
    setList(steps.map((s) => ({ id: s.id, title: s.title })))
    setOwn('draft')
    setAnnounce('Plan cleared back to a draft')
  }

  // Built-in simulation: one timer per state change, nothing scheduled while paused or idle.
  useEffect(() => {
    if (controlled || own !== 'running') return
    const idx = list.findIndex((s) => stateOf(s) === 'active')
    if (idx < 0) return
    const active = list[idx]
    const lines = simSubsteps[active.id] ?? ['Looked up the relevant notes', 'Checked the result']
    const id = window.setTimeout(() => {
      const have = active.substeps?.length ?? 0
      if (have < lines.length) {
        let next = list.map((s, i) => (i === idx ? { ...s, substeps: [...(s.substeps ?? []), lines[have]] } : s))
        if (active.id === 'meter' && have === 1 && !insertedOnce.current) {
          insertedOnce.current = true
          next = [...next.slice(0, idx + 1), inserted, ...next.slice(idx + 1)]
          setAnnounce(`The assistant added a step: ${inserted.title}`)
        }
        setList(next)
        return
      }
      if (simFailure[active.id] && !failed.current.has(active.id)) {
        failed.current.add(active.id)
        setList(list.map((s, i) => (i === idx ? { ...s, state: 'failed' as const, error: simFailure[s.id] } : s)))
        setAnnounce(`Failed: ${active.title}. Try again or skip it.`)
        return
      }
      const next = list.map((s, i) => (i === idx ? { ...s, state: 'done' as const, duration: simDuration[s.id] ?? 30 } : s))
      const follow = next.findIndex((s) => stateOf(s) === 'pending')
      setAnnounce(`${active.title} finished`)
      if (follow < 0) {
        setList(next)
        setOwn('done')
        setAnnounce('Plan finished')
      } else setList(next.map((s, i) => (i === follow ? { ...s, state: 'active' as const } : s)))
    }, have0(active) ? 1100 : 800)
    return () => window.clearTimeout(id)
  }, [list, own, controlled])

  const text = (summary ?? (controlled ? '' : defaultSummary))
  const [typed, setTyped] = useState(0)
  useInterval(() => setTyped((n) => Math.min(text.length, n + 3)), current === 'done' && typed < text.length && !reduced ? 24 : null)
  const typedSummary = current !== 'done' ? '' : reduced ? text : text.slice(0, typed)
  useEffect(() => {
    if (current !== 'done') setTyped(0)
  }, [current])

  const streamShown = stream ? stream.full.slice(0, stream.n).join(' ') : undefined
  const phase = draft ? 'draft' : current === 'done' ? 'done' : 'run'
  const mode = draft ? 'draft' : 'run'
  const failedAt = list.findIndex((s) => stateOf(s) === 'failed')
  const activeAt = list.findIndex((s) => stateOf(s) === 'active')
  const statusLine = draft ? 'Check the steps before work starts'
    : current === 'done' ? `Finished in ${fmt(totalTime)}`
      : failedAt >= 0 ? `Step ${failedAt + 1} needs a decision`
        : paused ? `Paused at step ${activeAt + 1}`
          : `Working on step ${activeAt + 1}`

  return (
    <section ref={root} className={cx(styles.plan, className)} data-phase={phase} aria-label={`${model.name} plan: ${goal}`}>
      <header className={styles.header}>
        <div className={styles.headText}>
          <h3 className={styles.goal}>{goal}</h3>
          <p className={styles.meta}>
            <span className={styles.headMark} aria-hidden="true">{model.mark ?? <Sparkles size={iconSize.sm} />}</span>
            <span>Plan by {model.name}</span>
          </p>
        </div>
        <p className={styles.count}>
          {draft ? <><InlineCounter value={total} label="Steps" /> {total === 1 ? 'step' : 'steps'}</> : <><InlineCounter value={done} label="Steps finished" /> of {total}</>}
        </p>
      </header>

      <AnimatePresence initial={false}>
        {!draft && (
          <motion.div className={styles.clip} {...(reduced ? {} : collapse)}>
            <div className={styles.track} role="progressbar" aria-label="Plan progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={`${done} of ${total} steps finished`}>
              <motion.i className={styles.fill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: total ? done / total : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <p id={hintId} className={styles.srOnly}>Hold Alt and press the arrow keys to move this step. Press Escape to undo a rename.</p>

      <div className={styles.listBox}>
        <GlideHighlight hover="[data-step]" className={styles.highlight} />
        <Reorder.Group as="ol" axis="y" values={list.map((s) => s.id)} onReorder={(ids) => draft && setList(ids.map((id) => list.find((s) => s.id === id) as AgentPlanStep))} className={styles.steps}>
          <AnimatePresence initial={false}>
            {list.map((s, i) => (
              <Row
                key={s.id}
                step={s}
                index={i}
                total={total}
                mode={mode}
                paused={paused}
                reduced={reduced}
                hintId={hintId}
                shown={stream?.id === s.id ? streamShown : undefined}
                streaming={stream?.id === s.id}
                onRename={rename}
                onMove={move}
                onRemove={remove}
                onDragEnd={() => onChange?.(list)}
                onAction={action}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
      </div>

      {draft && (
        <button type="button" className={styles.add} onClick={addStep}>
          <span className={styles.lead}><Plus size={iconSize.md} aria-hidden="true" /></span>
          <span>Add step</span>
        </button>
      )}

      <AnimatePresence initial={false}>
        {phase === 'done' && text && (
          <motion.div className={styles.clip} {...(reduced ? {} : collapse)}>
            <p className={styles.summary}><CircleCheck size={iconSize.md} aria-hidden="true" /><span>{typedSummary}</span></p>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className={styles.bar}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={statusLine} className={styles.status} data-alert={failedAt >= 0 || undefined} {...morphFade(reduced)}>{statusLine}</motion.p>
        </AnimatePresence>
        <div className={styles.headActions}>
          {phase === 'draft' && (
            <>
              <Button variant="ghost" disabled={!!stream} onClick={keepPlanning}>Suggest a step</Button>
              <Button disabled={!!stream || !list.some((s) => s.title.trim())} onClick={approve}>Start the work</Button>
            </>
          )}
          {phase === 'run' && failedAt < 0 && (
            <Button variant="secondary" data-focus="pause" onClick={togglePause}>
              {paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
              {paused ? 'Resume' : 'Pause'}
            </Button>
          )}
          {phase === 'done' && !controlled && <Button variant="secondary" onClick={startOver}>Start over</Button>}
        </div>
      </footer>
      <div className={styles.srOnly} role="status" aria-live="polite">{announce}</div>
    </section>
  )
}
const have0 = (s: AgentPlanStep) => !(s.substeps && s.substeps.length)
