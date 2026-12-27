'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform, type MotionValue } from 'motion/react'
import { Bell, Check, MoreHorizontal, Pause, RotateCcw, Share2, TriangleAlert, Warehouse, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FocusEvent as ReactFocusEvent, type KeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { iconSize, stagger } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import { cabinArt } from './radial-menu-art'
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
  { id: 'hold', label: 'Hold at station', icon: <Pause size={iconSize.lg} />, done: 'Held at station' },
  { id: 'attendant', label: 'Call attendant', icon: <Bell size={iconSize.lg} />, done: 'Attendant called' },
  { id: 'shed', label: 'Send to shed', icon: <Warehouse size={iconSize.lg} />, done: 'Sent to shed' },
  { id: 'share', label: 'Share status', icon: <Share2 size={iconSize.lg} />, done: 'Status link copied' },
  { id: 'fault', label: 'Report fault', icon: <TriangleAlert size={iconSize.lg} />, done: 'Fault reported', tone: 'danger' },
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
  const scale = useTransform(p, (v) => (reduced ? 1 : 0.7 + 0.3 * clamp(v, 0, 1)))
  const filter = useTransform(p, (v) => (reduced ? 'none' : `blur(${(1 - clamp(v, 0, 1)) * 4}px)`))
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
      style={{ x, y, scale, opacity: o, filter }}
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
    <motion.span ref={ref} className={styles.pillText} initial={reduced ? { opacity: 0 } : { opacity: 0, filter: 'blur(4px)' }} animate={reduced ? { opacity: 1 } : { opacity: 1, filter: 'blur(0px)' }} exit={{ opacity: 0 }} transition={transitions.enter}>
      {text}
    </motion.span>
  )
}

/** A square button that bursts into an arc of actions. Press, drag onto an action and release to fire it, or tap to keep the arc open and tap again to close it. */
export function RadialMenu({
  actions = sample,
  onAction,
  label = 'Cabin actions',
  radius = 104,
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
      setOpen((cur) => {
        if (cur !== next) onOpenChange?.(next)
        return next
      })
      if (!next) {
        setTarget(null)
        setCancel(false)
      }
    },
    [onOpenChange],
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
  const dirX = Math.cos(rad(direction)) * 54
  const dirY = Math.sin(rad(direction)) * 54
  const first = angles[0] ?? direction
  const last = angles[angles.length - 1] ?? direction
  const arcPoint = (a: number) => `${Math.cos(rad(a)) * radius} ${Math.sin(rad(a)) * radius}`
  const glyph = done && !open ? 'done' : open ? 'close' : 'more'
  const lens = target !== null ? angles[target] : undefined

  return (
    <div ref={root} data-house className={cx(styles.root, className)} onKeyDown={onKeyDown} onBlur={onBlur}>
      <div className={styles.layer}>
        <svg className={styles.arc} width="1" height="1" aria-hidden="true" data-open={open || undefined} style={{ overflow: 'visible' }}>
          {count > 1 && <path d={`M${arcPoint(first)}A${radius} ${radius} 0 ${spread > 180 ? 1 : 0} 1 ${arcPoint(last)}`} />}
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
              <motion.div key="pill" className={styles.pill} style={{ width: pillWidth ? width : undefined }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} aria-hidden="true">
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

/** Preview: the menu on a cabin board panel. The ledger dims while the arc is open, and Reset sits in the header. */
export function RadialMenuDemo() {
  const [run, setRun] = useState(0)
  const [holds, setHolds] = useState(2)
  const [open, setOpen] = useState(false)
  return (
    <section data-house className={styles.demo} aria-label="Cabin board">
      <header className={styles.head}>
        <h2 className={styles.heading}>Cabin 14, line 2</h2>
        <button
          type="button"
          className={styles.reset}
          onClick={() => {
            setRun((n) => n + 1)
            setHolds(2)
            setOpen(false)
          }}
        >
          <RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset
        </button>
      </header>
      <div className={styles.body} data-dim={open || undefined}>
        <img className={styles.photo} src={cabinArt} alt="A grey cabin docked at the valley platform at dusk, with the cable rising to the right" />
        <dl className={styles.ledger}>
          <div><dt>Location</dt><dd>Valley platform</dd></div>
          <div><dt>Passengers</dt><dd>6 of 8</dd></div>
          <div><dt>Door sensor</dt><dd>Fault logged</dd></div>
          <div><dt>Holds today</dt><dd>{holds}</dd></div>
        </dl>
      </div>
      <footer className={styles.foot}>
        <p className={styles.hint}>Press the button for actions, or drag to one and release.</p>
        <RadialMenu key={run} direction={-135} spread={100} radius={124} onOpenChange={setOpen} onAction={(a) => a === 'hold' && setHolds((n) => n + 1)} />
      </footer>
    </section>
  )
}
