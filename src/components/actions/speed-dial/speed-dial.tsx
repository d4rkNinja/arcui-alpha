'use client'
import { AnimatePresence, motion, type Transition } from 'motion/react'
import { Camera, FileText, Mic, Plus, SquareCheck } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { duration, spring } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import styles from './speed-dial.module.css'

export interface GooeyMenuItem {
  /** Visible label, also the accessible name. */
  label: string
  /** Icon inside the bubble. */
  icon: ReactNode
  /** Called when the action is chosen. */
  onSelect?: () => void
  /** Disables the action. */
  disabled?: boolean
}

export interface GooeyMenuProps {
  /** Actions. The first sits nearest the button. */
  items: GooeyMenuItem[]
  /** Controlled open state. */
  open?: boolean
  /** Initial open state when uncontrolled. */
  defaultOpen?: boolean
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Where the bubbles travel. */
  direction?: 'up' | 'down' | 'left' | 'right'
  /** Side of the labels when bubbles travel up or down. */
  labelSide?: 'start' | 'end'
  /** Accessible name of the trigger and the menu. */
  label?: string
  /** Trigger icon. Turns 45 degrees when open. Defaults to a plus. */
  icon?: ReactNode
  /** Trigger diameter in px. Items are 80% of it. */
  size?: number
  /** Space between bubbles in px. */
  gap?: number
  /** Class on the root, which is exactly the trigger. Position it here. */
  className?: string
  /** Inline style on the root. */
  style?: CSSProperties
}

const openSpring: Transition = { ...spring.playful, bounce: 0.32 }
const closeSpring: Transition = spring.smooth

/** A floating action button whose actions bud off it like drops of liquid and merge back in on close. */
export function GooeyMenu({
  items,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  direction = 'up',
  labelSide = 'start',
  label = 'Create',
  icon,
  size = 56,
  gap = 14,
  className,
  style,
}: GooeyMenuProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const fid = `goo${uid.replace(/[^a-zA-Z0-9]/g, '')}`
  const [state, setState] = useState(defaultOpen)
  const open = openProp ?? state
  const [hot, setHot] = useState<number | null>(null)
  const [press, setPress] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const wantFocus = useRef(false)
  const item = Math.round(size * 0.8)
  const vertical = direction === 'up' || direction === 'down'
  const sign = direction === 'up' || direction === 'left' ? -1 : 1
  const n = items.length
  const reach = n * (item + gap) + size

  const setOpen = useCallback((next: boolean) => {
    if (openProp === undefined) setState(next)
    onOpenChange?.(next)
  }, [openProp, onOpenChange])

  const offset = (i: number) => sign * ((size + item) / 2 + gap + i * (item + gap))
  const pos = (i: number) => (vertical ? { x: 0, y: offset(i) } : { x: offset(i), y: 0 })

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open, setOpen])

  useEffect(() => {
    if (open && wantFocus.current) { wantFocus.current = false; requestAnimationFrame(() => refs.current[0]?.focus()) }
  }, [open])

  const focusAt = (i: number) => refs.current[(i + n) % n]?.focus()
  const current = () => refs.current.findIndex((el) => el === document.activeElement)

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || (e.key === 'ArrowLeft' && !vertical) || (e.key === 'ArrowRight' && !vertical)) {
      e.preventDefault()
      if (open) focusAt(0)
      else { wantFocus.current = true; setOpen(true) }
    }
  }
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = current()
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus() }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); focusAt(i + 1) }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); focusAt(i - 1) }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0) }
    else if (e.key === 'End') { e.preventDefault(); focusAt(n - 1) }
  }

  const flow = (i: number): Transition => {
    if (reduced) return { duration: 0 }
    return open ? { ...openSpring, delay: i * 0.04 } : { ...closeSpring, delay: (n - 1 - i) * 0.02 }
  }
  const swell = (i: number) => (press === i ? 0.94 : hot === i && open ? 1.12 : 1)

  const rootStyle = { width: size, height: size, ['--goo-size' as string]: `${size}px`, ['--goo-item' as string]: `${item}px`, ...style } as CSSProperties
  const filterOn = !reduced

  return (
    <div
      ref={root}
      className={cx(styles.root, className)}
      style={rootStyle}
      onBlur={(e) => { if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false) }}
    >
      <svg className={styles.defs} width="0" height="0" aria-hidden="true" focusable="false">
        <defs>
          <filter id={fid} filterUnits="userSpaceOnUse" x={-reach} y={-reach} width={reach * 2 + size} height={reach * 2 + size} colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="7" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9" />
          </filter>
        </defs>
      </svg>

      <span className={styles.shadow} aria-hidden="true" />
      <div className={styles.goo} aria-hidden="true" style={filterOn ? { filter: `url(#${fid})` } : undefined}>
        <span className={styles.blob} style={{ width: size, height: size, left: 0, top: 0 }} />
        {items.map((it, i) => (
          <motion.span
            key={it.label}
            className={styles.blob}
            style={{ width: item, height: item, left: (size - item) / 2, top: (size - item) / 2 }}
            initial={false}
            animate={reduced ? { ...pos(i), opacity: open ? 1 : 0, scale: swell(i) } : open ? { ...pos(i), scale: swell(i) } : { x: 0, y: 0, scale: 1 }}
            transition={press !== null || hot !== null ? transitions.press : flow(i)}
          />
        ))}
      </div>

      <div
        id={`${uid}-menu`}
        role="menu"
        aria-label={label}
        className={styles.menu}
        inert={!open}
        onKeyDown={onMenuKey}
      >
        {items.map((it, i) => {
          const p = pos(i)
          const labelEnd = vertical && labelSide === 'end'
          return (
            <motion.div
              key={it.label}
              className={styles.slot}
              style={{ width: item, height: item, left: (size - item) / 2, top: (size - item) / 2 }}
              initial={false}
              animate={open ? { ...p, opacity: 1 } : { x: 0, y: 0, opacity: 0 }}
              transition={flow(i)}
            >
              <button
                ref={(el) => { refs.current[i] = el }}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                className={styles.item}
                onPointerEnter={() => setHot(i)}
                onPointerLeave={() => { setHot((h) => (h === i ? null : h)); setPress(null) }}
                onFocus={() => setHot(i)}
                onBlur={() => setHot((h) => (h === i ? null : h))}
                onPointerDown={() => setPress(i)}
                onPointerUp={() => setPress(null)}
                onClick={() => { it.onSelect?.(); setHot(null); setPress(null); setOpen(false); trigger.current?.focus() }}
              >
                <motion.span className={styles.icon} aria-hidden="true" animate={{ scale: swell(i) }} transition={transitions.press}>{it.icon}</motion.span>
                <motion.span
                  className={cx(styles.tag, vertical ? (labelEnd ? styles.tagEnd : styles.tagStart) : styles.tagTop)}
                  initial={false}
                  animate={{ opacity: open && (vertical || hot === i) ? 1 : 0 }}
                  transition={reduced ? { duration: 0 } : { duration: duration.fast, delay: open && vertical ? 0.12 + i * 0.04 : 0 }}
                >
                  {it.label}
                </motion.span>
              </button>
            </motion.div>
          )
        })}
      </div>

      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={`${uid}-menu`}
        onClick={(e) => { if (!open && e.detail === 0) wantFocus.current = true; setOpen(!open) }}
        onKeyDown={onTriggerKey}
      >
        <motion.span className={styles.icon} animate={{ rotate: open ? 45 : 0 }} transition={reduced ? { duration: 0 } : spring.responsive} aria-hidden="true">
          {icon ?? <Plus size={22} />}
        </motion.span>
      </button>
    </div>
  )
}

