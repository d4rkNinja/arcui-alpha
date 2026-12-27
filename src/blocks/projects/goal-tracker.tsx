'use client'
import { AnimatePresence, motion, useInView } from 'motion/react'
import { Check, ChevronDown, CircleAlert, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { jobCardMark, rosterMark, turnstileMark } from './goal-tracker-art'
import { Select } from '../../components/inputs/select/select'
import { GlideHighlight } from '../../design-system/motion/indicator'
import s from './goal-tracker.module.css'

export type GoalConfidence = 'on-track' | 'at-risk' | 'off-track'
export type GoalQuarterStatus = 'active' | 'closed' | 'planning'

export interface GoalKeyResult {
  /** Stable id, returned in GoalCheckIn. */
  id: string
  /** What success looks like. */
  title: string
  /** Value when the season began. */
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
  /** Label on the season timeline, such as Autumn 2026. */
  label: string
  /** Active, closed or planning. */
  status: GoalQuarterStatus
  /** First line under the timeline, such as Week 7 of 13. */
  meta?: string
  /** Line shown for closed and planning seasons. */
  footnote?: string
  /** Objectives in this season. */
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
const confidenceMeta: Record<GoalConfidence, { label: string; Icon: LucideIcon }> = {
  'on-track': { label: 'Running to time', Icon: Check },
  'at-risk': { label: 'Running late', Icon: CircleAlert },
  'off-track': { label: 'Held up', Icon: X },
}
const statusWord: Record<GoalQuarterStatus, string> = { active: 'Under way', closed: 'Finished', planning: 'Pencilled in' }

const source = (name: string, src: string) => ({ name, icon: <img src={src} alt="" width="14" height="14" /> })

/** Sample seasons for the Hollowbrook tram museum: finished summer, active autumn, pencilled winter. */
export const sampleGoalQuarters: GoalQuarter[] = [
  {
    id: 'summer-2026', label: 'Summer 2026', status: 'closed', meta: 'Finished Sep 30', footnote: 'This season is finished. The figures are final.',
    objectives: [
      { id: 'summer-loop', title: 'Reopen the Marlow Street passing loop', owner: { name: 'Bram Haldane' }, keyResults: [
        { id: 'summer-rails', title: 'Rail relaid', start: 0, target: 280, current: 244, unit: ' m', confidence: 'at-risk' },
        { id: 'summer-faults', title: 'Open track faults', start: 31, target: 3, current: 9, confidence: 'at-risk' },
      ] },
      { id: 'summer-archive', title: 'Open the archive reading room', owner: { name: 'Odile Prakash' }, keyResults: [
        { id: 'summer-boxes', title: 'Boxes catalogued', start: 0, target: 120, current: 118, confidence: 'on-track' },
        { id: 'summer-opening', title: 'Reading room days opened each month', start: 0, target: 8, current: 5, confidence: 'at-risk' },
      ] },
    ],
  },
  {
    id: 'autumn-2026', label: 'Autumn 2026', status: 'active', meta: 'Week 7 of 13',
    objectives: [
      { id: 'car14', title: 'Return Car 14 to passenger service', owner: { name: 'Bram Haldane' }, keyResults: [
        { id: 'bearings', title: 'Axle bearings overhauled', start: 0, target: 12, current: 9, confidence: 'on-track', source: source('Workshop job cards', jobCardMark) },
        { id: 'paint', title: 'Body paint coats applied', start: 0, target: 6, current: 2, confidence: 'off-track', source: source('Workshop job cards', jobCardMark) },
        { id: 'brakes', title: 'Brake inspections signed off', start: 0, target: 100, current: 45, unit: '%', confidence: 'at-risk' },
      ] },
      { id: 'saturdays', title: 'Fill the Saturday timetable', owner: { name: 'Yusuf Marek' }, keyResults: [
        { id: 'riders', title: 'Riders on Saturdays each month', start: 1000, target: 1800, current: 1320, confidence: 'on-track', source: source('Gate turnstile count', turnstileMark) },
        { id: 'advance', title: 'Tickets bought ahead', start: 25, target: 55, current: 38, unit: '%', confidence: 'at-risk' },
      ] },
      { id: 'crew', title: 'Grow the volunteer crew', owner: { name: 'Tove Lindqvist' }, keyResults: [
        { id: 'conductors', title: 'Trained conductors', start: 9, target: 22, current: 14, confidence: 'at-risk', source: source('Duty roster', rosterMark) },
        { id: 'cover', title: 'Weekday duties with a full crew', start: 50, target: 100, current: 81, unit: '%', confidence: 'on-track', source: source('Duty roster', rosterMark) },
      ] },
    ],
  },
  {
    id: 'winter-2026', label: 'Winter 2026', status: 'planning', meta: 'Starts Dec 1', footnote: 'These targets are pencilled in and may change.',
    objectives: [
      { id: 'winter-lights', title: 'Light the depot for December evenings', owner: { name: 'Yusuf Marek' }, keyResults: [
        { id: 'winter-lamps', title: 'Lanterns restored and wired', start: 0, target: 36, current: 0 },
        { id: 'winter-nights', title: 'Evening runs booked', start: 0, target: 8, current: 0 },
      ].map((k) => ({ confidence: 'on-track' as const, ...k })) },
      { id: 'winter-tickets', title: 'Catalogue the ticket collection', owner: { name: 'Odile Prakash' }, keyResults: [
        { id: 'winter-sets', title: 'Ticket sets photographed', start: 0, target: 400, current: 0 },
        { id: 'winter-volunteers', title: 'Catalogue volunteers', start: 4, target: 10, current: 4 },
      ].map((k) => ({ confidence: 'on-track' as const, ...k })) },
    ],
  },
]

const RING = 18
const CIRC = 2 * Math.PI * RING
const STEPS = 10

/** A progress ring drawn with a stroke that grows from the top. */
function Ring({ value, confidence, run, lag }: { value: number; confidence: GoalConfidence; run: boolean; lag?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.ring}>
      <svg viewBox="0 0 44 44" width="56" height="56" aria-hidden="true" focusable="false">
        <circle className={s.ringTrack} cx="22" cy="22" r={RING} fill="none" />
        <motion.circle
          className={s.ringFill}
          data-confidence={confidence}
          cx="22"
          cy="22"
          r={RING}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={CIRC}
          initial={{ strokeDashoffset: CIRC }}
          animate={{ strokeDashoffset: run ? CIRC * (1 - value / 100) : CIRC }}
          transition={reduced ? transitions.instant : { duration: duration.considered * 2, ease: easing.enter, delay: lag ? duration.exit : 0 }}
        />
      </svg>
      <span className={s.ringText}><InlineCounter value={value} suffix="%" /></span>
    </span>
  )
}

/** One segment per unit when the span is small, otherwise ten segments. */
const segmentCount = (kr: Pick<GoalKeyResult, 'start' | 'target'>) => {
  const span = Math.abs(kr.target - kr.start)
  return Number.isInteger(span) && span >= 2 && span <= 12 ? span : STEPS
}

/** Segments that fill one after another. */
function Steps({ value, count, confidence, run }: { value: number; count: number; confidence: GoalConfidence; run: boolean }) {
  const reduced = useReducedMotion()
  const filled = Math.round(value / (100 / count))
  return (
    <span className={s.steps} style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className={s.step}>
          <motion.span className={s.stepFill} data-confidence={confidence} initial={{ scaleX: 0 }} animate={{ scaleX: run && i < filled ? 1 : 0 }} transition={reduced ? transitions.instant : { duration: duration.fast, ease: easing.enter, delay: run ? i * stagger.item : 0 }} />
        </span>
      ))}
    </span>
  )
}

