'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import { Moon, RotateCcw, Sparkles, Sun } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { Button } from '../../actions/button/button'
import { RollingTextDigits } from '../../data-display/animated-counter/animated-counter'
import styles from './timezone-planner.module.css'

/** A city on the planner. */
export interface DialCity {
  /** Stable id. */
  id: string
  /** City or office name shown in the list and the readout. */
  name: string
  /** Two or three letters that tag the city's ring. */
  code: string
  /** Minutes from UTC, in steps of 15. */
  offset: number
}

const sample: DialCity[] = [
  { id: 'berlin', name: 'Berlin', code: 'BER', offset: 60 },
  { id: 'toronto', name: 'Toronto', code: 'TOR', offset: -300 },
  { id: 'bengaluru', name: 'Bengaluru', code: 'BLR', offset: 330 },
  { id: 'sydney', name: 'Sydney', code: 'SYD', offset: 660 },
]

export interface TimezonePlannerProps {
  /** Two to five cities. Each ring of the dial shows that city's working hours against the home city's day. */
  cities?: DialCity[]
  /** Controlled time in UTC minutes from midnight on the reference day. May leave 0 to 1439 to reach adjacent days. */
  value?: number
  /** Initial time (UTC minutes) when uncontrolled. The default is 10:00 UTC, which is 11:00 AM in Berlin. */
  defaultValue?: number
  /** Fires with the new time as the hand is dragged or stepped. */
  onValueChange?: (value: number) => void
  /** Controlled id of the home city whose day the dial reads in. Defaults to the first city. */
  homeId?: string
  /** Initial home city when uncontrolled. */
  defaultHomeId?: string
  /** Called when a city is picked as home from the list. */
  onHomeChange?: (id: string) => void
  /** Earliest time in UTC minutes. */
  min?: number
  /** Latest time in UTC minutes. */
  max?: number
  /** Weekday of the reference day in UTC, 0 for Sunday. The default is Monday. */
  weekday?: number
  /** Clock for the readout: 12 reads 9:30 AM, 24 reads 09:30. */
  hourCycle?: 12 | 24
  /** Local working hours in minutes from midnight, drawn as an arc on every ring. */
  workingHours?: [start: number, end: number]
  /** Accessible name of the time dial. */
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
  return `${Number.isInteger(h) ? h : h.toFixed(1)} h ${delta < 0 ? 'behind' : 'ahead'}`
}
function hourLabel(hour: number, cycle: 12 | 24) {
  if (cycle === 24) return `${String(hour).padStart(2, '0')}:00`
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`
}

const VIEW = 320
const MID = VIEW / 2
/** Noon sits at the top of the dial and midnight at the bottom. */
const angleOf = (minutes: number) => (minutes / 1440) * 360 + 180
const polar = (deg: number, r: number) => [MID + r * Math.sin((deg * Math.PI) / 180), MID - r * Math.cos((deg * Math.PI) / 180)]
function arc(from: number, length: number, r: number) {
  const [x0, y0] = polar(angleOf(from), r)
  const [x1, y1] = polar(angleOf(from + length), r)
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${length > 720 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`
}
const isOpen = (m: number, [s, e]: [number, number]) => (e > s ? m >= s && m < e : m >= s || m < e)

