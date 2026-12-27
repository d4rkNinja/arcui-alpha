'use client'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight, Check, Minus, Plus, UserPlus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { clamp, cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { bladeMark, tagMark } from './onboarding-tour-art'
import s from './onboarding-tour.module.css'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

export interface TourStep {
  id: string
  title: string
  /** One or two sentences about the outcome. */
  body: string
  /** Value of the data-tour attribute on the element to highlight. */
  target: string
  /** Already finished before the tour loads. */
  done?: boolean
}

export const tourSteps: TourStep[] = [
  { id: 'hours', title: 'Set shift hours', body: 'Saw slots are laid out inside these hours.', target: 'hours', done: true },
  { id: 'slot', title: 'Book a saw slot', body: 'A slot reserves one saw for one block, so nobody cuts over it. Book the first one here.', target: 'book' },
  { id: 'mason', title: 'Put a mason on the rota', body: 'A mason you add sees the rota and can take a free slot from the shop floor.', target: 'masons' },
  { id: 'reader', title: 'Pair the slab tag reader', body: 'Each slab tag is read as it reaches a saw, so the block log fills itself.', target: 'reader' },
]

export interface OnboardingTourProps {
  /** Steps in order: id, title, body, target (a data-tour value) and done. */
  steps?: TourStep[]
  /** Ids finished before the tour loads, on top of steps marked done. */
  defaultCompleted?: string[]
  /** Called with the finished ids whenever a step completes. */
  onProgress?: (completed: string[]) => void
  /** Called when someone skips, with the step they left on. */
  onSkip?: (stepId: string) => void
  /** Class on the root. */
  className?: string
}

interface Booking {
  id: string
  saw: number
  day: number
  label: string
  /** Hours after the shift starts. */
  at: number
}
const saws = ['Bridge saw', 'Wire saw', 'Hand bay']
const days = ['Mon 9', 'Tue 10', 'Wed 11', 'Thu 12', 'Fri 13']
const shifts = [
  { id: 'early', label: 'Early', from: 6 },
  { id: 'late', label: 'Late', from: 12 },
]
const initialBookings: Booking[] = [
  { id: 'b1', saw: 0, day: 0, label: 'Quay steps', at: 0 },
  { id: 'b2', saw: 1, day: 1, label: 'Chapel sill', at: 2 },
  { id: 'b3', saw: 2, day: 3, label: 'Gate cap', at: 1 },
]
const bookable = ['Weir coping', 'Well kerb', 'Stile post', 'Arch voussoir', 'Mill step']
const startMasons = ['Odalys Fenn', 'Corwin Tate']
const newcomers = ['Ines Marrow', 'Wystan Dray', 'Brannoch Lowe']
const PAD = 4

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function Face({ name }: { name: string }) {
  return <img className={s.face} src={v2Avatar(name)} alt="" />
}

/** A row of short segments, one per step, that fill as steps finish. */
function Segments({ value, max }: { value: number; max: number }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.segments} aria-hidden>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={s.segment}>
          <motion.span className={s.segmentFill} initial={false} animate={{ scaleX: i < value ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
        </span>
      ))}
    </span>
  )
}

function StepBox({ done }: { done: boolean }) {
  const reduced = useReducedMotion()
  return (
    <span className={cx(s.box, done && s.boxDone)} aria-hidden>
      {done && (
        <svg viewBox="0 0 16 16" width="100%" height="100%">
          <motion.path d="M4 8.5l2.5 2.5L12 5.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? transitions.instant : { duration: duration.considered }} />
        </svg>
      )}
    </span>
  )
}

