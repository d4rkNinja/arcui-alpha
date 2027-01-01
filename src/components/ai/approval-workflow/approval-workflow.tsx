'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, ChevronDown, Pause, Pencil, Play, Plus, X } from 'lucide-react'
import { useEffect, useReducer, useRef, useState, type KeyboardEvent } from 'react'
import { distance, iconSize } from '../../../design-system/tokens/tokens'
import { collapse, enter, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Input } from '../../inputs/input/input'
import { rng, type LoadStatus } from '../sim/sim'
import { SampleNote, StateGlyph, StateView, Swap, sim } from '../sim/sim-parts'
import s from './approval-workflow.module.css'

export interface ApprovalRequest {
  id: string
  /** The agent asking. */
  agent: string
  /** What it wants to do, in a sentence. */
  action: string
  /** The value a reviewer can edit before approving, such as a path or recipient. */
  target: string
  risk: 'low' | 'medium' | 'high'
}

export interface AuditEntry { id: number; at: number; actor: string; decision: 'approved' | 'denied' | 'expired' | 'edited'; request: ApprovalRequest; note?: string }

export const sampleRequests: ApprovalRequest[] = [
  { id: 'r1', agent: 'Coder', action: 'Delete the generated build folder', target: 'dist/', risk: 'medium' },
  { id: 'r2', agent: 'Researcher', action: 'Send the summary to a person outside the team', target: 'sam@example.test', risk: 'high' },
  { id: 'r3', agent: 'Runner', action: 'Run the database migration', target: 'staging', risk: 'high' },
]
const pool: Omit<ApprovalRequest, 'id'>[] = [
  { agent: 'Coder', action: 'Push the branch to the remote', target: 'origin/retry-backoff', risk: 'low' },
  { agent: 'Planner', action: 'Install a new dependency', target: 'p-retry@6', risk: 'medium' },
  { agent: 'Reviewer', action: 'Post a comment on the pull request', target: 'pull request 482', risk: 'low' },
]

export interface ApprovalState { pending: (ApprovalRequest & { left: number })[]; audit: AuditEntry[]; clock: number; spawned: number; open: string | null; edit: string | null; draft: string }
type Action =
  | { type: 'tick' }
  | { type: 'decide'; id: string; decision: 'approved' | 'denied'; edited?: string }
  | { type: 'spawn'; seed: number; timeout: number }
  | { type: 'open'; id: string }
  | { type: 'edit'; id: string | null; draft?: string }
  | { type: 'draft'; value: string }

export function approvalReducer(state: ApprovalState, a: Action): ApprovalState {
  switch (a.type) {
    case 'tick': {
      const clock = state.clock + 1
      // A request being edited is held: nobody should be denied while they are typing.
      const expired = state.pending.filter((p) => p.left <= 1 && state.edit !== p.id)
      const entries: AuditEntry[] = expired.map((p, i) => ({ id: state.audit.length + i + 1, at: clock, actor: 'System', decision: 'expired', request: p, note: 'No answer before the timeout' }))
      const pending = state.pending.filter((p) => !expired.includes(p)).map((p) => (state.edit === p.id ? p : { ...p, left: p.left - 1 }))
      const open = pending.some((p) => p.id === state.open) ? state.open : pending[0]?.id ?? null
      return { ...state, clock, pending, open, audit: [...entries.reverse(), ...state.audit] }
    }
    case 'decide': {
      const at = state.pending.findIndex((p) => p.id === a.id)
      const req = state.pending[at]
      if (!req) return state
      const edited = a.decision === 'approved' && a.edited !== undefined && a.edited !== req.target
      const entry: AuditEntry = { id: state.audit.length + 1, at: state.clock, actor: 'You', decision: edited ? 'edited' : a.decision, request: edited ? { ...req, target: a.edited! } : req, note: edited ? `Target changed from ${req.target}` : undefined }
      const pending = state.pending.filter((p) => p.id !== a.id)
      // Move on to the request that took this one's place.
      const open = state.open === a.id ? pending[Math.min(at, pending.length - 1)]?.id ?? null : state.open
      return { ...state, pending, open, audit: [entry, ...state.audit], edit: state.edit === a.id ? null : state.edit }
    }
    case 'spawn': {
      const pick = pool[Math.floor(rng(a.seed + state.spawned * 31)() * pool.length)]
      const request = { ...pick, id: `n${state.spawned + 1}`, left: a.timeout }
      return { ...state, spawned: state.spawned + 1, pending: [...state.pending, request], open: state.open ?? request.id }
    }
    case 'open': return { ...state, open: a.id, edit: state.edit === a.id ? state.edit : null }
    case 'edit': return { ...state, edit: a.id, open: a.id ?? state.open, draft: a.draft ?? '' }
    case 'draft': return { ...state, draft: a.value }
  }
}

