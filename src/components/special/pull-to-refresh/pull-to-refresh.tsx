'use client'
import { blur, iconSize, spring, stagger } from '../../../design-system/tokens/tokens'
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'motion/react'
import { AlertCircle, ArrowDown, Check, Loader2, Receipt, RefreshCw, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { defocus, draw, fade, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { Button } from '../../actions/button/button'
import styles from './pull-to-refresh.module.css'

/** One entry of the sample activity feed. */
export interface ActivityItem {
  id: string
  /** Marker in the leading column: a person's avatar, a check or a receipt. */
  kind: 'person' | 'check' | 'receipt'
  /** Who or what did it, shown in the strong colour. */
  actor: string
  /** The verb phrase, shown muted. */
  verb: string
  /** The object of the sentence, shown in the strong colour. */
  target: string
  /** Optional quote under the sentence. */
  quote?: string
  /** Place and time, such as "Billing · 14 min ago". */
  meta: string
}

const initialItems: ActivityItem[] = [
  { id: 'a1', kind: 'person', actor: 'Priya Raman', verb: 'merged', target: 'Retry failed card payments', meta: 'Checkout · 14 min ago' },
  { id: 'a2', kind: 'check', actor: 'Build 1204', verb: 'passed on', target: 'staging', meta: 'Deploys · 22 min ago' },
  { id: 'a3', kind: 'person', actor: 'Jonas Weber', verb: 'commented on', target: 'Q4 roadmap', quote: '“Can search move to week three? Filters depend on it.”', meta: 'Planning · 38 min ago' },
  { id: 'a4', kind: 'receipt', actor: 'Northwind Labs', verb: 'paid invoice', target: 'INV-3318', meta: '$4,820.00 · 1 hr ago' },
  { id: 'a5', kind: 'person', actor: 'Amara Okafor', verb: 'closed', target: 'Export times out on large files', meta: 'Support · 3 hr ago' },
  { id: 'a6', kind: 'check', actor: 'Nightly backup', verb: 'finished for', target: 'production', meta: 'Infrastructure · yesterday' },
]

const fresh: ActivityItem[] = [
  { id: 'n1', kind: 'person', actor: 'Lena Fischer', verb: 'requested a review on', target: 'New billing emails', meta: 'Checkout · just now' },
  { id: 'n2', kind: 'receipt', actor: 'Harbor & Co', verb: 'paid invoice', target: 'INV-3319', meta: '$1,260.00 · just now' },
  { id: 'n3', kind: 'check', actor: 'Build 1205', verb: 'passed on', target: 'production', meta: 'Deploys · just now' },
]

function ActivityRow({ item }: { item: ActivityItem }) {
  return (
    <div className={styles.row}>
      <span className={styles.marker} data-kind={item.kind} aria-hidden="true">
        {item.kind === 'person' && <img src={v2Avatar(item.actor)} alt="" className={styles.avatar} />}
        {item.kind === 'check' && <Check size={iconSize.lg} />}
        {item.kind === 'receipt' && <Receipt size={iconSize.lg} />}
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

export interface PullToRefreshProps<T = ActivityItem> {
  /** Heading of the feed. */
  title?: string
  /** Short status under the heading. It reports the result of the last refresh. */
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
  /** Visible text and accessible name of the refresh button. */
  refreshLabel?: string
  /** Extra class on the root. */
  className?: string
}

/** An activity feed with pull to refresh. A line stretches like a bowstring as you pull and turns when it is time to let go. */
export function PullToRefresh<T = ActivityItem>({
  title = 'Team activity',
  subtitle = 'Updated 14 min ago',
  items,
  getKey,
  renderItem,
  onRefresh,
  threshold = 72,
  doneLabel = 'Up to date',
  errorLabel = 'Could not refresh. Try again.',
  refreshLabel = 'Refresh',
  className,
}: PullToRefreshProps<T>) {
  const reduced = useReducedMotion()
  const [own, setOwn] = useState<ActivityItem[]>(initialItems)
  const [status, setStatus] = useState(subtitle)
  const [busy, setBusy] = useState(false)
  const [armed, setArmed] = useState(false)
  const [outcome, setOutcome] = useState<'done' | 'error' | null>(null)
  const [added, setAdded] = useState<string[]>([])
  const feed = useRef<HTMLDivElement>(null)
  const pull = useMotionValue(0)
  const busyRef = useRef(false)
  const wheelDistance = useRef(0)
  const later = useTimeout()
  const max = threshold * 2.4
  const resist = useCallback((d: number) => max * (1 - Math.exp(-d / max)), [max])
  // The curve's control point is twice the pull, so its lowest point sits exactly on the top of the first row.
  const curve = useTransform(pull, (v) => `M0 0Q50 ${Math.max(0, v) * 2} 100 0`)
  const sheetY = useTransform(pull, (v) => Math.max(0, v))
  const hintY = useTransform(pull, (v) => Math.min(0, v / 2 - threshold / 2))
  const hintOpacity = useTransform(pull, [0, threshold * 0.2, threshold * 0.6], [0, 0, 1])
  const lineOpacity = useTransform(pull, [0, 4], [0, 1])
  // The arrow turns with the pull, so the point of no return is felt before the label changes.
  const arrowTurn = useTransform(pull, [0, threshold], [0, 180], { clamp: true })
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

  // Let go like a string: a short overshoot, then rest. Reduced motion opens and closes the same gap at once.
  const settle = useCallback(() => {
    if (reduced) pull.jump(0)
    else animate(pull, 0, spring.playful)
  }, [pull, reduced])

  const refresh = useCallback(async () => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setArmed(false)
    setOutcome(null)
    if (reduced) pull.jump(threshold * 0.75)
    else animate(pull, threshold * 0.75, transitions.spring)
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
            const next = batch.length ? batch : fresh.map((f, i) => ({ ...f, id: `${f.id}-${cur.length}-${i}` }))
            setAdded(next.map((f) => f.id))
            return [...next, ...cur]
          })
        }
        result = '3 new entries'
      }
      const rest = 700 - (Date.now() - started)
      if (rest > 0) await new Promise<void>((resolve) => window.setTimeout(resolve, rest))
    } catch {
      result = errorLabel
    }
    if (!aliveRef.current) return
    setBusy(false)
    setOutcome(result === errorLabel ? 'error' : 'done')
    setStatus(result)
    // Hold the result in the gap long enough to read it, then close.
    await new Promise<void>((resolve) => window.setTimeout(resolve, 900))
    if (!aliveRef.current) return
    busyRef.current = false
    settle()
  }, [doneLabel, errorLabel, onRefresh, pull, reduced, settle, threshold])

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
      setOutcome(null)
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

  const phase = busy ? 'busy' : outcome ?? (armed ? 'armed' : 'pull')

  return (
    <section data-house className={cx(styles.root, className)} aria-label={title}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <h2 className={styles.title}>{title}</h2>
          <div className={styles.subtitleWrap}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.p key={status} className={styles.subtitle} data-error={status === errorLabel || undefined} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8, filter: defocus(blur.soft) }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} exit={{ opacity: 0 }} transition={transitions.enter}>
                {status}
              </motion.p>
            </AnimatePresence>
          </div>
        </div>
        <Button variant="ghost" iconOnly aria-label={refreshLabel} title={refreshLabel} aria-disabled={busy} onClick={() => void refresh()}>
          <RefreshCw size={iconSize.md} />
        </Button>
      </header>
      <div className={styles.stage}>
        <div className={styles.gap} data-phase={phase} aria-hidden="true">
          <motion.svg className={styles.string} viewBox={`0 0 100 ${max}`} preserveAspectRatio="none" style={{ opacity: lineOpacity, height: max }}>
            <motion.path d={curve} vectorEffect="non-scaling-stroke" />
          </motion.svg>
          <motion.span className={styles.hint} style={{ opacity: hintOpacity, y: hintY, height: threshold * 0.75 }}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={phase === 'armed' ? 'pull' : phase} className={styles.hintText} {...fade}>
                {phase === 'pull' && <><motion.span className={styles.arrow} style={{ rotate: reduced ? 0 : arrowTurn }}><ArrowDown size={iconSize.md} /></motion.span>Pull to refresh</>}
                {phase === 'armed' && <><motion.span className={styles.arrow} style={{ rotate: reduced ? 180 : arrowTurn }}><ArrowDown size={iconSize.md} /></motion.span>Release to refresh</>}
                {phase === 'busy' && <><Loader2 size={iconSize.md} className={styles.spinning} />Refreshing</>}
                {phase === 'done' && <><svg className={styles.tick} viewBox="0 0 24 24" width={iconSize.md} height={iconSize.md}><motion.path d="M5 13l4 4L19 7" {...(reduced ? {} : draw)} /></svg>{status}</>}
                {phase === 'error' && <><AlertCircle size={iconSize.md} />Refresh failed</>}
              </motion.span>
            </AnimatePresence>
          </motion.span>
        </div>
        <div
          ref={feed}
          className={styles.feed}
          role="region"
          aria-label={`${title} entries`}
          tabIndex={0}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <motion.ul className={styles.list} aria-busy={busy} style={{ y: sheetY }}>
            <AnimatePresence initial={false}>
              {list.map((item) => {
                const key = keyOf(item)
                return (
                  <motion.li key={key} layout={reduced ? false : 'position'} className={styles.item} data-new={added.includes(key) || undefined} initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { ...transitions.spring, delay: Math.max(0, added.indexOf(key)) * stagger.item }}>
                    {render(item)}
                  </motion.li>
                )
              })}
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

export function PullToRefreshDemo() {
  const [run, setRun] = useState(0)
  const [fail, setFail] = useState(false)
  const failing = () => new Promise<string>((_, reject) => window.setTimeout(reject, 900))
  return (
    <div data-house className={styles.demo}>
      <PullToRefresh key={run} onRefresh={fail ? failing : undefined} />
      <div className={styles.foot}>
        <Button variant="secondary" size="sm" aria-pressed={fail} onClick={() => setFail((v) => !v)}>
          <AlertCircle size={iconSize.sm} aria-hidden="true" />{fail ? 'Failing refresh' : 'Fail refresh'}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => { setRun((n) => n + 1); setFail(false) }}>
          <RotateCcw size={iconSize.sm} aria-hidden="true" />Reset
        </Button>
      </div>
      <p className={styles.note}>Sample activity. Pull the feed down or use the refresh button.</p>
    </div>
  )
}