const sample: [string, ReactNode][] = [
  ['Note', <FileText size={18} />],
  ['Task', <SquareCheck size={18} />],
  ['Photo', <Camera size={18} />],
  ['Voice memo', <Mic size={18} />],
]

/** A floating action button whose labelled actions bud off it like liquid. */
export function SpeedDial({ actions = sample, onSelect }: { /** Name and icon of each action. */ actions?: [string, ReactNode][]; /** Called with the action name. */ onSelect?: (a: string) => void }) {
  const [last, setLast] = useState('')
  return (
    <div className={styles.dial}>
      <span role="status" className={styles.srOnly}>{last && `${last} chosen`}</span>
      <GooeyMenu label="Quick actions" items={actions.map(([name, icon]) => ({ label: name, icon, onSelect: () => { setLast(name); onSelect?.(name) } }))} />
    </div>
  )
}

interface Row { id: number; name: string; time: string; kind: 'task' | 'note' | 'photo' | 'voice' }
const rowIcon = (kind: Row['kind']) => (kind === 'task' ? <SquareCheck size={18} /> : kind === 'note' ? <FileText size={18} /> : kind === 'photo' ? <Camera size={18} /> : <Mic size={18} />)

/** The button floating over the list it adds to. */
export function SpeedDialDemo() {
  const [rows, setRows] = useState<Row[]>([
    { id: 1, name: 'Review launch', time: '9:40', kind: 'task' },
    { id: 2, name: 'Standup notes', time: '9:05', kind: 'note' },
  ])
  const [open, setOpen] = useState(false)
  const next = useRef(3)
  const reduced = useReducedMotion()
  const add = (name: string, kind: Row['kind']) => setRows((all) => [{ id: next.current++, name, time: 'Now', kind }, ...all].slice(0, 4))
  const items: GooeyMenuItem[] = [
    { label: 'Note', icon: <FileText size={18} />, onSelect: () => add('New note', 'note') },
    { label: 'Task', icon: <SquareCheck size={18} />, onSelect: () => add('New task', 'task') },
    { label: 'Photo', icon: <Camera size={18} />, onSelect: () => add('New photo', 'photo') },
    { label: 'Voice memo', icon: <Mic size={18} />, onSelect: () => add('New voice memo', 'voice') },
  ]
  return (
    <section className={styles.card} aria-label="Today">
      <h3 className={styles.heading}>Today</h3>
      <ul className={cx(styles.rows, open && styles.dim)}>
        <AnimatePresence initial={false}>
          {rows.map((r) => (
            <motion.li
              key={r.id}
              layout={reduced ? false : 'position'}
              className={styles.row}
              initial={reduced ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={reduced ? { duration: 0 } : transitions.spring}
            >
              <span className={styles.rowIcon} aria-hidden="true">{rowIcon(r.kind)}</span>
              <span className={styles.rowName}>{r.name}</span>
              <span className={styles.rowTime}>{r.time}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <GooeyMenu className={styles.fab} items={items} label="Create" open={open} onOpenChange={setOpen} />
    </section>
  )
}