export interface ApprovalWorkflowProps {
  /** Requests waiting for a decision. Leave out for the sample. */
  requests?: ApprovalRequest[]
  /** Seconds a request waits before it expires and is denied. */
  timeoutSeconds?: number
  /** Seed for the requests the simulate button adds. */
  seed?: number
  /** Shows a loading or error view in place of the queue. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
  /** Called with every decision, including expiry. */
  onDecision?: (entry: AuditEntry) => void
}

const leaveVariants = {
  closed: { height: 0, opacity: 0 },
  open: { height: 'auto', opacity: 1 },
  gone: (direction: number) => ({ height: 0, opacity: 0, x: distance.xl * 2 * direction }),
}
const word = { approved: 'Approved', denied: 'Denied', expired: 'Expired', edited: 'Approved with edit' }
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`

/** Human approval for agent actions: approve, deny or edit the target, a countdown that denies on timeout, and an audit trail. */
export function ApprovalWorkflow({ requests = sampleRequests, timeoutSeconds = 45, seed = 5, status = 'ready', onRetry, onDecision }: ApprovalWorkflowProps = {}) {
  const reduced = useReducedMotion()
  const [state, dispatch] = useReducer(approvalReducer, undefined, (): ApprovalState => ({ pending: requests.map((r, i) => ({ ...r, left: timeoutSeconds - i * 6 })), audit: [], clock: 0, spawned: 0, open: requests[0]?.id ?? null, edit: null, draft: '' }))
  const [paused, setPaused] = useState(false)
  const [announce, setAnnounce] = useState('')
  useInterval(() => dispatch({ type: 'tick' }), paused || !state.pending.length || status !== 'ready' ? null : 1000)

  // Report each new audit entry once, oldest first.
  const reported = useRef(0)
  useEffect(() => {
    const fresh = state.audit.slice(0, state.audit.length - reported.current).reverse()
    reported.current = state.audit.length
    if (!fresh.length) return
    fresh.forEach((e) => onDecision?.(e))
    const last = fresh[fresh.length - 1]
    setAnnounce(`${last.request.action}: ${word[last.decision]}`)
  }, [state.audit, onDecision])

  // A decision removes the card that had focus, so hand focus to the next request.
  const rows = useRef(new Map<string, HTMLButtonElement>())
  const rest = useRef<HTMLParagraphElement>(null)
  const refocus = useRef(false)
  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    ;(state.open ? rows.current.get(state.open) : rest.current)?.focus({ preventScroll: true })
  }, [state.audit.length, state.open])
  // Which way the decided card leaves: approve goes right, deny goes left, an expiry just closes.
  const latest = state.audit[0]?.decision
  const leaving = latest === 'approved' || latest === 'edited' ? 1 : latest === 'denied' ? -1 : 0
  const decide = (id: string, decision: 'approved' | 'denied', edited?: string) => {
    refocus.current = true
    dispatch({ type: 'decide', id, decision, edited })
  }
  const key = (e: KeyboardEvent, r: ApprovalRequest) => {
    if ((e.target as HTMLElement).tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return
    const k = e.key.toLowerCase()
    if (k === 'a') decide(r.id, 'approved')
    else if (k === 'd') decide(r.id, 'denied')
    else if (k === 'e') dispatch({ type: 'edit', id: r.id, draft: r.target })
    else return
    e.preventDefault()
  }

  return (
    <section className={sim.root} aria-labelledby="aw-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="aw-title" className={sim.title}>Approvals</h3>
          <p className={sim.sub}>The agent waits for a person before it acts. No answer before the timer ends means no.</p>
        </div>
        <div className={sim.btnRow}>
          <Button size="sm" variant="ghost" onClick={() => setPaused((p) => !p)} aria-pressed={paused} disabled={!state.pending.length}>
            <Swap id={paused ? 'play' : 'pause'}>{paused ? <Play size={iconSize.md} aria-hidden="true" /> : <Pause size={iconSize.md} aria-hidden="true" />}</Swap>
            {paused ? 'Resume timers' : 'Pause timers'}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => dispatch({ type: 'spawn', seed, timeout: timeoutSeconds })}><Plus size={iconSize.md} aria-hidden="true" />New request</Button>
        </div>
      </header>
      <StateView status={status} onRetry={onRetry} error="Requests could not be loaded." rows={3}>
        <div className={sim.stack}>
          <div>
            <ul className={s.queue} aria-label="Waiting for a decision">
              <AnimatePresence initial={false} custom={leaving}>
                {state.pending.map((r) => {
                  const open = state.open === r.id
                  const editing = state.edit === r.id
                  return (
                    <motion.li key={r.id} className={s.item} data-open={open || undefined} onKeyDown={(e) => key(e, r)}
                      custom={leaving}
                      {...(reduced ? {} : { variants: leaveVariants, initial: 'closed', animate: 'open', exit: 'gone', transition: transitions.collapse })}>
                      <button type="button" className={s.summary} ref={(el) => { if (el) rows.current.set(r.id, el); else rows.current.delete(r.id) }}
                        aria-expanded={open} aria-controls={`aw-body-${r.id}`} onClick={() => dispatch({ type: 'open', id: r.id })}>
                        <span className={s.timer} data-low={r.left <= 8 || undefined} aria-hidden="true">
                          <svg viewBox="0 0 36 36">
                            <circle cx="18" cy="18" r="16" className={s.ringTrack} />
                            <circle cx="18" cy="18" r="16" className={s.ring} pathLength={1} style={{ strokeDashoffset: 1 - Math.max(0, r.left) / timeoutSeconds }} />
                          </svg>
                          <span>{r.left}</span>
                        </span>
                        <span className={s.text}>
                          <span className={s.what}>{r.action}</span>
                          <span className={s.meta}>{r.agent}<span className={cx(s.risk)} data-risk={r.risk}>{r.risk[0].toUpperCase() + r.risk.slice(1)} risk</span></span>
                        </span>
                        <span className={sim.srOnly}>, {r.left} seconds left</span>
                        <ChevronDown className={s.chevron} size={iconSize.md} aria-hidden="true" />
                      </button>
                      <div id={`aw-body-${r.id}`}>
                        <AnimatePresence initial={false}>
                          {open && (
                            <motion.div className={s.clip} {...(reduced ? {} : collapse)}>
                              <div className={s.body}>
                                {editing ? (
                                  <Input label="Target" value={state.draft} autoFocus onChange={(e) => dispatch({ type: 'draft', value: e.target.value })}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Escape') { e.stopPropagation(); dispatch({ type: 'edit', id: null }); rows.current.get(r.id)?.focus() }
                                      if (e.key === 'Enter' && state.draft.trim()) decide(r.id, 'approved', state.draft.trim())
                                    }} />
                                ) : <p className={s.target}>Target <code>{r.target}</code></p>}
                                <div className={s.actions}>
                                  <Button variant="primary" disabled={editing && !state.draft.trim()} aria-keyshortcuts="A" onClick={() => decide(r.id, 'approved', editing ? state.draft.trim() : undefined)}><Check size={iconSize.md} aria-hidden="true" />{editing ? 'Approve edited' : 'Approve'}</Button>
                                  <Button variant="secondary" aria-keyshortcuts="D" onClick={() => decide(r.id, 'denied')}><X size={iconSize.md} aria-hidden="true" />Deny</Button>
                                  {editing
                                    ? <Button variant="ghost" onClick={() => dispatch({ type: 'edit', id: null })}>Cancel edit</Button>
                                    : <Button variant="ghost" aria-keyshortcuts="E" onClick={() => dispatch({ type: 'edit', id: r.id, draft: r.target })}><Pencil size={iconSize.md} aria-hidden="true" />Edit target</Button>}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
            {!state.pending.length && <p className={s.empty} ref={rest} tabIndex={-1} role="status">Nothing is waiting for you. Add a new request to try again.</p>}
          </div>

          <div>
            <h4 className={sim.subtitle}>Audit trail</h4>
            {state.audit.length ? (
              <ol className={s.audit}>
                <AnimatePresence initial={false}>
                  {state.audit.map((e) => (
                    <motion.li key={e.id} layout={!reduced ? 'position' : false} {...(reduced ? {} : { initial: enter.initial, animate: enter.animate, transition: transitions.layout })}>
                      <StateGlyph state={e.decision === 'denied' ? 'failed' : e.decision === 'expired' ? 'waiting' : 'done'} />
                      <span className={s.text}>
                        <span>{word[e.decision]}: {e.request.action.charAt(0).toLowerCase() + e.request.action.slice(1)}</span>
                        <span className={s.meta}><code>{e.request.target}</code>{e.note ? <span>{e.note}</span> : null}<span>{e.actor} at {mmss(e.at)}</span></span>
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ol>
            ) : <p className={s.none}>No decisions yet.</p>}
          </div>
          <p className={sim.srOnly} role="status">{announce}</p>
        </div>
      </StateView>
      <SampleNote>Simulated requests. Approving changes nothing outside this panel.</SampleNote>
    </section>
  )
}
