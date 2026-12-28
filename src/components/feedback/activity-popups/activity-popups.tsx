'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { BadgeCheck, MapPin, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { crewMarkPaths } from './activity-popups-art'
import styles from './activity-popups.module.css'

export interface SocialProofEvent {
  /** Stable id, used for keys and callbacks. */
  id: string
  /** A first name or a crew, shown in medium weight. */
  name: string
  /** What they did, read after the name: "booked a setting shift". */
  action: string
  /** Short context under the line, such as a wall or a shift. */
  meta?: string
  /** When it happened. Dates and timestamps render as relative time in the time chip; a string renders as is. */
  time?: Date | number | string
  /** Portrait URL for a person. */
  avatar?: string
  /** A crew mark drawn in currentColor, rendered at 18px when there is no avatar. */
  logo?: ReactNode
  /** Shows a check badge with a label. True reads Staff confirmed. */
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
  /** Fans the pile out while it is hovered or holds focus. */
  expandOnHover?: boolean
  /** Starts the feed over when it ends. */
  loop?: boolean
  /** Stops after this many notes in a session. */
  limit?: number
  /** Pauses the cycle from outside, for example while a dialog is open. */
  paused?: boolean
  /** Called each time a note appears. */
  onShow?: (event: SocialProofEvent) => void
  /** Called when a visitor dismisses a note. */
  onDismiss?: (event: SocialProofEvent) => void
  /** Makes each note a button, for example to open the shift board. */
  onSelect?: (event: SocialProofEvent) => void
  /** Accessible name of the region. */
  label?: string
  /** Class on the root region. */
  className?: string
}

const CrewMark = () => (
  <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    {crewMarkPaths.map((d) => <path key={d} d={d} />)}
  </svg>
)

export const sampleSocialProofEvents: SocialProofEvent[] = [
  { id: 'e1', name: 'Tomasz', action: 'claimed the blue project on the slab', meta: 'Slab wall', time: '2 h ago', avatar: v2Avatar('Tomasz Wren') },
  { id: 'e2', name: 'Ilse', action: 'booked a setting shift', meta: 'Tuesday evening', time: '3 min ago', avatar: v2Avatar('Ilse Varga') },
  { id: 'e3', name: 'Kofi', action: 'graded the new roof problems', meta: 'Roof cave', time: '8 min ago', avatar: v2Avatar('Kofi Adeyemi'), verified: true },
  { id: 'e4', name: 'Rhea', action: 'logged a first lead climb', meta: 'Lead wall', time: '11 min ago', avatar: v2Avatar('Rhea Castellan') },
  { id: 'e5', name: 'Granite Yard crew', action: 'stripped the cave for a reset', meta: 'Roof cave', time: '14 min ago', logo: <CrewMark />, verified: 'Confirmed by the head setter' },
  { id: 'e6', name: 'Bram', action: 'sent the new arete', meta: 'Arete corner', time: '19 min ago', avatar: v2Avatar('Bram Oyelaran') },
  { id: 'e7', name: 'Noor', action: 'booked a kids night', meta: 'Kids wall', time: '23 min ago', avatar: v2Avatar('Noor Hadley') },
]

const demoActivityEvents = sampleSocialProofEvents.map((event) =>
  event.id === 'e3' ? { ...event, action: 'graded the roof', meta: 'Roof', verified: 'Checked' } : event,
)

interface Toast { key: string; event: SocialProofEvent }

