'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Flame, Package, Trash2, X } from 'lucide-react'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import styles from './selection-toolbar.module.css'

/** One bulk action shown as a pill beside the count. The label doubles as the React key, so keep labels unique. */
export type SelectionAction = {
  label: string
  icon?: ReactNode
  onClick: () => void
  destructive?: boolean
}

export interface SelectionToolbarProps {
  /** Number of selected items. The bar mounts above 0 and leaves at 0. */
  count?: number
  /** Bulk actions rendered as pills after the count. */
  actions?: SelectionAction[]
  /** Called by the dismiss button at the start of the bar. Reset your selection here. */
  onClear?: () => void
  /** Singular noun. An s is added when count is not 1. */
  noun?: string
  /** Extra class on the bar. */
  className?: string
}

const noop = () => {}
const sampleActions: SelectionAction[] = [
  { label: 'Pack up', icon: <Package size={iconSize.md} aria-hidden />, onClick: noop },
  { label: 'Re-fire', icon: <Flame size={iconSize.md} aria-hidden />, onClick: noop },
  { label: 'Discard', icon: <Trash2 size={iconSize.md} aria-hidden />, onClick: noop, destructive: true },
]

/** A bar that takes the place of a panel title while items are chosen. It starts with a dismiss button, then the count, then the bulk actions. */
export function SelectionToolbar({ count = 2, actions = sampleActions, onClear = noop, noun = 'piece', className }: SelectionToolbarProps) {
  const reduced = useReducedMotion()
  const plural = (n: number) => `${noun}${n === 1 ? '' : 's'}`
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          key="bar"
          role="toolbar"
          aria-label="Bulk actions for chosen items"
          data-house=""
          className={cx(styles.bar, className)}
          initial={reduced ? false : { opacity: 0, x: -8 }}
          animate={{ opacity: 1, x: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: -4, transition: transitions.exit }}
          transition={reduced ? transitions.instant : transitions.spring}
        >
          <Button iconOnly size="sm" variant="secondary" aria-label="Clear chosen items" onClick={onClear}>
            <X size={iconSize.md} aria-hidden />
          </Button>
          <span className={styles.visuallyHidden} role="status" aria-live="polite">{count} {plural(count)} chosen</span>
          <span className={styles.summary} aria-hidden>
            <span className={styles.count}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={count}
                  className={styles.digit}
                  initial={reduced ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={reduced ? transitions.instant : transitions.enter}
                >
                  {count}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className={styles.label}>
              <span className={styles.sizer}>{noun}s chosen</span>
              <span className={styles.text}>{plural(count)} chosen</span>
            </span>
          </span>
          <span className={styles.actions}>
            {actions.map((a) => (
              <Button key={a.label} size="sm" variant={a.destructive ? 'danger' : 'secondary'} onClick={a.onClick}>
                {a.icon}
                {a.label}
              </Button>
            ))}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

type Piece = { id: string; name: string; pour: string; cooled: string }
const pieces: Piece[] = [
  { id: 'goblets', name: 'Cobalt goblet set', pour: 'Pour 14', cooled: '3h' },
  { id: 'weight', name: 'Amber paperweight', pour: 'Pour 14', cooled: '5h' },
  { id: 'bowl', name: 'Ribbed fruit bowl', pour: 'Pour 12', cooled: '2d' },
  { id: 'beads', name: 'Torch worked beads', pour: 'Pour 11', cooled: '6d' },
  { id: 'lamp', name: 'Opal lamp shade', pour: 'Pour 11', cooled: '6d' },
]

/** The selection toolbar replacing the title of a cooling rack ledger, with two rows chosen. Escape or the dismiss button clears the choice. */
export function SelectionToolbarDemo() {
  const reduced = useReducedMotion()
  const [rows, setRows] = useState(pieces)
  const [selected, setSelected] = useState<string[]>(['goblets', 'weight'])
  const [note, setNote] = useState('')
  const finish = (verb: string) => {
    setRows((r) => r.filter((p) => !selected.includes(p.id)))
    setNote(`${selected.length} ${selected.length === 1 ? 'piece' : 'pieces'} ${verb}`)
    setSelected([])
  }
  const toggle = (id: string, on: boolean) => setSelected((s) => (on ? [...s, id] : s.filter((x) => x !== id)))
  const all = rows.length > 0 && selected.length === rows.length
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && selected.length) setSelected([])
  }
  return (
    <div className={styles.stage} data-house="">
      <section className={styles.panel} aria-label="Cooling rack" onKeyDown={onKey}>
        <header className={styles.head}>
          <AnimatePresence initial={false}>
            {selected.length === 0 ? (
              <motion.div
                key="title"
                className={styles.headTitle}
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}
                transition={reduced ? transitions.instant : transitions.enter}
              >
                <h2 className={styles.title}>Cooling rack</h2>
                <span className={styles.tally}>{rows.length} {rows.length === 1 ? 'piece' : 'pieces'}</span>
              </motion.div>
            ) : null}
          </AnimatePresence>
          <SelectionToolbar
            count={selected.length}
            noun="piece"
            className={styles.inline}
            onClear={() => setSelected([])}
            actions={[
              { label: 'Pack up', icon: <Package size={iconSize.md} aria-hidden />, onClick: () => finish('packed for the shop') },
              { label: 'Re-fire', icon: <Flame size={iconSize.md} aria-hidden />, onClick: () => finish('sent back to the kiln') },
              { label: 'Discard', icon: <Trash2 size={iconSize.md} aria-hidden />, onClick: () => finish('discarded'), destructive: true },
            ]}
          />
        </header>
        {rows.length ? (
          <>
            <div className={styles.colhead}>
              <Checkbox aria-label="Select every piece" checked={all ? true : selected.length ? 'indeterminate' : false} onCheckedChange={(v) => setSelected(v === true ? rows.map((p) => p.id) : [])} />
              <span>Piece</span>
              <span className={styles.pour}>Batch</span>
              <span className={styles.cooled}>Cooled</span>
            </div>
            <ul className={styles.list} aria-label="Pieces">
              {rows.map((p) => {
                const on = selected.includes(p.id)
                return (
                  <li key={p.id} className={cx(styles.row, on && styles.rowOn)}>
                    <label className={styles.rowLabel}>
                      <Checkbox aria-label={`Select ${p.name}`} checked={on} onCheckedChange={(v) => toggle(p.id, v === true)} />
                      <span className={styles.name}>{p.name}</span>
                      <span className={styles.pour}>{p.pour}</span>
                      <span className={styles.cooled}>{p.cooled} ago</span>
                    </label>
                  </li>
                )
              })}
            </ul>
          </>
        ) : (
          <p className={styles.empty}>The rack is clear. Finished pieces appear here after the next pour.</p>
        )}
      </section>
      <p className={styles.note} role="status">{note}</p>
    </div>
  )
}
