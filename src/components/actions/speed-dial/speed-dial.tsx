'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, MessageSquare, Mic, Paperclip, Plus, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { blur, distance, duration, iconSize, spring, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import styles from './speed-dial.module.css'

export interface GooeyMenuItem {
  /** Visible label, also the accessible name. */
  label: string
  /** Icon inside the round action. */
  icon: ReactNode
  /** Called when the action is chosen. */
  onSelect?: () => void
  /** Disables the action. */
  disabled?: boolean
  /** One letter that chooses this action while the dial is open. */
  shortcut?: string
}

export interface GooeyMenuProps {
  /** Actions. The first sits nearest the trigger. */
  items: GooeyMenuItem[]
  /** Controlled open state. */
  open?: boolean
  /** Open state at first when uncontrolled. */
  defaultOpen?: boolean
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Direction the actions bud off the trigger. */
  direction?: 'up' | 'down' | 'left' | 'right'
  /** Where the labels sit when the actions travel up or down. 'start' puts them before the buttons, for a trigger near the end edge. */
  labelSide?: 'start' | 'end'
  /** Accessible name of the trigger and the menu. */
  label?: string
  /** Trigger icon. It turns 45 degrees when open. Defaults to a plus. */
  icon?: ReactNode
  /** Trigger diameter in px. Defaults to the large control height of the current density plus a step. */
  size?: number
  /** Space between the round actions, in px. */
  gap?: number
  /** Class on the root, which is exactly the trigger. Place it with this. */
  className?: string
  /** Inline style on the root. */
  style?: CSSProperties
}

const AXIS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const

