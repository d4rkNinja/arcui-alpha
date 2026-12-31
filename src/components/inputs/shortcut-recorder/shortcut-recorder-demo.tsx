'use client'
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, Keyboard, RotateCcw } from 'lucide-react'
import Button from '../../actions/button/button'
import { collapse } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import SegmentedControl from '../segmented-control/segmented-control'
import { ShortcutKeys, ShortcutList, ShortcutRecorder, usePressedKeys, type Platform } from './shortcut-recorder'
import styles from './shortcut-recorder-demo.module.css'

const groups = [
  { label: 'Editor', items: [{ label: 'Save', shortcut: 'mod+s' }, { label: 'Duplicate', shortcut: 'mod+d' }] },
  { label: 'Navigation', items: [{ label: 'Go to inbox', shortcut: 'alt+i' }, { label: 'Open search', shortcut: 'mod+k' }] },
]

/** Workspace shortcuts: record, resolve a conflict, reset, and one binding that is locked by the workspace. */
export function ShortcutRecorderDemo() {
  const [platform, setPlatform] = useState<Platform>('other')
  const [search, setSearch] = useState<string | null>('mod+k')
  const [invoice, setInvoice] = useState<string | null>('alt+n')
  const [open, setOpen] = useState(false)
  const held = usePressedKeys()
  const reduced = useReducedMotion()
  const dirty = search !== 'mod+k' || invoice !== 'alt+n'

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.bar}>
          <h2 className={styles.title}>Shortcuts</h2>
          <SegmentedControl label="Platform" value={platform} onValueChange={(next) => setPlatform(next as Platform)} options={[{ value: 'mac', label: 'Mac' }, { value: 'other', label: 'Windows' }]} />
        </div>
        <ShortcutRecorder label="Open search" platform={platform} value={search} onValueChange={setSearch} resetValue="mod+k" />
        <ShortcutRecorder label="New invoice" platform={platform} value={invoice} onValueChange={setInvoice} resetValue="alt+n" bindings={[{ shortcut: 'mod+k', label: 'Open search' }, { shortcut: 'mod+.', label: 'Focus mode' }]} />
        <ShortcutRecorder label="Focus mode" platform={platform} defaultValue="mod+." disabled description="Set by your workspace." />
        <p className={styles.try}>
          {search ? <>Press <ShortcutKeys shortcut={search} platform={platform} pressed={held} size="sm" /> to test search</> : 'Record a search shortcut to test it'}
        </p>
        <div className={styles.bar}>
          <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
            <Keyboard size={iconSize.md} aria-hidden="true" /> All shortcuts <ChevronDown className={styles.chevron} data-open={open || undefined} size={iconSize.sm} aria-hidden="true" />
          </Button>
          <Button size="sm" variant="ghost" disabled={!dirty} onClick={() => { setSearch('mod+k'); setInvoice('alt+n') }}>
            <RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset all
          </Button>
        </div>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div key="list" className={styles.clip} {...collapse} transition={reduced ? { duration: 0 } : collapse.transition}>
              <ShortcutList platform={platform} groups={groups} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
