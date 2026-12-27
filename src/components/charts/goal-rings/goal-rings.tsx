'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { Mountain, RotateCcw, Sparkles, Wrench, type LucideIcon } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import css from './goal-rings.module.css'
import { ChartFrame } from '../core/chart'

export type RingMetric = {
  id: string
  label: string
  unit: string
  goal: number
  /** Any CSS color. Falls back to accent, amber and green. */
  color?: string
  /** Quick add amount. Shows an add button in the header. */
  step?: number
  /** Icon of the quick add button. */
  icon?: LucideIcon
}
export type RingDay = {
  id: string
  /** Full date for assistive technology. */
  label: string
  /** Shown in the day index. */
  short: string
  /** Values keyed by metric id. */
  values: Record<string, number>
}

const sampleMetrics: RingMetric[] = [
  { id: 'trips', label: 'Cabin trips', unit: 'trips', goal: 360, color: 'var(--accent)', step: 20, icon: Mountain },
  { id: 'checks', label: 'Tower checks', unit: 'checks', goal: 14, color: 'var(--series-3)', step: 2, icon: Wrench },
  { id: 'cabins', label: 'Cabins cleaned', unit: 'cabins', goal: 40, color: 'var(--success)', step: 5, icon: Sparkles },
]
const sampleDays: RingDay[] = [
  { id: 'mon', label: 'Monday', short: 'Mon', values: { trips: 372, checks: 14, cabins: 41 } },
  { id: 'tue', label: 'Tuesday', short: 'Tue', values: { trips: 210, checks: 9, cabins: 28 } },
  { id: 'wed', label: 'Wednesday', short: 'Wed', values: { trips: 365, checks: 15, cabins: 44 } },
  { id: 'thu', label: 'Thursday', short: 'Thu', values: { trips: 390, checks: 14, cabins: 40 } },
  { id: 'fri', label: 'Friday', short: 'Fri', values: { trips: 240, checks: 10, cabins: 22 } },
  { id: 'sat', label: 'Saturday', short: 'Sat', values: { trips: 120, checks: 6, cabins: 18 } },
  { id: 'sun', label: 'Sunday', short: 'Sun', values: { trips: 310, checks: 11, cabins: 30 } },
]

const fallback = ['var(--accent)', 'var(--series-3)', 'var(--success)', 'var(--series-2)']
const colorOf = (m: RingMetric, i: number) => m.color ?? fallback[i % fallback.length]
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')

/** One linear track. The fill sweeps to the value, a thin second lap runs along the lower edge past 100%, and a dark marker rides the head. */
function Track({ color, ratio, dim, reduced }: { color: string; ratio: number; dim: boolean; reduced: boolean }) {
  const r = useMotionValue(reduced ? ratio : 0)
  useEffect(() => {
    if (reduced) { r.set(ratio); return }
    const run = animate(r, ratio, transitions.number)
    return () => run.stop()
  }, [ratio, r, reduced])
  const lap1 = useTransform(r, (v) => clamp(v, 0, 1))
  const lap2 = useTransform(r, (v) => clamp(v - 1, 0, 1))
  const head = useTransform(r, (v) => `${(v >= 1 && v % 1 === 0 ? 1 : v % 1) * 100}%`)
  const headOpacity = useTransform(r, (v) => (v > 0.004 ? 1 : 0))
  return (
    <motion.span className={css.track} aria-hidden="true" initial={false} animate={{ opacity: dim ? 0.3 : 1 }} transition={transitions.enter}>
      <motion.span className={css.fill} style={{ background: color, scaleX: lap1 }} />
      <motion.span className={css.lap} style={{ scaleX: lap2 }} />
      <span className={css.cuts} />
      <motion.span className={css.marker} style={{ left: head, opacity: headOpacity }} />
    </motion.span>
  )
}

/** Three hairline bars for one day in the day index. */
function DayBars({ ratios, colors, reduced }: { ratios: number[]; colors: string[]; reduced: boolean }) {
  return (
    <span className={css.mini} aria-hidden="true">
      {ratios.map((v, i) => (
        <span key={i} className={css.miniTrack}>
          <motion.span className={css.miniFill} style={{ background: colors[i] }} initial={false} animate={{ scaleX: clamp(v, 0, 1) }} transition={reduced ? transitions.instant : transitions.number} />
        </span>
      ))}
    </span>
  )
}

