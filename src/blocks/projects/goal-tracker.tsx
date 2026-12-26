'use client'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import s from './goal-tracker.module.css'

export type GoalConfidence = 'on-track' | 'at-risk' | 'off-track'
export type GoalQuarterStatus = 'active' | 'closed' | 'planning'

export interface GoalKeyResult {
  /** Stable id, returned in GoalCheckIn. */
  id: string
  /** What success looks like. */
  title: string
  /** Value when the quarter began. */
  start: number
  /** Value that counts as 100%. */
  target: number
  /** Latest checked in value. */
  current: number
  /** Text before the number, such as $. */
  prefix?: string
  /** Text after the number, such as % or ms. */
  unit?: string
  /** Decimal places shown. */
  decimals?: number
  /** Owner's confidence. */
  confidence: GoalConfidence
  /** Where the number is synced from. */
  source?: { name: string; icon?: ReactNode }
}

export interface GoalObjective {
  /** Stable id. */
  id: string
  /** The objective. */
  title: string
  /** Owner shown with an avatar. */
  owner: { name: string; avatar?: string }
  /** Two to five key results. */
  keyResults: GoalKeyResult[]
}

export interface GoalQuarter {
  /** Stable id. */
  id: string
  /** Label in the selector, such as Q4 2026. */
  label: string
  /** Active, closed or planning. */
  status: GoalQuarterStatus
  /** First line under the title, such as Week 4 of 13. */
  meta?: string
  /** Line in the footer for closed and planning quarters. */
  footnote?: string
  /** Objectives in this quarter. */
  objectives: GoalObjective[]
}

export interface GoalCheckIn {
  quarterId: string
  objectiveId: string
  keyResultId: string
  value: number
  previousValue: number
  confidence: GoalConfidence
  note: string
}

const clampPct = (n: number) => Math.max(0, Math.min(100, n))

/** Progress from start to target as a whole percent. A target below start (latency, cost) works too. */
export function keyResultProgress(kr: Pick<GoalKeyResult, 'start' | 'target' | 'current'>): number {
  const span = kr.target - kr.start
  return span === 0 ? 0 : Math.round(clampPct(((kr.current - kr.start) / span) * 100))
}

/** Mean progress of an objective's key results. */
export function objectiveProgress(objective: Pick<GoalObjective, 'keyResults'>): number {
  const list = objective.keyResults
  return list.length ? Math.round(list.reduce((sum, kr) => sum + keyResultProgress(kr), 0) / list.length) : 0
}

/** A value in the key result's own units, such as 98.1% or 520 ms. */
export function formatGoalValue(kr: Pick<GoalKeyResult, 'prefix' | 'unit' | 'decimals'>, value: number): string {
  return `${kr.prefix ?? ''}${value.toLocaleString('en-US', { minimumFractionDigits: kr.decimals ?? 0, maximumFractionDigits: kr.decimals ?? 0 })}${kr.unit ?? ''}`
}

const rank: Record<GoalConfidence, number> = { 'on-track': 0, 'at-risk': 1, 'off-track': 2 }
const byRank: GoalConfidence[] = ['on-track', 'at-risk', 'off-track']
const objectiveConfidence = (o: GoalObjective): GoalConfidence => byRank[Math.round(o.keyResults.reduce((sum, kr) => sum + rank[kr.confidence], 0) / Math.max(1, o.keyResults.length))] ?? 'on-track'
const confidenceMeta: Record<GoalConfidence, { label: string; Icon: LucideIcon }> = {
  'on-track': { label: 'On track', Icon: Check },
  'at-risk': { label: 'At risk', Icon: CircleAlert },
  'off-track': { label: 'Off track', Icon: X },
}

const triangle = (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><path d="M8 3 14 13H2Z" fill="currentColor" /></svg>
)
const letterS = (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false"><text x="8" y="13" textAnchor="middle" fontSize="14" fontWeight="500" fill="currentColor" fontFamily="var(--font-body)">S</text></svg>
)
const hatched = (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="7" fill="currentColor" />
    <path d="M3 11 11 3M4 14 14 4M8 15 15 8" stroke="var(--surface)" strokeWidth="1.2" strokeLinecap="round" />
  </svg>
)

