'use client'
import { animate, motion, useMotionValue, useMotionValueEvent, useTransform, type AnimationPlaybackControls, type MotionValue } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { spring, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../segmented-control/segmented-control'
import styles from './wheel-picker.module.css'

/** A reel that turns one column of choices, with momentum, snapping and a rubber band at the ends. */

const ROW = 53
const STEP = Math.PI / 9
const RADIUS = ROW / Math.sin(STEP)
const mod = (n: number, m: number) => ((n % m) + m) % m

interface ReelProps {
  label: string
  items: string[]
  index: number
  onIndex: (index: number) => void
  loop?: boolean
  align?: 'start' | 'center' | 'end'
  /** Seconds to wait before an outside change spins this reel. */
  delay?: number
  disabled?: boolean
}

function ReelItem({ pos, i, text }: { pos: MotionValue<number>; i: number; text: string }) {
  const angle = useTransform(pos, (p) => clamp((i - p) * STEP, -Math.PI / 2, Math.PI / 2))
  const y = useTransform(angle, (a) => RADIUS * Math.sin(a))
  const rotateX = useTransform(angle, (a) => (-a * 180) / Math.PI)
  return (
    <motion.span className={styles.item} aria-hidden="true" style={{ y, rotateX }}>
      {text}
    </motion.span>
  )
}

interface Gesture {
  startY: number
  startPos: number
  moved: boolean
  samples: { t: number; y: number }[]
}

function Reel({ label, items, index, onIndex, loop = false, align = 'center', delay = 0, disabled = false }: ReelProps) {
  const reduced = useReducedMotion()
  const n = items.length
  const node = useRef<HTMLDivElement>(null)
  const pos = useMotionValue(index)
  const [center, setCenter] = useState(index)
  const target = useRef(index)
  const indexRef = useRef(index)
  const anim = useRef<AnimationPlaybackControls | null>(null)
  const gesture = useRef<Gesture | null>(null)
  const lastWheel = useRef(0)

  useMotionValueEvent(pos, 'change', (v) => {
    const c = Math.round(v)
    setCenter((prev) => (prev === c ? prev : c))
  })

  const glide = useCallback(
    (to: number, velocity = 0, wait = 0) => {
      anim.current?.stop()
      anim.current = animate(
        pos,
        to,
        // Reduced motion lands the reel: the shared instant preset still travels for a beat.
        reduced ? { duration: 0 } : { ...spring.gentle, velocity, delay: wait },
      )
    },
    [pos, reduced],
  )

  const go = useCallback(
    (raw: number, velocity = 0) => {
      const to = loop ? raw : clamp(raw, 0, n - 1)
      target.current = to
      glide(to, velocity)
      const next = mod(to, n)
      if (next !== indexRef.current) {
        indexRef.current = next
        onIndex(next)
      }
    },
    [loop, n, glide, onIndex],
  )

  useEffect(() => {
    indexRef.current = index
    if (gesture.current || mod(target.current, n) === index) return
    let to = index
    if (loop) {
      let d = index - mod(target.current, n)
      if (d > n / 2) d -= n
      if (d < -n / 2) d += n
      to = target.current + d
    }
    target.current = to
    glide(to, 0, delay)
  }, [index, n, loop, delay, glide])

  useEffect(() => () => anim.current?.stop(), [])

  useEffect(() => {
    const el = node.current
    if (!el) return
    const onWheel = (event: WheelEvent) => {
      // A locked reel leaves the wheel to the page.
      if (event.deltaY === 0 || disabled) return
      event.preventDefault()
      if (event.timeStamp - lastWheel.current < 80) return
      lastWheel.current = event.timeStamp
      go(Math.round(target.current) + Math.sign(event.deltaY))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [go, disabled])

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (disabled || (event.pointerType === 'mouse' && event.button !== 0)) return
    event.currentTarget.setPointerCapture(event.pointerId)
    event.currentTarget.focus({ preventScroll: true })
    anim.current?.stop()
    gesture.current = { startY: event.clientY, startPos: pos.get(), moved: false, samples: [{ t: event.timeStamp, y: event.clientY }] }
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g) return
    const dy = event.clientY - g.startY
    if (Math.abs(dy) > 4) g.moved = true
    let p = g.startPos - dy / ROW
    if (!loop) {
      if (p < 0) p *= 0.35
      if (p > n - 1) p = n - 1 + (p - (n - 1)) * 0.35
    }
    pos.set(p)
    g.samples.push({ t: event.timeStamp, y: event.clientY })
    if (g.samples.length > 6) g.samples.shift()
  }

  const release = (event: PointerEvent<HTMLDivElement>, cancelled: boolean) => {
    const g = gesture.current
    gesture.current = null
    if (!g) return
    if (!g.moved && !cancelled) {
      const rect = event.currentTarget.getBoundingClientRect()
      const offset = event.clientY - (rect.top + rect.height / 2)
      const rows = Math.asin(clamp(offset / RADIUS, -1, 1)) / STEP
      go(Math.round(pos.get() + rows))
      return
    }
    const first = g.samples.find((s) => event.timeStamp - s.t < 120) ?? g.samples[g.samples.length - 1]
    const last = g.samples[g.samples.length - 1]
    const span = last.t - first.t
    const velocity = span > 0 && !cancelled ? clamp((-(last.y - first.y) / span) * (1000 / ROW), -30, 30) : 0
    const here = Math.round(pos.get())
    go(clamp(Math.round(pos.get() + velocity * 0.2), here - 14, here + 14), velocity)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return
    const step = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[event.key]
    const base = Math.round(target.current)
    if (step) {
      event.preventDefault()
      go(base + step)
    } else if (event.key === 'Home') {
      event.preventDefault()
      go(loop ? base - mod(base, n) : 0)
    } else if (event.key === 'End') {
      event.preventDefault()
      go(loop ? base - mod(base, n) + n - 1 : n - 1)
    }
  }

  const visible: number[] = []
  for (let v = center - 5; v <= center + 5; v += 1) if (loop || (v >= 0 && v < n)) visible.push(v)

  return (
    <div
      ref={node}
      role="spinbutton"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled || undefined}
      aria-label={label}
      aria-valuenow={index}
      aria-valuemin={0}
      aria-valuemax={n - 1}
      aria-valuetext={items[index]}
      className={styles.reel}
      data-align={align}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={(e) => release(e, false)}
      onPointerCancel={(e) => release(e, true)}
    >
      <span className={styles.drum} aria-hidden="true">
        {visible.map((v) => (
          <ReelItem key={v} pos={pos} i={v} text={items[mod(v, n)]} />
        ))}
      </span>
    </div>
  )
}

