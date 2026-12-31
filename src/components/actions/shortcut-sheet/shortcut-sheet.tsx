'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Dialog from '@radix-ui/react-dialog'
import { Keyboard, Search, X } from 'lucide-react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { distance, duration, easing, spring, stagger } from '../../../design-system/tokens/tokens'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import { Input } from '../../inputs/input/input'
import { formatShortcut, isTypingTarget, matchesShortcut, sampleActions, ShortcutKeys, type Action } from '../action-system/action-system'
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

/** A button, and the ? key, that open a searchable list of shortcuts. Pressing a listed shortcut while it is open lights up its keys. */
export function ShortcutSheet({ actions = sampleActions, title = 'Keyboard shortcuts', triggerLabel = 'Shortcuts', hotkey = true, fallbackGroup = 'General', className }: ShortcutSheetProps) {
  const uid = useId()
  const reduced = useReducedMotion() ?? false
  const trigger = useRef<HTMLButtonElement>(null)
  const later = useTimeout()
  const content = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  /** Opened from the keyboard, so the dialog appears without travelling. */
  const [instant, setInstant] = useState(false)
  const [query, setQuery] = useState('')
  const [hit, setHit] = useState<{ id: string; label: string; n: number } | null>(null)

  useEffect(() => {
    if (!hotkey) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTypingTarget(e.target)) return
      e.preventDefault()
      setInstant(true)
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
  /** The sheet grows out of the button that opened it: its transform origin is the trigger's centre, measured before first paint. */
  useLayoutEffect(() => {
    const node = content.current, from = trigger.current?.getBoundingClientRect()
    if (!open || !node || !from || instant) return
    const box = node.getBoundingClientRect()
    node.style.transformOrigin = `px ${from.top + from.height / 2 - box.top}px`
  }, [open, instant])
  const total = groups.reduce((sum, [, items]) => sum + items.length, 0)

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const typing = e.target instanceof HTMLInputElement
    if (e.key === '/' && !typing) {
      e.preventDefault()
      content.current?.querySelector('input')?.focus()
      return
    }
    // Plain keys belong to the search field while it has focus; combinations with mod are still tried.
    if (e.repeat || (typing && !(e.ctrlKey || e.metaKey))) return
    const found = actions.find((a) => a.shortcut && matchesShortcut(e.nativeEvent, a.shortcut))
    if (!found) return
    e.preventDefault()
    setHit((previous) => ({ id: found.id, label: found.label, n: (previous?.n ?? 0) + 1 }))
    list.current?.querySelector(`[data-id="${CSS.escape(found.id)}"]`)?.scrollIntoView?.({ block: 'nearest' })
    later(() => setHit(null), 1200)
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => { setOpen(next); if (!next) { setQuery(''); setHit(null) } }}>
      <Dialog.Trigger asChild>
        <Button ref={trigger} type="button" variant="secondary" className={cx(s.trigger, className)} aria-keyshortcuts={hotkey ? '?' : undefined} onClick={(e) => setInstant(e.detail === 0)}>
          <Keyboard size={iconSize.md} aria-hidden="true" />
          <span>{triggerLabel}</span>
          {hotkey && <kbd className={s.hint}>?</kbd>}
        </Button>
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className={s.overlay} data-instant={instant || undefined} />
        <Dialog.Content
          ref={content} className={s.content} data-instant={instant || undefined} onKeyDown={onKeyDown}
          // Focus lands on the sheet itself, so a shortcut can be tried at once.
          onOpenAutoFocus={(e) => { e.preventDefault(); content.current?.focus() }}
          onCloseAutoFocus={() => setInstant(false)}
        >
          <div className={s.header}>
            <div className={s.heading}>
              <Dialog.Title className={s.title}>{title}</Dialog.Title>
              <Dialog.Description className={s.description}>Press one to find it, or / to search.</Dialog.Description>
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
          <div ref={list} className={s.list} role="region" aria-label="Shortcut list" tabIndex={0}>
            <GlideHighlight hover="li" selector="li[data-hit]" className={s.highlight} />
            <AnimatePresence initial>
              {groups.map(([name, items], index) => {
                const offset = groups.slice(0, index).reduce((n, [, g]) => n + g.length, 0)
                return (
                  <motion.section key={name} className={s.group} aria-labelledby={`${uid}-g${index}`} layout={reduced ? false : 'position'}
                    initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }} transition={{ duration: reduced ? 0 : duration.fast, ease: [...easing.standard] as [number, number, number, number] }}>
                    <h3 id={`${uid}-g${index}`} className={s.groupName}>{name}</h3>
                    <ul className={s.rows}>
                      <AnimatePresence initial mode="popLayout">
                        {items.map((a, i) => (
                          <motion.li key={a.id} data-id={a.id} data-hit={hit?.id === a.id || undefined} className={s.row} title={a.description}
                            layout={reduced ? false : 'position'}
                            initial={reduced ? false : { opacity: 0, y: distance.sm }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.instant } }}
                            // A short cascade on opening only; rows returning to a search arrive at once.
                            transition={reduced ? { duration: 0 } : { ...spring.snappy, delay: query ? 0 : Math.min(offset + i, 6) * stagger.item }}>
                            <span className={s.name}>{a.label}</span>
                            {a.shortcut && <ShortcutKeys key={hit?.id === a.id ? hit.n : 0} shortcut={a.shortcut} className={s.keys} />}
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </motion.section>
                )
              })}
            </AnimatePresence>
            {total === 0 && <p className={s.empty}>No shortcuts match &ldquo;{query}&rdquo;.</p>}
          </div>
          <p className={s.status} role="status" aria-live="polite">{hit ? hit.label : query ? (total === 1 ? '1 shortcut' : `${total} shortcuts`) : ''}</p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

