'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { Moon, RotateCcw, Sparkles, Sun } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import styles from './timezone-planner.module.css'

/** A studio on the ledger. The type keeps its original name so existing imports still work. */
export interface DialCity {
  /** Stable id. */
  id: string
  /** Studio name shown in the ledger and the readout. */
  name: string
  /** Two or three letters that tag the studio's lane. */
  code: string
  /** Minutes from UTC, in steps of 15. */
  offset: number
}

const sample: DialCity[] = [
  { id: 'porto', name: 'Porto kiln house', code: 'POR', offset: 0 },
  { id: 'osaka', name: 'Osaka clay loft', code: 'OSA', offset: 540 },
  { id: 'denver', name: 'Denver wheelworks', code: 'DEN', offset: -420 },
  { id: 'auckland', name: 'Auckland bay studio', code: 'AKL', offset: 780 },
]

export interface TimezonePlannerProps {
  /** Two to five studios. Each lane shows that studio's open hours against the host studio's day. */
  cities?: DialCity[]
  /** Controlled time in UTC minutes from midnight on the reference day. May leave 0 to 1439 to reach adjacent days. */
  value?: number
  /** Initial time (UTC minutes) when uncontrolled. The default is 10:00 UTC, which is 10:00 AM in Porto. */
  defaultValue?: number
  /** Fires with the new time as soon as the marker is released or stepped. */
  onValueChange?: (value: number) => void
  /** Controlled id of the host studio whose day the ruler reads in. Defaults to the first studio. */
  homeId?: string
  /** Initial host studio when uncontrolled. */
  defaultHomeId?: string
  /** Called when a studio is picked as host from the ledger. */
  onHomeChange?: (id: string) => void
  /** Earliest time in UTC minutes. */
  min?: number
  /** Latest time in UTC minutes. */
  max?: number
  /** Weekday of the reference day in UTC, 0 for Sunday. The default is Monday. */
  weekday?: number
  /** Clock for the readout: 12 reads 9:30 AM, 24 reads 09:30. */
  hourCycle?: 12 | 24
  /** Local open hours in minutes from midnight, drawn as a bar in every lane. */
  workingHours?: [start: number, end: number]
  /** Accessible name of the time ruler. */
  label?: string
  /** Class on the root element. */
  className?: string
}

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const mod = (n: number, m: number) => ((n % m) + m) % m
const snap = (m: number) => Math.round(m / 15) * 15

