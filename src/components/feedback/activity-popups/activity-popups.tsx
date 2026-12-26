'use client'
import { AnimatePresence, motion } from 'motion/react'
import { BadgeCheck, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import styles from './activity-popups.module.css'

export interface SocialProofEvent {
  /** Stable id, used for keys and callbacks. */
  id: string
  /** A first name or a company, shown in medium weight. */
  name: string
  /** What they did, read after the name: "started a Pro trial". */
  action: string
  /** Short context before the time, such as a city or a seat count. */
  meta?: string
  /** When it happened. Dates and timestamps render as relative time; a string renders as is. */
  time?: Date | number | string
  /** Portrait URL for a person. */
  avatar?: string
  /** A company mark drawn in currentColor, rendered at 18px when there is no avatar. */
  logo?: ReactNode
  /** Shows a check badge with a label. True reads Verified. */
  verified?: boolean | string
}

export type ActivityPosition = 'inline' | 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right'

export interface ActivityPopupsProps {
  /** The feed, oldest first. */
  events?: SocialProofEvent[]
  /** Milliseconds between toasts. The countdown keeps its remaining time across pauses. */
  interval?: number
  /** Milliseconds before the first toast when nothing is prefilled. */
  initialDelay?: number
  /** How many toasts stack at once. */
  maxVisible?: number
  /** How many toasts already show on mount, without an entrance. */
  prefill?: number
  /** Inline sits in the layout. The corners pin the stack to the viewport. */
  position?: ActivityPosition
  /** Fans the stack out while it is hovered or holds focus. */
  expandOnHover?: boolean
  /** Starts the feed over when it ends. */
  loop?: boolean
  /** Stops after this many toasts in a session. */
  limit?: number
  /** Pauses the cycle from outside, for example while a modal is open. */
  paused?: boolean
  /** Called each time a toast appears. */
  onShow?: (event: SocialProofEvent) => void
  /** Called when a visitor dismisses a toast. */
  onDismiss?: (event: SocialProofEvent) => void
  /** Makes each toast a button, for example to open pricing. */
  onSelect?: (event: SocialProofEvent) => void
  /** Accessible name of the region. */
  label?: string
  /** Class on the root region. */
  className?: string
}

export const sampleSocialProofEvents: SocialProofEvent[] = [
  { id: 'e1', name: 'Marcus', action: 'started a Team trial', meta: 'Austin', time: '2 h ago', avatar: v2Avatar('Marcus Johnson') },
  { id: 'e2', name: 'Sofia', action: 'started a Pro trial', meta: 'Madrid', time: '2 min ago', avatar: v2Avatar('Sofia Ramirez') },
  { id: 'e3', name: 'Daniel', action: 'subscribed to Pro yearly', meta: 'Seoul', time: '7 min ago', avatar: v2Avatar('Daniel Kim'), verified: true },
  { id: 'e4', name: 'Hannah', action: 'upgraded to Business', meta: 'Dublin', time: '11 min ago', avatar: v2Avatar('Hannah Walsh') },
  { id: 'e5', name: 'Orbit Labs', action: 'added 48 seats', meta: 'Toronto', time: '14 min ago', verified: 'Verified by billing' },
  { id: 'e6', name: 'Andre', action: 'subscribed to Pro monthly', meta: 'Lagos', time: '19 min ago', avatar: v2Avatar('Andre Williams') },
  { id: 'e7', name: 'Olivia', action: 'started a Pro trial', meta: 'Leeds', time: '23 min ago', avatar: v2Avatar('Olivia Bennett') },
]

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

/** Stacked social proof notifications that cycle on an interval, pause and fan out on hover or focus, and can be dismissed. Label the feed honestly: real events only. */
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
  const list = useRef<HTMLUListElement>(null)
  const refocus = useRef(false)
  const remaining = useRef(pre > 0 ? interval : initialDelay)
  const fired = useRef(false)

  const top = position.startsWith('top')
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

  const text = (t: SocialProofEvent) => {
    const timeText = t.time === undefined ? '' : typeof t.time === 'string' ? t.time : now === null ? '' : relative(t.time, now)
    return [t.meta, timeText].filter(Boolean).join(' · ')
  }

  return (
    <div ref={root} className={cx(styles.root, position !== 'inline' && styles.fixed, styles[position.replace('-', '_')], className)} role="region" aria-label={label}>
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
            const verifiedLabel = typeof t.verified === 'string' ? t.verified : 'Verified'
            const body = (
              <>
                <span className={styles.avatar}>
                  {t.avatar ? <img src={t.avatar} alt="" width={36} height={36} /> : t.logo ? <span className={styles.logo}>{t.logo}</span> : <span className={styles.initials} aria-hidden="true">{initials(t.name)}</span>}
                </span>
                <span className={styles.copy}>
                  <span className={styles.line}><strong className={styles.name}>{t.name}</strong> {t.action}</span>
                  <span className={styles.meta}>
                    <span className={styles.metaText}>{text(t)}</span>
                    {t.verified ? (
                      <>
                        {text(t) ? <span aria-hidden="true">·</span> : null}
                        <span className={styles.verified}><BadgeCheck size={14} aria-hidden="true" />{verifiedLabel}</span>
                      </>
                    ) : null}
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
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: -sign * 16 }}
                animate={{ opacity: hidden ? 0 : 1, y: reduced && !expanded ? sign * d * GAP : sign * d * stepY, scale: reduced || expanded ? 1 : 1 - d * 0.05 }}
                exit={reduced ? { opacity: 0, transition: transitions.exit } : { opacity: 0, scale: 0.95, transition: transitions.exit }}
                transition={reduced ? transitions.instant : transitions.layout}
              >
                <div className={cx(styles.card, covered && styles.covered)}>
                  {onSelect ? (
                    <button type="button" className={styles.select} onClick={() => onSelect(t)} tabIndex={covered ? -1 : 0}>{body}</button>
                  ) : (
                    <div className={styles.select}>{body}</div>
                  )}
                  <button type="button" data-dismiss className={styles.dismiss} aria-label={`Dismiss: ${t.name} ${t.action}`} tabIndex={covered || hidden ? -1 : 0} onClick={() => { refocus.current = true; dismiss(toast) }}>
                    <X size={14} aria-hidden="true" />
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