/* ---------- date helpers ---------- */

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const diffDays = (a: Date, b: Date) => Math.round((Date.UTC(a.getFullYear(), a.getMonth(), a.getDate()) - Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())) / 86400000)
const daysIn = (year: number, month: number) => new Date(year, month + 1, 0).getDate()
const pad = (n: number) => String(n).padStart(2, '0')
const sameMinute = (a: Date, b: Date) => Math.floor(a.getTime() / 60000) === Math.floor(b.getTime() / 60000)

const DEFAULT_TODAY = new Date(2026, 10, 12)
const DEFAULT_VALUE = new Date(2026, 10, 13, 9, 0)

export type DateReelMode = 'datetime' | 'date' | 'time'

export interface DateReelLabels {
  /** Name of the day reel. */
  day?: string
  /** Name of the month reel. */
  month?: string
  /** Name of the day of the month reel. */
  date?: string
  /** Name of the year reel. */
  year?: string
  /** Name of the hour reel. */
  hour?: string
  /** Name of the minute reel. */
  minute?: string
  /** Name of the AM or PM reel. */
  period?: string
  /** Word between the day and the time in the readout. */
  at?: string
  /** Name of the list of preset times. */
  quickPicks?: string
  /** Text of the confirm button. */
  confirm?: string
  /** Confirm button text while the promise is pending. */
  pending?: string
  /** Confirm button text after success. */
  done?: string
  /** Confirm button text after a failure. */
  failed?: string
}

export interface DateReelPreset {
  /** Text of the row. */
  label: string
  /** The moment to jump to, or a function that builds it from the start of today. */
  value: Date | ((today: Date) => Date)
}

export interface DateReelProps {
  /** Which reels to show: day, hour, minute and AM or PM; month, date and year; or time only. */
  mode?: DateReelMode
  /** Controlled value. When it changes from outside, every reel turns to it the short way round. */
  value?: Date
  /** Starting value when uncontrolled. */
  defaultValue?: Date
  /** Called once when the reels settle on a new moment. */
  onChange?: (value: Date) => void
  /** Start of today. Drives the Today entry and relative words such as Tomorrow. */
  today?: Date
  /** Earliest day that can be picked. */
  minDate?: Date
  /** Latest day that can be picked. */
  maxDate?: Date
  /** Minutes between entries on the minute reel. */
  minuteStep?: 1 | 5 | 10 | 15 | 30
  /** A 12 hour clock with an AM or PM reel, or a 24 hour clock. */
  hourCycle?: 12 | 24
  /** BCP 47 locale for names, time format and relative phrases. */
  locale?: string
  /** Preset rows beside the reels. Pass false to hide them. */
  presets?: DateReelPreset[] | false
  /** Title in the header band. */
  title?: string
  /** Called with the picked moment when the confirm button is pressed. Return a promise to show pending, success and failure in place. */
  onConfirm?: (value: Date) => void | Promise<void>
  /** Shows the confirm button in the header band. Without onConfirm it goes straight to success. */
  confirmButton?: boolean
  /** Words for translation. */
  labels?: DateReelLabels
  /** Shows the moment without letting it change or be confirmed. */
  disabled?: boolean
  /** Extra class on the root element. */
  className?: string
}

