'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, Folder, FolderCheck, Trash2, X } from 'lucide-react'
import { useCallback, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { InlineCounter } from '../../components/kit/kit'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { collapse, defocus, enter, transitions } from '../../design-system/motion/presets'
import { blur, distance, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import styles from './selection-toolbar.module.css'

/** One bulk action shown after the count. The label doubles as the React key, so keep labels unique. */
export type SelectionAction = {
  label: string
  icon?: ReactNode
  onClick: () => void
  destructive?: boolean
  /** Shown but unavailable for the current selection. */
  disabled?: boolean
}

export interface SelectionToolbarProps {
  /** Number of selected items. The bar mounts above 0 and leaves at 0. */
  count?: number
  /** Bulk actions shown after the count. */
  actions?: SelectionAction[]
  /** Called by the dismiss button and by Escape inside the bar. Reset your selection here, and move focus back to the list. */
  onClear?: () => void
  /** Singular noun. An s is added when count is not 1. */
  noun?: string
  /** Extra class on the bar, usually to position it. */
  className?: string
}

const noop = () => {}
const sampleActions: SelectionAction[] = [
  { label: 'Archive', icon: <Archive size={iconSize.md} aria-hidden="true" />, onClick: noop },
  { label: 'Delete', icon: <Trash2 size={iconSize.md} aria-hidden="true" />, onClick: noop, destructive: true },
]

/** A floating bar that appears while items are selected: the rolling count, the bulk actions and a dismiss button. Position it yourself. */
export function SelectionToolbar({ count = 2, actions = sampleActions, onClear = noop, noun = 'project', className }: SelectionToolbarProps) {
  const reduced = useReducedMotion()
  const words = `${noun}${count === 1 ? '' : 's'} selected`

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClear(); return }
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (at === -1) return
    event.preventDefault()
    buttons[(at + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length]?.focus()
  }

  return (
    <>
      {/* The live region stays mounted, so the first selection and the last one are both announced. */}
      <span className={styles.srOnly} role="status" aria-live="polite">{count > 0 ? `${count} ${words}` : ''}</span>
      <AnimatePresence>
        {count > 0 && (
          <motion.div
            key="bar"
            role="toolbar"
            aria-label="Selection actions"
            data-house=""
            className={cx(styles.bar, className)}
            onKeyDown={onKey}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: distance.lg, filter: defocus() }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
            exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, y: distance.md, filter: defocus(blur.exit), transition: transitions.exit }}
            transition={reduced ? transitions.instant : transitions.spring}
          >
            <span className={styles.summary} aria-hidden="true">
              <span className={styles.count}><InlineCounter value={count} /></span>
              <TextMorph>{words}</TextMorph>
            </span>
            <span className={styles.actions}>
              {actions.map((a) => (
                <Button key={a.label} size="sm" variant="ghost" className={a.destructive ? styles.destructive : undefined} disabled={a.disabled} onClick={a.onClick}>
                  {a.icon}
                  {a.label}
                </Button>
              ))}
            </span>
            <Button iconOnly size="sm" variant="ghost" className={styles.clear} aria-label="Clear selection" onClick={onClear}>
              <X size={iconSize.md} aria-hidden="true" />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

type Project = { id: string; name: string; edited: string }
const projects: Project[] = [
  { id: 'billing', name: 'Billing migration', edited: '2 hours ago' },
  { id: 'onboarding', name: 'Mobile onboarding', edited: 'Yesterday' },
  { id: 'sso', name: 'Single sign-on', edited: '3 days ago' },
  { id: 'search', name: 'Search rewrite', edited: 'Last week' },
  { id: 'audit', name: 'Audit log export', edited: '2 May' },
]

/** A sample project list with two rows selected. Archive and Delete remove the rows and can be undone. */
export function SelectionToolbarDemo() {
  const id = useId()
  const [rows, setRows] = useState(projects)
  const [selected, setSelected] = useState<string[]>(['billing', 'onboarding'])
  const [undo, setUndo] = useState<{ text: string; rows: Project[]; selected: string[] } | null>(null)
  const list = useRef<HTMLDivElement>(null)

  const focusList = () => list.current?.querySelector<HTMLElement>('[role="checkbox"]')?.focus({ preventScroll: true })
  const clear = () => { setSelected([]); focusList() }
  // The bar that held focus leaves with the rows, so focus moves to Undo, and back to the list once the rows return.
  const toUndo = useCallback((button: HTMLButtonElement | null) => button?.focus({ preventScroll: true }), [])
  const backToList = () => requestAnimationFrame(focusList)
  const finish = (verb: string) => {
    setUndo({ text: `${selected.length} ${selected.length === 1 ? 'project' : 'projects'} ${verb}`, rows, selected })
    setRows(rows.filter((p) => !selected.includes(p.id)))
    setSelected([])
  }
  const toggle = (key: string, on: boolean) => { setUndo(null); setSelected((s) => (on ? [...s, key] : s.filter((x) => x !== key))) }
  const all = rows.length > 0 && selected.length === rows.length

  return (
    <section className={styles.panel} aria-labelledby={`${id}title`} onKeyDown={(e) => { if (e.key === 'Escape' && selected.length) clear() }}>
      <header className={styles.head}>
        <Checkbox aria-label="Select all projects" disabled={!rows.length} checked={all ? true : selected.length ? 'indeterminate' : false} onCheckedChange={(v) => { setUndo(null); setSelected(v === true ? rows.map((p) => p.id) : []) }} />
        <h2 id={`${id}title`} className={styles.title}>Projects</h2>
        <span className={styles.tally}>{rows.length} in this workspace</span>
      </header>
      <div ref={list}>
        <ul className={styles.list}>
          <AnimatePresence initial={false}>
            {rows.map((p) => {
              const on = selected.includes(p.id)
              return (
                <motion.li key={p.id} className={styles.item} {...collapse}>
                  <label className={styles.row} data-selected={on || undefined}>
                    <Checkbox aria-label={`Select ${p.name}`} checked={on} onCheckedChange={(v) => toggle(p.id, v === true)} />
                    <span className={styles.glyph} aria-hidden="true">{on ? <FolderCheck size={iconSize.md} /> : <Folder size={iconSize.md} />}</span>
                    <span className={styles.text}>
                      <span className={styles.name}>{p.name}</span>
                      <span className={styles.edited}>{p.edited}</span>
                    </span>
                  </label>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
      </div>
      {!rows.length && <EmptyState title="No projects left" description="Restore the sample list to try the actions again." action={<Button size="sm" variant="secondary" onClick={() => { setRows(projects); setUndo(null); backToList() }}>Restore sample</Button>} />}
      <div className={styles.dock}>
        <SelectionToolbar
          count={selected.length}
          onClear={clear}
          actions={[
            { label: 'Archive', icon: <Archive size={iconSize.md} aria-hidden="true" />, onClick: () => finish('archived') },
            { label: 'Delete', icon: <Trash2 size={iconSize.md} aria-hidden="true" />, onClick: () => finish('deleted'), destructive: true },
          ]}
        />
        <div role="status">
          <AnimatePresence>
            {undo && !selected.length && (
              <motion.div className={styles.undo} {...enter} exit={{ opacity: 0, transition: transitions.exit }}>
                <span>{undo.text}</span>
                <Button ref={toUndo} size="sm" variant="ghost" onClick={() => { setRows(undo.rows); setSelected(undo.selected); setUndo(null); backToList() }}>Undo</Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  )
}