/** Daily targets for a cable car depot as a ledger of linear tracks, with a day index in a side column. Fills sweep to each day's value, a second lap runs along the lower edge past 100%, and numbers count to their new amounts. */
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
  label = 'Depot targets',
  className, loading = false, emptyLabel = 'No targets set',
}: {
  /** One track per metric, from the top down. */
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
  /** Called when a target is selected or cleared in the ledger. */
  onFocusedChange?: (metric: string | null) => void
  /** Called when a value on the same day crosses its goal. */
  onRingClose?: (metric: string, day: string) => void
  /** Accessible name of the section. */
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
  const centre = focusMetric && current ? valueOf(current, focusMetric) : overall
  useEffect(() => {
    if (reduced) { total.set(centre); return }
    const run = animate(total, centre, transitions.number)
    return () => run.stop()
  }, [centre, total, reduced])
  const shown = useTransform(total, (v) => fmt(v))

  if (!current) return null
  const pickDay = (id: string) => { if (day === undefined) setInnerDay(id); onDayChange?.(id) }
  const pickFocus = (id: string | null) => { if (focused === undefined) setInnerFocus(id); onFocusedChange?.(id) }
  const add = (m: RingMetric) => {
    const before = valueOf(current, m)
    const after = before + (m.step ?? 0)
    setExtra((e) => ({ ...e, [`${current.id}:${m.id}`]: (e[`${current.id}:${m.id}`] ?? 0) + (m.step ?? 0) }))
    if (before < m.goal && after >= m.goal) onRingClose?.(m.id, current.id)
  }
  const reset = () => setExtra((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`${current.id}:`))))
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = days.length
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (dayIndex + 1) % n : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (dayIndex - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    pickDay(days[next].id)
    e.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')[next]?.focus()
  }

  const quick = metrics.filter((m) => m.step)
  return (
    <ChartFrame loading={loading} shape="rows" empty={metrics.length === 0} message={emptyLabel}><section data-house className={cx(css.root, className)} aria-label={label}>
      <header className={css.head}>
        <h3 className={css.title}>{label}</h3>
        {quick.length > 0 && (
          <div className={css.actions}>
            {quick.map((m) => {
              const Icon = m.icon
              return (
                <button key={m.id} type="button" className={css.chip} aria-label={`Add ${m.step} ${m.unit} to ${m.label}`} onClick={() => add(m)}>
                  {Icon && <Icon size={iconSize.md} aria-hidden="true" />}{m.step} {m.unit}
                </button>
              )
            })}
            <button type="button" className={cx(css.chip, css.reset)} aria-label="Reset day" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></button>
          </div>
        )}
      </header>

      <div className={css.body}>
        <div className={css.week} role="radiogroup" aria-label="Day" onKeyDown={onKey}>
          {days.map((d) => (
            <button key={d.id} type="button" role="radio" aria-checked={d.id === dayId} aria-label={d.label} tabIndex={d.id === dayId ? 0 : -1} className={cx(css.day, d.id === dayId && css.dayOn)} onClick={() => pickDay(d.id)}>
              <span className={css.dayLabel}>{d.short}</span>
              <DayBars ratios={metrics.map((m) => valueOf(d, m) / m.goal)} colors={metrics.map(colorOf)} reduced={reduced} />
            </button>
          ))}
        </div>

        <div className={css.ledger}>
          <div className={css.total} aria-hidden="true">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={focusMetric?.id ?? 'all'} className={css.totalInner} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                <span className={css.big}><motion.span>{shown}</motion.span>{!focusMetric && <span className={css.pct}>%</span>}</span>
                <span className={css.caption}>{focusMetric ? `${focusMetric.unit} of ${focusMetric.label.toLowerCase()} on ${current.label}` : `of daily targets met on ${current.label}`}</span>
              </motion.div>
            </AnimatePresence>
          </div>
          <ul className={css.list}>
            {metrics.map((m, i) => {
              const v = valueOf(current, m)
              const pct = Math.round((v / m.goal) * 100)
              const on = focusId === m.id
              return (
                <li key={m.id}>
                  <button type="button" className={cx(css.row, focusId !== null && !on && css.rowDim)} aria-pressed={on} onClick={() => pickFocus(on ? null : m.id)}>
                    <span className={css.name}>{m.label}</span>
                    <span className={css.percent}>{pct}%</span>
                    <Track color={colorOf(m, i)} ratio={ratios[i]} dim={focusId !== null && !on} reduced={reduced} />
                    <span className={css.sub}>{fmt(v)} of {fmt(m.goal)} {m.unit}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      <span className={css.sr} role="status" aria-live="polite">{`${current.label}: ${overall} percent of daily targets met`}</span>
    </section></ChartFrame>
  )
}