/** Sample quarters: closed Q3 2026, active Q4 2026, planning Q1 2027. */
export const sampleGoalQuarters: GoalQuarter[] = [
  {
    id: 'q3-2026', label: 'Q3 2026', status: 'closed', meta: 'Closed Sep 30', footnote: 'Closed. Final scores.',
    objectives: [
      { id: 'q3-billing', title: 'Launch the new billing flow', owner: { name: 'Olivia Bennett' }, keyResults: [
        { id: 'q3-migrate', title: 'Migrate paying workspaces', start: 0, target: 100, current: 92, unit: '%', confidence: 'on-track' },
        { id: 'q3-tickets', title: 'Billing tickets under 40 a week', start: 120, target: 40, current: 52, confidence: 'on-track' },
      ] },
      { id: 'q3-activation', title: 'Raise activation', owner: { name: 'Ava Mitchell' }, keyResults: [
        { id: 'q3-rate', title: 'Activation rate at 48%', start: 38, target: 48, current: 44, unit: '%', confidence: 'at-risk' },
        { id: 'q3-setup', title: 'Median setup under 10 min', start: 18, target: 10, current: 13, unit: ' min', confidence: 'at-risk' },
      ] },
    ],
  },
  {
    id: 'q4-2026', label: 'Q4 2026', status: 'active', meta: 'Week 4 of 13',
    objectives: [
      { id: 'checkout', title: 'Make checkout the fastest in the category', owner: { name: 'Olivia Bennett' }, keyResults: [
        { id: 'p95', title: 'Checkout p95 latency under 400 ms', start: 780, target: 400, current: 520, unit: ' ms', confidence: 'on-track', source: { name: 'Vercel', icon: triangle } },
        { id: 'success', title: 'Payment success rate at 98.5%', start: 96.2, target: 98.5, current: 98.1, unit: '%', decimals: 1, confidence: 'on-track', source: { name: 'Stripe', icon: letterS } },
        { id: 'upgrade', title: 'One click upgrade live for all workspaces', start: 0, target: 100, current: 40, unit: '%', confidence: 'on-track', source: { name: 'Linear', icon: hatched } },
      ] },
      { id: 'revenue', title: 'Grow self serve revenue', owner: { name: 'Ava Mitchell' }, keyResults: [
        { id: 'mrr', title: 'Self serve MRR at $420k', start: 300, target: 420, current: 338, prefix: '$', unit: 'k', confidence: 'at-risk' },
        { id: 'trial', title: 'Trial to paid conversion at 6%', start: 3.2, target: 6, current: 4.6, unit: '%', decimals: 1, confidence: 'on-track' },
      ] },
      { id: 'support', title: 'Answer every customer within two hours', owner: { name: 'Hannah Walsh' }, keyResults: [
        { id: 'reply', title: 'Median first reply under 2 h', start: 5, target: 2, current: 3.2, unit: ' h', decimals: 1, confidence: 'on-track' },
        { id: 'weekend', title: 'Weekend coverage at 100%', start: 50, target: 100, current: 84, unit: '%', confidence: 'on-track' },
      ] },
    ],
  },
  {
    id: 'q1-2027', label: 'Q1 2027', status: 'planning', meta: 'Starts Jan 4', footnote: 'Planning. Targets are not final.',
    objectives: [
      { id: 'q1-security', title: 'Reach SOC 2 Type II', owner: { name: 'Hannah Walsh' }, keyResults: [
        { id: 'q1-controls', title: 'Controls documented', start: 0, target: 100, current: 0, unit: '%', confidence: 'on-track' },
        { id: 'q1-audit', title: 'Audit window booked', start: 0, target: 100, current: 0, unit: '%', confidence: 'on-track' },
      ] },
      { id: 'q1-pipeline', title: 'Grow the enterprise pipeline', owner: { name: 'Olivia Bennett' }, keyResults: [
        { id: 'q1-opps', title: 'Qualified opportunities at 60', start: 0, target: 60, current: 0, confidence: 'on-track' },
        { id: 'q1-win', title: 'Win rate at 25%', start: 18, target: 25, current: 18, unit: '%', confidence: 'on-track' },
      ] },
    ],
  },
]