function Chip({ confidence }: { confidence: GoalConfidence }) {
  const { label, Icon } = confidenceMeta[confidence]
  return (
    <span className={s.chip} data-confidence={confidence}>
      <Icon size={iconSize.xs} aria-hidden="true" />
      {label}
    </span>
  )
}

function Fold({ open, id, children }: { open: boolean; id?: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.fold} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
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

/** A season goals board: a season index down the left edge, then one card per goal with a progress ring, a segmented bar for each key result behind a disclosure, and a check-in button on the card that opens the update form in place. */
export function GoalTracker({
  quarters = sampleGoalQuarters,
  title = 'Museum goals',
  quarterId,
  defaultQuarterId,
  onQuarterChange,
  onCheckIn,
  autoPlay,
  className,
}: {
  /** Seasons, oldest first. Seeds the board; saved updates change it in place. */
  quarters?: GoalQuarter[]
  /** Board heading. */
  title?: string
  /** Selected season id. Pair with onQuarterChange. */
  quarterId?: string
  /** Season shown first when uncontrolled. Defaults to the active season. */
  defaultQuarterId?: string
  /** Called when the person picks another season. */
  onQuarterChange?: (quarterId: string) => void
  /** Saves an update. Throw to show the error with Retry. Simulated when omitted. */
  onCheckIn?: (checkIn: GoalCheckIn, context: { signal: AbortSignal }) => Promise<void> | void
  /** Plays one scripted update the first time the board scrolls into view. Off by default. */
  autoPlay?: boolean
  /** Extra class on the board. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const uid = useId()
  const root = useRef<HTMLElement>(null)
  const valueField = useRef<HTMLInputElement>(null)
  const goalButtons = useRef(new Map<string, HTMLButtonElement>())
  const seasonButtons = useRef(new Map<string, HTMLButtonElement>())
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
  const [direction, setDirection] = useState(1)
  const [openIds, setOpenIds] = useState<string[]>(() => [quarter.objectives[0]?.id ?? ''])
  const [target, setTarget] = useState<Target | null>(null)
  const [value, setValue] = useState('')
  const [confidence, setConfidence] = useState<GoalConfidence>('on-track')
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [invalid, setInvalid] = useState(false)
  const [deltas, setDeltas] = useState<Record<string, number>>({ bearings: 8 })
  const [message, setMessage] = useState<{ text: string; simulated: boolean }>({ text: 'Nothing logged yet', simulated: false })
  const [announce, setAnnounce] = useState('')
  const [lagged, setLagged] = useState('')
  const [saves, setSaves] = useState(0)

  useEffect(() => () => controller.current?.abort(), [])

  const overall = quarter.objectives.length ? Math.round(quarter.objectives.reduce((sum, o) => sum + objectiveProgress(o), 0) / quarter.objectives.length) : 0
  const overallLabel = quarter.status === 'closed' ? 'final' : quarter.status === 'planning' ? '' : 'so far'
  const subtitle = [quarter.meta, quarter.status === 'planning' ? 'Not started' : `${overall}% ${overallLabel}`].filter(Boolean).join(' · ')
  const editable = quarter.status === 'active'

  const pickSeason = (to: number) => {
    const next = data[to]
    if (!next || to === index) return
    setDirection(to > index ? 1 : -1)
    setTarget(null)
    if (quarterId === undefined) setInternalId(next.id)
    setOpenIds([next.objectives[0]?.id ?? ''])
    onQuarterChange?.(next.id)
  }

  const seasonKey = (e: KeyboardEvent, at: number) => {
    const to = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? Math.min(data.length - 1, at + 1) : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? data.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    pickSeason(to)
    later(() => seasonButtons.current.get(data[to].id)?.focus(), 0)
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
    if (t) later(() => goalButtons.current.get(t.objectiveId)?.focus(), 0)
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
      setMessage({ text: `Logged: ${found.kr.title}`, simulated: !onCheckIn })
      setSaves((n) => n + 1)
      const updated = { ...found.objective, keyResults: found.objective.keyResults.map((k) => (k.id === t.krId ? { ...k, current: next } : k)) }
      setAnnounce(`${found.kr.title} is now ${after}%. ${found.objective.title} is ${objectiveProgress(updated)}%.${onCheckIn ? '' : ' Simulated, nothing was sent.'}`)
      setSaving(false)
      setTarget(null)
      later(() => goalButtons.current.get(t.objectiveId)?.focus(), 0)
    } catch {
      if (ctl.signal.aborted) return
      setSaving(false)
      setFailed(true)
    }
  }

  // One optional scripted update the first time the board is visible. Any input hands control back at once.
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

  const pickResult = (krId: string) => {
    if (!target) return
    const next = { objectiveId: target.objectiveId, krId }
    const found = find(next)
    if (!found) return
    setTarget(next)
    setValue(String(found.kr.current))
    setConfidence(found.kr.confidence)
    setInvalid(false)
    setFailed(false)
  }

  const slide = reduced ? 0 : 8 * direction

  return (
    <section ref={root} data-house="" className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.band}>
        <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
        <span className={s.status}>
          {editable ? (
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={saves} className={s.saved} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                {saves > 0 && <Check size={iconSize.sm} aria-hidden="true" />}
                <span className={s.truncate}>{message.text}{message.simulated ? ' (simulated)' : ''}</span>
              </motion.span>
            </AnimatePresence>
          ) : (
            <span className={s.saved}><span className={s.truncate}>Read only</span></span>
          )}
        </span>
      </header>

      <div className={s.layout}>
      <nav className={s.timeline} aria-label="Seasons">
        {data.map((q, i) => (
          <button
            key={q.id}
            ref={(node) => {
              if (node) seasonButtons.current.set(q.id, node)
              else seasonButtons.current.delete(q.id)
            }}
            type="button"
            className={s.season}
            data-status={q.status}
            aria-current={q.id === quarter.id ? 'true' : undefined}
            tabIndex={q.id === quarter.id ? 0 : -1}
            onClick={() => pickSeason(i)}
            onKeyDown={(e) => seasonKey(e, i)}
          >
            <span className={s.dot} aria-hidden="true" />
            <span className={s.seasonLabel}>{q.label}</span>
            <span className={s.seasonStatus}>{statusWord[q.status]}</span>
          </button>
        ))}
      </nav>

      <div className={s.main}>
      <p className={s.sub} aria-live="polite">
        {quarter.label}: {subtitle}
        {!editable && quarter.footnote ? `. ${quarter.footnote}` : ''}
      </p>

      <AnimatePresence mode="wait" initial={false} custom={slide}>
        <motion.div key={quarter.id} custom={slide} className={s.quarter} variants={{ enter: (x: number) => ({ opacity: 0, x }), center: { opacity: 1, x: 0 }, exit: (x: number) => ({ opacity: 0, x: -x }) }} initial="enter" animate="center" exit="exit" transition={reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }}>
          <ul className={s.board}>
            {quarter.objectives.map((o) => {
              const pct = objectiveProgress(o)
              const conf = objectiveConfidence(o)
              const expanded = openIds.includes(o.id)
              const bodyId = `${uid}-${o.id}`
              const formId = `${uid}-form-${o.id}`
              const formOpen = editing?.objective.id === o.id
              return (
                <li key={o.id} className={s.goal}>
                  <div className={s.goalHead}>
                    <Ring value={pct} confidence={conf} run={run} lag={lagged === o.id} />
                    <div className={s.goalText}>
                      <h4 className={s.objTitle}>{o.title}</h4>
                      <span className={s.ownerRow}>
                        <img className={s.avatar} src={o.owner.avatar ?? v2Avatar(o.owner.name)} alt="" width="20" height="20" />
                        <span className={cx(s.owner, s.truncate)}>{o.owner.name}</span>
                      </span>
                      <Chip confidence={conf} />
                    </div>
                  </div>

                  <div className={s.goalActions}>
                    <button type="button" className={s.disclose} aria-expanded={expanded} aria-controls={bodyId} onClick={() => toggle(o.id)}>
                      <ChevronDown className={s.chevron} size={iconSize.md} aria-hidden="true" />
                      Key results ({o.keyResults.length})
                    </button>
                    <Button
                      ref={(node: HTMLButtonElement | null) => {
                        if (node) goalButtons.current.set(o.id, node)
                        else goalButtons.current.delete(o.id)
                      }}
                      variant="secondary"
                      size="sm"
                      disabled={!editable}
                      aria-expanded={editable ? formOpen : undefined}
                      aria-controls={editable ? formId : undefined}
                      aria-label={`Check in on ${o.title}`}
                      onClick={() => (formOpen ? cancel() : open({ objectiveId: o.id, krId: o.keyResults[0]?.id ?? '' }))}
                    >
                      Check in
                    </Button>
                  </div>

                  <Fold open={expanded} id={bodyId}>
                    <ul className={s.results}>
                      <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                      {o.keyResults.map((kr) => {
                        const p = keyResultProgress(kr)
                        const delta = deltas[kr.id]
                        const picked = formOpen && editing?.kr.id === kr.id
                        return (
                          <li key={kr.id} className={s.resultItem} data-picked={picked || undefined}>
                            <button type="button" data-glide-row="" className={s.result} disabled={!editable} onClick={() => open({ objectiveId: o.id, krId: kr.id })}>
                              {editable && <span className={s.srOnly}>Update: </span>}
                              <span className={cx(s.krTitle, s.truncate)}>{kr.title}</span>
                              <span className={s.pct}>
                                {delta !== undefined && delta !== 0 && <span className={s.delta} data-down={delta < 0 || undefined}>{delta > 0 ? '+' : ''}{delta}</span>}
                                <InlineCounter value={p} suffix="%" />
                              </span>
                              <Steps value={p} count={segmentCount(kr)} confidence={kr.confidence} run={run} />
                              <span className={s.krMeta}>
                                <Chip confidence={kr.confidence} />
                                <span className={cx(s.values, s.truncate)}>{formatGoalValue(kr, kr.current)} reached, goal {formatGoalValue(kr, kr.target)}</span>
                                {kr.source?.icon && <span className={s.sourceMark} role="img" aria-label={`Synced from ${kr.source.name}`}>{kr.source.icon}</span>}
                              </span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </Fold>

                  <Fold open={formOpen} id={formId}>
                    {editing && (
                      <form className={s.form} onSubmit={(e) => void save(e)} onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); cancel() } }} aria-label={`Check in: ${editing.kr.title}`}>
                        <div className={s.formGrid}>
                          <div className={s.pickResult}>
                            <Select id={`${uid}-kr-${o.id}`} label="Key result" value={editing.kr.id} onValueChange={pickResult} options={o.keyResults.map((k) => ({ value: k.id, label: k.title }))} />
                          </div>
                          <label className={s.fieldLabel} htmlFor={`${uid}-value`}>Value now{editing.kr.unit ? ` (${editing.kr.unit.trim()})` : ''}</label>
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
                          <input id={`${uid}-note`} className={s.input} type="text" placeholder="What moved in the workshop or on the line?" value={note} onChange={(e) => setNote(e.target.value)} />
                        </div>
                        <div className={s.formActions}>
                          <span className={s.formError} role="alert">{invalid ? 'Type a number.' : failed ? 'The update did not save.' : ''}</span>
                          <Button type="button" size="sm" variant="ghost" onClick={cancel}>Cancel</Button>
                          <Button type="submit" size="sm" loading={saving}>{failed ? 'Retry' : 'Log update'}</Button>
                        </div>
                      </form>
                    )}
                  </Fold>
                </li>
              )
            })}
          </ul>
        </motion.div>
      </AnimatePresence>
      </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}