const DEFAULT_PRESETS: DateReelPreset[] = [
  { label: 'This evening', value: (t) => new Date(t.getFullYear(), t.getMonth(), t.getDate(), 18, 0) },
  { label: 'Tomorrow', value: (t) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, 9, 0) },
  { label: 'Monday', value: (t) => new Date(t.getFullYear(), t.getMonth(), t.getDate() + (((8 - t.getDay()) % 7) || 7), 9, 0) },
]

type Kind = 'day' | 'hour' | 'minute' | 'period' | 'month' | 'date' | 'year'
type Send = 'idle' | 'pending' | 'done' | 'error'

/** A 3D reel date and time picker for scheduling. Flick a reel and it glides and snaps into the lens, while the header reads the moment back and preset times jump straight there. */
export function DateReel({
  mode = 'datetime',
  value: controlled,
  defaultValue = DEFAULT_VALUE,
  onChange,
  today: todayProp = DEFAULT_TODAY,
  minDate,
  maxDate,
  minuteStep = 5,
  hourCycle = 12,
  locale = 'en-US',
  presets = DEFAULT_PRESETS,
  title = 'Send later',
  onConfirm,
  confirmButton = true,
  labels,
  disabled = false,
  className,
}: DateReelProps) {
  const L = { day: 'Day', month: 'Month', date: 'Date', year: 'Year', hour: 'Hour', minute: 'Minute', period: 'AM or PM', at: 'at', quickPicks: 'Quick times', confirm: 'Schedule', pending: 'Scheduling', done: 'Scheduled', failed: 'Try again', ...labels }
  const [inner, setInner] = useState(defaultValue)
  const value = controlled ?? inner
  const today = startOfDay(todayProp)
  const dateMode = mode === 'date'
  const minDay = startOfDay(minDate ?? (dateMode ? new Date(today.getFullYear() - 100, today.getMonth(), today.getDate()) : addDays(today, -30)))
  const maxDay = startOfDay(maxDate ?? (dateMode ? new Date(today.getFullYear() + 10, today.getMonth(), today.getDate()) : addDays(today, 365)))
  const dayCount = diffDays(maxDay, minDay) + 1
  const minYear = minDay.getFullYear()
  const maxYear = maxDay.getFullYear()
  const todayTime = today.getTime()
  const minTime = minDay.getTime()

  const fmt = useMemo(
    () => ({
      day: new Intl.DateTimeFormat(locale, { weekday: 'short', month: 'short', day: 'numeric' }),
      full: new Intl.DateTimeFormat(locale, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
      time: new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit', hourCycle: hourCycle === 24 ? 'h23' : 'h12' }),
      month: new Intl.DateTimeFormat(locale, { month: 'long' }),
      relative: new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }),
      period: new Intl.DateTimeFormat(locale, { hour: 'numeric', hour12: true }),
    }),
    [locale, hourCycle],
  )

  const dayLabels = useMemo(() => {
    const base = new Date(minTime)
    const now = new Date(todayTime)
    return Array.from({ length: dayCount }, (_, i) => {
      const d = addDays(base, i)
      return diffDays(d, now) === 0 ? 'Today' : fmt.day.format(d)
    })
  }, [dayCount, minTime, todayTime, fmt])
  const periods = useMemo(() => [0, 12].map((h) => fmt.period.formatToParts(new Date(2026, 0, 1, h + 9)).find((p) => p.type === 'dayPeriod')?.value ?? (h ? 'PM' : 'AM')), [fmt])
  const hours = useMemo(() => (hourCycle === 24 ? Array.from({ length: 24 }, (_, i) => pad(i)) : Array.from({ length: 12 }, (_, i) => String(i + 1))), [hourCycle])
  const minutes = useMemo(() => Array.from({ length: Math.floor(60 / minuteStep) }, (_, i) => pad(i * minuteStep)), [minuteStep])
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => fmt.month.format(new Date(2026, i, 1))), [fmt])
  const dateNumbers = useMemo(() => Array.from({ length: daysIn(value.getFullYear(), value.getMonth()) }, (_, i) => String(i + 1)), [value])
  const years = useMemo(() => Array.from({ length: maxYear - minYear + 1 }, (_, i) => String(minYear + i)), [minYear, maxYear])

  const clampValue = (d: Date) => {
    const t = startOfDay(d).getTime()
    if (t < minDay.getTime() || t > maxDay.getTime()) {
      const edge = t < minDay.getTime() ? minDay : maxDay
      return new Date(edge.getFullYear(), edge.getMonth(), edge.getDate(), d.getHours(), d.getMinutes())
    }
    return d
  }

  const commit = (next: Date) => {
    if (sameMinute(next, value)) return
    if (controlled === undefined) setInner(next)
    onChange?.(next)
  }

  const change = (kind: Kind) => (idx: number) => {
    const next = new Date(value)
    switch (kind) {
      case 'day': {
        const d = addDays(minDay, idx)
        next.setFullYear(d.getFullYear(), d.getMonth(), d.getDate())
        break
      }
      case 'hour':
        next.setHours(hourCycle === 24 ? idx : ((idx + 1) % 12) + (value.getHours() >= 12 ? 12 : 0))
        break
      case 'minute':
        next.setMinutes(idx * minuteStep)
        break
      case 'period':
        next.setHours((value.getHours() % 12) + idx * 12)
        break
      case 'month':
        next.setFullYear(value.getFullYear(), idx, Math.min(value.getDate(), daysIn(value.getFullYear(), idx)))
        break
      case 'date':
        next.setDate(idx + 1)
        break
      case 'year':
        next.setFullYear(minYear + idx, value.getMonth(), Math.min(value.getDate(), daysIn(minYear + idx, value.getMonth())))
        break
    }
    commit(clampValue(next))
  }

  const h24 = value.getHours()
  const idx = {
    day: clamp(diffDays(value, minDay), 0, dayCount - 1),
    hour: hourCycle === 24 ? h24 : (h24 % 12 === 0 ? 12 : h24 % 12) - 1,
    minute: Math.round(value.getMinutes() / minuteStep) % minutes.length,
    period: h24 >= 12 ? 1 : 0,
    month: value.getMonth(),
    date: value.getDate() - 1,
    year: clamp(value.getFullYear() - minYear, 0, years.length - 1),
  }

  const diff = diffDays(value, today)
  const rel = fmt.relative.format(diff, 'day')
  const relative = rel.charAt(0).toUpperCase() + rel.slice(1)
  const timeText = fmt.time.format(value)
  const summary = mode === 'time' ? timeText : mode === 'date' ? relative : `${relative} ${L.at} ${timeText}`

  const quick = presets === false ? [] : presets.map((p) => ({ label: p.label, at: typeof p.value === 'function' ? p.value(today) : p.value }))

  const reduced = useReducedMotion()
  const firstSummary = useRef(true)
  useEffect(() => {
    firstSummary.current = false
  }, [])

  const [send, setSend] = useState<Send>('idle')
  const later = useTimeout()
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const confirm = async () => {
    if (send !== 'idle') return
    setSend('pending')
    try {
      await onConfirm?.(value)
      if (mounted.current) setSend('done')
    } catch {
      if (mounted.current) setSend('error')
    }
    later(() => setSend('idle'), 2200)
  }
  const sendText = send === 'pending' ? L.pending : send === 'done' ? L.done : send === 'error' ? L.failed : L.confirm

  const digits = 'calc(var(--unit) * 12)'
  const template = mode === 'datetime' ? `5fr ${digits} ${digits} 3fr` : mode === 'date' ? `5fr ${digits} 3fr` : `1fr ${digits} ${digits} 1fr`
  const d = (order: number) => order * stagger.item * 2

  return (
    <div className={cx(styles.card, className)} data-house role="group" aria-label={title} data-disabled={disabled || undefined}>
      <div className={styles.lead}>
        {title ? <span className={styles.leadTitle}>{title}</span> : null}
        <p className={styles.summary} aria-live="polite">
          <motion.span
            key={summary}
            initial={firstSummary.current || reduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={transitions.enter}
          >
            {summary}
          </motion.span>
        </p>
        <span className={styles.full}>{fmt.full.format(value)}</span>
      </div>
        <div className={styles.reels} style={{ gridTemplateColumns: template }}>
          <span className={styles.lens} aria-hidden="true" />
          {mode === 'datetime' ? (
            <>
              <Reel label={L.day} items={dayLabels} index={idx.day} onIndex={change('day')} align="end" delay={d(0)} disabled={disabled} />
              <Reel label={L.hour} items={hours} index={idx.hour} onIndex={change('hour')} loop delay={d(1)} disabled={disabled} />
              <Reel label={L.minute} items={minutes} index={idx.minute} onIndex={change('minute')} loop delay={d(2)} disabled={disabled} />
              {hourCycle === 12 ? <Reel label={L.period} items={periods} index={idx.period} onIndex={change('period')} align="start" delay={d(3)} disabled={disabled} /> : <span />}
            </>
          ) : mode === 'date' ? (
            <>
              <Reel label={L.month} items={months} index={idx.month} onIndex={change('month')} loop align="end" delay={d(0)} disabled={disabled} />
              <Reel key={dateNumbers.length} label={L.date} items={dateNumbers} index={Math.min(idx.date, dateNumbers.length - 1)} onIndex={change('date')} delay={d(1)} disabled={disabled} />
              <Reel label={L.year} items={years} index={idx.year} onIndex={change('year')} align="start" delay={d(2)} disabled={disabled} />
            </>
          ) : (
            <>
              <span />
              <Reel label={L.hour} items={hours} index={idx.hour} onIndex={change('hour')} loop delay={d(0)} disabled={disabled} />
              <Reel label={L.minute} items={minutes} index={idx.minute} onIndex={change('minute')} loop delay={d(1)} disabled={disabled} />
              {hourCycle === 12 ? <Reel label={L.period} items={periods} index={idx.period} onIndex={change('period')} align="start" delay={d(2)} disabled={disabled} /> : <span />}
            </>
          )}
        </div>
      <div className={styles.actions}>
        {quick.length > 0 ? (
          <div className={styles.picks} role="group" aria-label={L.quickPicks}>
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                className={styles.pick}
                aria-pressed={sameMinute(q.at, value)}
                disabled={disabled}
                onClick={() => commit(clampValue(q.at))}
              >
                {q.label}
              </button>
            ))}
          </div>
        ) : null}
        {confirmButton ? (
          <Button className={styles.confirm} size="lg" status={send === 'pending' ? 'loading' : send === 'done' ? 'success' : send === 'error' ? 'error' : 'idle'} successLabel={L.done} errorLabel={L.failed} disabled={disabled} onClick={() => void confirm()}>
            {L.confirm}
          </Button>
        ) : null}
      </div>
      <span className={styles.srOnly} role="status">
        {send === 'idle' ? '' : sendText}
      </span>
    </div>
  )
}