const GAP = 10
const CARD = 64
const relative = (time: Date | number, now: number) => {
  const mins = Math.max(0, Math.round((now - new Date(time).getTime()) / 60000))
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins} min ago`
  return `${Math.round(mins / 60)} h ago`
}
const initials = (name: string) => name.split(/\s+/).map((p) => p.charAt(0)).join('').slice(0, 2).toUpperCase()

/** A pile of gym notes that hangs from the top edge; bottom corners grow upward. Each note has a portrait tile, a two line message, and a time chip above a dismiss button. Notes cycle on an interval, pause and fan out on hover or focus. Label the feed honestly: real events only. */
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
  onShow,
  onDismiss,
  onSelect,
  label = 'Latest at the gym',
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
  const list = useRef<HTMLUListElement>(null)
  const refocus = useRef(false)
  const remaining = useRef(pre > 0 ? interval : initialDelay)
  const fired = useRef(false)

  const top = !position.startsWith('bottom')
  const sign = top ? 1 : -1
  const expanded = expandOnHover && engaged
  const done = count === 0 || (!loop && cursor >= count) || (limit !== undefined && shownCount >= limit)
  const active = !paused && !engaged && visible && !tabHidden && !done

  useEffect(() => {
    setNow(Date.now())
    const id = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(id)
  }, [])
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

  useEffect(() => {
    if (!active) return
    const start = performance.now()
    const id = window.setTimeout(() => {
      fired.current = true
      const event = events[cursor % count]
      serial.current += 1
      setStack((s) => [{ key: `t${serial.current}`, event }, ...s].slice(0, maxVisible + 1))
      setCursor((c) => c + 1)
      setShownCount((n) => n + 1)
      onShow?.(event)
    }, remaining.current)
    return () => {
      window.clearTimeout(id)
      if (fired.current) {
        fired.current = false
        remaining.current = interval
      } else remaining.current = Math.max(0, remaining.current - (performance.now() - start))
    }
  }, [active, cursor, events, count, interval, maxVisible, onShow])

  const dismiss = useCallback(
    (toast: Toast) => {
      setStack((s) => s.filter((t) => t.key !== toast.key))
      onDismiss?.(toast.event)
      setStatus(`Dismissed: ${toast.event.name} ${toast.event.action}`)
    },
    [onDismiss],
  )
  useEffect(() => {
    if (refocus.current) {
      refocus.current = false
      list.current?.querySelector<HTMLElement>('[data-front="true"] [data-dismiss]')?.focus()
    }
  }, [stack])
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    if (e.key !== 'Escape' || !stack.length) return
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-toast]')
    const toast = stack.find((t) => t.key === item?.dataset.toast) ?? stack[0]
    e.preventDefault()
    refocus.current = !!item
    dismiss(toast)
  }

  const stepY = expanded ? CARD + 8 : GAP
  const reserve = `calc(${CARD / 16}rem + ${maxVisible - 1} * ${GAP / 16}rem)`

  const whenText = (t: SocialProofEvent) => (t.time === undefined ? '' : typeof t.time === 'string' ? t.time : now === null ? '' : relative(t.time, now))

  return (
    <div ref={root} data-house className={cx(styles.root, position !== 'inline' && styles.fixed, styles[position.replace('-', '_')], className)} role="region" aria-label={label}>
      <ul
        ref={list}
        className={styles.stack}
        style={{ height: position === 'inline' ? reserve : `${CARD / 16}rem`, '--toast-h': `${CARD / 16}rem` } as CSSProperties}
        onPointerEnter={() => setEngaged(true)}
        onPointerLeave={() => setEngaged(false)}
        onFocus={() => setEngaged(true)}
        onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setEngaged(false) }}
        onKeyDown={onKeyDown}
      >
        <AnimatePresence initial={false}>
          {stack.map((toast, d) => {
            const t = toast.event
            const hidden = d >= maxVisible
            const covered = d > 0 && !expanded
            const verifiedLabel = typeof t.verified === 'string' ? t.verified : 'Staff confirmed'
            const when = whenText(t)
            const body = (
              <>
                <span className={cx(styles.avatar, !t.avatar && t.logo ? styles.avatarSquare : undefined)}>
                  {t.avatar ? <img src={t.avatar} alt="" width={40} height={40} /> : t.logo ? <span className={styles.logo}>{t.logo}</span> : <span className={styles.initials} aria-hidden="true">{initials(t.name)}</span>}
                </span>
                <span className={styles.copy}>
                  <span className={styles.line}><strong className={styles.name}>{t.name}</strong> {t.action}</span>
                  <span className={styles.meta}>
                    {t.meta ? <span className={styles.metaText}><MapPin size={iconSize.xs} aria-hidden="true" />{t.meta}</span> : null}
                    {t.verified ? <span className={styles.verified}><BadgeCheck size={iconSize.xs} aria-hidden="true" />{verifiedLabel}</span> : null}
                  </span>
                </span>
              </>
            )
            return (
              <motion.li
                key={toast.key}
                data-toast={toast.key}
                data-front={d === 0}
                className={styles.toast}
                style={{ zIndex: Math.max(0, maxVisible - d), [top ? 'top' : 'bottom']: 0, transformOrigin: top ? 'top center' : 'bottom center' }}
                aria-hidden={covered || hidden ? true : undefined}
                inert={hidden}
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: 16, y: -sign * 8 }}
                animate={{ opacity: hidden ? 0 : 1, x: 0, y: reduced && !expanded ? sign * d * GAP : sign * d * stepY }}
                exit={reduced ? { opacity: 0, transition: transitions.exit } : { opacity: 0, x: -16, transition: transitions.exit }}
                transition={reduced ? transitions.instant : transitions.layout}
              >
                <div className={cx(styles.card, covered && styles.covered)}>
                  {onSelect ? (
                    <button type="button" className={styles.select} onClick={() => onSelect(t)} tabIndex={covered ? -1 : 0}>{body}</button>
                  ) : (
                    <div className={styles.select}>{body}</div>
                  )}
                  <span className={styles.aside}>
                    {when ? <span className={styles.when}>{when}</span> : null}
                    <button type="button" data-dismiss className={styles.dismiss} aria-label={`Dismiss: ${t.name} ${t.action}`} tabIndex={covered || hidden ? -1 : 0} onClick={() => { refocus.current = true; dismiss(toast) }}>
                      <X size={iconSize.sm} aria-hidden="true" />
                    </button>
                  </span>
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

/** A gym shift board with the activity pile resting in its side rail. The feed starts paused; hovering or focusing fans the pile out, and the control starts the cycle. */
export function ActivityPopupsDemo() {
  const [paused, setPaused] = useState(true)
  return (
    <section className={styles.demo} data-house aria-label="Gym shift board">
      <header className={styles.demoHead}>
        <div className={styles.demoTitle}>
          <h3>Granite Yard shift board</h3>
          <p>Sample activity. No visits are recorded.</p>
        </div>
        <button type="button" className={styles.demoToggle} aria-pressed={!paused} onClick={() => setPaused((value) => !value)}>
          {paused ? 'Resume activity' : 'Pause activity'}
        </button>
      </header>
      <div className={styles.demoGrid}>
        <div className={styles.demoBoard} aria-hidden="true">
          <div className={styles.demoBoardRow}><span>Slab wall</span><strong>Reset tonight</strong></div>
          <div className={styles.demoBoardRow}><span>Lead wall</span><strong>Open</strong></div>
          <div className={styles.demoBoardRow}><span>Roof cave</span><strong>Setting in progress</strong></div>
          <div className={styles.demoBoardRow}><span>Kids wall</span><strong>Open</strong></div>
        </div>
        <aside className={styles.demoRail} aria-label="Latest gym activity">
          <div className={styles.demoRailHead}>
            <strong>Latest at the gym</strong>
            <span>{paused ? 'Paused' : 'Live'}</span>
          </div>
          <ActivityPopups events={demoActivityEvents} paused={paused} prefill={3} maxVisible={3} loop={false} />
        </aside>
      </div>
    </section>
  )
}