/** A weekly saw rota with a setup list docked in a right column. The list becomes a tooltip that points at each part of the screen, and folds to a pill you can reopen. */
export function OnboardingTour({ steps = tourSteps, defaultCompleted = [], onProgress, onSkip, className }: OnboardingTourProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const frame = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const [completed, setCompleted] = useState<string[]>(() => [...new Set([...steps.filter((x) => x.done).map((x) => x.id), ...defaultCompleted])])
  const [active, setActive] = useState<number | null>(null)
  const [single, setSingle] = useState(false)
  const [justDone, setJustDone] = useState(false)
  const [minimized, setMinimized] = useState(false)
  const [resume, setResume] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [rect, setRect] = useState<Rect | null>(null)
  const [bookings, setBookings] = useState(initialBookings)
  const [masons, setMasons] = useState<string[]>(startMasons)
  const [reader, setReader] = useState(false)
  const [shift, setShift] = useState('early')

  const step = active !== null ? steps[active] : null
  const total = steps.length
  const doneCount = steps.filter((x) => completed.includes(x.id)).length
  const nextOpen = steps.find((x) => !completed.includes(x.id))
  const from = shifts.find((x) => x.id === shift)?.from ?? 6

  const measure = useCallback(() => {
    const f = frame.current
    if (!f) return
    setSize((p) => (p.w === f.clientWidth && p.h === f.clientHeight ? p : { w: f.clientWidth, h: f.clientHeight }))
    if (!step) return setRect(null)
    const el = f.querySelector(`[data-tour="${typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(step.target) : step.target}"]`)
    if (!el) return setRect(null)
    const fr = f.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    setRect({ x: r.left - fr.left, y: r.top - fr.top, w: r.width, h: r.height })
  }, [step])
  useLayoutEffect(() => measure(), [measure, bookings.length, masons.length, reader, minimized, shift])
  useEffect(() => {
    const f = frame.current
    if (!f || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => measure())
    ro.observe(f)
    return () => ro.disconnect()
  }, [measure])
  useEffect(() => {
    if (step) primary.current?.focus({ preventScroll: true })
  }, [step])

  const advance = (fromIndex: number, done: string[], one: boolean) => {
    setJustDone(false)
    const next = one ? -1 : steps.findIndex((x, i) => i > fromIndex && !done.includes(x.id))
    if (next >= 0) {
      setActive(next)
      setNote(`${steps[next].title}. ${steps[next].body}`)
    } else {
      setActive(null)
      setSingle(false)
      setResume(null)
      setNote(done.length >= total ? 'Walkthrough finished. Every step is done.' : 'Walkthrough finished.')
    }
  }
  const complete = (id: string) => {
    const already = completed.includes(id)
    const nextDone = already ? completed : [...completed, id]
    if (!already) {
      setCompleted(nextDone)
      onProgress?.(nextDone)
      setNote(`${steps.find((x) => x.id === id)?.title ?? id} done. ${nextDone.length} of ${total} steps done.`)
    }
    if (active !== null && steps[active].id === id) {
      if (already) advance(active, nextDone, single)
      else {
        setJustDone(true)
        later(() => advance(active, nextDone, single), duration.considered * 1000 * 2)
      }
    }
  }
  const start = (index: number, one = false) => {
    setSingle(one)
    setJustDone(false)
    setMinimized(false)
    setActive(index)
    setNote(`${steps[index].title}. ${steps[index].body}`)
  }
  const skip = () => {
    if (!step) return
    onSkip?.(step.id)
    setResume(step.id)
    setActive(null)
    setSingle(false)
    setJustDone(false)
    setNote('Walkthrough skipped. Resume it from the setup list.')
  }
  const startTour = () => {
    const resumeAt = resume ? steps.findIndex((x) => x.id === resume) : -1
    const open = steps.findIndex((x) => !completed.includes(x.id))
    start(resumeAt >= 0 ? resumeAt : open >= 0 ? open : 0)
  }
  const act = (target: string) => {
    const hit = steps.find((x) => x.target === target)
    if (hit) complete(hit.id)
  }
  const book = () => {
    const taken = new Set(bookings.map((b) => `${b.saw}-${b.day}`))
    let free: { saw: number; day: number } | null = null
    for (let d = 0; d < days.length && !free; d++) for (let w = 0; w < saws.length && !free; w++) if (!taken.has(`${w}-${d}`)) free = { saw: w, day: d }
    if (free) {
      const made: Booking = { id: `b${bookings.length + 1}`, saw: free.saw, day: free.day, label: bookable[(bookings.length - initialBookings.length) % bookable.length], at: bookings.length % 4 }
      setBookings((p) => [...p, made])
      setNote(`Booked ${made.label} on the ${saws[made.saw].toLowerCase()}, ${days[made.day]}.`)
    }
    act('book')
  }

  const shellKeys = (e: KeyboardEvent) => {
    if (step && e.key === 'Escape') {
      e.stopPropagation()
      skip()
    }
  }

  const tw = Math.min(280, Math.max(size.w - 24, 0))
  let place: { left?: number; top?: number; bottom?: number; width: number } | null = null
  if (step && rect && size.w) {
    const below = rect.y + rect.h + 12 + 176 <= size.h
    place = { left: clamp(rect.x + rect.w / 2 - tw / 2, 12, Math.max(12, size.w - tw - 12)), width: tw, ...(below ? { top: rect.y + rect.h + 12 } : { bottom: size.h - rect.y + 12 }) }
  }
  const mode = step && place ? 'tip' : minimized ? 'pill' : 'card'
  const cta = doneCount >= total ? 'Replay walkthrough' : resume ? 'Resume walkthrough' : 'Begin walkthrough'
  const morph = reduced ? transitions.instant : transitions.morph
  const fade = reduced ? transitions.instant : transitions.enter
  const shellStyle = mode === 'tip' && place ? place : undefined
  const nextText = nextOpen ? `Next: ${nextOpen.title}` : 'Setup complete'

  return (
    <div data-house="" className={cx(s.frame, className)} ref={frame}>
      {/* The dock margin eases out, so the highlighted control is measured again once it has landed. */}
      <div className={s.app} data-dock={mode === 'card' ? '' : undefined} onTransitionEnd={(e) => { if (e.target === e.currentTarget) measure() }}>
        <header className={s.top}>
          <span className={s.brand}>
            <span className={s.logo} aria-hidden dangerouslySetInnerHTML={{ __html: bladeMark }} />
            <span className={s.brandName}>Hollowtor stoneworks</span>
          </span>
          <div data-tour="hours">
            <SegmentedControl
              label="Shift hours"
              value={shift}
              onValueChange={(value) => { setShift(value as typeof shift); act('hours') }}
              options={shifts.map((x) => ({ value: x.id, label: `${x.label} ${String(x.from).padStart(2, '0')}:00` }))}
            />
          </div>
        </header>
        <main className={s.body}>
          <div className={s.headRow}>
            <h2 className={s.heading}>Saw rota <span className={s.muted}>week of Jun 9, {bookings.length} slots booked</span></h2>
            <Button type="button" variant="soft" size="sm" data-tour="book" aria-label="Book slot" onClick={book}>
              <Plus size={iconSize.md} aria-hidden />
              <span className={s.createLabel}>Book slot</span>
            </Button>
          </div>
          <div className={s.rotaWrap} tabIndex={0} role="region" aria-label="Saw rota, scrolls sideways on narrow screens">
            {/* reuse-ok: a read only week grid with row headers and animated bookings */}
            <table className={s.rota}>
              <caption className={s.sr}>Saw bookings for the week of Jun 9</caption>
              <thead>
                <tr>
                  <th scope="col"><span className={s.sr}>Saw</span></th>
                  {days.map((d) => <th key={d} scope="col">{d}</th>)}
                </tr>
              </thead>
              <tbody>
                {saws.map((saw, w) => (
                  <tr key={saw}>
                    <th scope="row">{saw}</th>
                    {days.map((d, di) => {
                      const b = bookings.find((x) => x.saw === w && x.day === di)
                      return (
                        <td key={d}>
                          <AnimatePresence initial={false}>
                            {b && (
                              <motion.span key={b.id} className={s.slot} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.spring}>
                                <span className={s.slotName}>{b.label}</span>
                                <span className={s.slotTime}>{String(from + b.at).padStart(2, '0')}:00</span>
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={s.lower}>
            <div className={s.masons}>
              <span className={s.faces} role="img" aria-label={`Masons on the rota: ${masons.join(', ')}`}>{masons.map((n) => <Face key={n} name={n} />)}</span>
              <span className={s.muted}>{masons.length} masons</span>
              <Button type="button" variant="secondary" size="sm" data-tour="masons" aria-label="Add mason" onClick={() => { setMasons((t) => (t.length < startMasons.length + newcomers.length ? [...t, newcomers[t.length - startMasons.length]] : t)); act('mason') }}>
                <UserPlus size={iconSize.md} aria-hidden />
                <span>Add mason</span>
              </Button>
            </div>
            {/* reuse-ok: the whole ruled row is one toggle */}
            <button type="button" className={cx(s.reader, reader && s.readerOn)} data-tour="reader" aria-pressed={reader} onClick={() => { setReader(!reader); if (!reader) act('reader') }}>
              <span className={s.readMark} aria-hidden dangerouslySetInnerHTML={{ __html: tagMark }} />
              <span className={s.readText}>
                <span className={s.readTitle}>Slab tag reader{reader ? ' paired' : ''}</span>
                <span className={s.muted}>{reader ? 'Tags are logged at each saw' : 'Log slabs as they reach a saw'}</span>
              </span>
            </button>
          </div>
        </main>
      </div>

      <AnimatePresence>
        {step && rect && size.w > 0 && (
          <motion.div
            key="iris"
            className={s.spot}
            aria-hidden
            initial={{ x: 0, y: 0, width: size.w, height: size.h }}
            animate={{ x: rect.x - PAD, y: rect.y - PAD, width: rect.w + PAD * 2, height: rect.h + PAD * 2 }}
            exit={{ x: 0, y: 0, width: size.w, height: size.h }}
            transition={morph}
          />
        )}
      </AnimatePresence>

      <motion.section
        layout
        transition={morph}
        className={cx(s.shell, mode === 'card' && s.cardMode, mode === 'pill' && s.pillMode, mode === 'tip' && s.tipMode)}
        style={shellStyle}
        role={mode === 'tip' ? 'dialog' : 'region'}
        aria-modal={mode === 'tip' ? false : undefined}
        aria-label={mode === 'tip' && step ? step.title : 'Shop setup'}
        onKeyDown={shellKeys}
      >
        {mode === 'tip' && step ? (
          <motion.div key="tip" className={s.tip} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <h3 className={s.tipTitle}>{step.title}</h3>
            <p className={s.tipBody}>{step.body}</p>
            <div className={s.tipActions}>
              <span className={s.tipCount}>Step {(active ?? 0) + 1} of {total}</span>
              <Button type="button" variant="ghost" size="sm" onClick={skip}>Skip</Button>
              <Button ref={primary} size="sm" onClick={() => complete(step.id)}>
                {justDone ? <><Check size={iconSize.sm} aria-hidden /> Done</> : single || (active ?? 0) === total - 1 ? 'Finish' : 'Next'}
              </Button>
            </div>
          </motion.div>
        ) : mode === 'pill' ? (
          <motion.button key="pill" type="button" className={s.pillButton} onClick={() => setMinimized(false)} aria-label={`Open setup list. ${nextText}, ${doneCount} of ${total} steps done`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <Segments value={doneCount} max={total} />
            <span className={s.pillText}>{nextText}</span>
          </motion.button>
        ) : (
          <motion.div key="card" className={s.card} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <div className={s.cardHead}>
              <h3 className={s.cardTitle} id={`${uid}-t`}>Shop setup</h3>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Tuck away the setup list" onClick={() => setMinimized(true)}><Minus size={iconSize.md} aria-hidden /></Button>
            </div>
            <Segments value={doneCount} max={total} />
            <p className={s.next}>{nextText}<span className={s.sr}>. {doneCount} of {total} steps done.</span></p>
            <ol className={s.list} aria-labelledby={`${uid}-t`}>
              {steps.map((x) => {
                const done = completed.includes(x.id)
                return (
                  <li key={x.id} className={s.item}>
                    <StepBox done={done} />
                    <span className={s.itemText}>
                      <span className={cx(s.itemTitle, done && s.itemDone)}>{x.title}<span className={s.sr}>{done ? ', done' : ''}</span></span>
                      {!done && (
                        <Button type="button" variant="ghost" size="xs" className={s.show} aria-label={`Point out: ${x.title}`} onClick={() => start(steps.indexOf(x), true)}>
                          Point out <ArrowRight size={iconSize.sm} aria-hidden />
                        </Button>
                      )}
                    </span>
                  </li>
                )
              })}
            </ol>
            <Button className={s.cta} onClick={startTour}>{cta}</Button>
          </motion.div>
        )}
      </motion.section>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </div>
  )
}

export default OnboardingTour
