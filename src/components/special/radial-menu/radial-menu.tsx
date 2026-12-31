'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { Archive, Check, Copy, MoreHorizontal, Pin, RotateCcw, Share2, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { iconSize, stagger } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { noteArt } from './radial-menu-art'
import styles from './radial-menu.module.css'

/** One action on the arc. */
export interface OrbitAction {
  /** Stable id passed to onAction. */
  id: string
  /** Accessible name and the text shown while targeted. */
  label: string
  /** Icon drawn in the action button. */
  icon: ReactNode
  /** Short confirmation shown after firing. Defaults to the label. */
  done?: string
  /** Use danger for destructive actions. */
  tone?: 'neutral' | 'danger'
}

const sample: OrbitAction[] = [
  { id: 'pin', label: 'Pin', icon: <Pin size={iconSize.lg} />, done: 'Pinned' },
  { id: 'share', label: 'Share', icon: <Share2 size={iconSize.lg} />, done: 'Shared' },
  { id: 'duplicate', label: 'Duplicate', icon: <Copy size={iconSize.lg} />, done: 'Duplicated' },
  { id: 'archive', label: 'Archive', icon: <Archive size={iconSize.lg} />, done: 'Archived' },
  { id: 'delete', label: 'Delete', icon: <Trash2 size={iconSize.lg} />, done: 'Moved to trash', tone: 'danger' },
]

export interface RadialMenuProps {
  /** Three to six actions. */
  actions?: OrbitAction[]
  /** Called with the fired action's id. */
  onAction?: (id: string) => void
  /** Accessible name of the button and menu, also shown while the arc is open and nothing is targeted. */
  label?: string
  /** Distance from the button center to each action, in px. */
  radius?: number
  /** Degrees the arc spans. */
  spread?: number
  /** Degrees the arc opens toward: -90 up, 0 right, 90 down, 180 left. */
  direction?: number
  /** Disables the trigger and closes the arc. */
  disabled?: boolean
  /** Announces confirmations in a polite status region. */
  announce?: boolean
  /** Called when the arc opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Class on the root element. */
  className?: string
}

const DEAD_ZONE = 34
const rad = (deg: number) => (deg * Math.PI) / 180
const wrap = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180

function ActionItem({ action, index, count, angle, radius, open, reduced, px, py, rove, active, setRef, onFire, onFocus, onHover }: {
  action: OrbitAction
  index: number
  count: number
  angle: number
  radius: number
  open: boolean
  reduced: boolean
  px: MotionValue<number>
  py: MotionValue<number>
  rove: boolean
  active: boolean
  setRef: (el: HTMLButtonElement | null) => void
  onFire: () => void
  onFocus: () => void
  onHover: (on: boolean) => void
}) {
  const p = useMotionValue(open ? 1 : 0)
  const o = useMotionValue(open ? 1 : 0)
  useEffect(() => {
    if (reduced) {
      p.set(open ? 1 : 0)
      const fade = animate(o, open ? 1 : 0, transitions.instant)
      return () => fade.stop()
    }
    const delay = open ? index * stagger.item : (count - 1 - index) * stagger.item
    const a = animate(p, open ? 1 : 0, { ...transitions.gesture, delay })
    const b = animate(o, open ? 1 : 0, { ...transitions.enter, delay })
    return () => {
      a.stop()
      b.stop()
    }
  }, [open, reduced, index, count, p, o])
  const tx = Math.cos(rad(angle)) * radius
  const ty = Math.sin(rad(angle)) * radius
  const place = (pv: number, pxv: number, pyv: number, axis: 0 | 1) => {
    const swirl = reduced ? 0 : (1 - pv) * 0.8
    const r = radius * pv
    const base = axis === 0 ? Math.cos(rad(angle) + swirl) * r : Math.sin(rad(angle) + swirl) * r
    if (reduced || pv < 0.95) return base
    const dx = pxv - tx
    const dy = pyv - ty
    const d = Math.hypot(dx, dy)
    if (d === 0 || d > 90) return base
    return base + ((axis === 0 ? dx : dy) / d) * (1 - d / 90) * 8
  }
  const x = useTransform([p, px, py], ([pv, a, b]: number[]) => place(pv ?? 0, a ?? 0, b ?? 0, 0))
  const y = useTransform([p, px, py], ([pv, a, b]: number[]) => place(pv ?? 0, a ?? 0, b ?? 0, 1))
  // The targeted action swells on a spring, so a drag across the arc feels like a magnet passing under the finger.
  const boost = useMotionValue(0)
  useEffect(() => {
    if (reduced) return
    const c = animate(boost, active ? 1 : 0, transitions.gesture)
    return () => c.stop()
  }, [active, reduced, boost])
  const scale = useTransform([p, boost], ([v, b]: number[]) => (reduced ? 1 : (0.7 + 0.3 * clamp(v ?? 0, 0, 1)) * (1 + 0.14 * (b ?? 0))))
  return (
    <motion.button
      ref={setRef}
      type="button"
      role="menuitem"
      aria-label={action.label}
      tabIndex={rove ? 0 : -1}
      className={styles.action}
      data-tone={action.tone ?? 'neutral'}
      data-active={active || undefined}
      style={{ x, y, scale, opacity: o }}
      onClick={onFire}
      onFocus={onFocus}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(false)}
    >
      {action.icon}
    </motion.button>
  )
}

