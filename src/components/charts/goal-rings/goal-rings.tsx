'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { BookOpen, PenLine, RotateCcw, Timer, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import css from './goal-rings.module.css'

export type RingMetric = {
  id: string
  label: string
  unit: string
  goal: number
  /** Any CSS color. Falls back to accent, amber and green. */
  color?: string
  /** Quick add amount. Shows an add chip under the week picker. */
  step?: number
  /** Icon of the quick add chip. */
  icon?: LucideIcon
}
export type RingDay = {
  id: string
  /** Full date for assistive technology. */
  label: string
  /** Shown under the day. */
  short: string
  /** Values keyed by metric id. */
  values: Record<string, number>
}

const sampleMetrics: RingMetric[] = [
  { id: 'deep', label: 'Deep work', unit: 'min', goal: 180, color: 'var(--accent)', step: 25, icon: Timer },
  { id: 'writing', label: 'Writing', unit: 'words', goal: 1200, color: 'var(--series-3)', step: 250, icon: PenLine },
  { id: 'reading', label: 'Reading', unit: 'pages', goal: 40, color: 'var(--success)', step: 10, icon: BookOpen },
]
const sampleDays: RingDay[] = [
  { id: 'mon', label: 'Monday', short: 'Mon', values: { deep: 190, writing: 1250, reading: 42 } },
  { id: 'tue', label: 'Tuesday', short: 'Tue', values: { deep: 80, writing: 600, reading: 25 } },
  { id: 'wed', label: 'Wednesday', short: 'Wed', values: { deep: 185, writing: 1300, reading: 45 } },
  { id: 'thu', label: 'Thursday', short: 'Thu', values: { deep: 200, writing: 1220, reading: 41 } },
  { id: 'fri', label: 'Friday', short: 'Fri', values: { deep: 95, writing: 700, reading: 18 } },
  { id: 'sat', label: 'Saturday', short: 'Sat', values: { deep: 70, writing: 500, reading: 15 } },
  { id: 'sun', label: 'Sunday', short: 'Sun', values: { deep: 130, writing: 940, reading: 22 } },
]

const fallback = ['var(--accent)', 'var(--series-3)', 'var(--success)', 'var(--series-2)']
const colorOf = (m: RingMetric, i: number) => m.color ?? fallback[i % fallback.length]
const fmt = (n: number) => Math.round(n).toLocaleString('en-US')
const TICKS = 60
const TICK = 13
const TICK_W = 2.4
const MID = 100

/** One ring of ticks. Ticks light up clockwise to the value, a second lap traces the inner edge, and a dark tick marks the head. */
function Ring({ color, radius, ratio, dim, uid, reduced }: { color: string; radius: number; ratio: number; dim: boolean; uid: string; reduced: boolean }) {
  const r = useMotionValue(reduced ? ratio : 0)
  useEffect(() => {
    if (reduced) { r.set(ratio); return }
    const run = animate(r, ratio, transitions.number)
    return () => run.stop()
  }, [ratio, r, reduced])
  const lap1 = useTransform(r, (v) => clamp(v, 0, 1))
  const lap2 = useTransform(r, (v) => clamp(v - 1, 0, 1))
  const head = useTransform(r, (v) => (v >= 1 && v % 1 === 0 ? 360 : (v % 1) * 360))
  const headOpacity = useTransform(r, (v) => (v > 0.004 ? 1 : 0))
  const spacing = (2 * Math.PI * radius) / TICKS
  const inner = radius - TICK / 2 - 3
  const innerSpacing = (2 * Math.PI * inner) / TICKS
  const dash = `${TICK_W} ${spacing - TICK_W}`
  const dash2 = `${TICK_W} ${innerSpacing - TICK_W}`
  return (
    <motion.g initial={false} animate={{ opacity: dim ? 0.22 : 1 }} transition={transitions.enter}>
      <defs>
        <mask id={`${uid}-a`} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
          <motion.circle cx={MID} cy={MID} r={radius} fill="none" stroke="white" strokeWidth={TICK + 4} transform={`rotate(-90 ${MID} ${MID})`} style={{ pathLength: lap1 }} />
        </mask>
        <mask id={`${uid}-b`} maskUnits="userSpaceOnUse" x="0" y="0" width="200" height="200">
          <motion.circle cx={MID} cy={MID} r={inner} fill="none" stroke="white" strokeWidth={6} transform={`rotate(-90 ${MID} ${MID})`} style={{ pathLength: lap2 }} />
        </mask>
      </defs>
      <circle cx={MID} cy={MID} r={radius} fill="none" stroke="var(--control-track)" strokeWidth={TICK} strokeDasharray={dash} transform={`rotate(-90 ${MID} ${MID})`} />
      <g mask={`url(#${uid}-a)`}>
        <circle cx={MID} cy={MID} r={radius} fill="none" stroke={color} strokeWidth={TICK} strokeDasharray={dash} transform={`rotate(-90 ${MID} ${MID})`} />
      </g>
      <g mask={`url(#${uid}-b)`}>
        <circle cx={MID} cy={MID} r={inner} fill="none" stroke="var(--foreground)" strokeWidth={4} strokeDasharray={dash2} transform={`rotate(-90 ${MID} ${MID})`} />
      </g>
      <motion.g style={{ rotate: head, opacity: headOpacity, transformOrigin: `${MID}px ${MID}px` }}>
        <rect x={MID - TICK_W / 2 - 0.4} y={MID - radius - TICK / 2} width={TICK_W + 0.8} height={TICK} rx={1} fill="var(--foreground)" />
      </motion.g>
    </motion.g>
  )
}

