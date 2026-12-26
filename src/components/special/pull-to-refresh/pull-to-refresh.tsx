'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { Check, Receipt } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import styles from './pull-to-refresh.module.css'

/** One entry of the sample activity feed. */
export interface ActivityItem {
  id: string
  /** Visual leading the row: a person's avatar, a check or a receipt. */
  kind: 'person' | 'check' | 'receipt'
  /** Who did it, shown in the strong colour. */
  actor: string
  /** The verb phrase, shown muted. */
  verb: string
  /** The object of the sentence, shown in the strong colour. */
  target: string
  /** Optional quote under the sentence. */
  quote?: string
  /** Source and time, such as "Checkout · 14 min ago". */
  meta: string
}

const initialItems: ActivityItem[] = [
  { id: 'a1', kind: 'person', actor: 'Sarah Mitchell', verb: 'merged', target: 'Retry failed card payments', meta: 'Checkout · 14 min ago' },
  { id: 'a2', kind: 'check', actor: 'Build 2481', verb: 'passed on', target: 'staging', meta: 'Deploys · 22 min ago' },
  { id: 'a3', kind: 'person', actor: 'Marcus Reed', verb: 'commented on', target: 'Q4 roadmap', quote: '“Can search move to week 3? Filters depend on it.”', meta: 'Planning · 38 min ago' },
  { id: 'a4', kind: 'receipt', actor: 'Halden Supply', verb: 'paid invoice', target: 'INV-2043', meta: '$4,820.00 · 1 hr ago' },
  { id: 'a5', kind: 'person', actor: 'Priya Nair', verb: 'opened', target: 'Webhook retries', meta: 'Platform · 2 hr ago' },
  { id: 'a6', kind: 'check', actor: 'Build 2480', verb: 'passed on', target: 'production', meta: 'Deploys · 3 hr ago' },
]

const fresh: ActivityItem[] = [
  { id: 'n1', kind: 'person', actor: 'Jonas Weber', verb: 'approved', target: 'Billing export', meta: 'Finance · just now' },
  { id: 'n2', kind: 'check', actor: 'Build 2482', verb: 'passed on', target: 'staging', meta: 'Deploys · just now' },
  { id: 'n3', kind: 'receipt', actor: 'Northgate Ltd', verb: 'paid invoice', target: 'INV-2044', meta: '$1,260.00 · just now' },
]

function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <div className={styles.row}>
      <span className={styles.lead} aria-hidden="true">
        {item.kind === 'person' && <img src={v2Avatar(item.actor)} alt="" className={styles.avatar} />}
        {item.kind === 'check' && <Check size={16} className={styles.ok} />}
        {item.kind === 'receipt' && <Receipt size={16} />}
      </span>
      <div className={styles.body}>
        <p className={styles.line}>
          <span className={styles.strong}>{item.actor}</span> {item.verb} <span className={styles.strong}>{item.target}</span>
        </p>
        {item.quote && <p className={styles.quote}>{item.quote}</p>}
        <p className={styles.meta}>{item.meta}</p>
      </div>
    </div>
  )
}

