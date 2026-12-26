'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { Moon, RotateCcw, Sparkles, Sun } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import styles from './timezone-planner.module.css'

/** A city on the dial. */
export interface DialCity {
  /** Stable id. */
  id: string
  /** Full name shown in the list and the center readout. */
  name: string
  /** Two or three letters drawn beside the city on the dial. */
  code: string
  /** Minutes from UTC, in steps of 15. */
  offset: number
}

const sample: DialCity[] = [
  { id: 'nyc', name: 'New York', code: 'NYC', offset: -240 },
  { id: 'sf', name: 'San Francisco', code: 'SF', offset: -420 },
  { id: 'lon', name: 'London', code: 'LON', offset: 60 },
  { id: 'tyo', name: 'Tokyo', code: 'TYO', offset: 540 },
]

export interface TimezonePlannerProps {
  /** Two to five cities. Each rides the dial at its own local time. */
  cities?: DialCity[]
  /** Controlled time in UTC minutes from midnight on the reference day. May leave 0 to 1439 to reach adjacent days. */
  value?: number
  /** Initial time (UTC minutes) when uncontrolled. The default is 21:00 UTC, which is 5:00 PM in New York. */
  defaultValue?: number
  /** Fires with the destination as soon as the dial is released or stepped. */
  onValueChange?: (value: number) => void
  /** Controlled id of the city the dial reads in. Defaults to the first city. */
  homeId?: string
  /** Initial home city when uncontrolled. */
  defaultHomeId?: string
  /** Called when a city is chosen from the list. */
  onHomeChange?: (id: string) => void
  /** Earliest time in UTC minutes. */
  min?: number
  /** Latest time in UTC minutes. */
  max?: number
  /** Weekday of the reference day in UTC, 0 for Sunday. The default is Monday. */
  weekday?: number
  /** Clock for the readout: 12 reads 9:30 AM, 24 reads 09:30. */
  hourCycle?: 12 | 24
  /** Local working hours in minutes from midnight, drawn as a band on the dial. */
  workingHours?: [start: number, end: number]
  /** Accessible name of the dial. */
  label?: string
  /** Class on the root element. */
  className?: string
}

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const C = 140
const KNOB_R = 101
const RING_R = [82, 73, 64, 56, 48]
const mod = (n: number, m: number) => ((n % m) + m) % m
const point = (deg: number, r: number) => [C + r * Math.sin((deg * Math.PI) / 180), C - r * Math.cos((deg * Math.PI) / 180)] as const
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
  if (delta === 0) return 'Same time'
  const h = Math.abs(delta) / 60
  return `${Number.isInteger(h) ? h : h.toFixed(1)} h ${delta < 0 ? 'behind' : 'ahead'}`
}