function PillText({ text, onWidth, reduced }: { text: string; onWidth: (w: number) => void; reduced: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  useLayoutEffect(() => {
    if (ref.current) onWidth(ref.current.offsetWidth)
  }, [text, onWidth])
  return (
    <motion.span ref={ref} className={styles.pillText} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
      {text}
    </motion.span>
  )
}

/** A round button whose actions orbit out along an arc. Press, drag onto an action and release to fire it, or tap to keep the arc open and tap again to close it. */
export function RadialMenu({
  actions = sample,
  onAction,
  label = 'Quick actions',
  radius = 116,
  spread = 150,
  direction = -90,
  disabled = false,
  announce = true,
  onOpenChange,
  className,
}: RadialMenuProps) {
  const reduced = useReducedMotion()
  const id = useId()
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<number | null>(null)
  const [cancel, setCancel] = useState(false)
  const [rove, setRove] = useState(0)
  const [done, setDone] = useState('')
  const [pillWidth, setPillWidth] = useState(0)
  const later = useTimeout()
  const trigger = useRef<HTMLButtonElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const items = useRef<(HTMLButtonElement | null)[]>([])
  const press = useRef<{ at: number; wasOpen: boolean; dragged: boolean } | null>(null)
  const focusAfter = useRef<number | null>(null)
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const width = useMotionValue(0)
  const count = actions.length
  const step = count > 1 ? spread / (count - 1) : 0
  const angles = actions.map((_, i) => (count > 1 ? direction - spread / 2 + i * step : direction))

  useEffect(() => {
    if (reduced) width.set(pillWidth)
    else {
      const controls = animate(width, pillWidth, transitions.press)
      return () => controls.stop()
    }
  }, [pillWidth, reduced, width])

  const change = useCallback(
    (next: boolean) => {
      if (open !== next) onOpenChange?.(next)
      setOpen(next)
      if (!next) {
        setTarget(null)
        setCancel(false)
      }
    },
    [onOpenChange, open],
  )

  useEffect(() => {
    if (disabled && open) change(false)
  }, [change, disabled, open])

  useEffect(() => {
    if (open && focusAfter.current !== null) {
      const i = focusAfter.current
      focusAfter.current = null
      setRove(i)
      items.current[i]?.focus({ preventScroll: true })
    }
  }, [open])

  const fire = (i: number) => {
    const action = actions[i]
    if (!action) return
    const wasFocused = root.current?.contains(document.activeElement) ?? false
    onAction?.(action.id)
    setDone(action.done ?? action.label)
    later(() => setDone(''), 1400)
    change(false)
    if (wasFocused) trigger.current?.focus({ preventScroll: true })
  }

  const locate = (e: ReactPointerEvent) => {
    const rect = trigger.current?.getBoundingClientRect()
    if (!rect) return null
    const dx = e.clientX - (rect.left + rect.width / 2)
    const dy = e.clientY - (rect.top + rect.height / 2)
    if (e.pointerType !== 'touch') {
      px.set(dx)
      py.set(dy)
    }
    return { dx, dy, dist: Math.hypot(dx, dy) }
  }

  const onPointerDown = (e: ReactPointerEvent) => {
    if (disabled || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    press.current = { at: Date.now(), wasOpen: open, dragged: false }
    if (!open) change(true)
  }
  const onPointerMove = (e: ReactPointerEvent) => {
    const where = locate(e)
    const down = press.current
    if (!where || !down) return
    if (where.dist <= DEAD_ZONE) {
      setTarget(null)
      setCancel(false)
      return
    }
    down.dragged = true
    const heading = (Math.atan2(where.dy, where.dx) * 180) / Math.PI
    let best = -1
    let bestDiff = Infinity
    angles.forEach((a, i) => {
      const diff = Math.abs(wrap(heading - a))
      if (diff < bestDiff) {
        bestDiff = diff
        best = i
      }
    })
    const reach = count > 1 ? step * 0.75 : 40
    if (bestDiff <= reach && best >= 0) {
      setTarget(best)
      setCancel(false)
    } else {
      setTarget(null)
      setCancel(true)
    }
  }
  const onPointerUp = (e: ReactPointerEvent) => {
    const down = press.current
    press.current = null
    if (!down) return
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId)
    if (down.dragged) {
      if (target !== null) fire(target)
      else change(false)
    } else if (down.wasOpen || Date.now() - down.at > 380) change(false)
  }

  const onTriggerClick = (e: ReactMouseEvent) => {
    if (e.detail !== 0 || disabled) return
    if (open) change(false)
    else {
      focusAfter.current = 0
      change(true)
    }
  }
  const onKeyDown = (e: KeyboardEvent) => {
    const onTrigger = e.target === trigger.current
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      change(false)
      trigger.current?.focus({ preventScroll: true })
      return
    }
    if (onTrigger) {
      if (disabled) return
      const forward = e.key === 'ArrowDown' || e.key === 'ArrowRight'
      const backward = e.key === 'ArrowUp' || e.key === 'ArrowLeft'
      if (forward || backward) {
        e.preventDefault()
        focusAfter.current = e.key === 'ArrowUp' ? count - 1 : 0
        if (open) {
          items.current[focusAfter.current]?.focus()
          focusAfter.current = null
        } else change(true)
      }
      return
    }
    const at = items.current.findIndex((el) => el === document.activeElement)
    if (at < 0) return
    let next = -1
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (at + 1) % count
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (at - 1 + count) % count
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = count - 1
    if (next < 0) return
    e.preventDefault()
    setRove(next)
    items.current[next]?.focus()
  }
  const onBlur = (e: ReactFocusEvent) => {
    if (!open || press.current) return
    if (!e.relatedTarget || !root.current?.contains(e.relatedTarget as Node)) change(false)
  }

  const pill = cancel ? 'Release to cancel' : target !== null ? (actions[target]?.label ?? '') : done ? done : open ? label : ''
  const dirX = Math.cos(rad(direction)) * 52
  const dirY = Math.sin(rad(direction)) * 52
  const first = angles[0] ?? direction
  const last = angles[angles.length - 1] ?? direction
  const arcPoint = (a: number) => `${Math.cos(rad(a)) * radius} ${Math.sin(rad(a)) * radius}`
  const glyph = done && !open ? 'done' : open ? 'close' : 'more'
  const lens = target !== null ? angles[target] : undefined

  return (
    <div ref={root} data-house className={cx(styles.root, className)} onKeyDown={onKeyDown} onBlur={onBlur}>
      <div className={styles.layer}>
        <svg className={styles.arc} width="1" height="1" aria-hidden="true" data-open={open || undefined} style={{ overflow: 'visible' }}>
          {count > 1 && <motion.path initial={false} animate={{ pathLength: open ? 1 : 0 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: open ? 0 : 0.05 }} d={`M${arcPoint(first)}A${radius} ${radius} 0 ${spread > 180 ? 1 : 0} 1 ${arcPoint(last)}`} />}
        </svg>
        <motion.span
          className={styles.lens}
          aria-hidden="true"
          initial={false}
          animate={lens === undefined ? { opacity: 0, x: 0, y: 0 } : { opacity: 1, x: Math.cos(rad(lens)) * radius, y: Math.sin(rad(lens)) * radius }}
          transition={reduced ? transitions.instant : transitions.gesture}
        />
        <div id={`${id}-menu`} role="menu" aria-label={label} className={styles.menu} inert={!open}>
          {actions.map((action, i) => (
            <ActionItem
              key={action.id}
              action={action}
              index={i}
              count={count}
              angle={angles[i] ?? direction}
              radius={radius}
              open={open}
              reduced={reduced}
              px={px}
              py={py}
              rove={i === rove}
              active={target === i}
              setRef={(el) => {
                items.current[i] = el
              }}
              onFire={() => fire(i)}
              onFocus={() => {
                setRove(i)
                setTarget(i)
              }}
              onHover={(on) => !press.current && setTarget(on ? i : null)}
            />
          ))}
        </div>
        <div className={styles.pillAnchor} style={{ left: dirX, top: dirY }}>
          <AnimatePresence initial={false}>
            {pill && (
              <motion.div key="pill" className={styles.pill} style={{ width: pillWidth ? width : undefined }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: target === null && open ? 0.18 : 0 }} aria-hidden="true">
                <AnimatePresence initial={false} mode="popLayout">
                  <PillText key={pill} text={pill} onWidth={(w) => setPillWidth(w + 32)} reduced={reduced} />
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        data-open={open || undefined}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${id}-menu`}
        aria-disabled={disabled || undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClick={onTriggerClick}
      >
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={glyph} className={styles.glyph} initial={reduced ? { opacity: 0 } : { opacity: 0, rotate: -60 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
            {glyph === 'done' ? <Check size={iconSize.lg} aria-hidden="true" /> : glyph === 'close' ? <X size={iconSize.lg} aria-hidden="true" /> : <MoreHorizontal size={iconSize.lg} aria-hidden="true" />}
          </motion.span>
        </AnimatePresence>
      </button>
      <p className={styles.srOnly} role="status" aria-live="polite">{announce ? done : ''}</p>
    </div>
  )
}

export function RadialMenuDemo() {
  const [run, setRun] = useState(0)
  const [pinned, setPinned] = useState(false)
  const [copies, setCopies] = useState(0)
  const [last, setLast] = useState('Edited 12 min ago')
  const [open, setOpen] = useState(false)
  const onAction = (id: string) => {
    if (id === 'pin') setPinned((v) => !v)
    if (id === 'duplicate') setCopies((n) => n + 1)
    const action = sample.find((a) => a.id === id)
    if (action) setLast(`${action.done} just now`)
  }
  return (
    <section data-house className={styles.demo} aria-label="Note">
      <div className={styles.body} data-dim={open || undefined}>
        <img className={styles.photo} src={noteArt} alt="Cover of the launch plan: coloured milestone bars across a calendar grid" />
        <div className={styles.caption}>
          <h2 className={styles.heading}>Q4 launch plan</h2>
          <p className={styles.meta}>Priya Raman · {last}</p>
          <p className={styles.tags}>
            <span className={styles.tag}>Planning</span>
            {pinned && <span className={styles.tag} data-accent><Pin size={iconSize.xs} aria-hidden="true" />Pinned</span>}
            {copies > 0 && <span className={styles.tag}>{copies} {copies === 1 ? 'copy' : 'copies'}</span>}
          </p>
        </div>
      </div>
      <div className={styles.dock}>
        <RadialMenu key={run} direction={-90} spread={170} radius={116} onOpenChange={setOpen} onAction={onAction} />
      </div>
      <footer className={styles.foot}>
        <p className={styles.hint}>Sample note. Press, drag to an action and release.</p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setRun((n) => n + 1)
            setPinned(false)
            setCopies(0)
            setLast('Edited 12 min ago')
            setOpen(false)
          }}
        >
          <RotateCcw size={iconSize.sm} aria-hidden="true" />Reset
        </Button>
      </footer>
    </section>
  )
}
