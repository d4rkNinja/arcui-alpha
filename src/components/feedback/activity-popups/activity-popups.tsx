'use client'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { BadgeCheck, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { gesture, transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { companyMarks } from './activity-popups-art'
import styles from './activity-popups.module.css'

export interface SocialProofEvent {
  /** Stable id, used for keys and callbacks. */
  id: string
  /** A person or a company, shown in medium weight. */
  name: string
  /** What they did, read after the name: "started a Pro trial". */
  action: string
  /** Short context under the line, such as a city or a seat count. */
  meta?: string
  /** When it happened. Dates and timestamps render as relative time; a string renders as is. */
  time?: Date | number | string
  /** Portrait URL for a person. */
  avatar?: string
  /** A company mark drawn in currentColor, used when there is no avatar. */
  logo?: ReactNode
  /** Shows a check badge with a label. True reads Verified. */
  verified?: boolean | string
}

export type ActivityPosition = 'inline' | 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right'

export interface ActivityPopupsProps {
  /** The feed, oldest first. */
  events?: SocialProofEvent[]
  /** Milliseconds between notes. The countdown keeps its remaining time across pauses. */
  interval?: number
  /** Milliseconds before the first note when nothing is prefilled. */
  initialDelay?: number
  /** How many notes stack at once. */
  maxVisible?: number
  /** How many notes already show on mount, without an entrance. */
  prefill?: number
  /** Inline sits in the layout. The corners pin the stack to the viewport. */
  position?: ActivityPosition
  /** Fans the pile out while it is hovered, tapped or holds focus. */
  expandOnHover?: boolean
  /** Starts the feed over when it ends. */
  loop?: boolean
  /** Stops after this many notes in a session. */
  limit?: number
  /** Pauses the cycle from outside, for example while a dialog is open. */
  paused?: boolean
  /** Change this number to show the next note straight away. Defaults to 0. */
  advance?: number
  /** Called each time a note appears. */
  onShow?: (event: SocialProofEvent) => void
  /** Called when a visitor dismisses a note. */
  onDismiss?: (event: SocialProofEvent) => void
  /** Makes each note a button, for example to open the plan it mentions. */
  onSelect?: (event: SocialProofEvent) => void
  /** Accessible name of the region. */
  label?: string
  /** Class on the root region. */
  className?: string
}

const Mark = ({ paths }: { paths: string[] }) => (
  <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {paths.map((d) => <path key={d} d={d} />)}
  </svg>
)

export const sampleSocialProofEvents: SocialProofEvent[] = [
  { id: 'e1', name: 'Northwind', action: 'added 12 seats to Team', meta: 'Toronto', time: '11 min ago', logo: <Mark paths={companyMarks.northwind} />, verified: true },
  { id: 'e2', name: 'Jonas Weber', action: 'switched to yearly billing', meta: 'Berlin', time: '7 min ago', avatar: v2Avatar(1) },
  { id: 'e3', name: 'Maya Chen', action: 'started a Pro trial', meta: 'Lisbon', time: '2 min ago', avatar: v2Avatar(2) },
  { id: 'e4', name: 'Fernway', action: 'upgraded to Business', meta: '40 seats', time: 'Just now', logo: <Mark paths={companyMarks.fernway} />, verified: true },
  { id: 'e5', name: 'Priya Nair', action: 'created a workspace', meta: 'Pune', time: 'Just now', avatar: v2Avatar(3) },
  { id: 'e6', name: 'Lumen Labs', action: 'bought the Team plan', meta: 'Oslo', time: 'Just now', logo: <Mark paths={companyMarks.lumen} />, verified: true },
]

interface Toast { key: string; event: SocialProofEvent }

/** Card height, fanned gap and collapsed offset, in the pixels the springs move. */
const CARD = 68
const GAP = 8
const PEEK = 12
const SWIPE = 80
const FLING = 500

const relative = (time: Date | number, now: number) => {
  const mins = Math.max(0, Math.round((now - new Date(time).getTime()) / 60000))
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  return `${Math.round(mins / 60)} h ago`
}
const initials = (name: string) => name.split(/\s+/).map((part) => part.charAt(0)).join('').slice(0, 2).toUpperCase()

/** A stack of recent sign-ups and purchases. Notes arrive on an interval; the pile fans out and pauses on hover or focus, and any note can be swiped or dismissed. Show real events only. */
export function ActivityPopups({
  events = sampleSocialProofEvents,
  interval = 4000,
  initialDelay = 800,
  maxVisible = 3,
  prefill = 3,
  position = 'inline',
  expandOnHover = true,
  loop = true,
  limit,
  paused = false,
  advance = 0,
  onShow,
  onDismiss,
  onSelect,
  label = 'Recent activity',
  className,
}: ActivityPopupsProps) {
  const reduced = useReducedMotion()
  const count = events.length
  const pre = Math.min(prefill, count, maxVisible)
  const serial = useRef(pre)
  const [stack, setStack] = useState<Toast[]>(() => Array.from({ length: pre }, (_, i) => ({ key: `p${i}`, event: events[i] })).reverse())
  const [cursor, setCursor] = useState(pre)
  const [shownCount, setShownCount] = useState(0)
  const [engaged, setEngaged] = useState(false)
  const [visible, setVisible] = useState(true)
  const [tabHidden, setTabHidden] = useState(false)
  const [status, setStatus] = useState('')
  const [now, setNow] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const refocus = useRef(false)
  const dragged = useRef(false)
  const thrown = useRef<{ key: string; direction: 1 | -1 } | null>(null)
  const remaining = useRef(pre > 0 ? interval : initialDelay)
  const fired = useRef(false)
  const advanced = useRef(advance)

  const top = position.startsWith('top')
  const sign = top ? 1 : -1
  const expanded = expandOnHover && engaged
  const done = count === 0 || (!loop && cursor >= count) || (limit !== undefined && shownCount >= limit)
  const active = !paused && !engaged && visible && !tabHidden && !done
  const timed = events.some((event) => event.time !== undefined && typeof event.time !== 'string')

  useEffect(() => {
    if (!timed) return
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(id)
  }, [timed])
  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    const on = () => setTabHidden(document.hidden)
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  // A pile opened by touch closes on the next tap elsewhere, since a finger has no hover to leave.
  useEffect(() => {
    if (!engaged) return
    const away = (event: globalThis.PointerEvent) => {
      if (event.pointerType !== 'mouse' && !root.current?.contains(event.target as Node)) setEngaged(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [engaged])

  const push = useCallback(() => {
    const event = events[cursor % count]
    fired.current = true
    serial.current += 1
    const key = `t${serial.current}`
    thrown.current = null
    setStack((current) => [{ key, event }, ...current].slice(0, maxVisible))
    setCursor((c) => c + 1)
    setShownCount((n) => n + 1)
    onShow?.(event)
  }, [events, cursor, count, maxVisible, onShow])

  useEffect(() => {
    if (!active) return
    const start = performance.now()
    const id = window.setTimeout(push, remaining.current)
    return () => {
      window.clearTimeout(id)
      if (fired.current) {
        fired.current = false
        remaining.current = interval
      } else remaining.current = Math.max(0, remaining.current - (performance.now() - start))
    }
  }, [active, push, interval])

  useEffect(() => {
    if (advanced.current === advance) return
    advanced.current = advance
    if (count) push()
  }, [advance, count, push])

  const dismiss = (toast: Toast, direction: 1 | -1 = 1) => {
    thrown.current = { key: toast.key, direction }
    setStack((current) => current.filter((t) => t.key !== toast.key))
    onDismiss?.(toast.event)
    setStatus(`Dismissed: ${toast.event.name} ${toast.event.action}`)
  }

  useEffect(() => {
    if (!refocus.current) return
    refocus.current = false
    const next = stack[0] && root.current?.querySelector<HTMLElement>(`[data-toast="${stack[0].key}"] [data-dismiss]`)
    if (next) next.focus()
    else root.current?.focus()
  }, [stack])

  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'Escape' || !stack.length) return
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-toast]')
    const toast = stack.find((t) => t.key === item?.dataset.toast) ?? stack[0]
    e.preventDefault()
    refocus.current = !!item
    dismiss(toast)
  }

  const collapsedHeight = CARD + (maxVisible - 1) * (PEEK - 3)
  const height = position !== 'inline' ? CARD : expandOnHover ? maxVisible * CARD + (maxVisible - 1) * GAP : collapsedHeight
  const whenText = (event: SocialProofEvent) => (event.time === undefined ? '' : typeof event.time === 'string' ? event.time : now === null ? '' : relative(event.time, now))
  const mouse = (event: PointerEvent) => event.pointerType === 'mouse'

  return (
    <div ref={root} tabIndex={-1} data-house className={cx(styles.root, position !== 'inline' && styles.fixed, styles[position.replace('-', '_')], className)} role="region" aria-label={label}>
      <ul
        className={styles.stack}
        data-expanded={expanded || undefined}
        style={{ height, '--toast-h': `${CARD}px`, '--toast-gap': `${GAP}px` } as CSSProperties}
        onPointerEnter={(e) => { if (mouse(e)) setEngaged(true) }}
        onPointerLeave={(e) => { if (mouse(e)) setEngaged(false) }}
        onPointerDown={(e) => { if (!mouse(e)) setEngaged(true) }}
        onFocus={(e) => { if (e.target.matches(':focus-visible')) setEngaged(true) }}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEngaged(false) }}
        onKeyDown={onKeyDown}
      >
        <AnimatePresence initial={false} custom={thrown.current}>
          {stack.map((toast, depth) => {
            const event = toast.event
            const covered = depth > 0 && !expanded
            const when = whenText(event)
            const body = (
              <>
                <span className={styles.avatar}>
                  {event.avatar ? <img src={event.avatar} alt="" width={40} height={40} draggable={false} /> : event.logo ? <span className={styles.logo}>{event.logo}</span> : <span aria-hidden="true">{initials(event.name)}</span>}
                </span>
                <span className={styles.copy}>
                  <span className={styles.line}><strong className={styles.name}>{event.name}</strong> {event.action}</span>
                  <span className={styles.meta}>
                    {event.meta ? <span className={styles.metaText}>{event.meta}</span> : null}
                    {when ? <span className={styles.when}>{when}</span> : null}
                    {event.verified ? <span className={styles.verified}><BadgeCheck size={iconSize.xs} aria-hidden="true" />{typeof event.verified === 'string' ? event.verified : 'Verified'}</span> : null}
                  </span>
                </span>
              </>
            )
            return (
              <motion.li
                key={toast.key}
                data-toast={toast.key}
                className={styles.toast}
                style={{ zIndex: maxVisible - depth, [top ? 'top' : 'bottom']: 0, transformOrigin: top ? 'top center' : 'bottom center' }}
                aria-hidden={covered || undefined}
                variants={{
                  exit: (gone: { key: string; direction: 1 | -1 } | null) =>
                    gone?.key === toast.key && !reduced
                      ? { opacity: 0, x: gone.direction * SWIPE * 2, transition: transitions.exit }
                      : { opacity: 0, transition: transitions.exit },
                }}
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: -sign * PEEK * 2, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, y: sign * depth * (expanded ? CARD + GAP : PEEK), scale: expanded ? 1 : 1 - depth * 0.05 }}
                exit="exit"
                transition={reduced ? transitions.instant : transitions.layout}
                drag={covered ? false : 'x'}
                dragSnapToOrigin
                {...gesture}
                onDragStart={() => { dragged.current = true }}
                onDragEnd={(_: unknown, info: PanInfo) => {
                  window.setTimeout(() => { dragged.current = false })
                  if (Math.abs(info.offset.x) > SWIPE || Math.abs(info.velocity.x) > FLING) dismiss(toast, info.offset.x < 0 ? -1 : 1)
                }}
              >
                <div className={cx(styles.card, covered && styles.covered)}>
                  {onSelect ? (
                    <button type="button" className={styles.select} onClick={() => { if (!dragged.current) onSelect(event) }} tabIndex={covered ? -1 : 0}>{body}</button>
                  ) : (
                    <div className={styles.select}>{body}</div>
                  )}
                  <button type="button" data-dismiss className={styles.dismiss} aria-label={`Dismiss: ${event.name} ${event.action}`} tabIndex={covered ? -1 : 0} onClick={(e) => { refocus.current = e.detail === 0; dismiss(toast) }}>
                    <X size={iconSize.sm} aria-hidden="true" />
                  </button>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      <span className={styles.srOnly} role="status" aria-live="polite">{status}</span>
    </div>
  )
}

/** The stack on its own, with controls to bring the next sample note in or hold the feed. */
export function ActivityPopupsDemo() {
  const [paused, setPaused] = useState(false)
  const [advance, setAdvance] = useState(0)
  return (
    <div className={styles.demo} data-house>
      <ActivityPopups paused={paused} advance={advance} interval={5000} />
      <div className={styles.demoBar}>
        <Button size="sm" variant="secondary" onClick={() => setAdvance((value) => value + 1)}>Show next</Button>
        <Button size="sm" variant="ghost" onClick={() => setPaused((value) => !value)}>{paused ? 'Resume feed' : 'Pause feed'}</Button>
      </div>
      <p className={styles.demoNote}>Sample activity. No visits are recorded.</p>
    </div>
  )
}
