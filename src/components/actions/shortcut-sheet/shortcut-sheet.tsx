'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Dialog from '@radix-ui/react-dialog'
import { Keyboard, Search, X } from 'lucide-react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { useEffect, useId, useMemo, useState } from 'react'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import { Input } from '../../inputs/input/input'
import { formatShortcut, isTypingTarget, sampleActions, ShortcutKeys, type Action } from '../action-system/action-system'
import s from './shortcut-sheet.module.css'

export interface ShortcutSheetProps {
  /** The actions to list. Only the ones with a shortcut appear, grouped by their group field. */
  actions?: Action[]
  /** Heading of the dialog. */
  title?: string
  /** Text of the button that opens the dialog. */
  triggerLabel?: string
  /** Open the dialog when ? is pressed outside a text field. */
  hotkey?: boolean
  /** Group name for actions that have none. */
  fallbackGroup?: string
  /** Class on the trigger button. */
  className?: string
}

/** A button, and the ? key, that open a searchable dialog listing every action shortcut by group. */
export function ShortcutSheet({ actions = sampleActions, title = 'Keyboard shortcuts', triggerLabel = 'Shortcuts', hotkey = true, fallbackGroup = 'General', className }: ShortcutSheetProps) {
  const uid = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (!hotkey) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTypingTarget(e.target)) return
      e.preventDefault()
      setOpen(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [hotkey])

  const groups = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    const map = new Map<string, Action[]>()
    for (const a of actions) {
      if (!a.shortcut) continue
      const haystack = [a.label, a.description ?? '', a.group ?? fallbackGroup, ...formatShortcut(a.shortcut, false), ...formatShortcut(a.shortcut, true)].join(' ').toLowerCase()
      if (!terms.every((t) => haystack.includes(t))) continue
      const key = a.group ?? fallbackGroup
      map.set(key, [...(map.get(key) ?? []), a])
    }
    return Array.from(map)
  }, [actions, query, fallbackGroup])
  const total = groups.reduce((sum, [, items]) => sum + items.length, 0)

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) setQuery('') }}>
      <Dialog.Trigger asChild>
        <Button type="button" variant="secondary" className={cx(s.trigger, className)} aria-keyshortcuts={hotkey ? '?' : undefined}>
          <Keyboard size={iconSize.md} aria-hidden="true" />
          <span>{triggerLabel}</span>
          {hotkey && <kbd className={s.hint}>?</kbd>}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={s.overlay} />
        <Dialog.Content className={s.content}>
          <div className={s.header}>
            <div className={s.heading}>
              <Dialog.Title className={s.title}>{title}</Dialog.Title>
              <Dialog.Description className={s.description}>Press a shortcut anywhere on the page, outside a text field.</Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close"><X size={iconSize.md} aria-hidden="true" /></Button>
            </Dialog.Close>
          </div>
          <div className={s.search}>
            <Input
              type="search" label="Search shortcuts" placeholder="Search by name or key" autoComplete="off" spellCheck={false}
              leading={<Search size={iconSize.sm} aria-hidden="true" />} clearable
              value={query} onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className={s.list} role="region" aria-label="Shortcut list" tabIndex={0}>
            <GlideHighlight hover="li" className={s.highlight} />
            {groups.map(([name, items], index) => (
              <section key={name} className={s.group} aria-labelledby={`${uid}-g${index}`}>
                <h3 id={`${uid}-g${index}`} className={s.groupName}>{name}</h3>
                <ul className={s.rows}>
                  {items.map((a) => (
                    <li key={a.id} className={s.row}>
                      <span className={s.text}>
                        <span className={s.name}>{a.label}</span>
                        {a.description && <span className={s.detail}>{a.description}</span>}
                      </span>
                      {a.shortcut && <ShortcutKeys shortcut={a.shortcut} />}
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {total === 0 && <p className={s.empty}>No shortcuts match &ldquo;{query}&rdquo;.</p>}
          </div>
          <p className={s.foot} role="status" aria-live="polite">{total === 1 ? '1 shortcut' : `${total} shortcuts`}</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/** A writing workspace with the shortcut sheet trigger in its header. The dialog itself only opens from the button or the ? key. */
export function ShortcutSheetDemo() {
  return (
    <section className={s.demo} data-house aria-label="Writing workspace">
      <header className={s.demoHead}>
        <div className={s.demoTitle}>
          <h3>Harbour notes</h3>
          <p>Sample workspace</p>
        </div>
        <ShortcutSheet />
      </header>
      <div className={s.demoBody}>
        <div className={s.demoDoc} aria-hidden="true">
          <span className={s.demoDocTitle} />
          <span className={s.demoLine} />
          <span className={s.demoLine} />
          <span className={s.demoLine} />
          <span className={s.demoLine} />
          <span className={s.demoLine} />
        </div>
        <aside className={s.demoSide} aria-label="Document outline">
          <strong>Outline</strong>
          <span>Tide table</span>
          <span>Repairs</span>
          <span>Crew notes</span>
        </aside>
      </div>
      <footer className={s.demoFoot}>
        <span>Press ? outside a field for the sheet.</span>
        <span>Nothing is saved.</span>
      </footer>
    </section>
  )
}