const none = () => {}
const demoActions: Action[] = [
  { id: 'search', label: 'Search tickets', shortcut: 'mod+k', group: 'General', run: none },
  { id: 'new', label: 'New ticket', shortcut: 'c', group: 'General', run: none },
  { id: 'save', label: 'Save reply', shortcut: 'mod+s', group: 'General', run: none },
  { id: 'send', label: 'Send reply', shortcut: 'mod+enter', group: 'General', run: none },
  { id: 'next', label: 'Next ticket', shortcut: 'j', group: 'Move around', run: none },
  { id: 'previous', label: 'Previous ticket', shortcut: 'k', group: 'Move around', run: none },
  { id: 'open', label: 'Open ticket', shortcut: 'enter', group: 'Move around', run: none },
  { id: 'inbox', label: 'Go to inbox', shortcut: 'shift+i', group: 'Move around', run: none },
  { id: 'assign', label: 'Assign to me', shortcut: 'i', group: 'Ticket', run: none },
  { id: 'priority', label: 'Set priority', shortcut: 'p', group: 'Ticket', run: none },
  { id: 'close', label: 'Resolve', shortcut: 'e', group: 'Ticket', run: none },
  { id: 'delete', label: 'Delete', shortcut: 'mod+backspace', group: 'Ticket', run: none },
]
const tickets = [
  { id: 'SUP-482', title: 'Invoice shows the old plan', who: 'Amara Osei' },
  { id: 'SUP-479', title: 'Export stops at 10,000 rows', who: 'Jonas Weber' },
  { id: 'SUP-471', title: 'Invite email not arriving', who: 'Priya Raman' },
]

/** A support inbox with the sheet's button in its header. The sheet opens from the button or the ? key. */
export function ShortcutSheetDemo() {
  return (
    <section className={s.demo} data-house aria-label="Support inbox">
      <header className={s.demoHead}>
        <div>
          <h3>Support inbox</h3>
          <p>Sample tickets</p>
        </div>
        <ShortcutSheet actions={demoActions} />
      </header>
      <ul className={s.demoList}>
        {tickets.map((t) => (
          <li key={t.id}>
            <span className={s.demoTicket}>{t.title}</span>
            <span className={s.demoMeta}>{t.id} from {t.who}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