function bandPath(start: number, end: number, outer: number, inner: number) {
  const a0 = (start - 720) / 4
  const a1 = (end <= start ? end + 1440 : end) / 4 - 180
  const large = a1 - a0 > 180 ? 1 : 0
  const [ox0, oy0] = point(a0, outer)
  const [ox1, oy1] = point(a1, outer)
  const [ix1, iy1] = point(a1, inner)
  const [ix0, iy0] = point(a0, inner)
  return `M${ox0} ${oy0}A${outer} ${outer} 0 ${large} 1 ${ox1} ${oy1}L${ix1} ${iy1}A${inner} ${inner} 0 ${large} 0 ${ix0} ${iy0}Z`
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

function CityMark({ city, home, shown, working, local, reduced, ring }: { city: DialCity; home: boolean; shown: MotionValue<number>; working: boolean; local: number; reduced: boolean; ring: number }) {
  const angle = useTransform(shown, (v) => (v + city.offset - 720) / 4)
  const radius = useMotionValue(home ? KNOB_R : ring)
  useEffect(() => {
    if (reduced) radius.set(home ? KNOB_R : ring)
    else {
      const controls = animate(radius, home ? KNOB_R : ring, transitions.spring)
      return () => controls.stop()
    }
  }, [home, ring, radius, reduced])
  const x = useTransform([angle, radius], ([a, r]: number[]) => point(a, r)[0])
  const y = useTransform([angle, radius], ([a, r]: number[]) => point(a, r)[1])
  const lx = useTransform([angle, radius], ([a, r]: number[]) => point(a, r - 15)[0])
  const ly = useTransform([angle, radius], ([a, r]: number[]) => point(a, r - 15)[1])
  const x1 = useTransform(angle, (a) => point(a, 54)[0])
  const y1 = useTransform(angle, (a) => point(a, 54)[1])
  const day = local >= 360 && local < 1080
  return (
    <>
      <motion.line className={styles.spoke} x1={x1} y1={y1} x2={x} y2={y} animate={{ opacity: home ? 1 : 0 }} transition={transitions.enter} />
      <motion.g style={{ x: lx, y: ly }} animate={{ opacity: home ? 0 : 1 }} transition={transitions.enter}>
        <text className={styles.code} textAnchor="middle" dominantBaseline="middle">{city.code}</text>
      </motion.g>
      <motion.g style={{ x, y }}>
        <motion.circle className={cx(styles.mark, home && styles.knob)} data-working={working || undefined} cx={0} cy={0} animate={{ r: home ? 15 : 5 }} transition={reduced ? { duration: 0 } : transitions.spring} />
        <AnimatePresence initial={false}>
          {home && (
            <motion.g key={day ? 'sun' : 'moon'} className={styles.glyph} initial={reduced ? { opacity: 0 } : { opacity: 0, rotate: -70 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              {day ? <Sun x={-8} y={-8} size={16} /> : <Moon x={-8} y={-8} size={16} />}
            </motion.g>
          )}
        </AnimatePresence>
      </motion.g>
    </>
  )
}

/** A 24 hour rotary dial for planning a moment across time zones. Every city rides the dial at its own local time and a shaded band marks working hours. */
export function TimezonePlanner({
  cities = sample,
  value,
  defaultValue = 1260,
  onValueChange,
  homeId,
  defaultHomeId,
  onHomeChange,
  min = -Infinity,
  max = Infinity,
  weekday = 1,
  hourCycle = 12,
  workingHours = [540, 1080],
  label = 'Time',
  className,
}: TimezonePlannerProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(defaultValue)
  const [innerHome, setInnerHome] = useState(defaultHomeId ?? cities[0]?.id ?? '')
  const current = value ?? inner
  const homeKey = homeId ?? innerHome
  const home = cities.find((c) => c.id === homeKey) ?? cities[0]
  const dir = useRef(1)
  const [note, setNote] = useState('')
  const shown = useMotionValue(current)
  const face = useRef<HTMLDivElement>(null)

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
  let ringIndex = 0
  const rows = cities.map((c) => {
    const local = current + c.offset
    const m = mod(local, 1440)
    const [s, e] = workingHours
    const working = e > s ? m >= s && m < e : m >= s || m < e
    const shift = Math.floor(local / 1440) - Math.floor(homeLocal / 1440)
    const ring = c.id === home.id ? KNOB_R : (RING_R[ringIndex++] ?? RING_R[RING_R.length - 1])
    return { city: c, local, m, working, shift, ring }
  })
  const atWork = rows.filter((r) => r.working).length
  const dayName = days[mod(weekday + Math.floor(homeLocal / 1440), 7)]
  const readout = clock(homeLocal, hourCycle)
  const homeMinutes = mod(homeLocal, 1440)

  const chooseHome = (id: string) => {
    if (id === home.id) return
    if (homeId === undefined) setInnerHome(id)
    onHomeChange?.(id)
  }

  const fromPointer = (e: ReactPointerEvent) => {
    const rect = face.current?.getBoundingClientRect()
    if (!rect) return
    const dx = e.clientX - (rect.left + rect.width / 2)
    const dy = e.clientY - (rect.top + rect.height / 2)
    const target = mod((Math.atan2(dx, -dy) * 180) / Math.PI / 360 * 1440 + 720, 1440)
    const delta = mod(target - homeMinutes + 720, 1440) - 720
    commit(current + delta)
  }
  const onPointerDown = (e: ReactPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    fromPointer(e)
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e)
  }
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
    setNote(`Best overlap: ${bestCount} of ${cities.length} offices at work`)
  }
  const reset = () => {
    setNote('')
    if (homeId === undefined) setInnerHome(defaultHomeId ?? cities[0]?.id ?? '')
    commit(defaultValue)
  }

  const [band0, band1] = workingHours
  const valueText = `${clock(homeLocal, hourCycle).time} ${readout.suffix} ${dayName} in ${home.name}`.replace('  ', ' ')

  return (
    <section className={cx(styles.root, className)} aria-label={`${label} planner`}>
      <div className={styles.layout}>
        <div className={styles.dialWrap}>
          <div
            ref={face}
            className={styles.dial}
            role="slider"
            tabIndex={0}
            aria-label={label}
            aria-orientation="horizontal"
            aria-valuemin={0}
            aria-valuemax={1439}
            aria-valuenow={homeMinutes}
            aria-valuetext={valueText}
            onKeyDown={onKey}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
          >
            <svg viewBox="0 0 280 280" className={styles.svg} aria-hidden="true" focusable="false">
              <circle className={styles.face} cx={C} cy={C} r={138} />
              {[116, 102, 88, 74].map((r) => (
                <circle key={r} className={styles.guide} cx={C} cy={C} r={r} />
              ))}
              <path className={styles.band} d={bandPath(band0, band1, 122, 84)} />
              {[0, 90, 180, 270].map((a) => {
                const [x0, y0] = point(a, 130)
                const [x1, y1] = point(a, 138)
                return <line key={a} className={styles.tick} x1={x0} y1={y0} x2={x1} y2={y1} />
              })}
              {([['Noon', 0], ['6 PM', 90], ['12 AM', 180], ['6 AM', 270]] as const).map(([text, a]) => {
                const [x, y] = point(a, a % 180 === 0 ? 120 : 112)
                return (
                  <text key={text} className={styles.cardinal} x={x} y={y} textAnchor="middle" dominantBaseline="middle">
                    {text}
                  </text>
                )
              })}
              {rows.map((r) => (
                <CityMark key={r.city.id} city={r.city} home={r.city.id === home.id} shown={shown} working={r.working} local={r.m} reduced={reduced} ring={r.ring} />
              ))}
            </svg>
            <div className={styles.readout} aria-hidden="true">
              <span className={styles.city}>{home.name}</span>
              <span className={styles.time}>
                <Roll text={readout.time} dir={dir.current} reduced={reduced} />
                {readout.suffix && <span className={styles.suffix}>{readout.suffix}</span>}
              </span>
              <span className={styles.day}>{dayName}</span>
            </div>
          </div>
        </div>
        <ul className={styles.list}>
          {rows.map((r) => {
            const isHome = r.city.id === home.id
            const day = r.m >= 360 && r.m < 1080
            const t = clock(r.local, hourCycle)
            return (
              <li key={r.city.id} className={styles.li}>
                <button type="button" className={cx(styles.row, isHome && styles.active)} aria-pressed={isHome} onClick={() => chooseHome(r.city.id)}>
                  {isHome && <motion.span layoutId="timedial-home" className={styles.pill} transition={reduced ? { duration: 0 } : transitions.layout} />}
                  <span className={cx(styles.icon, r.working && styles.work)}>{day ? <Sun size={16} /> : <Moon size={16} />}</span>
                  <span className={styles.who}>
                    <span className={styles.name}>{r.city.name}</span>
                    <span className={styles.sub}>{isHome ? `Home · ${utcLabel(r.city.offset)}` : `${utcLabel(r.city.offset)} · ${diffLabel(r.city.offset - home.offset)}`}</span>
                  </span>
                  {r.shift !== 0 && <span className={styles.chip}>{r.shift > 0 ? '+' : '−'}{Math.abs(r.shift)} day</span>}
                  <span className={styles.clock}>
                    {t.time}
                    {t.suffix && <span className={styles.suffix}>{t.suffix}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <footer className={styles.footer}>
        <p className={styles.count} role="status" aria-live="polite">{note || `${atWork} of ${cities.length} offices at work`}</p>
        <div className={styles.actions}>
          <button type="button" className={styles.primary} onClick={findOverlap}>
            <Sparkles size={16} aria-hidden="true" /> Find overlap
          </button>
          <button type="button" className={styles.ghost} onClick={reset}>
            <RotateCcw size={14} aria-hidden="true" /> Reset
          </button>
        </div>
      </footer>
    </section>
  )
}