function FeedRow({ index, pull, reduced, children }: { index: number; pull: MotionValue<number>; reduced: boolean; children: ReactNode }) {
  const spread = useTransform(pull, (v) => (reduced ? 0 : v * Math.min(index, 4) * 0.07))
  return (
    <motion.li layout="position" className={styles.item} initial={reduced ? { opacity: 0 } : { opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.spring}>
      <motion.div style={{ y: spread }}>{children}</motion.div>
    </motion.li>
  )
}

export interface PullToRefreshProps<T = ActivityItem> {
  /** Heading above the feed. */
  title?: string
  /** Short status under the heading. A change rises in. */
  subtitle?: string
  /** Rows in the feed. Leave out to use the built-in sample feed, which grows when refreshed. */
  items?: readonly T[]
  /** Stable key for each row. */
  getKey?: (item: T) => string
  /** Renders one row. */
  renderItem?: (item: T) => ReactNode
  /** Runs after a pull past the threshold or a press of the refresh button. Resolve with a short result. */
  onRefresh?: () => Promise<string | void>
  /** Pull distance in px, after resistance, that arms a refresh. */
  threshold?: number
  /** Result shown when onRefresh resolves without one. */
  doneLabel?: string
  /** Result shown when onRefresh rejects. */
  errorLabel?: string
  /** Accessible name of the refresh button. */
  refreshLabel?: string
  /** Extra class on the root. */
  className?: string
}

/** A feed that refreshes when pulled past its top edge. A line in the gap stretches to the threshold, runs while loading, then gives way to the result. */
export function PullToRefresh<T = ActivityItem>({
  title = 'Brightline activity',
  subtitle = 'Updated 14 min ago',
  items,
  getKey,
  renderItem,
  onRefresh,
  threshold = 72,
  doneLabel = 'Up to date',
  errorLabel = 'Couldn’t refresh',
  refreshLabel = 'Refresh',
  className,
}: PullToRefreshProps<T>) {
  const reduced = useReducedMotion()
  const [own, setOwn] = useState<ActivityItem[]>(initialItems)
  const [status, setStatus] = useState(subtitle)
  const [busy, setBusy] = useState(false)
  const [armed, setArmed] = useState(false)
  const feed = useRef<HTMLDivElement>(null)
  const pull = useMotionValue(0)
  const busyRef = useRef(false)
  const wheelDistance = useRef(0)
  const later = useTimeout()
  const max = threshold * 2.4
  const resist = useCallback((d: number) => max * (1 - Math.exp(-d / max)), [max])
  const progress = useTransform(pull, (v) => Math.min(1, v / threshold))
  const sheetY = useTransform(pull, (v) => (reduced ? 0 : v))
  const lineOpacity = useTransform(pull, [0, threshold * 0.25], [0, 1])
  const lineY = useTransform(pull, (v) => (reduced ? 0 : v / 2))
  const list = (items ?? own) as readonly T[]
  const keyOf = (getKey ?? ((i: T) => (i as ActivityItem).id)) as (i: T) => string
  const render = (renderItem ?? ((i: T) => <ActivityRow item={i as ActivityItem} />)) as (i: T) => ReactNode
  const aliveRef = useRef(true)
  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  const settle = useCallback(() => {
    animate(pull, 0, transitions.spring)
  }, [pull])

  const refresh = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setArmed(false)
    animate(pull, threshold * 0.6, transitions.spring)
    let result: string
    try {
      const started = Date.now()
      if (onRefresh) {
        const reply = await onRefresh()
        result = typeof reply === 'string' ? reply : doneLabel
      } else {
        await new Promise<void>((resolve) => window.setTimeout(resolve, 900))
        if (aliveRef.current) {
          setOwn((cur) => {
            const batch = fresh.filter((f) => !cur.some((c) => c.id === f.id))
            return batch.length ? [...batch.map((f, i) => ({ ...f, id: `${f.id}-${cur.length}-${i}` })), ...cur] : cur
          })
        }
        result = '3 new updates'
      }
      const rest = 600 - (Date.now() - started)
      if (rest > 0) await new Promise<void>((resolve) => window.setTimeout(resolve, rest))
    } catch {
      result = errorLabel
    }
    if (!aliveRef.current) return
    busyRef.current = false
    setBusy(false)
    setStatus(result)
    settle()
  }, [doneLabel, errorLabel, onRefresh, pull, settle, threshold])

  const release = useCallback(() => {
    wheelDistance.current = 0
    if (pull.get() >= threshold && !busyRef.current) void refresh()
    else if (!busyRef.current) settle()
  }, [pull, refresh, settle, threshold])

  const track = useCallback(
    (distance: number) => {
      if (busyRef.current) return
      const v = resist(Math.max(0, distance))
      pull.set(v)
      setArmed(v >= threshold)
    },
    [pull, resist, threshold],
  )

  useEffect(() => {
    const el = feed.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      if (busyRef.current) return
      const atTop = el.scrollTop <= 0
      if (!(atTop && (e.deltaY < 0 || wheelDistance.current > 0))) return
      e.preventDefault()
      wheelDistance.current = Math.max(0, wheelDistance.current - e.deltaY)
      track(wheelDistance.current)
      later(release, 160)
    }
    let startY = 0
    let touching = false
    const onTouchStart = (e: TouchEvent) => {
      touching = el.scrollTop <= 0 && !busyRef.current
      startY = e.touches[0]?.clientY ?? 0
    }
    const onTouchMove = (e: TouchEvent) => {
      if (!touching) return
      const d = (e.touches[0]?.clientY ?? 0) - startY
      if (d <= 0) return track(0)
      if (el.scrollTop > 0) return
      e.preventDefault()
      track(d)
    }
    const onTouchEnd = () => {
      if (!touching) return
      touching = false
      release()
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchstart', onTouchStart, { passive: true })
    el.addEventListener('touchmove', onTouchMove, { passive: false })
    el.addEventListener('touchend', onTouchEnd)
    el.addEventListener('touchcancel', onTouchEnd)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchstart', onTouchStart)
      el.removeEventListener('touchmove', onTouchMove)
      el.removeEventListener('touchend', onTouchEnd)
      el.removeEventListener('touchcancel', onTouchEnd)
    }
  }, [later, release, track])

  // Mouse drag: pointer events limited to the mouse, so touch keeps native scrolling and its own listeners.
  const drag = useRef<{ y: number; active: boolean } | null>(null)
  const onPointerDown = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'mouse' || e.button !== 0 || busyRef.current) return
    if ((feed.current?.scrollTop ?? 1) > 0) return
    drag.current = { y: e.clientY, active: false }
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    const dy = e.clientY - d.y
    if (!d.active && dy > 4) {
      d.active = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    if (d.active) track(dy)
  }
  const onPointerUp = (e: ReactPointerEvent) => {
    const d = drag.current
    drag.current = null
    if (d?.active) {
      e.currentTarget.releasePointerCapture(e.pointerId)
      release()
    }
  }

  return (
    <section className={cx(styles.root, className)} aria-label={title}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>{title}</h2>
          <div className={styles.subtitleWrap}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.p key={status} className={styles.subtitle} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                {status}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
        <button type="button" className={styles.refresh} aria-label={refreshLabel} aria-disabled={busy} onClick={() => void refresh()}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2.6 3.2" aria-hidden="true" className={cx(styles.spinner, busy && styles.spinning)}>
            <circle cx="12" cy="12" r="9" />
          </svg>
        </button>
      </header>
      <div className={styles.stage}>
        <motion.div className={styles.gap} aria-hidden="true" style={{ opacity: lineOpacity, y: lineY }}>
          <motion.span className={cx(styles.line2, busy && styles.running)} data-armed={armed || undefined} style={busy ? undefined : { scaleX: progress }} />
        </motion.div>
        <div
          ref={feed}
          className={styles.feed}
          role="region"
          aria-label={`${title} feed`}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <motion.ul className={styles.list} aria-busy={busy} style={{ y: sheetY }}>
            <AnimatePresence initial={false}>
              {list.map((item, index) => (
                <FeedRow key={keyOf(item)} index={index} pull={pull} reduced={reduced}>
                  {render(item)}
                </FeedRow>
              ))}
            </AnimatePresence>
          </motion.ul>
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">
        {busy ? 'Refreshing' : status}
      </p>
    </section>
  )
}

/** Preview with the Reset control shown beside the card. */
export function PullToRefreshDemo() {
  const [run, setRun] = useState(0)
  return (
    <div className={styles.demo}>
      <PullToRefresh key={run} />
      <button type="button" className={styles.reset} onClick={() => setRun((n) => n + 1)}>
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeDasharray="2.6 3.2" aria-hidden="true"><circle cx="12" cy="12" r="9" /></svg>
        Reset
      </button>
    </div>
  )
}