function Bar({ value, confidence, run, lag }: { value: number; confidence: GoalConfidence; run: boolean; lag?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.bar} aria-hidden="true">
      <motion.span className={s.fill} data-confidence={confidence} initial={{ scaleX: 0 }} animate={{ scaleX: run ? value / 100 : 0 }} transition={reduced ? { duration: 0 } : { duration: duration.considered * 2, ease: easing.enter, delay: lag ? duration.exit : 0 }} />
    </span>
  )
}

function Chip({ confidence }: { confidence: GoalConfidence }) {
  const { label, Icon } = confidenceMeta[confidence]
  return (
    <span className={s.chip} data-confidence={confidence}>
      <Icon size={12} aria-hidden="true" />
      {label}
    </span>
  )
}

function Fold({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.fold} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

interface Target {
  objectiveId: string
  krId: string
}

/** A team goals card: objectives open into key results, a weekly check-in updates a value in place, and a quarter selector steps between quarters. */
export function GoalTracker({
  quarters = sampleGoalQuarters,
  title = 'Company goals',
  quarterId,
  defaultQuarterId,
  onQuarterChange,
  onCheckIn,
  autoPlay,
  className,
}: {
  /** Quarters, oldest first. Seeds the card; saved check-ins update it in place. */
  quarters?: GoalQuarter[]
  /** Card heading. */
  title?: string
  /** Selected quarter id. Pair with onQuarterChange. */
  quarterId?: string
  /** Quarter shown first when uncontrolled. Defaults to the active quarter. */
  defaultQuarterId?: string
  /** Called when the person steps to another quarter. */
  onQuarterChange?: (quarterId: string) => void
  /** Saves a check-in. Throw to show the error with Retry. Simulated when omitted. */
  onCheckIn?: (checkIn: GoalCheckIn, context: { signal: AbortSignal }) => Promise<void> | void
  /** Plays one scripted check-in the first time the card scrolls into view. Off by default. */
  autoPlay?: boolean
  /** Extra class on the card. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const valueField = useRef<HTMLInputElement>(null)
  const krButtons = useRef(new Map<string, HTMLButtonElement>())
  const controller = useRef<AbortController | null>(null)
  const played = useRef(false)
  const inView = useInView(root, { once: true, amount: 0.2 })
  const run = inView || typeof IntersectionObserver === 'undefined'

  const [data, setData] = useState(quarters)
  const [source, setSource] = useState(quarters)
  if (source !== quarters && quarters.map((q) => q.id).join() !== source.map((q) => q.id).join()) {
    setSource(quarters)
    setData(quarters)
  }
  const [internalId, setInternalId] = useState(defaultQuarterId ?? quarters.find((q) => q.status === 'active')?.id ?? quarters[0].id)
  const activeId = quarterId ?? internalId
  const index = Math.max(0, data.findIndex((q) => q.id === activeId))
  const quarter = data[index]
  const [direction, setDirection] = useState(1)
  const [openIds, setOpenIds] = useState<string[]>(() => [quarter.objectives[0]?.id ?? ''])
  const [target, setTarget] = useState<Target | null>(null)
  const [value, setValue] = useState('')
  const [confidence, setConfidence] = useState<GoalConfidence>('on-track')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [deltas, setDeltas] = useState<Record<string, number>>({ success: 31 })
  const [message, setMessage] = useState<{ text: string; simulated: boolean }>({ text: 'Check-in saved', simulated: true })
  const [announce, setAnnounce] = useState('')
  const [lagged, setLagged] = useState('')
  const [saves, setSaves] = useState(0)

  useEffect(() => () => controller.current?.abort(), [])

  const overall = quarter.objectives.length ? Math.round(quarter.objectives.reduce((sum, o) => sum + objectiveProgress(o), 0) / quarter.objectives.length) : 0
  const overallLabel = quarter.status === 'closed' ? 'final' : quarter.status === 'planning' ? '' : 'overall'
  const subtitle = [quarter.meta, quarter.status === 'planning' ? 'Not started' : `${overall}% ${overallLabel}`].filter(Boolean).join(' · ')
  const editable = quarter.status === 'active'

  const step = (by: number) => {
    const next = data[index + by]
    if (!next) return
    setDirection(by)
    setTarget(null)
    if (quarterId === undefined) setInternalId(next.id)
    setOpenIds([next.objectives[0]?.id ?? ''])
    onQuarterChange?.(next.id)
  }

  const toggle = (id: string) => {
    setOpenIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]))
    if (target?.objectiveId === id) setTarget(null)
  }

  const find = (t: Target | null) => {
    const objective = quarter.objectives.find((o) => o.id === t?.objectiveId)
    const kr = objective?.keyResults.find((k) => k.id === t?.krId)
    return objective && kr ? { objective, kr } : null
  }
  const editing = find(target)

  const open = (t: Target) => {
    const found = find(t)
    if (!found || !editable) return
    setTarget(t)
    setValue(String(found.kr.current))
    setConfidence(found.kr.confidence)
    setNote('')
    setFailed(false)
    setInvalid(false)
    setOpenIds((ids) => (ids.includes(t.objectiveId) ? ids : [...ids, t.objectiveId]))
    later(() => {
      valueField.current?.focus()
      valueField.current?.select()
    }, 0)
  }

  const cancel = () => {
    const t = target
    controller.current?.abort()
    setTarget(null)
    setSaving(false)
    if (t) later(() => krButtons.current.get(t.krId)?.focus(), 0)
  }

  const save = async (e?: FormEvent, scripted?: { target: Target; value: number }) => {
    e?.preventDefault()
    const t = scripted?.target ?? target
    const found = find(t)
    if (!t || !found) return
    const next = scripted ? scripted.value : Number.parseFloat(value)
    if (!Number.isFinite(next)) {
      setInvalid(true)
      valueField.current?.focus()
      return
    }
    const checkIn: GoalCheckIn = { quarterId: quarter.id, objectiveId: t.objectiveId, keyResultId: t.krId, value: next, previousValue: found.kr.current, confidence: scripted ? found.kr.confidence : confidence, note: scripted ? '' : note.trim() }
    controller.current?.abort()
    const ctl = new AbortController()
    controller.current = ctl
    setSaving(true)
    setFailed(false)
    try {
      if (onCheckIn) await onCheckIn(checkIn, { signal: ctl.signal })
      else await sleep(reduced ? 0 : 600, ctl.signal)
      if (ctl.signal.aborted) return
      const before = keyResultProgress(found.kr)
      const after = keyResultProgress({ ...found.kr, current: next })
      setData((list) => list.map((q) => (q.id !== quarter.id ? q : { ...q, objectives: q.objectives.map((o) => (o.id !== t.objectiveId ? o : { ...o, keyResults: o.keyResults.map((k) => (k.id === t.krId ? { ...k, current: next, confidence: checkIn.confidence } : k)) })) })))
      setDeltas((d) => ({ ...d, [t.krId]: after - before }))
      setLagged(t.objectiveId)
      later(() => setLagged(''), 1200)
      setMessage({ text: 'Check-in saved', simulated: !onCheckIn })
      setSaves((n) => n + 1)
      const updated = { ...found.objective, keyResults: found.objective.keyResults.map((k) => (k.id === t.krId ? { ...k, current: next } : k)) }
      setAnnounce(`${found.kr.title} is now ${after}%. ${found.objective.title} is ${objectiveProgress(updated)}%.${onCheckIn ? '' : ' Simulated, nothing was sent.'}`)
      setSaving(false)
      setTarget(null)
      later(() => krButtons.current.get(t.krId)?.focus(), 0)
    } catch {
      if (ctl.signal.aborted) return
      setSaving(false)
      setFailed(true)
    }
  }

  // One optional scripted check-in the first time the card is visible. Any input hands control back at once.
  useEffect(() => {
    if (!autoPlay || !run || played.current || reduced) return
    played.current = true
    const kr = quarter.objectives[0]?.keyResults[1]
    if (!kr || !editable) return
    const t = { objectiveId: quarter.objectives[0].id, krId: kr.id }
    const id = window.setTimeout(() => void save(undefined, { target: t, value: Math.min(kr.target, kr.current + (kr.target - kr.start) * 0.1) }), 900)
    return () => window.clearTimeout(id)
    // The script runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, run, reduced])

  const radioKey = (e: KeyboardEvent) => {
    const keys = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']
    if (!keys.includes(e.key)) return
    e.preventDefault()
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    const next = byRank[(rank[confidence] + (forward ? 1 : 2)) % 3]
    setConfidence(next)
    later(() => document.getElementById(`${uid}-${next}`)?.focus(), 0)
  }

  const slide = reduced ? 0 : 8 * direction

  return (
    <section ref={root} className={cx(s.card, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.header}>
        <div className={s.grow}>
          <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
          <p className={s.sub}>{subtitle}</p>
        </div>
        <div className={s.quarters}>
          <Button iconOnly size="sm" variant="ghost" aria-label="Previous quarter" disabled={index === 0} onClick={() => step(-1)}><ChevronLeft size={16} aria-hidden="true" /></Button>
          <span className={s.quarterLabel} aria-live="polite">{quarter.label}</span>
          <Button iconOnly size="sm" variant="ghost" aria-label="Next quarter" disabled={index === data.length - 1} onClick={() => step(1)}><ChevronRight size={16} aria-hidden="true" /></Button>
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false} custom={slide}>
        <motion.div key={quarter.id} custom={slide} className={s.quarter} variants={{ enter: (x: number) => ({ opacity: 0, x }), center: { opacity: 1, x: 0 }, exit: (x: number) => ({ opacity: 0, x: -x }) }} initial="enter" animate="center" exit="exit" transition={reduced ? { duration: 0 } : { duration: duration.fast, ease: easing.standard }}>
          <ul className={s.objectives}>
            {quarter.objectives.map((o) => {
              const pct = objectiveProgress(o)
              const conf = objectiveConfidence(o)
              const expanded = openIds.includes(o.id)
              const bodyId = `${uid}-${o.id}`
              const formOpen = editing?.objective.id === o.id
              return (
                <li key={o.id} className={s.objective}>
                  <button type="button" className={s.head} aria-expanded={expanded} aria-controls={bodyId} onClick={() => toggle(o.id)}>
                    <ChevronDown className={s.chevron} size={16} aria-hidden="true" />
                    <span className={s.headText}>
                      <span className={cx(s.objTitle, s.truncate)}>{o.title}</span>
                      <span className={s.ownerRow}>
                        <img className={s.avatar} src={o.owner.avatar ?? v2Avatar(o.owner.name)} alt="" width="22" height="22" />
                        <span className={cx(s.owner, s.truncate)}>{o.owner.name}</span>
                        <span className={s.dot} aria-hidden="true">·</span>
                        <Chip confidence={conf} />
                      </span>
                    </span>
                    <span className={s.progress}>
                      <span className={s.pct}><InlineCounter value={pct} suffix="%" /></span>
                      <Bar value={pct} confidence={conf} run={run} lag={lagged === o.id} />
                    </span>
                  </button>
                  <Fold open={expanded} id={bodyId}>
                    <div className={s.cell}>
                      <ul className={s.results} data-hidden={formOpen || undefined} inert={formOpen}>
                        {o.keyResults.map((kr) => {
                          const p = keyResultProgress(kr)
                          const delta = deltas[kr.id]
                          return (
                            <li key={kr.id}>
                              <button
                                type="button"
                                ref={(node) => {
                                  if (node) krButtons.current.set(kr.id, node)
                                  else krButtons.current.delete(kr.id)
                                }}
                                className={s.result}
                                disabled={!editable}
                                onClick={() => open({ objectiveId: o.id, krId: kr.id })}
                              >
                                {editable && <span className={s.srOnly}>Open check-in: </span>}                                <span className={s.resultText}>
                                  <span className={cx(s.krTitle, s.truncate)}>{kr.title}</span>
                                  <span className={s.krMeta}>
                                    <Chip confidence={kr.confidence} />
                                    <span className={s.dot} aria-hidden="true">·</span>
                                    <span className={cx(s.values, s.truncate)}>{formatGoalValue(kr, kr.current)} / {formatGoalValue(kr, kr.target)}</span>
                                    {kr.source?.icon && <span className={s.sourceMark} role="img" aria-label={`Synced from ${kr.source.name}`}>{kr.source.icon}</span>}
                                  </span>
                                </span>
                                <span className={s.progress}>
                                  <span className={s.pct}>
                                    {delta !== undefined && delta !== 0 && <span className={s.delta} data-down={delta < 0 || undefined}>{delta > 0 ? '+' : ''}{delta}</span>}
                                    <InlineCounter value={p} suffix="%" />
                                  </span>
                                  <Bar value={p} confidence={kr.confidence} run={run} />
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                      <form className={s.form} data-open={formOpen || undefined} inert={!formOpen} onSubmit={(e) => void save(e)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); cancel() } }} aria-label={editing ? `Check in: ${editing.kr.title}` : 'Check in'}>
                        {editing && formOpen && (
                          <>
                            <p className={s.formTitle}>{editing.kr.title}</p>
                            <div className={s.formGrid}>
                              <label className={s.fieldLabel} htmlFor={`${uid}-value`}>Current value{editing.kr.unit ? ` (${editing.kr.unit.trim()})` : ''}</label>
                              <input ref={valueField} id={`${uid}-value`} className={s.input} type="number" step="any" inputMode="decimal" value={value} aria-invalid={invalid || undefined} onChange={(e) => { setValue(e.target.value); setInvalid(false) }} />
                              <span className={s.fieldLabel} id={`${uid}-conf`}>Confidence</span>
                              <div className={s.radios} role="radiogroup" aria-labelledby={`${uid}-conf`} onKeyDown={radioKey}>
                                {byRank.map((c) => (
                                  <button key={c} id={`${uid}-${c}`} type="button" role="radio" aria-checked={confidence === c} tabIndex={confidence === c ? 0 : -1} className={s.radio} data-confidence={c} onClick={() => setConfidence(c)}>
                                    {confidenceMeta[c].label}
                                  </button>
                                ))}
                              </div>
                              <label className={s.fieldLabel} htmlFor={`${uid}-note`}>Note</label>
                              <input id={`${uid}-note`} className={s.input} type="text" placeholder="What changed this week?" value={note} onChange={(e) => setNote(e.target.value)} />
                            </div>
                            <div className={s.formActions}>
                              <span className={s.formError} role="alert">{invalid ? 'Enter a number.' : failed ? 'Not saved.' : ''}</span>
                              <Button type="button" size="sm" variant="ghost" onClick={cancel}>Cancel</Button>
                              <Button type="submit" size="sm" loading={saving}>{failed ? 'Retry' : 'Save check-in'}</Button>
                            </div>
                          </>
                        )}
                      </form>
                    </div>
                  </Fold>
                </li>
              )
            })}
          </ul>
        </motion.div>
      </AnimatePresence>

      <footer className={s.footer}>
        <span className={s.status}>
          {editable ? (
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={saves} className={s.saved} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                <Check size={14} aria-hidden="true" />
                {message.text}{message.simulated ? ' · simulated' : ''}
              </motion.span>
            </AnimatePresence>
          ) : (
            <span className={s.saved}>{quarter.footnote}</span>
          )}
        </span>
        <Button
          variant="secondary"
          disabled={!editable}
          onClick={() => {
            const o = quarter.objectives.find((x) => openIds.includes(x.id)) ?? quarter.objectives[0]
            if (o?.keyResults[0]) open({ objectiveId: o.id, krId: (target?.objectiveId === o.id ? target.krId : o.keyResults[0].id) })
          }}
        >
          Check in
        </Button>
        <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
      </footer>
    </section>
  )
}
