'use client'
import { animate, AnimatePresence, motion, useMotionValue, type PanInfo, type Variants } from 'motion/react'
import { CalendarDays, Check, Minus, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { defocus, transitions } from '../../../design-system/motion/presets'
import { blur, delay, duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { venueArt } from './booking-flow-art'
import styles from './booking-flow.module.css'

/** What onConfirm receives. */
export interface Booking {
  /** ISO date, such as 2026-01-09. */
  date: string
  /** Start time as HH:MM. */
  time: string
  /** Number of guests. */
  partySize: number
}

export type BookingStep = 'start' | 'party' | 'date' | 'time' | 'review' | 'booked'
const order: BookingStep[] = ['start', 'party', 'date', 'time', 'review', 'booked']
const defaultTimes = ['17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30']

export interface BookingFlowProps {
  /** Venue name shown on the review and the ticket. */
  venue?: string
  /** Second line under the venue, such as the address. */
  venueDetail?: string
  /** First day on the strip as an ISO date. Pass it from data so server and client agree. */
  startDate?: string
  /** Days on the strip. */
  days?: number
  /** Start times as HH:MM, in order, listed three to a row. */
  times?: string[]
  /** Whether a slot is free. Everything is free by default. */
  isAvailable?: (date: string, time: string, partySize: number) => boolean
  /** Preselected when free, otherwise the nearest free slot, as HH:MM. */
  preferredTime?: string
  /** Fewest guests. */
  minPartySize?: number
  /** Most guests. */
  maxPartySize?: number
  /** Starting number of guests. */
  defaultPartySize?: number
  /** The word for one guest. An s is added for more than one. */
  unit?: string
  /** Makes the booking. Resolve to show the ticket, reject to keep the review open with an error. Defaults to a short simulated wait. */
  onConfirm?: (booking: Booking) => Promise<void> | void
  /** Called on every step, for example to let the page recede while the flow is open. */
  onStepChange?: (step: BookingStep) => void
  /** Clock used for displayed times: 12 reads 7:30 PM, 24 reads 19:30. */
  hourCycle?: 12 | 24
  /** Label of the closed button. */
  label?: string
  /** Class on the root element. */
  className?: string
}

/** Width of one day on the strip, matching the stylesheet. */
const STEP = 56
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
  // A short crossfade with no empty frame: the new face starts before the old one has gone, soft, so two lines of text are never readable together.
  const fadeIn = { duration: duration.fast, delay: delay.follow, ease: 'linear' as const }
  const fadeOut = { duration: duration.instant, ease: 'linear' as const }
  const variants: Variants = {
    enter: (d: number) => (reduced ? { opacity: 0 } : { opacity: 0, x: d * 32, filter: defocus(blur.soft) }),
    center: { opacity: 1, x: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' }, transition: { x: transitions.enter, opacity: fadeIn, filter: fadeIn } },
    exit: (d: number) => (reduced ? { opacity: 0, transition: fadeOut } : { opacity: 0, x: d * -32, filter: defocus(blur.exit), transition: fadeOut }),
  }
  return (
    <motion.div className={styles.face} custom={dir} variants={variants} initial="enter" animate="center" exit="exit">
      <div ref={inner} className={cx(styles.measure, className)}>
        {children}
      </div>
    </motion.div>
  )
}

/** One button that reshapes itself through guests, a draggable day strip, start times, a review and a ticket. */
export function BookingFlow({
  venue = 'Harbor Room',
  venueDetail = '24 Quay Street',
  startDate = '2026-01-05',
  days = 21,
  times = defaultTimes,
  isAvailable,
  preferredTime = '19:00',
  minPartySize = 1,
  maxPartySize = 8,
  defaultPartySize = 2,
  unit = 'guest',
  onConfirm,
  onStepChange,
  hourCycle = 12,
  label = 'Reserve a table',
  className,
}: BookingFlowProps) {
  const reduced = useReducedMotion()
  const [step, setStep] = useState<BookingStep>('start')
  const dir = useRef(1)
  const [party, setParty] = useState(clamp(defaultPartySize, minPartySize, maxPartySize))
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
  const placed = useRef(false)
  const x = useMotionValue(-STEP / 2)
  const dragging = useRef(false)

  useEffect(() => {
    aliveRef.current = true
    return () => { aliveRef.current = false }
  }, [])

  const date = iso(startDate, dayIndex)
  const free = useCallback((t: string) => (isAvailable ? isAvailable(date, t, party) : true), [date, isAvailable, party])

  const onSize = useCallback((id: BookingStep, size: Size) => {
    setSizes((cur) => (cur[id]?.w === size.w && cur[id]?.h === size.h ? cur : { ...cur, [id]: size }))
  }, [])
  const target = sizes[step]
  // While the surface is between sizes the faces sit on its centre, so it always has their content in view.
  const shownStep = useRef(step)
  useLayoutEffect(() => {
    if (shownStep.current === step) return
    shownStep.current = step
    shape.current?.setAttribute('data-morphing', '')
  }, [step])
  useEffect(() => {
    if (!target) return
    const settle = () => shape.current?.removeAttribute('data-morphing')
    if (!placed.current || reduced) {
      placed.current = true
      width.set(target.w)
      height.set(target.h)
      settle()
      return
    }
    const a = animate(width, target.w, transitions.morph)
    const b = animate(height, target.h, transitions.morph)
    void Promise.all([a.then(() => {}), b.then(() => {})]).then(settle)
    return () => { a.stop(); b.stop() }
  }, [target, reduced, width, height])

  const go = useCallback((next: BookingStep) => {
    dir.current = order.indexOf(next) >= order.indexOf(step) ? 1 : -1
    moved.current = true
    setError('')
    if (next === 'time' && (!time || !free(time))) {
      const want = toMinutes(preferredTime)
      setTime([...times.filter(free)].sort((a, b) => Math.abs(toMinutes(a) - want) - Math.abs(toMinutes(b) - want))[0] ?? null)
    }
    setStep(next)
  }, [free, preferredTime, step, time, times])

  const stepCallback = useRef(onStepChange)
  useEffect(() => { stepCallback.current = onStepChange })
  useEffect(() => {
    stepCallback.current?.(step)
    const labels: Record<BookingStep, string> = { start: '', party: 'Step 1 of 4, party size', date: 'Step 2 of 4, choose a day', time: 'Step 3 of 4, choose a time', review: 'Step 4 of 4, check your booking', booked: 'Booking confirmed' }
    setAnnounce(labels[step])
    if (!moved.current) return
    // A face on its way out is inert, so focus goes to the last target that is not.
    const targets = Array.from(shape.current?.querySelectorAll<HTMLElement>('[data-autofocus]') ?? []).filter((el) => !el.closest('[inert]'))
    targets[targets.length - 1]?.focus({ preventScroll: true })
  }, [step])

  // The day strip follows the drag 1:1 and comes to rest with a day under the centre pill.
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
    const next = indexFrom(x.get() + info.velocity.x * 0.12)
    setDayIndex(next)
    if (reduced) x.set(rest(next))
    else animate(x, rest(next), { ...transitions.spring, velocity: info.velocity.x })
    requestAnimationFrame(() => { dragging.current = false })
  }
  const onStripKey = (e: KeyboardEvent) => {
    const keys: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 7, PageDown: -7, Home: -days, End: days }
    const delta = keys[e.key]
    if (delta !== undefined) {
      e.preventDefault()
      setDayIndex((i) => clamp(i + delta, 0, days - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      go('time')
    }
  }

  const freeTimes = times.filter(free)
  const onTimeKey = (e: KeyboardEvent) => {
    const at = time ? freeTimes.indexOf(time) : -1
    const next = { ArrowRight: at + 1, ArrowDown: at + 3, ArrowLeft: at - 1, ArrowUp: at - 3, Home: 0, End: freeTimes.length - 1 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    const value = freeTimes[clamp(next, 0, freeTimes.length - 1)]
    if (!value) return
    setTime(value)
    shape.current?.querySelector<HTMLElement>(`[data-time="${value}"]`)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || step === 'start') return
    e.stopPropagation()
    if (step === 'booked') reset()
    else go(order[order.indexOf(step) - 1] ?? 'start')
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
      setError('That time could not be booked. Try again or pick another.')
    }
  }

  const reset = () => {
    setTime(null)
    setDayIndex(0)
    go('start')
  }

  const dateLong = fmtDate(date, { weekday: 'long', month: 'long', day: 'numeric' })
  const dateShort = fmtDate(date, { weekday: 'short', month: 'short', day: 'numeric' })
  const guests = `${party} ${party === 1 ? unit : `${unit}s`}`
  const reference = `${venue.slice(0, 2).toUpperCase()}-${date.slice(5).replace('-', '')}-${(time ?? '').replace(':', '')}`

  /** Choices made so far. Selecting one returns to that step. */
  const chips: Array<[BookingStep, string]> = [['party', guests], ['date', dateShort], ['time', time ? fmtTime(time, hourCycle) : '']]
  const sheet = (heading: string, body: ReactNode, action: ReactNode) => {
    const at = order.indexOf(step)
    return (
      <div className={styles.sheet} role="group" aria-label={heading}>
        <div className={styles.top}>
          <div className={styles.chips}>
            {chips.slice(0, at - 1).map(([to, text]) => (
              <button key={to} type="button" className={styles.chip} aria-label={`Change ${text}`} onClick={() => go(to)}>{text}</button>
            ))}
          </div>
          <button type="button" className={styles.close} aria-label="Close booking" onClick={reset}><X size={iconSize.sm} aria-hidden="true" /></button>
        </div>
        <h2 className={styles.title}>{heading}</h2>
        {body}
        {action}
      </div>
    )
  }

  return (
    <div className={cx(styles.root, className)} data-house="" onKeyDown={onKeyDown}>
      <motion.div ref={shape} className={styles.shape} data-step={step} style={{ width, height }}>
        <AnimatePresence initial={false} custom={dir.current}>
          {step === 'start' && (
            <Face key="start" id="start" dir={dir.current} onSize={onSize} reduced={reduced}>
              <button type="button" className={styles.pill} data-autofocus onClick={() => go('party')}>
                <CalendarDays size={iconSize.md} className={styles.pillIcon} aria-hidden="true" />
                {label}
              </button>
            </Face>
          )}
          {step === 'party' && (
            <Face key="party" id="party" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              {sheet(
                'How many are coming?',
                <div className={styles.counter}>
                  <Button variant="secondary" size="lg" iconOnly className={styles.round} aria-label={`Fewer ${unit}s`} disabled={party <= minPartySize} onClick={() => setParty(clamp(party - 1, minPartySize, maxPartySize))}>
                    <Minus size={iconSize.md} aria-hidden="true" />
                  </Button>
                  <span className={styles.party} role="status" aria-label={guests}>
                    <span aria-hidden="true"><AnimatedCounter value={party} size="xl" /></span>
                    <span className={styles.unit} aria-hidden="true">{party === 1 ? unit : `${unit}s`}</span>
                  </span>
                  <Button variant="secondary" size="lg" iconOnly className={styles.round} aria-label={`More ${unit}s`} disabled={party >= maxPartySize} onClick={() => setParty(clamp(party + 1, minPartySize, maxPartySize))}>
                    <Plus size={iconSize.md} aria-hidden="true" />
                  </Button>
                </div>,
                <Button size="lg" className={styles.next} data-autofocus onClick={() => go('date')}>Choose a day</Button>,
              )}
            </Face>
          )}
          {step === 'date' && (
            <Face key="date" id="date" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              {sheet(
                dateLong,
                <div className={styles.strip} role="slider" tabIndex={0} data-autofocus aria-label="Choose a day" aria-valuemin={0} aria-valuemax={days - 1} aria-valuenow={dayIndex} aria-valuetext={dateLong} onKeyDown={onStripKey}>
                  <span className={styles.lens} aria-hidden="true" />
                  <motion.div
                    className={styles.track}
                    drag="x"
                    dragMomentum={false}
                    dragElastic={0.2}
                    dragConstraints={{ left: rest(days - 1), right: rest(0) }}
                    style={{ x }}
                    onDragStart={() => { dragging.current = true }}
                    onDrag={() => setDayIndex(indexFrom(x.get()))}
                    onDragEnd={onDragEnd}
                  >
                    {/* The days before the first bookable one, greyed, so the strip never opens onto a blank half. */}
                    <span className={styles.past} aria-hidden="true">
                      {[-3, -2, -1].map((i) => (
                        <span key={i} className={styles.day}>
                          <span className={styles.dow}>{fmtDate(iso(startDate, i), { weekday: 'short' })}</span>
                          <span className={styles.dom}>{fmtDate(iso(startDate, i), { day: 'numeric' })}</span>
                        </span>
                      ))}
                    </span>
                    {Array.from({ length: days }, (_, i) => {
                      const d = iso(startDate, i)
                      return (
                        <span key={d} className={styles.day} data-selected={i === dayIndex || undefined} aria-hidden="true" onClick={() => !dragging.current && setDayIndex(i)}>
                          <span className={styles.dow}>{fmtDate(d, { weekday: 'short' })}</span>
                          <span className={styles.dom}>{fmtDate(d, { day: 'numeric' })}</span>
                        </span>
                      )
                    })}
                  </motion.div>
                </div>,
                <Button size="lg" className={styles.next} onClick={() => go('time')}>Choose a time</Button>,
              )}
            </Face>
          )}
          {step === 'time' && (
            <Face key="time" id="time" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              {sheet(
                'Pick a time',
                <div role="radiogroup" aria-label="Start time" className={styles.times} onKeyDown={onTimeKey}>
                  <ElasticIndicator selector='[aria-checked="true"]' className={styles.timeBg} />
                  {times.map((t) => {
                    const ok = free(t)
                    const selected = t === time
                    return (
                      <button key={t} type="button" role="radio" aria-checked={selected} aria-disabled={!ok || undefined} aria-label={ok ? fmtTime(t, hourCycle) : `${fmtTime(t, hourCycle)}, full`} data-time={t} data-autofocus={selected || undefined} tabIndex={selected || (!time && t === freeTimes[0]) ? 0 : -1} className={styles.time} onClick={() => ok && setTime(t)}>
                        {fmtTime(t, hourCycle)}
                      </button>
                    )
                  })}
                </div>,
                <Button size="lg" className={styles.next} disabled={!time} onClick={() => go('review')}>Review booking</Button>,
              )}
            </Face>
          )}
          {step === 'review' && time && (
            <Face key="review" id="review" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              {sheet(
                venue,
                <div className={styles.summary}>
                  <p className={styles.big}>{dateLong}</p>
                  <p className={styles.detail}>{fmtTime(time, hourCycle)} for {guests}{venueDetail ? `, ${venueDetail}` : ''}</p>
                  {error && <p role="alert" className={styles.error}>{error}</p>}
                </div>,
                <Button size="lg" className={styles.next} data-autofocus status={pending ? 'loading' : error ? 'error' : 'idle'} errorLabel="Try again" onClick={() => void confirm()}>Confirm booking</Button>,
              )}
            </Face>
          )}
          {step === 'booked' && time && (
            <Face key="booked" id="booked" dir={dir.current} onSize={onSize} reduced={reduced} className={styles.card}>
              <div className={styles.sheet} role="group" aria-label="Your booking">
                <div className={styles.ticketHead}>
                  <motion.span className={styles.badge} initial={reduced ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={transitions.spring}><Check size={iconSize.lg} aria-hidden="true" /></motion.span>
                  <h2 className={styles.title}>Table booked</h2>
                  <p className={styles.detail}>{venue}{venueDetail ? `, ${venueDetail}` : ''}</p>
                </div>
                <div className={styles.tear} aria-hidden="true" />
                <dl className={styles.facts}>
                  <div><dt>Day</dt><dd>{dateShort}</dd></div>
                  <div><dt>Time</dt><dd>{fmtTime(time, hourCycle)}</dd></div>
                  <div><dt>Party</dt><dd>{party}</dd></div>
                </dl>
                <p className={styles.reference}>Reference {reference}</p>
                <Button size="lg" variant="soft" className={styles.next} data-autofocus onClick={reset}>Done</Button>
              </div>
            </Face>
          )}
        </AnimatePresence>
      </motion.div>
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </div>
  )
}

const sampleFree = (date: string, time: string) => (Number(date.slice(-2)) + Number(time.slice(0, 2)) + Number(time.slice(-2)) / 30) % 5 !== 0

/** Preview: a venue card. The flow sits on its lower edge and grows up over the picture. */
export function BookingFlowDemo() {
  return (
    <div className={styles.demoShell} data-house="">
      <article className={styles.venue} aria-label="Harbor Room">
        <img className={styles.venueArt} src={venueArt} alt="A dining room with tall windows over the harbour at dusk" />
        <header className={styles.venueHead}>
          <h2 className={styles.venueName}>Harbor Room</h2>
          <p className={styles.venueMeta}>24 Quay Street. Dinner, 5:30 to 9:30 PM</p>
        </header>
        <BookingFlow className={styles.venueFlow} isAvailable={sampleFree} />
      </article>
      <p className={styles.sampleNote}>Sample venue. Booking is simulated and reserves nothing.</p>
    </div>
  )
}
