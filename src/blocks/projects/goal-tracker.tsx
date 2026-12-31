'use client'
import { AnimatePresence, animate, motion, useInView } from 'motion/react'
import { Check, ChevronLeft, ChevronRight, CircleAlert, CreditCard, Gauge, Headset, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { Input } from '../../components/inputs/input/input'
import { ToggleGroup, ToggleGroupItem } from '../../components/inputs/toggle-group/toggle-group'
import { collapse, swap, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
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
  /** Latest logged value. */
  current: number
  /** Text before the number, such as £. */
  prefix?: string
  /** Text after the number, such as % or m. Do not put "of" here; the card adds its own wording. */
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
  /** Label in the quarter selector, such as Q4 2026. */
  label: string
  /** Active, closed or planning. Only the active quarter takes check-ins. */
  status: GoalQuarterStatus
  /** Line under the title, such as Week 4 of 13. */
  meta?: string
  /** Line in the card footer, such as when the next check-in is due. */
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

/** Progress from start to target as a whole percent. A target below start (minutes, faults) works too. */
export function keyResultProgress(kr: Pick<GoalKeyResult, 'start' | 'target' | 'current'>): number {
  const span = kr.target - kr.start
  return span === 0 ? 0 : Math.round(clampPct(((kr.current - kr.start) / span) * 100))
}

/** Mean progress of an objective's key results. */
export function objectiveProgress(objective: Pick<GoalObjective, 'keyResults'>): number {
  const list = objective.keyResults
  return list.length ? Math.round(list.reduce((sum, kr) => sum + keyResultProgress(kr), 0) / list.length) : 0
}

/** A value in the key result's own units, such as 98.1% or 520 m. */
export function formatGoalValue(kr: Pick<GoalKeyResult, 'prefix' | 'unit' | 'decimals'>, value: number): string {
  return `${kr.prefix ?? ''}${value.toLocaleString('en-US', { minimumFractionDigits: kr.decimals ?? 0, maximumFractionDigits: kr.decimals ?? 0 })}${kr.unit ?? ''}`
}

const rank: Record<GoalConfidence, number> = { 'on-track': 0, 'at-risk': 1, 'off-track': 2 }
const byRank: GoalConfidence[] = ['on-track', 'at-risk', 'off-track']
const objectiveConfidence = (o: GoalObjective): GoalConfidence => byRank[Math.round(o.keyResults.reduce((sum, kr) => sum + rank[kr.confidence], 0) / Math.max(1, o.keyResults.length))] ?? 'on-track'
const confidenceMeta: Record<GoalConfidence, { label: string; tone: BadgeTone; Icon: LucideIcon }> = {
  'on-track': { label: 'On track', tone: 'success', Icon: Check },
  'at-risk': { label: 'At risk', tone: 'warning', Icon: CircleAlert },
  'off-track': { label: 'Off track', tone: 'danger', Icon: X },
}

const source = (name: string, Icon: LucideIcon) => ({ name, icon: <Icon size={iconSize.sm} aria-hidden="true" /> })
const metrics = source('Performance dashboard', Gauge)
const payments = source('Payments', CreditCard)
const helpdesk = source('Help desk', Headset)

/** Sample quarters: a finished Q3, the active Q4 and a planned Q1. */
export const sampleGoalQuarters: GoalQuarter[] = [
  {
    id: 'q3-2026', label: 'Q3 2026', status: 'closed', meta: 'Finished Sep 30', footnote: 'Final scores. This quarter is read only.',
    objectives: [
      { id: 'q3-onboarding', title: 'Get new workspaces to their first report', owner: { name: 'Amara Okafor' }, keyResults: [
        { id: 'q3-first', title: 'Workspaces with a report in week one', start: 30, target: 60, current: 54, unit: '%', confidence: 'on-track' },
        { id: 'q3-setup', title: 'Median setup time', start: 24, target: 10, current: 13, unit: ' min', confidence: 'at-risk' },
      ] },
      { id: 'q3-reliability', title: 'Keep the API dependable', owner: { name: 'Daniel Ferreira' }, keyResults: [
        { id: 'q3-uptime', title: 'Monthly uptime', start: 99.5, target: 99.95, current: 99.93, unit: '%', decimals: 2, confidence: 'on-track', source: metrics },
      ] },
    ],
  },
  {
    id: 'q4-2026', label: 'Q4 2026', status: 'active', meta: 'Week 4 of 13', footnote: 'Next check-in due Friday, Oct 30',
    objectives: [
      { id: 'checkout', title: 'Make checkout fast and dependable', owner: { name: 'Amara Okafor' }, keyResults: [
        { id: 'latency', title: 'Checkout p95 latency', start: 900, target: 400, current: 560, unit: ' ms', confidence: 'on-track', source: metrics },
        { id: 'success', title: 'Payment success rate', start: 96, target: 98.5, current: 98.1, unit: '%', decimals: 1, confidence: 'on-track', source: payments },
        { id: 'upgrade', title: 'Workspaces on one-step upgrade', start: 0, target: 100, current: 40, unit: '%', confidence: 'on-track' },
      ] },
      { id: 'revenue', title: 'Grow self-serve revenue', owner: { name: 'Daniel Ferreira' }, keyResults: [
        { id: 'mrr', title: 'Monthly self-serve revenue', start: 120, target: 200, current: 153, prefix: '$', unit: 'k', confidence: 'at-risk', source: payments },
        { id: 'trial', title: 'Trial to paid conversion', start: 8, target: 12, current: 9.6, unit: '%', decimals: 1, confidence: 'at-risk' },
      ] },
      { id: 'support', title: 'Answer every customer the same day', owner: { name: 'Lena Hoffmann' }, keyResults: [
        { id: 'reply', title: 'Median first reply', start: 6, target: 2, current: 3.4, unit: ' h', decimals: 1, confidence: 'on-track', source: helpdesk },
        { id: 'oneshot', title: 'Tickets solved in one reply', start: 40, target: 60, current: 53, unit: '%', confidence: 'on-track', source: helpdesk },
      ] },
    ],
  },
  {
    id: 'q1-2027', label: 'Q1 2027', status: 'planning', meta: 'Starts Jan 4', footnote: 'Draft targets. Check-ins open when the quarter starts.',
    objectives: [
      { id: 'q1-mobile', title: 'Bring approvals to phones', owner: { name: 'Jonas Weber' }, keyResults: [
        { id: 'q1-approvals', title: 'Approvals made on a phone', start: 0, target: 30, current: 0, unit: '%', confidence: 'on-track' },
      ] },
      { id: 'q1-docs', title: 'Make the docs answer first', owner: { name: 'Priya Raman' }, keyResults: [
        { id: 'q1-deflect', title: 'Searches that end without a ticket', start: 55, target: 75, current: 55, unit: '%', confidence: 'on-track' },
      ] },
    ],
  },
]

/** A thin bar that fills from the left. The number beside it carries the value for assistive technology. */
function Bar({ value, confidence, run }: { value: number; confidence: GoalConfidence; run: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.bar} aria-hidden="true">
      <motion.span className={s.fill} data-confidence={confidence} initial={{ scaleX: 0 }} animate={{ scaleX: run ? value / 100 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
    </span>
  )
}

function Chip({ confidence }: { confidence: GoalConfidence }) {
  const { label, tone, Icon } = confidenceMeta[confidence]
  return <Badge size="sm" tone={tone} icon={<Icon size={iconSize.xs} aria-hidden="true" />}>{label}</Badge>
}

function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.fold} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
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

/** A quarterly goals card: objectives open into key results with owners, confidence and progress. A check-in updates a value, confidence and note in place, and a selector steps between quarters. Saving is simulated unless onCheckIn is passed. */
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
  /** Quarters, oldest first. Seeds the card; saved check-ins change it in place. */
  quarters?: GoalQuarter[]
  /** Card heading. */
  title?: string
  /** Selected quarter id. Pair with onQuarterChange. */
  quarterId?: string
  /** Quarter shown first when uncontrolled. Defaults to the active one. */
  defaultQuarterId?: string
  /** Called when the person picks another quarter. */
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
  const rows = useRef(new Map<string, HTMLButtonElement>())
  const controller = useRef<AbortController | null>(null)
  const played = useRef(false)
  const inView = useInView(root, { once: true, amount: 0.2 })
  const run = inView || typeof IntersectionObserver === 'undefined'

  const [data, setData] = useState(quarters)
  const [seed, setSeed] = useState(quarters)
  if (seed !== quarters && quarters.map((q) => q.id).join() !== seed.map((q) => q.id).join()) {
    setSeed(quarters)
    setData(quarters)
  }
  const [internalId, setInternalId] = useState(defaultQuarterId ?? quarters.find((q) => q.status === 'active')?.id ?? quarters[0].id)
  const activeId = quarterId ?? internalId
  const index = Math.max(0, data.findIndex((q) => q.id === activeId))
  const quarter = data[index]
  const [direction, setDirection] = useState<1 | -1>(1)
  const [openIds, setOpenIds] = useState<string[]>(() => [quarter.objectives[0]?.id ?? ''])
  const [target, setTarget] = useState<Target | null>(null)
  const [value, setValue] = useState('')
  const [confidence, setConfidence] = useState<GoalConfidence>('on-track')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [deltas, setDeltas] = useState<Record<string, number>>({})
  const [logged, setLogged] = useState('')
  const [announce, setAnnounce] = useState('')

  useEffect(() => () => controller.current?.abort(), [])

  // The card eases from the old quarter's height to the new one instead of jumping.
  const boards = useRef<HTMLDivElement>(null)
  const fromHeight = useRef(0)
  useLayoutEffect(() => {
    const node = boards.current
    const from = fromHeight.current
    fromHeight.current = 0
    if (!node || !from || reduced) return
    const run = animate(node, { height: [from, node.scrollHeight] }, transitions.collapse)
    void run.then(() => { node.style.height = '' })
    return () => { run.stop(); node.style.height = '' }
  }, [quarter.id, reduced])

  const overall = quarter.objectives.length ? Math.round(quarter.objectives.reduce((sum, o) => sum + objectiveProgress(o), 0) / quarter.objectives.length) : 0
  const editable = quarter.status === 'active'

  const step = (by: 1 | -1) => {
    const next = data[index + by]
    if (!next) return
    fromHeight.current = boards.current?.offsetHeight ?? 0
    setDirection(by)
    setTarget(null)
    setLogged('')
    if (quarterId === undefined) setInternalId(next.id)
    setOpenIds([next.objectives[0]?.id ?? ''])
    setAnnounce(`${next.label} shown.`)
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
      valueField.current?.focus({ preventScroll: true })
      valueField.current?.select()
    }, 0)
  }

  const cancel = () => {
    const t = target
    controller.current?.abort()
    setTarget(null)
    setSaving(false)
    if (t) rows.current.get(t.krId)?.focus()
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
      setLogged(`Check-in saved for ${found.kr.title.toLowerCase()}${onCheckIn ? '' : ' (simulated)'}`)
      const updated = { ...found.objective, keyResults: found.objective.keyResults.map((k) => (k.id === t.krId ? { ...k, current: next } : k)) }
      setAnnounce(`${found.kr.title} is now ${after}%. ${found.objective.title} is ${objectiveProgress(updated)}%.${onCheckIn ? '' : ' Simulated, nothing was sent.'}`)
      setSaving(false)
      setTarget(null)
      later(() => rows.current.get(t.krId)?.focus({ preventScroll: true }), 0)
    } catch {
      if (ctl.signal.aborted) return
      setSaving(false)
      setFailed(true)
    }
  }

  // One optional scripted check-in the first time the card is visible.
  useEffect(() => {
    if (!autoPlay || !run || played.current || reduced) return
    played.current = true
    const kr = quarter.objectives[0]?.keyResults[0]
    if (!kr || !editable) return
    const t = { objectiveId: quarter.objectives[0].id, krId: kr.id }
    const id = window.setTimeout(() => void save(undefined, { target: t, value: kr.current + (kr.target - kr.start) * 0.1 }), 900)
    return () => window.clearTimeout(id)
    // The script runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, run, reduced])

  const first = quarter.objectives.find((o) => openIds.includes(o.id)) ?? quarter.objectives[0]
  const motionSwap = reduced ? { initial: false as const, transition: transitions.instant } : swap(direction)

  return (
    <section ref={root} data-house="" className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <div className={s.headText}>
          <h2 id={`${uid}-title`} className={s.title}>{title}</h2>
          <p className={s.sub}>
            <span>{quarter.meta}</span>
            {quarter.status !== 'planning' && (
              <span className={s.overall}><AnimatedCounter value={overall} suffix="%" /> {quarter.status === 'closed' ? 'final' : 'overall'}</span>
            )}
          </p>
        </div>
        <div className={s.selector} role="group" aria-label="Quarter">
          <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Previous quarter" disabled={index === 0} onClick={() => step(-1)}><ChevronLeft size={iconSize.md} aria-hidden="true" /></Button>
          <span className={s.quarterLabel}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={quarter.id} {...motionSwap}>{quarter.label}</motion.span>
            </AnimatePresence>
          </span>
          <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Next quarter" disabled={index === data.length - 1} onClick={() => step(1)}><ChevronRight size={iconSize.md} aria-hidden="true" /></Button>
        </div>
      </header>

      <div ref={boards} className={s.boards}>
        <motion.ul key={quarter.id} className={s.board} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : transitions.enter}>
          {quarter.objectives.map((o) => {
            const pct = objectiveProgress(o)
            const conf = objectiveConfidence(o)
            const expanded = openIds.includes(o.id)
            const bodyId = `${uid}-${o.id}`
            return (
              <li key={o.id} className={s.goal}>
                <h3 className={s.goalHeading}>
                  {/* reuse-ok: the whole objective row is one disclosure hit area */}
                  <button type="button" className={s.objective} aria-expanded={expanded} aria-controls={expanded ? bodyId : undefined} onClick={() => toggle(o.id)}>
                    <ChevronRight className={s.chevron} size={iconSize.md} aria-hidden="true" />
                    <span className={s.text}>
                      <span className={s.objTitle}>{o.title}</span>
                      <span className={s.meta}>
                        <img className={s.avatar} src={o.owner.avatar ?? v2Avatar(o.owner.name)} alt="" width="20" height="20" />
                        <span>{o.owner.name}</span>
                        <Chip confidence={conf} />
                      </span>
                    </span>
                    <span className={s.score}>
                      <span className={s.pct}><AnimatedCounter value={pct} suffix="%" /></span>
                      <Bar value={pct} confidence={conf} run={run} />
                    </span>
                  </button>
                </h3>

                <Fold open={expanded} id={bodyId}>
                  <ul className={s.results}>
                    {o.keyResults.map((kr) => {
                      const p = keyResultProgress(kr)
                      const delta = deltas[kr.id]
                      const picked = target?.krId === kr.id && target.objectiveId === o.id
                      return (
                        <li key={kr.id} className={s.item} data-picked={picked || undefined}>
                          {/* reuse-ok: the whole key result row opens its check-in */}
                          <button
                            ref={(node) => {
                              if (node) rows.current.set(kr.id, node)
                              else rows.current.delete(kr.id)
                            }}
                            type="button"
                            className={s.result}
                            disabled={!editable}
                            aria-expanded={editable ? picked : undefined}
                            onClick={() => (picked ? cancel() : open({ objectiveId: o.id, krId: kr.id }))}
                          >
                            <span className={s.text}>
                              <span className={s.krTitle}>{kr.title}</span>
                              <span className={s.meta}>
                                <Chip confidence={kr.confidence} />
                                <span className={s.values}>{formatGoalValue(kr, kr.current)} of {formatGoalValue(kr, kr.target)}</span>
                                {kr.source?.icon && <span className={s.source} role="img" aria-label={`Synced from ${kr.source.name}`}>{kr.source.icon}</span>}
                              </span>
                            </span>
                            <span className={s.score}>
                              <span className={s.pct}>
                                {!!delta && <span className={s.delta} data-down={delta < 0 || undefined}>{delta > 0 ? '+' : ''}{delta}</span>}
                                <AnimatedCounter value={p} suffix="%" />
                              </span>
                              <Bar value={p} confidence={kr.confidence} run={run} />
                            </span>
                          </button>
                          <Fold open={picked}>
                            <form className={s.form} noValidate onSubmit={(e) => void save(e)} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); cancel() } }} aria-label={`Check in: ${kr.title}`}>
                              <Input ref={valueField} label={`Value now${kr.unit ? ` (${kr.unit.trim()})` : ''}`} type="number" step="any" inputMode="decimal" value={value} error={invalid ? 'Type a number.' : undefined} onChange={(e) => { setValue(e.target.value); setInvalid(false) }} />
                              <div className={s.confidence}>
                                <span className={s.fieldLabel} aria-hidden="true">Confidence</span>
                                <ToggleGroup label="Confidence" size="sm" value={confidence} onValueChange={(next) => next && setConfidence(next as GoalConfidence)}>
                                  {byRank.map((c) => <ToggleGroupItem key={c} value={c}>{confidenceMeta[c].label}</ToggleGroupItem>)}
                                </ToggleGroup>
                              </div>
                              <div className={s.note}>
                                <Input label="Note" type="text" placeholder="What changed this week?" value={note} onChange={(e) => setNote(e.target.value)} />
                              </div>
                              <div className={s.formActions}>
                                {failed && <span className={s.formError} role="alert">The check-in did not save.</span>}
                                <Button type="button" size="sm" variant="ghost" onClick={cancel}>Cancel</Button>
                                <Button type="submit" size="sm" loading={saving}>{failed ? 'Retry' : 'Save check-in'}</Button>
                              </div>
                            </form>
                          </Fold>
                        </li>
                      )
                    })}
                  </ul>
                </Fold>
              </li>
            )
          })}
        </motion.ul>
      </div>

      <footer className={s.foot}>
        <p className={s.footnote}>{logged || quarter.footnote}</p>
        {editable && first?.keyResults[0] && (
          <Button type="button" variant="secondary" size="sm" aria-label={`Check in on ${first.title}`} onClick={() => open({ objectiveId: first.id, krId: first.keyResults[0].id })}>Check in</Button>
        )}
      </footer>
      <span className={s.srOnly} role="status">{announce}</span>
    </section>
  )
}
