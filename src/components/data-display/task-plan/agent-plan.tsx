'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, Reorder, motion, useDragControls } from 'motion/react'
import { ClipboardCheck, Gauge, Pause, Pencil, Phone, Play, Plus, Search, Send, X } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { draw, fade, transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { anchorShapes } from './task-plan-art'
import styles from './agent-plan.module.css'

export type AgentPlanState = 'pending' | 'active' | 'done' | 'failed' | 'skipped'
export type AgentPlanStatus = 'draft' | 'running' | 'paused' | 'done'

export interface AgentPlanStep {
  id: string
  title: string
  state?: AgentPlanState
  /** Short activity lines. The first word (Called, Checked, Wrote, Looked, Sent, Measured) picks the icon. */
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
  { id: 'haul', title: 'Haul out the club dinghies' },
  { id: 'sails', title: 'Strip and label every sail' },
  { id: 'stays', title: 'Order replacement forestays' },
  { id: 'bays', title: 'Book the shed bays for sanding' },
  { id: 'rota', title: 'Send the volunteer rota' },
  { id: 'budget', title: 'Prepare the refit budget sheet' },
]

const simSubsteps: Record<string, string[]> = {
  haul: ['Called the crane operator', 'Wrote 12 lift bookings'],
  sails: ['Looked up 18 sail tags', 'Wrote the storage labels'],
  stays: ['Checked the rigging sheet', 'Sent 2 supplier orders'],
  bays: ['Looked up the bay calendar', 'Wrote 4 bay bookings'],
  rota: ['Looked up 22 volunteers', 'Sent the rota to everyone'],
  budget: ['Looked up last winter costs', 'Wrote the new template'],
}
const simDuration: Record<string, number> = { haul: 14, sails: 36, stays: 52, bays: 24, rota: 88, budget: 61 }
const suggestions = ['Hold a spare crane day in case of rain', 'Photograph each hull before sanding', 'Ask the Sunday crew to move the trailers']
const inserted: AgentPlanStep = { id: 'reserve', title: 'Line up a second quote for the forestays', note: 'Added by the assistant', state: 'pending' }
const stateWord: Record<AgentPlanState, string> = { pending: 'Waiting', active: 'In progress', done: 'Done', failed: 'Failed', skipped: 'Skipped' }
const defaultSummary = 'The winter refit is lined up, with lifts booked and replacement stays on order.'

const fmt = (seconds: number) => {
  const m = Math.floor(seconds / 60)
  const s = Math.round(seconds % 60)
  return m ? `${m}m ${s}s` : `${s}s`
}
const stateOf = (s: AgentPlanStep): AgentPlanState => s.state ?? 'pending'
const finished = (s: AgentPlanStep) => stateOf(s) === 'done' || stateOf(s) === 'skipped'
const two = (n: number) => String(n).padStart(2, '0')

/** The school anchor. */
function Mark({ size = 16 }: { size?: number }) {
  return (
    <svg className={styles.mark} width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {anchorShapes.map((sh) => (sh.kind === 'fill' ? <path key={sh.d} d={sh.d} fill="currentColor" /> : <path key={sh.d} d={sh.d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />))}
    </svg>
  )
}

function ActivityIcon({ line }: { line: string }) {
  const verb = line.split(' ')[0]
  const props = { size: 12, 'aria-hidden': true } as const
  if (verb === 'Called') return <Phone {...props} />
  if (verb === 'Checked') return <ClipboardCheck {...props} />
  if (verb === 'Wrote') return <Pencil {...props} />
  if (verb === 'Looked' || verb === 'Found') return <Search {...props} />
  if (verb === 'Sent') return <Send {...props} />
  if (verb === 'Measured') return <Gauge {...props} />
  return <span className={styles.dot} aria-hidden="true" />
}

function Marker({ n, state, paused, reduced }: { n: number; state: AgentPlanState; paused: boolean; reduced: boolean }) {
  if (state === 'done') {
    return (
      <motion.span className={cx(styles.badge, styles.badgeDone)} aria-hidden="true" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
        <svg width="10" height="10" viewBox="0 0 10 10">
          <motion.path d="M2 5.200 4.200 7.400 8 3" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" {...(reduced ? {} : draw)} />
        </svg>
      </motion.span>
    )
  }
  if (state === 'failed') {
    return (
      <span className={cx(styles.badge, styles.badgeFailed)} aria-hidden="true">
        <svg width="10" height="10" viewBox="0 0 10 10"><path d="M5 2v3.400M5 7.600v.1" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" /></svg>
      </span>
    )
  }
  return (
    <span className={cx(styles.badge, state === 'active' && styles.badgeActive, state === 'skipped' && styles.badgeSkipped)} aria-hidden="true">
      {state === 'active' && <span className={styles.arc} data-paused={paused || undefined} />}
      {n}
    </span>
  )
}

function GripDots() {
  return (
    <svg width="10" height="14" viewBox="0 0 10 14" aria-hidden="true">
      {[2, 7, 12].map((y) => [2.5, 7.5].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.1" fill="currentColor" />))}
    </svg>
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
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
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
      className={cx(styles.row, !draft && styles.rowRun, step.note && styles.wash)}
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
          {draft ? <span className={styles.num}>{two(index + 1)}</span> : <Marker n={index + 1} state={state} paused={paused} reduced={reduced} />}
        </span>
        {draft ? (
          <input
            className={styles.field}
            data-focus="title"
            aria-label={`Step ${index + 1}`}
            aria-describedby={hintId}
            placeholder="What should happen here"
            value={value}
            readOnly={streaming}
            maxLength={120}
            onFocus={() => { start.current = step.title; setBuffer(step.title) }}
            onChange={(e) => setBuffer(e.target.value)}
            onBlur={commit}
            onKeyDown={keys}
          />
        ) : (
          <span className={cx(styles.title, state === 'active' && styles.breathe, finished(step) && styles.titleDone, state === 'skipped' && styles.titleSkipped)} data-paused={paused || undefined}>
            <span className={styles.srOnly}>{stateWord[state]}: </span>
            {step.title}
            {state === 'skipped' && <span className={styles.skippedTag}> Skipped</span>}
          </span>
        )}
        <span className={styles.trail}>
          {draft ? (
            <>
              <button type="button" className={styles.grip} data-focus="grip" aria-label={`Move ${label}, step ${index + 1} of ${total}`} onPointerDown={(e) => controls.start(e)} onKeyDown={gripKeys}>
                <GripDots />
              </button>
              <button type="button" className={styles.remove} aria-label={`Remove ${label}`} onClick={() => onRemove(step.id)}>
                <X size={iconSize.sm} aria-hidden="true" />
              </button>
            </>
          ) : (
            step.duration !== undefined && state === 'done' && <span className={styles.time}>{fmt(step.duration)}</span>
          )}
        </span>
      </div>
      {!draft && (
        <div className={styles.details}>
          <AnimatePresence initial={false}>
            {(step.substeps ?? []).map((line) => (
              <motion.div key={line} className={styles.activity} initial={reduced ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={transitions.collapse}>
                <ActivityIcon line={line} />
                <span>{line}</span>
              </motion.div>
            ))}
          </AnimatePresence>
          {step.note && (
            <div className={styles.note}>
              <Mark size={iconSize.xs} />
              <span>{step.note}</span>
            </div>
          )}
          {state === 'failed' && (
            <div className={styles.failure} role="group" aria-label={`${step.title} failed`}>
              <span className={styles.errorText}>Failed{step.error ? `: ${step.error}` : ''}</span>
              <span className={styles.actions}>
                <Button size="sm" variant="secondary" onClick={() => onAction?.({ type: 'retry', step })}>Try again</Button>
                <Button size="sm" variant="ghost" onClick={() => onAction?.({ type: 'skip', step })}>Skip</Button>
              </span>
            </div>
          )}
        </div>
      )}
    </Reorder.Item>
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

/** The plan an assistant writes before it acts: append and edit steps as a draft, start the work from the bar at the foot, then follow it down the list. */
export function AgentPlan({
  steps = sampleSteps,
  status,
  goal = 'Prepare the winter boat refit',
  model = { name: 'Anchorage 1', mark: <Mark /> },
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
        if (active.id === 'stays' && have === 1 && !insertedOnce.current) {
          insertedOnce.current = true
          next = [...next.slice(0, idx + 1), inserted, ...next.slice(idx + 1)]
          setAnnounce(`The assistant added a step: ${inserted.title}`)
        }
        setList(next)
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
  const headCount = draft ? `${total} ${total === 1 ? 'step' : 'steps'}` : `${done} of ${total} done`

  return (
    <section ref={root} data-house="" className={cx(styles.plan, className)} aria-label={`${model.name} plan: ${goal}`}>
      <header className={styles.header}>
        <div className={styles.headText}>
          <h3 className={styles.goal}>{goal}</h3>
          <p className={styles.meta}>
            <span className={styles.headMark}>{model.mark ?? <Mark />}</span>
            <span>Written by {model.name}</span>
          </p>
        </div>
      </header>

      {draft && (
        <button type="button" className={styles.add} onClick={addStep}>
          <Plus size={iconSize.md} aria-hidden="true" />
          <span>Append a step</span>
        </button>
      )}

      <p id={hintId} className={styles.srOnly}>Hold Alt and press the arrow keys to move this step. Press Escape to undo a rename.</p>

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

      {phase === 'done' && (
        <div className={styles.summaryBand}>
          <p className={styles.summary}>Done in {fmt(totalTime)}. {typedSummary}</p>
        </div>
      )}

      {!draft && (
        <div className={styles.segments} role="progressbar" aria-label="Plan progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={`${done} of ${total} steps finished`}>
          {list.map((s) => (
            <span key={s.id} className={styles.segment} data-state={stateOf(s)} data-paused={paused || undefined}>
              <motion.i className={styles.segmentFill} initial={false} animate={{ scaleX: finished(s) ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
            </span>
          ))}
        </div>
      )}

      <footer className={styles.bar}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={headCount} className={styles.count} {...(reduced ? {} : fade)}>{headCount}</motion.span>
        </AnimatePresence>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={phase + (paused ? 'p' : '')} className={styles.headActions} {...(reduced ? {} : fade)}>
            {phase === 'draft' && (
              <>
                <Button variant="secondary" size="sm" disabled={!!stream} onClick={keepPlanning}>Suggest a step</Button>
                <Button size="sm" disabled={!!stream || !list.some((s) => s.title.trim())} onClick={approve}>Start the work</Button>
              </>
            )}
            {phase === 'run' && (
              <Button variant="secondary" size="sm" data-focus="pause" onClick={togglePause}>
                {paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}
                {paused ? 'Resume' : 'Pause'}
              </Button>
            )}
            {phase === 'done' && !controlled && <Button variant="secondary" size="sm" onClick={startOver}>Start over</Button>}
          </motion.div>
        </AnimatePresence>
      </footer>
      <div className={styles.srOnly} role="status" aria-live="polite">{announce}</div>
    </section>
  )
}

const have0 = (s: AgentPlanStep) => !(s.substeps && s.substeps.length)
