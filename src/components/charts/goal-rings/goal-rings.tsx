'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'motion/react'
import { Check, GitPullRequest, LifeBuoy, Plus, Rocket, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { pop, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import css from './goal-rings.module.css'
import { ChartState } from '../core/chart'
import { ChartCard, ChartDemo, ChartHeadline } from '../radial-chart/radial-chart-card'

export type RingMetric = {
  id: string
  label: string
  unit: string
  goal: number
  /** Any CSS color. Falls back to accent, amber and green. */
  color?: string
  /** Quick add amount. Shows an add button on the metric row. */
  step?: number
  /** Icon shown beside the metric name. */
  icon?: LucideIcon
}
export type RingDay = {
  id: string
  /** Full date for assistive technology. */
  label: string
  /** Shown in the day strip. */
  short: string
  /** Values keyed by metric id. */
  values: Record<string, number>
}

const sampleMetrics: RingMetric[] = [
  { id: 'tickets', label: 'Tickets resolved', unit: 'tickets', goal: 40, color: 'var(--series-1)', step: 5, icon: LifeBuoy },
  { id: 'reviews', label: 'Pull requests reviewed', unit: 'reviews', goal: 12, color: 'var(--series-3)', step: 2, icon: GitPullRequest },
  { id: 'deploys', label: 'Deploys', unit: 'deploys', goal: 6, color: 'var(--series-2)', step: 1, icon: Rocket },
]
const sampleDays: RingDay[] = [
  { id: 'fri', label: 'Friday, Dec 12', short: 'Fri', values: { tickets: 42, reviews: 12, deploys: 7 } },
  { id: 'sat', label: 'Saturday, Dec 13', short: 'Sat', values: { tickets: 14, reviews: 3, deploys: 1 } },
  { id: 'sun', label: 'Sunday, Dec 14', short: 'Sun', values: { tickets: 11, reviews: 2, deploys: 0 } },
  { id: 'mon', label: 'Monday, Dec 15', short: 'Mon', values: { tickets: 41, reviews: 13, deploys: 6 } },
  { id: 'tue', label: 'Tuesday, Dec 16', short: 'Tue', values: { tickets: 29, reviews: 9, deploys: 4 } },
  { id: 'wed', label: 'Wednesday, Dec 17', short: 'Wed', values: { tickets: 44, reviews: 12, deploys: 5 } },
  { id: 'thu', label: 'Thursday, Dec 18', short: 'Thu', values: { tickets: 35, reviews: 10, deploys: 6 } },
]

const fallback = ['var(--accent)', 'var(--series-3)', 'var(--series-2)', 'var(--series-4)']
const colorOf = (m: RingMetric, i: number) => m.color ?? fallback[i % fallback.length]
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** Ring geometry in a 100 by 100 view box. More than three metrics get thinner rings. */
const geometry = (count: number) => {
  const width = Math.min(10, 34 / Math.max(1, count))
  return { width, radius: (i: number) => 50 - width / 2 - i * (width + 1.6) }
}

/** One ring. The arc sweeps to the value; past 100% a second, darker lap rides on top. */
function Ring({ r, width, color, ratio, dim, reduced }: { r: number; width: number; color: string; ratio: number; dim: boolean; reduced: boolean }) {
  const value = useMotionValue(reduced ? ratio : 0)
  useEffect(() => {
    if (reduced) { value.set(ratio); return }
    const run = animate(value, ratio, transitions.number)
    return () => run.stop()
  }, [ratio, value, reduced])
  const lap1 = useTransform(value, (v) => clamp(v, 0, 1))
  const lap2 = useTransform(value, (v) => clamp(v - 1, 0, 1))
  const on1 = useTransform(value, (v) => (v > 0.004 ? 1 : 0))
  const on2 = useTransform(value, (v) => (v > 1.004 ? 1 : 0))
  return (
    <g className={css.ring} data-dim={dim || undefined} style={{ color }}>
      <circle className={css.ringTrack} cx="50" cy="50" r={r} strokeWidth={width} />
      <motion.circle className={css.ringFill} cx="50" cy="50" r={r} strokeWidth={width} style={{ pathLength: lap1, opacity: on1 }} />
      <motion.circle className={css.ringLap} cx="50" cy="50" r={r} strokeWidth={width} style={{ pathLength: lap2, opacity: on2 }} />
    </g>
  )
}

/** Small static rings for one day in the day strip. */
function MiniRings({ ratios, colors }: { ratios: number[]; colors: string[] }) {
  const { width, radius } = geometry(ratios.length)
  return (
    <svg className={css.mini} viewBox="0 0 100 100" aria-hidden="true">
      {ratios.map((v, i) => (
        <g key={i} style={{ color: colors[i] }}>
          <circle className={css.ringTrack} cx="50" cy="50" r={radius(i)} strokeWidth={width} />
          {v > 0 && <circle className={css.miniFill} cx="50" cy="50" r={radius(i)} strokeWidth={width} pathLength={1} strokeDasharray={`${Math.min(1, v)} 1`} />}
        </g>
      ))}
    </svg>
  )
}

/** Daily goals as concentric rings under a headline score, with a week of small rings to move between days. Arcs sweep to each day's value and a second lap runs past 100%. */
export function GoalRings({
  metrics = sampleMetrics,
  days = sampleDays,
  day,
  defaultDay,
  onDayChange,
  focused,
  defaultFocused = null,
  onFocusedChange,
  onRingClose,
  label = 'Team goals',
  className, loading = false, emptyLabel = 'No goals set yet',
}: {
  /** One ring per metric, from the outside in. */
  metrics?: RingMetric[]
  /** Days with values keyed by metric id. */
  days?: RingDay[]
  /** Controlled selected day id. */
  day?: string
  /** Initial day when uncontrolled. Defaults to the last day. */
  defaultDay?: string
  /** Called when a day is picked. */
  onDayChange?: (day: string) => void
  /** Controlled isolated metric id. */
  focused?: string | null
  /** Initial isolated metric when uncontrolled. */
  defaultFocused?: string | null
  /** Called when a target is selected or cleared. */
  onFocusedChange?: (metric: string | null) => void
  /** Called when a value on the same day crosses its goal. */
  onRingClose?: (metric: string, day: string) => void
  /** The card title. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
  /** Message when there is nothing to draw. */
  emptyLabel?: string
}) {
  const reduced = useReducedMotion()
  const [innerDay, setInnerDay] = useState(defaultDay ?? days[days.length - 1]?.id ?? '')
  const [innerFocus, setInnerFocus] = useState<string | null>(defaultFocused)
  const [extra, setExtra] = useState<Record<string, number>>({})
  const week = useRef<HTMLDivElement>(null)
  const dayId = day ?? innerDay
  const focusId = focused === undefined ? innerFocus : focused
  const dayIndex = Math.max(0, days.findIndex((d) => d.id === dayId))
  const current = days[dayIndex]
  const valueOf = (d: RingDay, m: RingMetric) => (d.values[m.id] ?? 0) + (extra[`${d.id}:${m.id}`] ?? 0)

  const total = useMotionValue(0)
  const metricIndex = metrics.findIndex((m) => m.id === focusId)
  const focusMetric = metricIndex >= 0 ? metrics[metricIndex] : null
  const ratios = current ? metrics.map((m) => valueOf(current, m) / m.goal) : []
  const overall = ratios.length ? Math.round((ratios.reduce((a, v) => a + Math.min(v, 1), 0) / ratios.length) * 100) : 0
  const centre = focusMetric ? Math.round(ratios[metricIndex] * 100) : overall
  useEffect(() => {
    if (reduced) { total.set(centre); return }
    const run = animate(total, centre, transitions.number)
    return () => run.stop()
  }, [centre, total, reduced])
  const shown = useTransform(total, (v) => fmt(v))

  const pickDay = (id: string) => { if (day === undefined) setInnerDay(id); onDayChange?.(id) }
  const pickFocus = (id: string | null) => { if (focused === undefined) setInnerFocus(id); onFocusedChange?.(id) }
  const add = (m: RingMetric) => {
    if (!current) return
    const before = valueOf(current, m)
    const after = before + (m.step ?? 0)
    setExtra((e) => ({ ...e, [`${current.id}:${m.id}`]: (e[`${current.id}:${m.id}`] ?? 0) + (m.step ?? 0) }))
    if (before < m.goal && after >= m.goal) onRingClose?.(m.id, current.id)
  }
  const reset = () => setExtra((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`${current?.id}:`))))
  const added = Object.keys(extra).some((k) => k.startsWith(`${current?.id}:`))
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = days.length
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (dayIndex + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (dayIndex - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    pickDay(days[next].id)
    week.current?.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus()
  }
  const { width, radius } = geometry(metrics.length)
  const empty = !current || metrics.length === 0
  const score = (d: RingDay) => Math.round((metrics.reduce((sum, m) => sum + Math.min(valueOf(d, m) / m.goal, 1), 0) / (metrics.length || 1)) * 100)
  const previous = dayIndex > 0 ? days[dayIndex - 1] : undefined
  const points = !focusMetric && current && previous ? score(current) - score(previous) : null
  const closed = ratios.filter((v) => v >= 1).length
  const value = empty ? 0 : focusMetric ? valueOf(current, focusMetric) : overall

  return (
    <ChartCard
      className={className}
      title={label}
      detail={current?.label}
      actions={<Button size="sm" variant="ghost" disabled={!added || loading} onClick={reset}>Reset day</Button>}
    >
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={value}
        suffix={focusMetric ? '' : '%'}
        unit={focusMetric ? `of ${fmt(focusMetric.goal)} ${focusMetric.unit}` : undefined}
        change={points === null ? null : { change: points, text: `${points > 0 ? '+' : ''}${points} pts` }}
        caption={focusMetric && current ? `${focusMetric.label} on ${current.short}. ${valueOf(current, focusMetric) >= focusMetric.goal ? 'Goal closed' : `${fmt(focusMetric.goal - valueOf(current, focusMetric))} to go`}` : `Of daily goals met, ${previous ? `compared with ${previous.short}` : 'first day on record'}`}
      />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={360} shape="ring" message={emptyLabel} /> : (
        <div className={css.root}>
          <div className={css.main}>
            <div className={css.dial}>
              <svg viewBox="0 0 100 100" aria-hidden="true">
                {metrics.map((m, i) => <Ring key={m.id} r={radius(i)} width={width} color={colorOf(m, i)} ratio={ratios[i]} dim={focusId !== null && focusId !== m.id} reduced={reduced} />)}
              </svg>
              <div className={css.centre} aria-hidden="true">
                <span className={css.big}>{focusMetric ? <><motion.span>{shown}</motion.span>%</> : `${closed}/${metrics.length}`}</span>
                <span className={css.caption}>{focusMetric ? 'of goal' : 'closed'}</span>
              </div>
            </div>

            <ul className={css.list}>
              {metrics.map((m, i) => {
                const v = valueOf(current, m)
                const done = v >= m.goal
                const on = focusId === m.id
                const Icon = m.icon
                return (
                  <li key={m.id} className={css.item} data-on={on || undefined} style={{ color: colorOf(m, i) }}>
                    <button type="button" className={css.row} aria-pressed={on} onClick={() => pickFocus(on ? null : m.id)}>
                      <span className={css.badge} data-done={done || undefined} aria-hidden="true">
                        <AnimatePresence mode="popLayout" initial={false}>
                          <motion.span key={done ? 'done' : 'open'} className={css.glyph} {...pop}>
                            {done ? <Check size={iconSize.md} /> : Icon ? <Icon size={iconSize.md} /> : null}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                      <span className={css.name}>{m.label}<span className={css.srOnly}>, {Math.round((v / m.goal) * 100)} percent</span></span>
                      <span className={css.sub}><span className={css.value}>{fmt(v)}</span> of {fmt(m.goal)} {m.unit}</span>
                    </button>
                    {m.step ? (
                      <Button size="sm" variant="secondary" aria-label={`Add ${m.step} ${m.unit} to ${m.label}`} onClick={() => add(m)}>
                        <Plus size={iconSize.sm} aria-hidden="true" />{m.step}
                      </Button>
                    ) : null}
                  </li>
                )
              })}
            </ul>
          </div>

          <div ref={week} className={css.week} role="radiogroup" aria-label="Day" onKeyDown={onKey}>
            <ElasticIndicator selector='[aria-checked="true"]' className={css.pill} />
            {days.map((d) => (
              <button key={d.id} type="button" role="radio" aria-checked={d.id === dayId} aria-label={d.label} tabIndex={d.id === dayId ? 0 : -1} className={css.day} onClick={() => pickDay(d.id)}>
                <MiniRings ratios={metrics.map((m) => valueOf(d, m) / m.goal)} colors={metrics.map(colorOf)} />
                <span>{d.short}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <span className={css.srOnly} role="status" aria-live="polite">{current ? `${current.label}: ${overall} percent of daily goals met` : ''}</span>
    </ChartCard>
  )
}

/** The goals card with its loading and empty states one click away. */
export function GoalRingsDemo() {
  return (
    <ChartDemo label="Goal rings">
      {({ loading, empty }) => <GoalRings loading={loading} days={empty ? [] : undefined} />}
    </ChartDemo>
  )
}