function clock(minutes: number, cycle: 12 | 24) {
  const m = mod(minutes, 1440)
  const h = Math.floor(m / 60)
  const mm = String(m % 60).padStart(2, '0')
  if (cycle === 24) return { time: `${String(h).padStart(2, '0')}:${mm}`, suffix: '' }
  return { time: `${h % 12 || 12}:${mm}`, suffix: h < 12 ? 'AM' : 'PM' }
}
function utcLabel(offset: number) {
  const abs = Math.abs(offset)
  const h = Math.floor(abs / 60)
  const m = abs % 60
  return `UTC${offset < 0 ? '−' : '+'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`
}
function diffLabel(delta: number) {
  if (delta === 0) return 'Same clock'
  const h = Math.abs(delta) / 60
  return `${Number.isInteger(h) ? h : h.toFixed(1)} h ${delta < 0 ? 'behind' : 'ahead'} the host`
}
function hourLabel(hour: number, cycle: 12 | 24) {
  if (cycle === 24) return `${String(hour).padStart(2, '0')}:00`
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`
}

/** Open hours of one studio, placed on the host day. A bar that crosses midnight is split in two. */
function laneSegments(start: number, end: number, shift: number) {
  const length = end > start ? end - start : end + 1440 - start
  const from = mod(start + shift, 1440)
  const first = Math.min(length, 1440 - from)
  const segments = [{ left: (from / 1440) * 100, width: (first / 1440) * 100 }]
  if (length > first) segments.push({ left: 0, width: ((length - first) / 1440) * 100 })
  return segments
}

function Roll({ text, dir, reduced }: { text: string; dir: number; reduced: boolean }) {
  return (
    <span className={styles.roll} aria-hidden="true">
      {text.split('').map((ch, i) => (
        <span key={i} className={styles.slot}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span
              key={ch}
              className={styles.digit}
              initial={reduced ? { opacity: 0 } : { opacity: 0, y: dir * 24 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, y: dir * -24 }}
              transition={transitions.spring}
            >
              {ch}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </span>
  )
}

/** A shared ruler for planning one moment across studios in different time zones. Each studio gets a lane with its open hours, and one marker crosses all of them. */
export function TimezonePlanner({
  cities = sample,
  value,
  defaultValue = 600,
  onValueChange,
  homeId,
  defaultHomeId,
  onHomeChange,
  min = -Infinity,
  max = Infinity,
  weekday = 1,
  hourCycle = 12,
  workingHours = [540, 1080],
  label = 'Session time',
  className,
}: TimezonePlannerProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(defaultValue)
  const [innerHome, setInnerHome] = useState(defaultHomeId ?? cities[0]?.id ?? '')
  const current = value ?? inner
  const homeKey = homeId ?? innerHome
  const home = cities.find((c) => c.id === homeKey) ?? cities[0]
  const homeOffset = home?.offset ?? 0
  const dir = useRef(1)
  const [note, setNote] = useState('')
  const shown = useMotionValue(current)
  const ruler = useRef<HTMLDivElement>(null)
  const markerLeft = useTransform(shown, (v) => `${(mod(v + homeOffset, 1440) / 1440) * 100}%`)

  useEffect(() => {
    if (reduced) shown.set(current)
    else {
      const controls = animate(shown, current, transitions.press)
      return () => controls.stop()
    }
  }, [current, reduced, shown])

  const commit = useCallback(
    (next: number) => {
      const clamped = Math.min(max, Math.max(min, snap(next)))
      if (clamped === current) return
      dir.current = clamped > current ? 1 : -1
      if (value === undefined) setInner(clamped)
      onValueChange?.(clamped)
    },
    [current, max, min, onValueChange, value],
  )

  if (!home) return null
  const homeLocal = current + home.offset
  const rows = cities.map((c) => {
    const local = current + c.offset
    const m = mod(local, 1440)
    const [s, e] = workingHours
    const working = e > s ? m >= s && m < e : m >= s || m < e
    const shift = Math.floor(local / 1440) - Math.floor(homeLocal / 1440)
    return { city: c, local, m, working, shift }
  })
  const open = rows.filter((r) => r.working).length
  const dayName = days[mod(weekday + Math.floor(homeLocal / 1440), 7)]
  const readout = clock(homeLocal, hourCycle)
  const homeMinutes = mod(homeLocal, 1440)
  const [band0, band1] = workingHours

  const chooseHome = (id: string) => {
    if (id === home.id) return
    if (homeId === undefined) setInnerHome(id)
    onHomeChange?.(id)
  }

  const fromPointer = (clientX: number) => {
    const rect = ruler.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
    commit(current + (ratio * 1439 - homeMinutes))
  }
  const onPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    fromPointer(e.clientX)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e.clientX)
  }
  const drag = { onPointerDown, onPointerMove }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[e.key]
    if (step !== undefined) {
      e.preventDefault()
      commit(current + step)
    } else if (e.key === 'Home') {
      e.preventDefault()
      commit(current - homeMinutes)
    } else if (e.key === 'End') {
      e.preventDefault()
      commit(current - homeMinutes + 1425)
    }
  }

  const findOverlap = () => {
    let best = current
    let bestCount = -1
    for (let t = 0; t < 1440; t += 15) {
      const count = cities.filter((c) => {
        const m = mod(t + c.offset, 1440)
        const [s, e] = workingHours
        return e > s ? m >= s && m < e : m >= s || m < e
      }).length
      const distance = Math.abs(mod(t - current + 720, 1440) - 720)
      const bestDistance = Math.abs(mod(best - current + 720, 1440) - 720)
      if (count > bestCount || (count === bestCount && distance < bestDistance)) {
        best = t
        bestCount = count
      }
    }
    const delta = mod(best - current + 720, 1440) - 720
    commit(current + delta)
    setNote(`Best shared hour: ${bestCount} of ${cities.length} studios open`)
  }
  const reset = () => {
    setNote('')
    if (homeId === undefined) setInnerHome(defaultHomeId ?? cities[0]?.id ?? '')
    commit(defaultValue)
  }

  const valueText = `${readout.time} ${readout.suffix} ${dayName} in ${home.name}`.replace('  ', ' ')

  return (
    <section className={cx(styles.root, className)} data-house aria-label={`${label} planner`}>
      <header className={styles.head}>
        <h2 className={styles.title}>Throw-along planner</h2>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={findOverlap}>
            <Sparkles size={iconSize.md} aria-hidden="true" /> Find shared hours
          </button>
          <button type="button" className={styles.ghost} onClick={reset}>
            <RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset
          </button>
        </div>
      </header>

      <div className={styles.summary}>
        <p className={styles.host}>
          {dayName} at {home.name}
        </p>
        <p className={styles.time} aria-hidden="true">
          <Roll text={readout.time} dir={dir.current} reduced={reduced} />
          {readout.suffix && <span className={styles.suffix}>{readout.suffix}</span>}
        </p>
        <p className={styles.count} role="status" aria-live="polite">
          {note || `${open} of ${cities.length} studios open`}
        </p>
      </div>

      <div className={styles.ledger}>
        <div className={styles.axisRow}>
          <div
            ref={ruler}
            className={styles.ruler}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={1439}
            aria-valuenow={homeMinutes}
            aria-valuetext={valueText}
            onKeyDown={onKey}
            {...drag}
          >
            {[0, 6, 12, 18].map((h) => (
              <span key={h} className={styles.tickLabel} data-edge={h === 0 || undefined} style={{ left: `${(h / 24) * 100}%` }} aria-hidden="true">
                {hourLabel(h, hourCycle)}
              </span>
            ))}
            <motion.span className={styles.handle} style={{ left: markerLeft }} aria-hidden="true" />
          </div>
        </div>
        <ul className={styles.list}>
          {rows.map((r) => {
            const isHome = r.city.id === home.id
            const daylight = r.m >= 360 && r.m < 1080
            const t = clock(r.local, hourCycle)
            const shift = home.offset - r.city.offset
            return (
              <li key={r.city.id} className={styles.li} data-active={isHome || undefined}>
                <button type="button" className={styles.row} aria-pressed={isHome} onClick={() => chooseHome(r.city.id)}>
                  {isHome && <motion.span layoutId="studio-host" className={styles.rail} transition={reduced ? { duration: 0 } : transitions.layout} />}
                  <span className={cx(styles.icon, r.working && styles.work)}>{daylight ? <Sun size={iconSize.md} aria-hidden="true" /> : <Moon size={iconSize.md} aria-hidden="true" />}</span>
                  <span className={styles.who}>
                    <span className={styles.name}>
                      {r.city.name} <span className={styles.tag}>{r.city.code}</span>
                    </span>
                    <span className={styles.sub}>{isHome ? `Host · ${utcLabel(r.city.offset)}` : `${utcLabel(r.city.offset)} · ${diffLabel(r.city.offset - home.offset)}`}</span>
                  </span>
                  {r.shift !== 0 && (
                    <span className={styles.chip}>
                      {r.shift > 0 ? '+' : '−'}
                      {Math.abs(r.shift)} day
                    </span>
                  )}
                  <span className={styles.clock}>
                    {t.time}
                    {t.suffix && <span className={styles.suffix}>{t.suffix}</span>}
                  </span>
                </button>
                <div className={styles.lane} data-working={r.working || undefined} aria-hidden="true" {...drag}>
                  {laneSegments(band0, band1, shift).map((s, i) => (
                    <span key={i} className={styles.open} style={{ left: `${s.left}%`, width: `${s.width}%` }} />
                  ))}
                  <motion.span className={styles.marker} style={{ left: markerLeft }} />
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}
