'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, Folder, Trash2, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import styles from './selection-toolbar.module.css'

/** One bulk action shown as a button after the count. The label doubles as the React key, so keep labels unique. */
export type SelectionAction = {
  label: string
  icon?: ReactNode
  onClick: () => void
  destructive?: boolean
}

export interface SelectionToolbarProps {
  /** Number of selected items. The bar mounts above 0 and leaves at 0. */
  count?: number
  /** Bulk actions rendered as buttons after the count. */
  actions?: SelectionAction[]
  /** Called by the clear button. Reset your selection here. */
  onClear?: () => void
  /** Singular noun; an s is added when count is not 1. */
  noun?: string
  /** Extra class on the bar. */
  className?: string
}

const noop = () => {}
const sampleActions: SelectionAction[] = [
  { label: 'Archive', icon: <Archive size={16} aria-hidden />, onClick: noop },
  { label: 'Delete', icon: <Trash2 size={16} aria-hidden />, onClick: noop, destructive: true },
]

/** A floating batch action bar with the selection count, bulk actions and a clear button. */
export function SelectionToolbar({ count = 2, actions = sampleActions, onClear = noop, noun = 'item', className }: SelectionToolbarProps) {
  const reduced = useReducedMotion()
  const plural = (n: number) => `${noun}${n === 1 ? '' : 's'}`
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.div
          key="bar"
          role="toolbar"
          aria-label="Selection actions"
          className={cx(styles.bar, className)}
          initial={reduced ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: 4, transition: transitions.exit }}
          transition={reduced ? transitions.instant : transitions.spring}
        >
          <span className={styles.visuallyHidden} role="status" aria-live="polite">{count} {plural(count)} selected</span>
          <span className={styles.summary} aria-hidden>
            <span className={styles.count}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={count}
                  className={styles.digit}
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={reduced ? transitions.instant : transitions.enter}
                >
                  {count}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className={styles.label}>
              <span className={styles.sizer}>{noun}s selected</span>
              <span className={styles.text}>{plural(count)} selected</span>
            </span>
          </span>
          <span className={styles.divider} aria-hidden />
          <span className={styles.actions}>
            {actions.map((a) => (
              <button key={a.label} type="button" className={cx(styles.action, a.destructive && styles.destructive)} onClick={a.onClick}>
                {a.icon}
                {a.label}
              </button>
            ))}
          </span>
          <button type="button" className={styles.clear} aria-label="Clear selection" onClick={onClear}>
            <X size={16} aria-hidden />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

type Project = { id: string; name: string; when: string }
const projects: Project[] = [
  { id: 'atlas', name: 'Atlas redesign', when: '2 hours ago' },
  { id: 'spring', name: 'Spring launch site', when: 'yesterday' },
  { id: 'billing', name: 'Billing migration', when: '3 days ago' },
  { id: 'emails', name: 'Onboarding emails', when: 'last week' },
]

/** The selection toolbar under a list of projects, with two rows selected. */
export function SelectionToolbarDemo() {
  const [rows, setRows] = useState(projects)
  const [selected, setSelected] = useState<string[]>(['atlas', 'spring'])
  const [note, setNote] = useState('')
  const finish = (verb: string) => {
    setRows((r) => r.filter((p) => !selected.includes(p.id)))
    setNote(`${verb} ${selected.length} ${selected.length === 1 ? 'project' : 'projects'}`)
    setSelected([])
  }
  const toggle = (id: string, on: boolean) => setSelected((s) => (on ? [...s, id] : s.filter((x) => x !== id)))
  return (
    <div className={styles.stage}>
      <ul className={styles.list} aria-label="Projects">
        {rows.map((p) => {
          const on = selected.includes(p.id)
          return (
            <li key={p.id} className={cx(styles.row, on && styles.rowOn)}>
              <label className={styles.rowLabel}>
                <Checkbox aria-label={`Select ${p.name}`} checked={on} onCheckedChange={(v) => toggle(p.id, v === true)} />
                <Folder size={16} className={styles.folder} aria-hidden />
                <span className={styles.name}>{p.name}</span>
                <span className={styles.when}>{p.when}</span>
              </label>
            </li>
          )
        })}
      </ul>
      <SelectionToolbar
        count={selected.length}
        noun="project"
        onClear={() => setSelected([])}
        actions={[
          { label: 'Archive', icon: <Archive size={16} aria-hidden />, onClick: () => finish('Archived') },
          { label: 'Delete', icon: <Trash2 size={16} aria-hidden />, onClick: () => finish('Deleted'), destructive: true },
        ]}
      />
      <p className={styles.note} role="status">{note}</p>
    </div>
  )
}