/* ---------- WheelPicker: compact day, hour and minute wheels ---------- */

const days = Array.from({ length: 14 }, (_, i) => `Day ${i + 1}`)
const hours24 = Array.from({ length: 24 }, (_, i) => pad(i))
const minutes5 = Array.from({ length: 12 }, (_, i) => pad(i * 5))

/** Compact reels for day, hour and minute in a framed panel, with full keyboard support. The chosen slot is read out in the header band. */
export function WheelPicker({ dayOptions = days, onChange }: { /** Entries of the day reel. */ dayOptions?: string[]; /** Called with the day and time, such as "Day 1, 10:30". */ onChange?: (value: string) => void }) {
  const [v, setV] = useState([0, 9, 6])
  const text = (a: number[]) => `${dayOptions[a[0]]}, ${hours24[a[1]]}:${minutes5[a[2]]}`
  const set = (k: number) => (i: number) => {
    const next = v.map((x, j) => (j === k ? i : x))
    setV(next)
    onChange?.(text(next))
  }
  return (
    <div className={styles.compact} data-house>
      <div className={styles.band}>
        <span className={styles.title}>Time slot</span>
        <span role="status" className={styles.caption}>{text(v)}</span>
      </div>
      <div className={styles.reels} style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
        <span className={styles.lens} aria-hidden="true" />
        <Reel label="Day" items={dayOptions} index={v[0]} onIndex={set(0)} />
        <Reel label="Hour" items={hours24} index={v[1]} onIndex={set(1)} />
        <Reel label="Minute" items={minutes5} index={v[2]} onIndex={set(2)} />
      </div>
    </div>
  )
}

/** Preview of the send later picker. Scheduling is simulated. */
export function WheelPickerDemo() {
  const [state, setState] = useState('draft')
  return (
    <div className={styles.demo}>
      <DateReel disabled={state === 'sent'} title={state === 'sent' ? 'Already sent' : 'Send later'} onConfirm={() => new Promise<void>((resolve) => window.setTimeout(resolve, 900))} />
      <SegmentedControl label="Message state" value={state} onValueChange={setState} options={[{ value: 'draft', label: 'Draft' }, { value: 'sent', label: 'Sent' }]} />
    </div>
  )
}
