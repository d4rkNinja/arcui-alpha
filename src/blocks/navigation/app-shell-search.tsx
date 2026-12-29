'use client'
import * as Dialog from '@radix-ui/react-dialog'
import { Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Kbd } from '../../components/data-display/kbd/kbd'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { iconSize } from '../../design-system/tokens/tokens'
import { CommandPalette, type CommandItem } from './command-palette/command-palette'
import { useShell } from './app-shell-context'
import styles from './app-shell-search.module.css'

export type ShellSearchProps = {
  /** What can be found: pages, records and actions. */
  items: CommandItem[]
  /** Called with the chosen result. */
  onSelect?: (item: CommandItem, parent?: CommandItem) => void
  /** Trigger text and dialog name. */
  label?: string
  placeholder?: string
}

/** The search entry for the AppShell `search` slot: a field-like trigger (an icon in the rail) that opens a command palette, also on Ctrl or Cmd K. */
export function ShellSearch({ items, onSelect, label = 'Search', placeholder = 'Search pages and actions' }: ShellSearchProps) {
  const { rail, inSheet, closeSheet } = useShell()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    // The sheet copy shares the shortcut with the sidebar copy, so only one of them listens.
    if (inSheet) return
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey)) return
      event.preventDefault()
      setOpen((was) => !was)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [inSheet])

  const trigger = (
    <Dialog.Trigger asChild>
      {/* reuse-ok: a search entry is a field-shaped button with a leading glyph and a trailing key hint */}
      <button type="button" className={styles.trigger} data-rail={rail || undefined} aria-label={rail ? label : undefined}>
        <Search size={iconSize.md} aria-hidden="true" />
        {!rail && <span className={styles.label}>{label}</span>}
        {!rail && !inSheet && <span className={styles.key} aria-hidden="true"><Kbd keys="mod+k" size="sm" /></span>}
      </button>
    </Dialog.Trigger>
  )

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      {rail ? <Tooltip content={label} side="right">{trigger}</Tooltip> : trigger}
      <Dialog.Portal>
        <Dialog.Overlay className={styles.scrim} />
        <Dialog.Content className={styles.dialog} aria-describedby={undefined}>
          <Dialog.Title className={styles.srOnly}>{label}</Dialog.Title>
          <CommandPalette
            items={items}
            label={label}
            placeholder={placeholder}
            autoFocus
            onClose={() => setOpen(false)}
            onSelect={(item, parent) => {
              setOpen(false)
              closeSheet()
              onSelect?.(item, parent)
            }}
          />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
