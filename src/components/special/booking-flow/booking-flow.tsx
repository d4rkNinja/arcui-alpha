'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform, type PanInfo, type Variants } from 'motion/react'
import { ArrowLeft, ArrowRight, CalendarDays, Check, Minus, Plus } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import styles from './booking-flow.module.css'

/** What onConfirm receives. */
export interface Booking {
  /** ISO date, such as 2026-01-09. */
  date: string
  /** Seating time as HH:MM. */
  time: string
  /** Number of guests. */
  partySize: number
}

export type BookingStep = 'start' | 'party' | 'date' | 'time' | 'review' | 'booked'
const order: BookingStep[] = ['start', 'party', 'date', 'time', 'review', 'booked']
const defaultTimes = Array.from({ length: 12 }, (_, i) => {
  const minutes = 17 * 60 + i * 30
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
})

export interface BookingFlowProps {
  /** Venue name printed on the ticket. */
  venue?: string
  /** Second ticket line, such as the address. */
  venueDetail?: string
  /** First day on the strip as an ISO date. Pass it from data so server and client agree. */
  startDate?: string
  /** Days on the strip. */
  days?: number
  /** Seating times as HH:MM, in order, shown four to a row. */
  times?: string[]
  /** Whether a time is free. Everything is free by default. */
  isAvailable?: (date: string, time: string, partySize: number) => boolean
  /** Preselected when free, otherwise the nearest free time, as HH:MM. */
  preferredTime?: string
  /** Smallest party. */
  minPartySize?: number
  /** Largest party. */
  maxPartySize?: number
  /** Starting party size. */
  defaultPartySize?: number
  /** Books the table. Resolve to show the booked state, reject to keep the ticket open with an error. Defaults to a short simulated wait. */
  onConfirm?: (booking: Booking) => Promise<void> | void
  /** Called on every step, for example to let the page recede while the pill is open. */
  onStepChange?: (step: BookingStep) => void
  /** Clock used for displayed times: 12 reads 7:30 PM, 24 reads 19:30. */
  hourCycle?: 12 | 24
  /** Label of the closed pill. */
  label?: string
  /** Class on the root element. */
  className?: string
}

const STEP = 48
const iso = (start: string, offset: number) => {
  const d = new Date(`${start}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + offset)
  return d.toISOString().slice(0, 10)
}
const fmtDate = (date: string, opts: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { timeZone: 'UTC', ...opts })
const fmtTime = (time: string, cycle: 12 | 24) => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  if (cycle === 24) return time
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`
}
const toMinutes = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number)
  return h * 60 + m
}

type Size = { w: number; h: number }

function Face({ id, dir, onSize, className, reduced, children }: { id: BookingStep; dir: number; onSize: (id: BookingStep, size: Size) => void; className?: string; reduced: boolean; children: ReactNode }) {
  const inner = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const read = () => onSize(id, { w: el.offsetWidth, h: el.offsetHeight })
    read()
    const observer = new ResizeObserver(read)
    observer.observe(el)
    return () => observer.disconnect()
  }, [id, onSize])
  const variants: Variants = {
    enter: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: d * 24 }),
    center: { opacity: 1, x: 0, transition: { ...transitions.enter, delay: reduced ? 0 : stagger.item } },
    exit: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: d * -24, transition: transitions.exit }),
  }
  return (
    <motion.div className={styles.face} custom={dir} variants={variants} initial="enter" animate="center" exit="exit">
      <div ref={inner} className={cx(styles.measure, className)}>
        {children}
      </div>
    </motion.div>
  )
}

function RoundButton({ label, onClick, disabled, tone, children, autoFocus }: { label: string; onClick: () => void; disabled?: boolean; tone?: 'accent'; children: ReactNode; autoFocus?: boolean }) {
  return (
    <button type="button" className={cx(styles.round, tone === 'accent' && styles.accent)} aria-label={label} aria-disabled={disabled || undefined} data-autofocus={autoFocus || undefined} onClick={() => !disabled && onClick()}>
      {children}
    </button>
  )
}