/** A dial for planning one moment across cities in different time zones. Each city has a ring with its working hours, and one hand crosses all of them. */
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
  label = 'Meeting time',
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
  const dial = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  // Unwrapped on purpose: the hand keeps turning the same way across midnight.
  const turn = useTransform(shown, (v) => angleOf(v + homeOffset))
  const upright = useTransform(turn, (v) => -v)

  useEffect(() => {
    if (reduced) shown.set(current)
    else {
      const controls = animate(shown, current, dragging ? transitions.instant : transitions.spring)
      return () => controls.stop()
    }
  }, [current, dragging, reduced, shown])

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
    const working = isOpen(m, workingHours)
    const shift = Math.floor(local / 1440) - Math.floor(homeLocal / 1440)
    return { city: c, local, m, working, shift }
  })
  const open = rows.filter((r) => r.working).length
  const dayName = days[mod(weekday + Math.floor(homeLocal / 1440), 7)]
  const readout = clock(homeLocal, hourCycle)
  const homeMinutes = mod(homeLocal, 1440)
  const [band0, band1] = workingHours
  const bandLength = band1 > band0 ? band1 - band0 : band1 + 1440 - band0
  const step = cities.length > 4 ? 13 : 16
  const thickness = step - 3

  const chooseHome = (id: string) => {
    if (id === home.id) return
    setNote('')
    if (homeId === undefined) setInnerHome(id)
    onHomeChange?.(id)
  }

  const fromPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (!box.width) return
    const x = e.clientX - (box.left + box.width / 2)
    const y = e.clientY - (box.top + box.height / 2)
    const degrees = (Math.atan2(x, -y) * 180) / Math.PI
    const minutes = mod(((degrees - 180) / 360) * 1440, 1440)
    // The short way round, so dragging over midnight moves to the next day.
    commit(current + mod(minutes - homeMinutes + 720, 1440) - 720)
  }
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setNote('')
    setDragging(true)
    fromPointer(e)
  }
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => { if (dragging) fromPointer(e) }
  const onPointerUp = () => setDragging(false)
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 15, ArrowUp: 15, ArrowLeft: -15, ArrowDown: -15, PageUp: 60, PageDown: -60 }[e.key]
    if (step !== undefined || e.key === 'Home' || e.key === 'End') setNote('')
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
      const count = cities.filter((c) => isOpen(mod(t + c.offset, 1440), workingHours)).length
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

  const valueText = `${readout.time} ${readout.suffix} ${dayName} in ${home.name}`.replace('  ', ' ')

  return (
    <section className={cx(styles.root, className)} data-house aria-label={`${label} planner`}>
      <header className={styles.head}>
        <h2 className={styles.title}>Team hours</h2>
        <p className={styles.note}>Working hours across your offices</p>
      </header>

      <div
        ref={dial}
        className={styles.dial}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={1439}
        aria-valuenow={homeMinutes}
        aria-valuetext={valueText}
        data-dragging={dragging || undefined}
        onKeyDown={onKey}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <svg className={styles.face} viewBox={`0 0 ${VIEW} ${VIEW}`} aria-hidden="true">
          {Array.from({ length: 24 }, (_, h) => {
            if (h % 6 === 0) return null
            const [x, y] = polar(angleOf(h * 60), 138)
            return <circle key={h} className={styles.tick} cx={x.toFixed(2)} cy={y.toFixed(2)} r={h % 3 === 0 ? 2 : 1.2} />
          })}
          {[0, 6, 12, 18].map((h) => {
            const [x, y] = polar(angleOf(h * 60), 138)
            return <text key={h} className={styles.hour} x={x} y={y}>{hourLabel(h, hourCycle)}</text>
          })}
          {rows.map((r, index) => {
            const r0 = 112 - index * step
            const from = band0 + home.offset - r.city.offset
            const [x, y] = polar(angleOf(from + bandLength / 2), r0)
            return (
              <g key={r.city.id} className={styles.ring} data-working={r.working || undefined}>
                <circle className={styles.orbit} cx={MID} cy={MID} r={r0} />
                <path className={styles.arc} d={arc(from, bandLength, r0)} strokeWidth={thickness} />
                <text className={styles.code} x={x} y={y}>{r.city.code}</text>
              </g>
            )
          })}
        </svg>
        {/* The turning square is clipped to the dial, so its corners never widen the page. */}
        <div className={styles.sweep} aria-hidden="true">
          <motion.div className={styles.hand} style={{ rotate: turn }}>
            <span className={styles.needle} style={{ '--reach': `${((112 - (cities.length - 1) * step - thickness / 2) / VIEW) * 100}%` } as CSSProperties} />
            <span className={styles.knob}>
              <motion.span className={styles.knobIcon} style={{ rotate: upright }}>
                {homeMinutes >= 360 && homeMinutes < 1080 ? <Sun size={iconSize.md} /> : <Moon size={iconSize.md} />}
              </motion.span>
            </span>
          </motion.div>
        </div>
        <div className={styles.readout} aria-hidden="true">
          <span className={styles.city}>{home.name}</span>
          <span className={styles.time}>
            <span><RollingTextDigits text={readout.time} direction={dir.current} reduced={reduced} /></span>
            {readout.suffix && <span className={styles.suffix}>{readout.suffix}</span>}
          </span>
          <span className={styles.city}>{dayName}</span>
        </div>
      </div>

      <ul className={styles.list}>
        <GlideHighlight hover="li" className={styles.glide} />
        {rows.map((r) => {
          const isHome = r.city.id === home.id
          const daylight = r.m >= 360 && r.m < 1080
          const at = clock(r.local, hourCycle)
          return (
            <li key={r.city.id} className={styles.li} data-active={isHome || undefined}>
              <button type="button" className={styles.row} aria-pressed={isHome} onClick={() => chooseHome(r.city.id)}>
                <span className={cx(styles.icon, r.working && styles.work)}>{daylight ? <Sun size={iconSize.md} aria-hidden="true" /> : <Moon size={iconSize.md} aria-hidden="true" />}</span>
                <span className={styles.who}>
                  <span className={styles.name}>{r.city.name} <span className={styles.tag}>{r.city.code}</span></span>
                  <span className={styles.sub}>{isHome ? `Home · ${utcLabel(r.city.offset)}` : `${utcLabel(r.city.offset)} · ${diffLabel(r.city.offset - home.offset)}`}</span>
                </span>
                <span className={styles.when}>
                  <span className={styles.clock}>
                    {at.time}
                    {at.suffix && <span className={styles.suffix}>{at.suffix}</span>}
                  </span>
                  {r.shift !== 0 && <span className={styles.shift}>{r.shift > 0 ? '+' : '−'}{Math.abs(r.shift)} day</span>}
                </span>
                <span className={styles.srOnly}>{r.working ? 'At work' : 'Off work'}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className={styles.foot}>
        <p className={styles.count} role="status" aria-live="polite">
          {note || `${open} of ${cities.length} offices at work`}
        </p>
        <div className={styles.actions}>
          <Button variant="ghost" onClick={reset}>
            <RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset
          </Button>
          <Button onClick={findOverlap}>
            <Sparkles size={iconSize.sm} aria-hidden="true" /> Find overlap
          </Button>
        </div>
      </div>
    </section>
  )
}