/** Small concentric rings for one day in the week picker. */
function DayRings({ ratios, colors, reduced }: { ratios: number[]; colors: string[]; reduced: boolean }) {
  return (
    <svg className={css.mini} viewBox="0 0 32 32" aria-hidden="true">
      {ratios.map((v, i) => {
        const radius = 13 - i * 4
        return (
          <g key={i} transform="rotate(-90 16 16)">
            <circle cx="16" cy="16" r={radius} fill="none" stroke="var(--control-track)" strokeWidth="2.4" />
            <motion.circle cx="16" cy="16" r={radius} fill="none" stroke={colors[i]} strokeWidth="2.4" strokeLinecap="round" initial={false} animate={{ pathLength: clamp(v, 0, 1), opacity: v > 0.01 ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.number} />
          </g>
        )
      })}
    </svg>
  )
}

/** Daily goals drawn as concentric tick rings. Arcs sweep to each day's value, a second lap traces the inside edge past 100%, and numbers count to their new amounts. */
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
  label = 'Activity',
  className,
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
  /** Called when a goal is selected or cleared from the legend. */
  onFocusedChange?: (metric: string | null) => void
  /** Called when a value on the same day crosses its goal. */
  onRingClose?: (metric: string, day: string) => void
  /** Accessible name of the section. */
  label?: string
  /** Extra class on the root. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const uid = useId().replace(/:/g, '')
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

  const summary = metrics.map((m) => `${m.label} ${Math.round((valueOf(current, m) / m.goal) * 100)} percent`).join(', ')
  const quick = metrics.filter((m) => m.step)
  return (
    <section className={cx(css.root, className)} aria-label={label}>
      <div className={css.top}>
        <div className={css.rings}>
          <svg viewBox="0 0 200 200" className={css.svg} role="img" aria-label={`${current.label}: ${summary}`}>
            {metrics.map((m, i) => (
              <Ring key={m.id} uid={`${uid}-${i}`} color={colorOf(m, i)} radius={96 - i * 18} ratio={ratios[i]} dim={focusId !== null && focusId !== m.id} reduced={reduced} />
            ))}
          </svg>
          <div className={css.centre} aria-hidden="true">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={focusMetric?.id ?? 'all'} className={css.centreInner} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                <span className={css.big}><motion.span>{shown}</motion.span>{!focusMetric && <span className={css.pct}>%</span>}</span>
                <span className={css.caption}>{focusMetric ? `${focusMetric.unit} ${focusMetric.label.toLowerCase()}` : 'of goals'}</span>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
        <ul className={css.legend}>
          {metrics.map((m, i) => {
            const v = valueOf(current, m)
            const pct = Math.round((v / m.goal) * 100)
            const on = focusId === m.id
            return (
              <li key={m.id}>
                <button type="button" className={cx(css.row, focusId !== null && !on && css.rowDim)} aria-pressed={on} onClick={() => pickFocus(on ? null : m.id)}>
                  <span className={css.bar} style={{ background: colorOf(m, i) }} aria-hidden="true" />
                  <span className={css.rowText}><span className={css.name}>{m.label}</span><span className={css.sub}>{fmt(v)} / {fmt(m.goal)} {m.unit}</span></span>
                  <span className={css.percent}>{pct}%</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>

      <div className={css.week} role="radiogroup" aria-label="Day" onKeyDown={onKey}>
        {days.map((d) => (
          <button key={d.id} type="button" role="radio" aria-checked={d.id === dayId} aria-label={d.label} tabIndex={d.id === dayId ? 0 : -1} className={cx(css.day, d.id === dayId && css.dayOn)} onClick={() => pickDay(d.id)}>
            <DayRings ratios={metrics.map((m) => valueOf(d, m) / m.goal)} colors={metrics.map(colorOf)} reduced={reduced} />
            <span className={css.dayLabel}>{d.short}</span>
          </button>
        ))}
      </div>

      {quick.length > 0 && (
        <div className={css.chips}>
          {quick.map((m) => {
            const Icon = m.icon
            return (
              <button key={m.id} type="button" className={css.chip} aria-label={`Add ${m.step} ${m.unit} to ${m.label}`} onClick={() => add(m)}>
                {Icon && <Icon size={16} aria-hidden="true" />}{m.step} {m.unit}
              </button>
            )
          })}
          <button type="button" className={cx(css.chip, css.reset)} aria-label="Reset day" onClick={reset}><RotateCcw size={16} aria-hidden="true" /></button>
        </div>
      )}
      <span className={css.sr} role="status" aria-live="polite">{`${current.label}: ${overall} percent of goals`}</span>
    </section>
  )
}