function Digits({ value, dir, reduced }: { value: number; dir: number; reduced: boolean }) {
  return (
    <span className={styles.digits} aria-hidden="true">
      <AnimatePresence initial={false} mode="popLayout" custom={dir}>
        <motion.span key={value} initial={reduced ? { opacity: 0 } : { opacity: 0, y: dir * 14 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: dir * -14 }} transition={transitions.spring}>
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** One floating pill that reshapes itself through a booking flow: party size, a draggable date strip, a time grid, a ticket to confirm and a booked state. */
export function BookingFlow({
  venue = 'Osteria Nove',
  venueDetail = '12 Harbour Street',
  startDate = '2026-01-05',
  days = 21,
  times = defaultTimes,
  isAvailable,
  preferredTime = '19:30',
  minPartySize = 1,
  maxPartySize = 12,
  defaultPartySize = 2,
  onConfirm,
  onStepChange,
  hourCycle = 12,
  label = 'Book a table',
  className,
}: BookingFlowProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [step, setStep] = useState<BookingStep>('start')
  const dir = useRef(1)
  const [party, setParty] = useState(clamp(defaultPartySize, minPartySize, maxPartySize))
  const partyDir = useRef(1)
  const [dayIndex, setDayIndex] = useState(0)
  const [time, setTime] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [announce, setAnnounce] = useState('')
  const [sizes, setSizes] = useState<Partial<Record<BookingStep, Size>>>({})
  const shape = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  const aliveRef = useRef(true)
  const width = useMotionValue(0)
  const height = useMotionValue(0)
  const radius = useTransform(height, (h) => Math.min(26, h / 2))
  const placed = useRef(false)
  const x = useMotionValue(-STEP / 2)
  const dragging = useRef(false)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const date = iso(startDate, dayIndex)
  const free = useCallback((t: string) => (isAvailable ? isAvailable(date, t, party) : true), [date, isAvailable, party])

  const onSize = useCallback((id: BookingStep, size: Size) => {
    setSizes((cur) => (cur[id]?.w === size.w && cur[id]?.h === size.h ? cur : { ...cur, [id]: size }))
  }, [])
  const target = sizes[step]
  useEffect(() => {
    if (!target) return
    if (!placed.current || reduced) {
      placed.current = true
      width.set(target.w)
      height.set(target.h)
      return
    }
    const a = animate(width, target.w, transitions.morph)
    const b = animate(height, target.h, transitions.morph)
    return () => {
      a.stop()
      b.stop()
    }
  }, [target, reduced, width, height])

  const go = useCallback(
    (next: BookingStep) => {
      dir.current = order.indexOf(next) >= order.indexOf(step) ? 1 : -1
      moved.current = true
      setError('')
      if (next === 'time') {
        const options = times.filter(free)
        if (!time || !free(time)) {
          const want = toMinutes(preferredTime)
          const best = [...options].sort((a, b) => Math.abs(toMinutes(a) - want) - Math.abs(toMinutes(b) - want))[0]
          setTime(best ?? null)
        }
      }
      setStep(next)
    },
    [free, preferredTime, step, time, times],
  )

  const stepCallback = useRef(onStepChange)
  useEffect(() => {
    stepCallback.current = onStepChange
  })
  useEffect(() => {
    stepCallback.current?.(step)
    const labels: Record<BookingStep, string> = { start: '', party: 'Step 1 of 4, party size', date: 'Step 2 of 4, choose a date', time: 'Step 3 of 4, choose a time', review: 'Step 4 of 4, review your booking', booked: 'Table booked' }
    setAnnounce(labels[step])
    if (!moved.current) return
    const targets = shape.current?.querySelectorAll<HTMLElement>('[data-autofocus]')
    ;(targets?.[targets.length - 1] ?? null)?.focus({ preventScroll: true })
  }, [step])

  // The date strip: follows the drag 1:1 and rests on a day.
  const rest = (index: number) => -(index * STEP) - STEP / 2
  useEffect(() => {
    if (step !== 'date' || dragging.current) return
    if (reduced) x.set(rest(dayIndex))
    else {
      const controls = animate(x, rest(dayIndex), transitions.spring)
      return () => controls.stop()
    }
  }, [dayIndex, step, reduced, x])
  const indexFrom = (value: number) => clamp(Math.round((-value - STEP / 2) / STEP), 0, days - 1)
  const onDragEnd = (_: unknown, info: PanInfo) => {
    dragging.current = false
    const next = indexFrom(x.get() + info.velocity.x * 0.12)
    setDayIndex(next)
    if (reduced) x.set(rest(next))
    else animate(x, rest(next), transitions.spring)
  }
  const onStripKey = (e: KeyboardEvent) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: 7, PageDown: -7 }
    if (e.key in keys) {
      e.preventDefault()
      const delta = e.key === 'PageDown' ? -7 : keys[e.key] ?? 0
      setDayIndex((i) => clamp(i + delta, 0, days - 1))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setDayIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setDayIndex(days - 1)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go('time')
    }
  }

  const freeTimes = times.filter(free)
  const onTimeKey = (e: KeyboardEvent) => {
    const at = time ? freeTimes.indexOf(time) : -1
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = Math.min(freeTimes.length - 1, at + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = Math.max(0, at - 1)
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = freeTimes.length - 1
    if (next < 0) return
    e.preventDefault()
    const value = freeTimes[next]
    if (!value) return
    setTime(value)
    shape.current?.querySelector<HTMLElement>(`[data-time="${value}"]`)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || step === 'start' || step === 'booked') return
    e.stopPropagation()
    go(order[order.indexOf(step) - 1] ?? 'start')
  }

  const confirm = async () => {
    if (!time || pending) return
    setPending(true)
    setError('')
    try {
      const booking: Booking = { date, time, partySize: party }
      if (onConfirm) await onConfirm(booking)
      else await new Promise<void>((resolve) => window.setTimeout(resolve, 900))
      if (!aliveRef.current) return
      setPending(false)
      go('booked')
    } catch {
      if (!aliveRef.current) return
      setPending(false)
      setError('Couldn’t book that table. Try again or pick another time.')
    }
  }

  const changeParty = (delta: number) => {
    const next = clamp(party + delta, minPartySize, maxPartySize)
    if (next === party) return
    partyDir.current = delta
    setParty(next)
  }

  const dateLong = fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })
  const dateShort = fmtDate(date, { weekday: 'short', month: 'short', day: 'numeric' })
  const guests = `${party} ${party === 1 ? 'guest' : 'guests'}`
  const back = (to: BookingStep) => (
    <RoundButton label="Back" onClick={() => go(to)}>
      <ArrowLeft size={16} aria-hidden="true" />
    </RoundButton>
  )

  return (
    <div className={cx(styles.root, className)} onKeyDown={onKeyDown}>
      <motion.div ref={shape} className={styles.shape} data-step={step} style={{ width, height, borderRadius: radius }}>
        <AnimatePresence initial={false} custom={dir.current}>
          {step === 'start' && (
            <Face key="start" id="start" dir={dir.current} onSize={onSize} reduced={reduced}>
              <button type="button" className={styles.pill} data-autofocus onClick={() => go('party')}>
                <CalendarDays size={16} className={styles.pillIcon} aria-hidden="true" />
                {label}
              </button>
            </Face>
          )}
          {step === 'party' && (
            <Face key="party" id="party" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.bar}>
              {back('start')}
              <RoundButton label="Fewer guests" onClick={() => changeParty(-1)} disabled={party <= minPartySize}>
                <Minus size={16} aria-hidden="true" />
              </RoundButton>
              <span className={styles.party} role="status" aria-label={guests}>
                <Digits value={party} dir={partyDir.current} reduced={reduced} />
                <span className={styles.unit} aria-hidden="true">{party === 1 ? 'guest' : 'guests'}</span>
              </span>
              <RoundButton label="More guests" onClick={() => changeParty(1)} disabled={party >= maxPartySize}>
                <Plus size={16} aria-hidden="true" />
              </RoundButton>
              <RoundButton label="Next" tone="accent" autoFocus onClick={() => go('date')}>
                <ArrowRight size={16} aria-hidden="true" />
              </RoundButton>
            </Face>
          )}
          {step === 'date' && (
            <Face key="date" id="date" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              <div className={styles.row}>
                {back('party')}
                <p className={styles.heading}>{dateShort}</p>
                <RoundButton label="Next" tone="accent" onClick={() => go('time')}>
                  <ArrowRight size={16} aria-hidden="true" />
                </RoundButton>
              </div>
              <div
                className={styles.strip}
                role="slider"
                tabIndex={0}
                data-autofocus
                aria-label="Choose a date"
                aria-valuemin={0}
                aria-valuemax={days - 1}
                aria-valuenow={dayIndex}
                aria-valuetext={dateLong}
                onKeyDown={onStripKey}
              >
                <motion.div
                  className={styles.track}
                  drag="x"
                  dragMomentum={false}
                  dragElastic={0.2}
                  dragConstraints={{ left: rest(days - 1), right: rest(0) }}
                  style={{ x }}
                  onDragStart={() => {
                    dragging.current = true
                  }}
                  onDrag={() => setDayIndex(indexFrom(x.get()))}
                  onDragEnd={onDragEnd}
                >
                  {Array.from({ length: days }, (_, i) => {
                    const d = iso(startDate, i)
                    return (
                      <span key={d} className={styles.day} data-selected={i === dayIndex || undefined} aria-hidden="true" onClick={() => setDayIndex(i)}>
                        <span className={styles.dow}>{fmtDate(d, { weekday: 'short' })}</span>
                        <span className={styles.dom}>{fmtDate(d, { day: 'numeric' })}</span>
                      </span>
                    )
                  })}
                </motion.div>
              </div>
            </Face>
          )}
          {step === 'time' && (
            <Face key="time" id="time" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              <div className={styles.row}>
                {back('date')}
                <p className={styles.heading}>{dateShort}, {guests}</p>
                <RoundButton label="Next" tone="accent" disabled={!time} onClick={() => go('review')}>
                  <ArrowRight size={16} aria-hidden="true" />
                </RoundButton>
              </div>
              <div role="radiogroup" aria-label="Time" className={styles.times} onKeyDown={onTimeKey}>
                {times.map((t) => {
                  const ok = free(t)
                  const selected = t === time
                  return (
                    <button
                      key={t}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      aria-disabled={!ok || undefined}
                      data-time={t}
                      data-autofocus={selected || undefined}
                      tabIndex={selected || (!time && t === freeTimes[0]) ? 0 : -1}
                      className={styles.time}
                      onClick={() => ok && setTime(t)}
                    >
                      {selected && <motion.span layoutId={`${uid}-time`} className={styles.timeBg} transition={reduced ? { duration: 0 } : transitions.layout} />}
                      <span className={styles.timeText}>{fmtTime(t, hourCycle)}</span>
                    </button>
                  )
                })}
              </div>
            </Face>
          )}
          {step === 'review' && time && (
            <Face key="review" id="review" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              <div className={styles.row}>
                {back('time')}
                <p className={styles.heading}>Review</p>
                <span className={styles.spacer} aria-hidden="true" />
              </div>
              <div className={styles.ticket}>
                <p className={styles.venue}>{venue}</p>
                {venueDetail && <p className={styles.detail}>{venueDetail}</p>}
                <dl className={styles.facts}>
                  <div><dt>Date</dt><dd>{dateLong}</dd></div>
                  <div><dt>Time</dt><dd>{fmtTime(time, hourCycle)}</dd></div>
                  <div><dt>Party</dt><dd>{guests}</dd></div>
                </dl>
              </div>
              {error && <p role="alert" className={styles.error}>{error}</p>}
              <button type="button" className={styles.confirm} data-autofocus aria-disabled={pending || undefined} onClick={() => void confirm()}>
                {pending ? 'Booking' : 'Confirm booking'}
              </button>
            </Face>
          )}
          {step === 'booked' && time && (
            <Face key="booked" id="booked" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              <div className={styles.done}>
                <span className={styles.badge}><Check size={16} aria-hidden="true" /></span>
                <div>
                  <p className={styles.venue}>Table booked</p>
                  <p className={styles.detail}>{venue}, {dateShort} at {fmtTime(time, hourCycle)}, {guests}</p>
                </div>
              </div>
              <button type="button" className={styles.confirm} data-autofocus onClick={() => { setTime(null); setDayIndex(0); go('start') }}>
                Done
              </button>
            </Face>
          )}
        </AnimatePresence>
      </motion.div>
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </div>
  )
}

/** Preview: the pill sits near the bottom of its stage and opens upward. */
export function BookingFlowDemo() {
  return (
    <div className={styles.stage}>
      <BookingFlow />
    </div>
  )
}
