'use client'
import { AnimatePresence, animate, motion } from 'motion/react'
import { AlertCircle, Check, FolderOpen, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration as dur, easing, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import s from './undoable-list.module.css'

export type UndoableItem = { id: string; from: string; subject: string; preview: string; time: string; unread?: boolean }
export type UndoKind = 'archive' | 'delete'
export type UndoEntry = { key: string; kind: UndoKind; index: number; item: UndoableItem }

const sample: UndoableItem[] = [
  { id: 'brand-review', from: 'Emma Collins', subject: 'Brand review', preview: 'I pushed it to 2 pm so Daniel can join from Lisbon.', time: '9:41' },
  { id: 'invoice-2041', from: 'Daniel Kim', subject: 'Invoice 2041', preview: 'Updated with the corrected VAT number, same total.', time: '9:12' },
  { id: 'offsite-rooms', from: 'Sofia Ramirez', subject: 'Offsite rooms', preview: 'All twelve rooms are held until Friday at noon.', time: '8:30' },
  { id: 'checkout-notes', from: 'Marcus Johnson', subject: 'Checkout notes', preview: 'Three small fixes and one bigger question about tax.', time: 'Mon' },
  { id: 'signed-contract', from: 'Olivia Bennett', subject: 'Signed contract', preview: 'Countersigned and filed. Welcome aboard.', time: 'Sun' },
  { id: 'repo-access', from: 'Nathan Cole', subject: 'Repo access', preview: 'Approved for read access, ping me for write.', time: 'Sat' },
]
const done: Record<UndoKind, string> = { archive: 'archived', delete: 'deleted' }
const verb: Record<UndoKind, string> = { archive: 'archive', delete: 'delete' }

export interface UndoableListProps {
  /** Controlled rows. Removed rows stay in this array, folded away, until the batch is committed. */
  items?: readonly UndoableItem[]
  /** Starting rows when uncontrolled. */
  defaultItems?: readonly UndoableItem[]
  /** Called with the new list when a batch is committed, never while it can still be undone. */
  onItemsChange?: (items: UndoableItem[]) => void
  /** Accessible name of the list and heading. */
  title?: string
  /** Singular and plural nouns for the toast. */
  noun?: readonly [string, string]
  /** Seconds the undo window stays open. It refills when another row joins the batch and pauses on hover or focus. */
  seconds?: number
  /** Called as soon as a row is removed, for optimistic updates. */
  onRemove?: (entries: UndoEntry[]) => void
  /** Called on undo. */
  onUndo?: (entries: UndoEntry[]) => void
  /** Called when the undo window closes. A rejection opens the rows again and says so. */
  onCommit?: (entries: UndoEntry[]) => void | Promise<unknown>
  /** Allow Ctrl+Z or Cmd+Z to undo the pending batch. */
  undoShortcut?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

type Phase = 'idle' | 'pending' | 'restored' | 'failed'

function Roll({ value, reduced }: { value: string | number; reduced: boolean }) {
  return (
    <span className={s.roll}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} className={s.rollText} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={reduced ? { duration: 0 } : transitions.enter}>{value}</motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Archive or delete rows with a second chance: the gap closes, a countdown toast merges repeat actions, and Undo or Ctrl+Z restores them. */
export function UndoableList({
  items: itemsProp, defaultItems = sample, onItemsChange, title = 'Inbox', noun = ['email', 'emails'], seconds = 6, onRemove, onUndo, onCommit, undoShortcut = true, className, style,
}: UndoableListProps) {
  const reduced = useReducedMotion()
  const total = seconds * 1000
  const [inner, setInner] = useState<readonly UndoableItem[]>(defaultItems)
  const items = itemsProp ?? inner
  const [batch, setBatch] = useState<UndoEntry[]>([])
  const [remaining, setRemaining] = useState(0)
  const [paused, setPaused] = useState(false)
  const [phase, setPhase] = useState<Phase>('idle')
  const [count, setCount] = useState(0)
  const [failedKind, setFailedKind] = useState<UndoKind>('archive')
  const [restored, setRestored] = useState<Record<string, number>>({})
  const [nudge, setNudge] = useState(0)
  const [live, setLive] = useState('')
  const [shortcut, setShortcut] = useState('Ctrl Z')
  const [focusKey, setFocusKey] = useState<{ key: string; n: number } | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const undoButton = useRef<HTMLButtonElement>(null)
  const toast = useRef<HTMLDivElement>(null)
  const later = useTimeout()
  const clock = useRef(0)

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut('⌘ Z')
  }, [])

  const setItems = useCallback((next: UndoableItem[]) => {
    if (!itemsProp) setInner(next)
    onItemsChange?.(next)
  }, [itemsProp, onItemsChange])

  const phrase = (entries: UndoEntry[], suffix: 'done' | 'restored') => {
    const n = entries.length
    const label = n === 1 ? noun[0] : noun[1]
    if (suffix === 'restored') return `${n === 1 ? '' : `${n} `}${n === 1 ? label.charAt(0).toUpperCase() + label.slice(1) : label} restored`
    const kinds = (['archive', 'delete'] as UndoKind[]).map((k) => ({ k, n: entries.filter((e) => e.kind === k).length })).filter((x) => x.n)
    if (kinds.length > 1) return kinds.map((x) => `${x.n} ${done[x.k]}`).join(', ')
    const only = kinds[0]
    return n === 1 ? `${label.charAt(0).toUpperCase() + label.slice(1)} ${done[only.k]}` : `${n} ${label} ${done[only.k]}`
  }

  const remove = (key: string, kind: UndoKind) => {
    if (batch.some((b) => b.key === key)) return
    const index = items.findIndex((i) => i.id === key)
    if (index < 0) return
    const entry: UndoEntry = { key, kind, index, item: items[index] }
    const next = [...batch, entry]
    setBatch(next)
    setRemaining(total)
    setPhase('pending')
    setNudge((n) => n + 1)
    setLive(`${phrase(next, 'done')}. Press ${shortcut.replace(' ', '+')} or the Undo button to undo.`)
    onRemove?.([entry])
    const visibleAfter = items.filter((i) => !next.some((b) => b.key === i.id))
    const here = visibleAfter.findIndex((i) => items.indexOf(i) > index)
    const target = visibleAfter[here >= 0 ? here : visibleAfter.length - 1]
    setFocusKey(target ? { key: target.id, n: ++clock.current } : null)
  }

  const undo = () => {
    if (!batch.length) return
    const entries = batch
    setBatch([])
    setRestored((r) => { const n = { ...r }; entries.forEach((e, i) => { n[e.key] = ++clock.current * 100 + i }); return n })
    setCount(entries.length)
    setPhase('restored')
    setLive(phrase(entries, 'restored'))
    onUndo?.(entries)
    later(() => setPhase('idle'), 1800)
    const first = entries.slice().sort((a, b) => a.index - b.index)[0]
    setFocusKey({ key: first.key, n: ++clock.current })
  }

  const commit = async () => {
    const entries = batch
    if (!entries.length) return
    setBatch([])
    setItems(items.filter((i) => !entries.some((e) => e.key === i.id)))
    setPhase('idle')
    try {
      await onCommit?.(entries)
    } catch {
      const back = [...items.filter((i) => !entries.some((e) => e.key === i.id))]
      entries.slice().sort((a, b) => a.index - b.index).forEach((e) => back.splice(Math.min(e.index, back.length), 0, e.item))
      setItems(back)
      setFailedKind(entries[0].kind)
      setCount(entries.length)
      setPhase('failed')
      setLive(`Couldn't ${verb[entries[0].kind]} ${entries.length === 1 ? noun[0] : noun[1]}`)
      later(() => setPhase('idle'), 3200)
    }
  }

  useInterval(() => {
    const left = remaining - 100
    if (left <= 0) void commit()
    else setRemaining(left)
  }, phase === 'pending' && !paused ? 100 : null)

  useEffect(() => {
    if (!undoShortcut || phase !== 'pending') return
    const handler = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z' || e.shiftKey) return
      const el = e.target as HTMLElement | null
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      e.preventDefault()
      undo()
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  })

  useEffect(() => {
    if (!focusKey) return
    const row = Array.from(root.current?.querySelectorAll<HTMLElement>('[data-row]') ?? []).find((el) => el.dataset.row === focusKey.key)
    if (row && !row.closest('[inert]')) row.focus({ preventScroll: true })
    else undoButton.current?.focus({ preventScroll: true })
  }, [focusKey])

  useEffect(() => {
    if (nudge > 1 && !reduced && toast.current) void animate(toast.current, { scale: [0.97, 1] }, transitions.press)
  }, [nudge, reduced])

  const onRowKey = (e: KeyboardEvent<HTMLElement>, key: string) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'e' || e.key === 'E') { e.preventDefault(); remove(key, 'archive') }
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); remove(key, 'delete') }
  }
  const onToastKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && phase === 'pending') { e.stopPropagation(); void commit() }
  }

  const visibleCount = items.filter((i) => !batch.some((b) => b.key === i.id)).length
  const message = phase === 'pending' ? phrase(batch, 'done') : phase === 'restored' ? phrase(Array.from({ length: count }, () => ({}) as UndoEntry), 'restored') : `Couldn't ${verb[failedKind]} ${count === 1 ? noun[0] : noun[1]}`
  const seconds_left = Math.max(1, Math.ceil(remaining / 1000))

  return (
    <div ref={root} className={cx(s.root, className)} style={style}>
      <h3 className={s.title}>{title}</h3>
      <ul className={s.list} aria-label={title}>
        {items.map((item) => {
          const removed = batch.some((b) => b.key === item.id)
          const order = restored[item.id]
          const delay = order !== undefined && !reduced ? (order % 100) * stagger.item : 0
          return (
            <motion.li key={item.id} className={s.item} initial={false} animate={{ height: removed ? 0 : 'auto' }} transition={reduced ? { duration: 0 } : { ...transitions.spring, delay: removed ? 0 : delay }} aria-hidden={removed || undefined} inert={removed || undefined}>
              <motion.div
                key={order ?? 'row'} className={cx(s.row, order !== undefined && s.glow)} data-row={item.id} tabIndex={removed ? -1 : 0} aria-label={`${item.from}, ${item.subject}`} onKeyDown={(e) => onRowKey(e, item.id)}
                initial={false} animate={{ opacity: removed ? 0 : 1, x: removed && !reduced ? 28 : 0, scale: removed && !reduced ? 0.97 : 1 }} transition={reduced ? { duration: 0 } : { ...transitions.press, delay: removed ? 0 : delay + stagger.item }}
              >
                <img className={s.avatar} src={v2Avatar(item.from)} alt="" />
                <span className={s.text}>
                  <span className={s.top}><span className={cx(s.from, item.unread && s.unread)}>{item.from}</span><span className={s.subject}>{item.subject}</span></span>
                  <span className={s.preview}>{item.preview}</span>
                </span>
                <span className={s.time}>{item.time}</span>
                <span className={s.actions}>
                  <button type="button" className={s.action} aria-label={`Archive ${item.subject}`} onClick={() => remove(item.id, 'archive')}><FolderOpen size={16} aria-hidden="true" /></button>
                  <button type="button" className={s.action} aria-label={`Delete ${item.subject}`} onClick={() => remove(item.id, 'delete')}><Trash2 size={16} aria-hidden="true" /></button>
                </span>
              </motion.div>
            </motion.li>
          )
        })}
      </ul>
      {visibleCount === 0 && <p className={s.empty}>Nothing left in the inbox.</p>}

      <AnimatePresence>
        {phase !== 'idle' && (
          <motion.div key="toast" className={s.toastSlot} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 18, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: 12 }} transition={reduced ? { duration: 0 } : transitions.morph}>
            <motion.div
              ref={toast} className={s.toast} role="group" aria-label="Undo" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)} onKeyDown={onToastKey}
            >
              <span className={s.ring} aria-hidden="true">
                {phase === 'pending' && (
                  <>
                    <svg viewBox="0 0 24 24" className={s.ringSvg}>
                      <circle cx="12" cy="12" r="10" className={s.ringTrack} />
                      <motion.circle cx="12" cy="12" r="10" className={s.ringArc} initial={false} animate={{ pathLength: remaining / total }} transition={{ duration: dur.fast, ease: easing.standard }} />
                    </svg>
                    <Roll value={seconds_left} reduced={reduced} />
                  </>
                )}
                {phase === 'restored' && <motion.span initial={reduced ? false : { rotate: -30, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={transitions.press} className={s.icon}><Check size={16} /></motion.span>}
                {phase === 'failed' && <span className={cx(s.icon, s.iconDanger)}><AlertCircle size={16} /></span>}
              </span>
              <span className={s.message}><Roll value={message} reduced={reduced} /></span>
              {phase === 'pending' && (
                <button ref={undoButton} type="button" className={s.undo} aria-keyshortcuts={undoShortcut ? shortcut.replace(' ', '+') : undefined} onClick={undo}>
                  Undo<span className={s.hint} aria-hidden="true">{shortcut}</span>
                </button>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <p className={s.visuallyHidden} role="status" aria-live="polite">{live}</p>
    </div>
  )
}

/** The reference state: the inbox with its hint line below. */
export function UndoableListDemo() {
  return (
    <div className={s.demo}>
      <UndoableList />
      <p className={s.caption}>Archive or delete a message.</p>
    </div>
  )
}
