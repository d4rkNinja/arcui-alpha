'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Camera, Hammer, Package, Plus, Ruler, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { cascade, popover, transitions } from '../../../design-system/motion/presets'
import { distance, iconSize, opacity, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import styles from './speed-dial.module.css'

export interface GooeyMenuItem {
  /** Visible label, also the accessible name. */
  label: string
  /** Icon at the start of the row. */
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
  /** Direction the actions unfold: a stacked sheet up or down, an icon rail left or right. */
  direction?: 'up' | 'down' | 'left' | 'right'
  /** Which way the sheet extends when it unfolds up or down. 'start' lines its end edge up with the trigger. */
  labelSide?: 'start' | 'end'
  /** Accessible name of the trigger and the menu. */
  label?: string
  /** Trigger icon. It turns 45 degrees when open. Defaults to a plus. */
  icon?: ReactNode
  /** Trigger diameter in px. Defaults to the large control height of the current density. */
  size?: number
  /** Space between the trigger and what unfolds from it, in px. */
  gap?: number
  /** Class on the root, which is exactly the trigger. Place it with this. */
  className?: string
  /** Inline style on the root. */
  style?: CSSProperties
}

/** A round primary key whose actions unfold from it: rows with key hints going up or down, an icon rail going sideways. */
export function GooeyMenu({
  items,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  direction = 'up',
  labelSide = 'start',
  label = 'Add entry',
  icon,
  size,
  gap,
  className,
  style,
}: GooeyMenuProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [state, setState] = useState(defaultOpen)
  const open = openProp ?? state
  const [hot, setHot] = useState<number | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const wantFocus = useRef(false)
  const vertical = direction === 'up' || direction === 'down'
  const n = items.length

  const setOpen = useCallback((next: boolean) => {
    if (openProp === undefined) setState(next)
    onOpenChange?.(next)
    if (!next) setHot(null)
  }, [openProp, onOpenChange])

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
  const choose = (it: GooeyMenuItem) => { it.onSelect?.(); setOpen(false); trigger.current?.focus() }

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

  const side = direction === 'up' ? 'top' : direction === 'down' ? 'bottom' : direction
  const sheet = popover(side)
  const rootStyle = {
    ...(size ? { ['--dial-size']: `${size}px` } : null),
    ...(gap !== undefined ? { ['--dial-gap']: `${gap}px` } : null),
    ...style,
  } as CSSProperties

  return (
    <div
      ref={root}
      className={cx(styles.root, className)}
      data-house
      data-direction={direction}
      data-align={labelSide}
      style={rootStyle}
      onKeyDown={onKey}
      onBlur={(e) => { if (open && !root.current?.contains(e.relatedTarget as Node | null)) setOpen(false) }}
    >
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="menu"
            id={`${uid}-menu`}
            role="menu"
            aria-label={label}
            aria-orientation={vertical ? 'vertical' : 'horizontal'}
            className={styles.menu}
            initial={reduced ? { opacity: 0 } : sheet.initial}
            animate={reduced ? { opacity: 1 } : sheet.animate}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : sheet.exit}
            transition={reduced ? { duration: 0 } : sheet.transition}
          >
            <GlideHighlight hover='[role="menuitem"]:not(:disabled)' className={styles.highlight} />
            {items.map((it, i) => (
              <motion.button
                key={it.label}
                ref={(el: HTMLButtonElement | null) => { refs.current[i] = el }}
                type="button"
                role="menuitem"
                disabled={it.disabled}
                aria-keyshortcuts={it.shortcut}
                data-highlighted={hot === i || undefined}
                className={styles.item}
                initial={reduced ? false : { opacity: 0, [vertical ? 'y' : 'x']: (direction === 'up' || direction === 'left' ? 1 : -1) * distance.md }}
                animate={{ opacity: it.disabled ? Number(opacity.disabled) : 1, x: 0, y: 0 }}
                transition={reduced ? { duration: 0 } : cascade(i)}
                onPointerEnter={() => setHot(null)}
                onFocus={(e) => { let visible = false; try { visible = e.currentTarget.matches(':focus-visible') } catch { visible = false } setHot(visible ? i : null) }}
                onClick={() => choose(it)}
              >
                <span className={styles.icon} aria-hidden="true">{it.icon}</span>
                <span className={styles.label}>{it.label}</span>
                {it.shortcut && vertical && <kbd className={styles.kbd} aria-hidden="true">{it.shortcut.toUpperCase()}</kbd>}
              </motion.button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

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
          {icon ?? <Plus size={iconSize.lg} />}
        </motion.span>
      </Button>
    </div>
  )
}

const sample: [string, ReactNode][] = [
  ['Measurement', <Ruler size={iconSize.md} />],
  ['Repair note', <Hammer size={iconSize.md} />],
  ['Photo', <Camera size={iconSize.md} />],
  ['Part order', <Package size={iconSize.md} />],
]

/** Bench actions that unfold from a round trigger into a rail that opens to the right. */
export function SpeedDial({ actions = sample, onSelect }: { /** Name and icon of each action. */ actions?: [string, ReactNode][]; /** Called with the action name. */ onSelect?: (a: string) => void }) {
  const [last, setLast] = useState('')
  return (
    <section className={styles.dial} data-house aria-label="Bench actions">
      <div className={styles.dialHead}>Add to the bench log</div>
      <div className={styles.dialBody}>
        <span role="status" className={styles.status}>{last ? `${last} added` : ''}</span>
        <GooeyMenu direction="right" label="Bench actions" items={actions.map(([name, icon]) => ({ label: name, icon, onSelect: () => { setLast(name); onSelect?.(name) } }))} />
      </div>
    </section>
  )
}

interface Row { id: number; name: string; time: string; kind: 'measure' | 'note' | 'photo' | 'part' }
const rowIcon = (kind: Row['kind']) => (kind === 'measure' ? <Ruler size={iconSize.md} /> : kind === 'note' ? <Hammer size={iconSize.md} /> : kind === 'photo' ? <Camera size={iconSize.md} /> : <Package size={iconSize.md} />)

/** A bench log whose entries are added from the round trigger in its header band, with the last addition easy to take back. */
export function SpeedDialDemo() {
  const [rows, setRows] = useState<Row[]>([
    { id: -1, name: 'Seat frame measured, 41 cm deep', time: '10:20', kind: 'measure' },
    { id: 0, name: 'Oak spline dry-fitted', time: '9:45', kind: 'part' },
    { id: 1, name: 'Cracked rail clamped overnight', time: '9:05', kind: 'note' },
    { id: 2, name: 'Edge photo filed for the client', time: '8:30', kind: 'photo' },
  ])
  const [open, setOpen] = useState(false)
  const next = useRef(3)
  const reduced = useReducedMotion()
  const added = rows.find((r) => r.id > 2)
  const add = (name: string, kind: Row['kind']) => setRows((all) => [{ id: next.current++, name, time: 'Now', kind }, ...all].slice(0, 4))
  const items: GooeyMenuItem[] = [
    { label: 'Measurement', shortcut: 'm', icon: <Ruler size={iconSize.md} />, onSelect: () => add('New measurement', 'measure') },
    { label: 'Repair note', shortcut: 'r', icon: <Hammer size={iconSize.md} />, onSelect: () => add('New repair note', 'note') },
    { label: 'Photo', shortcut: 'p', icon: <Camera size={iconSize.md} />, onSelect: () => add('New photo of the repair', 'photo') },
    { label: 'Part order', shortcut: 'o', icon: <Package size={iconSize.md} />, onSelect: () => add('New part order', 'part') },
  ]
  return (
    <section className={styles.card} data-house aria-label="Bench log">
      <header className={styles.cardHead}>
        <h3 className={styles.heading}>Bench log</h3>
        <GooeyMenu direction="down" items={items} label="Add entry" open={open} onOpenChange={setOpen} />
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
              exit={{ opacity: 0 }}
              transition={reduced ? { duration: 0 } : transitions.spring}
            >
              <span className={styles.rowTime}>{r.time}</span>
              <span className={styles.rowName}>{r.name}</span>
              <span className={styles.rowIcon} aria-hidden="true">{rowIcon(r.kind)}</span>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <footer className={styles.foot}>
        <p className={styles.sample}>Sample entries. Nothing is saved.</p>
        {added && <Button type="button" size="xs" variant="soft" onClick={() => setRows((all) => all.filter((r) => r.id !== added.id))}><Undo2 size={iconSize.xs} aria-hidden="true" />Undo last</Button>}
      </footer>
    </section>
  )
}