/** A round button whose actions bud off like liquid and merge back into it. */
export function GooeyMenu({
  items,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  direction = 'up',
  labelSide = 'start',
  label = 'Add',
  icon,
  size,
  gap,
  className,
  style,
}: GooeyMenuProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const goo = `${uid.replace(/:/g, '')}goo`
  const [state, setState] = useState(defaultOpen)
  const open = openProp ?? state
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const wantFocus = useRef(false)
  /** Distance between neighbouring centres, measured so tokens, density and the size prop all apply. */
  const ruler = useRef<HTMLSpanElement>(null)
  const [step, setStep] = useState(0)
  const vertical = direction === 'up' || direction === 'down'
  const [ax, ay] = AXIS[direction]
  const n = items.length

  useEffect(() => {
    const node = ruler.current
    if (node) setStep(node.offsetWidth)
  }, [open, size, gap])

  const setOpen = useCallback((next: boolean) => {
    if (openProp === undefined) setState(next)
    onOpenChange?.(next)
  }, [openProp, onOpenChange])

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', down)
    return () => document.removeEventListener('pointerdown', down)
  }, [open, setOpen])

  useEffect(() => {
    if (!open || !wantFocus.current) return
    wantFocus.current = false
    const frame = requestAnimationFrame(() => refs.current[0]?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [open])

  const focusAt = (i: number) => refs.current[(i + n) % n]?.focus()
  const current = () => refs.current.findIndex((el) => el === document.activeElement)
  const choose = (it: GooeyMenuItem) => { it.onSelect?.(); setOpen(false); trigger.current?.focus({ preventScroll: true }) }

  /** The arrow pointing away from the trigger moves to the next action. */
  const away = direction === 'up' ? 'ArrowUp' : direction === 'down' ? 'ArrowDown' : direction === 'left' ? 'ArrowLeft' : 'ArrowRight'
  const back = direction === 'up' ? 'ArrowDown' : direction === 'down' ? 'ArrowUp' : direction === 'left' ? 'ArrowRight' : 'ArrowLeft'

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || (!vertical && (e.key === 'ArrowLeft' || e.key === 'ArrowRight'))) {
      e.preventDefault()
      if (open) focusAt(0)
      else { wantFocus.current = true; setOpen(true) }
    }
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!open || e.ctrlKey || e.metaKey || e.altKey) return
    const i = current()
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); trigger.current?.focus(); return }
    const hit = e.key.length === 1 ? items.find((it) => !it.disabled && it.shortcut?.toLowerCase() === e.key.toLowerCase()) : undefined
    if (hit) { e.preventDefault(); choose(hit); return }
    if (i < 0) return
    if (e.key === away) { e.preventDefault(); focusAt(i + 1) }
    else if (e.key === back) { e.preventDefault(); focusAt(i - 1) }
    else if (e.key === 'Home') { e.preventDefault(); focusAt(0) }
    else if (e.key === 'End') { e.preventDefault(); focusAt(n - 1) }
  }

  /** Where an action rests, and how it gets there: jelly on the way out, quick and clean on the way back. */
  const at = (i: number) => ({ x: ax * step * (i + 1), y: ay * step * (i + 1) })
  const travel = (i: number) => (reduced ? { duration: 0 } : { ...spring.jelly, delay: i * stagger.item })
  const retract = (i: number) => (reduced ? { duration: 0 } : { ...transitions.exit, delay: (n - 1 - i) * stagger.char })
  const rootStyle = {
    ...(size ? { ['--dial-size']: `${size}px` } : null),
    ...(gap !== undefined ? { ['--dial-gap']: `${gap}px` } : null),
    ['--dial-count']: n,
    ...style,
  } as CSSProperties

  return (
    <div
      ref={root}
      className={cx(styles.root, className)}
      data-house
      data-direction={direction}
      data-align={labelSide}
      data-open={open || undefined}
      style={rootStyle}
      onKeyDown={onKey}
      onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setOpen(false) }}
    >
      <span ref={ruler} className={styles.ruler} aria-hidden="true" />
      <AnimatePresence>
        {open && !reduced && step > 0 && (
          /* Plain discs under the buttons. The filter fuses the ones that are close into one drop. */
          <motion.span key="goo" className={styles.goo} style={{ filter: `url(#${goo})` }} aria-hidden="true" exit={{ opacity: 1, transition: { duration: duration.exit + n * stagger.char } }}>
            <span className={styles.drop} />
            {items.map((it, i) => (
              <motion.span key={it.label} className={styles.drop} initial={{ x: 0, y: 0 }} animate={{ ...at(i), transition: travel(i) }} exit={{ x: 0, y: 0, transition: retract(i) }} />
            ))}
          </motion.span>
        )}
      </AnimatePresence>
      <svg className={styles.defs} aria-hidden="true">
        <filter id={goo} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
          <feGaussianBlur in="SourceGraphic" stdDeviation={blur.text} result="soft" />
          <feColorMatrix in="soft" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -10" />
        </filter>
      </svg>
      <div id={`${uid}-menu`} role={open ? 'menu' : undefined} aria-label={open ? label : undefined} aria-orientation={open ? (vertical ? 'vertical' : 'horizontal') : undefined} className={styles.menu}>
        <AnimatePresence>
          {open && items.map((it, i) => (
            <motion.button
              key={it.label}
              ref={(el: HTMLButtonElement | null) => { refs.current[i] = el }}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              aria-keyshortcuts={it.shortcut}
              className={styles.item}
              initial={reduced ? { ...at(i), opacity: 0 } : { x: 0, y: 0, opacity: 1 }}
              animate={{ ...at(i), opacity: 1, transition: travel(i) }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { x: 0, y: 0, opacity: 0, transition: retract(i) }}
              onClick={() => choose(it)}
            >
              <motion.span className={styles.icon} aria-hidden="true" initial={reduced ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={travel(i)}>{it.icon}</motion.span>
              {/* Labels leave at once on close, before the buttons stack up and their words would land on each other. */}
              <motion.span className={styles.label} initial={reduced ? false : { opacity: 0, x: vertical ? (labelSide === 'start' ? distance.md : -distance.md) : 0 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.instant }} transition={reduced ? { duration: 0 } : { ...transitions.enter, delay: duration.exit + i * stagger.item }}>
                <span>{it.label}</span>
                {it.shortcut && vertical && <kbd className={styles.kbd} aria-hidden="true">{it.shortcut.toUpperCase()}</kbd>}
              </motion.span>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>

      <Button
        ref={trigger}
        type="button"
        iconOnly
        size="lg"
        className={styles.trigger}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? `${uid}-menu` : undefined}
        onClick={(e) => { if (!open && e.detail === 0) wantFocus.current = true; setOpen(!open) }}
        onKeyDown={onTriggerKey}
      >
        <motion.span className={styles.turn} animate={{ rotate: open ? 45 : 0 }} transition={reduced ? { duration: 0 } : spring.responsive} aria-hidden="true">
          {icon ?? <Plus size={iconSize.xl} />}
        </motion.span>
      </Button>
    </div>
  )
}

const sample: [string, ReactNode][] = [
  ['Comment', <MessageSquare size={iconSize.lg} />],
  ['Photo', <Camera size={iconSize.lg} />],
  ['File', <Paperclip size={iconSize.lg} />],
  ['Voice note', <Mic size={iconSize.lg} />],
]

/** Attachments that bud off a round button and travel to the right. */
export function SpeedDial({ actions = sample, onSelect }: { /** Name and icon of each action. */ actions?: [string, ReactNode][]; /** Called with the action name. */ onSelect?: (a: string) => void }) {
  const [last, setLast] = useState('')
  return (
    <section className={styles.dial} data-house aria-label="Attachments">
      <h3 className={styles.heading}>Attach to the message</h3>
      <p role="status" className={styles.status}>{last ? `${last} attached` : 'Nothing attached yet'}</p>
      <GooeyMenu direction="right" label="Add attachment" items={actions.map(([name, icon]) => ({ label: name, icon, onSelect: () => { setLast(name); onSelect?.(name) } }))} />
    </section>
  )
}

type Kind = 'comment' | 'photo' | 'file' | 'voice'
interface Row { id: number; name: string; time: string; kind: Kind }
const kindIcon: Record<Kind, ReactNode> = {
  comment: <MessageSquare size={iconSize.lg} />,
  photo: <Camera size={iconSize.lg} />,
  file: <Paperclip size={iconSize.lg} />,
  voice: <Mic size={iconSize.lg} />,
}
const start: Row[] = [
  { id: 1, name: 'Priya commented on checkout', time: '10:20', kind: 'comment' },
  { id: 2, name: 'pricing-v3.pdf', time: '9:45', kind: 'file' },
  { id: 3, name: '4 screens from Amara', time: '9:05', kind: 'photo' },
]

/** A review thread with the round button in its corner: each action buds off, adds a row and can be taken back. */
export function SpeedDialDemo() {
  const [rows, setRows] = useState<Row[]>(start)
  const [open, setOpen] = useState(false)
  const next = useRef(4)
  const reduced = useReducedMotion()
  const added = rows.find((r) => r.id > 3)
  const add = (name: string, kind: Kind) => setRows((all) => [{ id: next.current++, name, time: 'Now', kind }, ...all].slice(0, 4))
  const items: GooeyMenuItem[] = [
    { label: 'Comment', shortcut: 'c', icon: kindIcon.comment, onSelect: () => add('Your comment', 'comment') },
    { label: 'Photo', shortcut: 'p', icon: kindIcon.photo, onSelect: () => add('New photo', 'photo') },
    { label: 'File', shortcut: 'f', icon: kindIcon.file, onSelect: () => add('New file', 'file') },
    { label: 'Voice note', shortcut: 'v', icon: kindIcon.voice, onSelect: () => add('New voice note', 'voice') },
  ]
  return (
    <section className={styles.card} data-house aria-label="Design review">
      <header className={styles.cardHead}>
        <div>
          <h3 className={styles.heading}>Design review</h3>
          <p className={styles.status}>Sample thread, nothing is uploaded</p>
        </div>
        {added && <Button type="button" size="sm" variant="soft" onClick={() => setRows((all) => all.filter((r) => r.id !== added.id))}><Undo2 size={iconSize.sm} aria-hidden="true" />Undo</Button>}
      </header>
      <ul className={cx(styles.rows, open && styles.dim)}>
        <AnimatePresence initial={false}>
          {rows.map((r) => (
            <motion.li
              key={r.id}
              layout={reduced ? false : 'position'}
              className={styles.row}
              initial={reduced ? false : { opacity: 0, y: -distance.md }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0 } }}
              transition={reduced ? { duration: 0 } : transitions.spring}
            >
              <span className={styles.rowIcon} aria-hidden="true">{kindIcon[r.kind]}</span>
              <span className={styles.rowName}>{r.name}</span>
              <span className={styles.rowTime}>{r.time}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <div className={styles.corner}>
        <GooeyMenu items={items} label="Add to the review" open={open} onOpenChange={setOpen} />
      </div>
    </section>
  )
}
