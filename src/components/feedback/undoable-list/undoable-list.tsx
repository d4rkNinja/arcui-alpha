'use client'
import { AnimatePresence, animate, motion, useMotionValue, useTransform, type PanInfo } from 'motion/react'
import { AlertCircle, Archive, Check, Inbox, RotateCcw, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { collapse, fade, gesture, press, pressIcon, success, swap, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import s from './undoable-list.module.css'

export type UndoableItem = { id: string; from: string; subject: string; preview: string; time: string; unread?: boolean }
export type UndoKind = 'archive' | 'delete'
export type UndoEntry = { key: string; kind: UndoKind; index: number; item: UndoableItem }

const sample: UndoableItem[] = [
  { id: 'release', from: 'Amara Okafor', subject: 'Release 4.2 checklist', preview: 'Two items are still open before we tag it.', time: '9:41', unread: true },
  { id: 'invoice', from: 'Jonas Weber', subject: 'Invoice 1042', preview: 'The corrected tax number is attached, same total.', time: '9:12', unread: true },
  { id: 'onboarding', from: 'Maya Chen', subject: 'Onboarding copy', preview: 'I shortened the second step, can you read it?', time: '8:30' },
  { id: 'access', from: 'Priya Nair', subject: 'Repository access', preview: 'Read access is approved for the new contractor.', time: 'Mon' },
  { id: 'planning', from: 'Tomás Ribeiro', subject: 'Planning on Thursday', preview: 'Moving it to 2 pm so Lisbon can join.', time: 'Sun' },
]
const done: Record<UndoKind, string> = { archive: 'archived', delete: 'deleted' }
/** How far or how fast a row has to travel before letting go acts on it. */
const SWIPE = 96
const FLING = 600

export interface UndoableListProps {
  /** Controlled rows. Removed rows stay in this array, folded away, until the batch is committed. */
  items?: readonly UndoableItem[]
  /** Starting rows when uncontrolled. */
  defaultItems?: readonly UndoableItem[]
  /** Called with the new list when a batch is committed, never while it can still be undone. */
  onItemsChange?: (items: UndoableItem[]) => void
  /** Accessible name of the list and the header. */
  title?: string
  /** Singular and plural nouns for the undo bar. */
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

/** One message. Drag right to archive or left to delete, or use the two buttons. */
function Row({ item, removed, reduced, glow, delay, onRemove, onKeyDown }: {
  item: UndoableItem
  removed: boolean
  reduced: boolean
  glow: boolean
  delay: number
  onRemove: (kind: UndoKind) => void
  onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
}) {
  const x = useMotionValue(0)
  const archiveShown = useTransform(x, [0, SWIPE], [0, 1])
  const deleteShown = useTransform(x, [-SWIPE, 0], [1, 0])
  const [dragging, setDragging] = useState(false)

  // A row that comes back starts from its own place, not from where it was thrown.
  useEffect(() => {
    if (!removed) x.set(0)
  }, [removed, x])

  const release = (_: unknown, info: PanInfo) => {
    setDragging(false)
    if (info.offset.x > SWIPE || info.velocity.x > FLING) onRemove('archive')
    else if (info.offset.x < -SWIPE || info.velocity.x < -FLING) onRemove('delete')
  }

  return (
    <motion.li className={s.item} initial={false} animate={{ height: removed ? 0 : 'auto', opacity: removed ? 0 : 1 }} transition={reduced ? transitions.instant : { ...transitions.spring, delay: removed ? 0 : delay }} aria-hidden={removed || undefined} inert={removed || undefined}>
      <motion.span className={cx(s.reveal, s.revealArchive)} style={{ opacity: archiveShown }} aria-hidden="true"><Archive size={iconSize.md} />Archive</motion.span>
      <motion.span className={cx(s.reveal, s.revealDelete)} style={{ opacity: deleteShown }} aria-hidden="true">Delete<Trash2 size={iconSize.md} /></motion.span>
      <motion.div
        className={cx(s.row, glow && s.glow, dragging && s.dragging)}
        data-row={item.id}
        tabIndex={removed ? -1 : 0}
        role="group"
        aria-label={`${item.from}, ${item.subject}${item.unread ? ', unread' : ''}`}
        aria-keyshortcuts="E Delete"
        onKeyDown={onKeyDown}
        style={{ x }}
        drag="x"
        dragDirectionLock
        dragSnapToOrigin
        {...gesture}
        onDragStart={() => setDragging(true)}
        onDragEnd={release}
      >
        <img className={s.avatar} src={v2Avatar(item.from)} alt="" draggable={false} />
        <span className={s.text}>
          {/* Only one of the two times is displayed: beside the sender on touch, in the side column with a mouse. */}
          <span className={s.head1}><span className={s.from} data-unread={item.unread || undefined}>{item.from}</span><span className={s.inlineTime}>{item.time}</span></span>
          <span className={s.line}><span className={s.subject}>{item.subject}</span> <span className={s.preview}>{item.preview}</span></span>
        </span>
        <span className={s.side}>
          <span className={s.time}>{item.time}</span>
          <span className={s.actions}>
            <motion.button type="button" className={s.action} aria-label={`Archive ${item.subject}`} {...(reduced ? {} : pressIcon)} onClick={() => onRemove('archive')}><Archive size={iconSize.md} aria-hidden="true" /></motion.button>
            <motion.button type="button" className={cx(s.action, s.danger)} aria-label={`Delete ${item.subject}`} {...(reduced ? {} : pressIcon)} onClick={() => onRemove('delete')}><Trash2 size={iconSize.md} aria-hidden="true" /></motion.button>
          </span>
        </span>
      </motion.div>
    </motion.li>
  )
}

/** A message list that archives or deletes at once and offers a way back. The gap closes, one bar counts down and merges repeat actions, and Undo or Ctrl+Z restores every row. */
/** The old words leave before the new ones arrive, so two lines are never printed on top of each other. */
const textSwap = () => {
  const base = swap()
  return { ...base, exit: { ...base.exit, transition: { duration: duration.instant } }, transition: { ...base.transition, delay: duration.instant } }
}

export function UndoableList({
  items: itemsProp, defaultItems = sample, onItemsChange, title = 'Inbox', noun = ['message', 'messages'], seconds = 6, onRemove, onUndo, onCommit, undoShortcut = true, className, style,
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
  const bar = useRef<HTMLDivElement>(null)
  const later = useTimeout()
  const clock = useRef(0)

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut('\u2318 Z')
  }, [])

  const setItems = useCallback((next: UndoableItem[]) => {
    if (!itemsProp) setInner(next)
    onItemsChange?.(next)
  }, [itemsProp, onItemsChange])

  const nouns = (n: number) => (n === 1 ? noun[0] : noun[1])
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
  const donePhrase = (entries: UndoEntry[]) => {
    const kinds = (['archive', 'delete'] as UndoKind[]).map((k) => ({ k, n: entries.filter((e) => e.kind === k).length })).filter((x) => x.n)
    if (kinds.length > 1) return kinds.map((x) => `${x.n} ${done[x.k]}`).join(', ')
    const n = entries.length
    const kind = kinds[0]?.k ?? 'archive'
    return n === 1 ? `${capital(noun[0])} ${done[kind]}` : `${n} ${noun[1]} ${done[kind]}`
  }
  const restoredPhrase = (n: number) => (n === 1 ? `${capital(noun[0])} restored` : `${n} ${noun[1]} restored`)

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
    setLive(`${donePhrase(next)}. Press ${shortcut.replace(' ', '+')} or the Undo button to bring back.`)
    onRemove?.([entry])
    // Keyboard focus moves to the row that takes the removed one's place.
    if (!root.current?.contains(document.activeElement)) return
    const visibleAfter = items.filter((i) => !next.some((b) => b.key === i.id))
    const here = visibleAfter.findIndex((i) => items.indexOf(i) > index)
    const target = visibleAfter[here >= 0 ? here : visibleAfter.length - 1]
    setFocusKey({ key: target?.id ?? '', n: ++clock.current })
  }

  const undo = () => {
    if (!batch.length) return
    const entries = batch
    setBatch([])
    setRestored((r) => { const n = { ...r }; entries.forEach((e, i) => { n[e.key] = ++clock.current * 100 + i }); return n })
    setCount(entries.length)
    setPhase('restored')
    setPaused(false)
    setLive(restoredPhrase(entries.length))
    onUndo?.(entries)
    later(() => setPhase((p) => (p === 'restored' ? 'idle' : p)), 1800)
    const first = entries.slice().sort((a, b) => a.index - b.index)[0]
    setFocusKey({ key: first.key, n: ++clock.current })
  }

  const commit = async () => {
    const entries = batch
    if (!entries.length) return
    setBatch([])
    setItems(items.filter((i) => !entries.some((e) => e.key === i.id)))
    setPhase('idle')
    setPaused(false)
    try {
      await onCommit?.(entries)
    } catch {
      const back = [...items.filter((i) => !entries.some((e) => e.key === i.id))]
      entries.slice().sort((a, b) => a.index - b.index).forEach((e) => back.splice(Math.min(e.index, back.length), 0, e.item))
      setItems(back)
      setFailedKind(entries[0].kind)
      setCount(entries.length)
      setPhase('failed')
      setLive(`Could not ${entries[0].kind} ${nouns(entries.length)}`)
      later(() => setPhase((p) => (p === 'failed' ? 'idle' : p)), 3200)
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
    if (nudge > 1 && !reduced && bar.current) void animate(bar.current, { scale: [0.97, 1] }, transitions.press)
  }, [nudge, reduced])

  const onRowKey = (e: KeyboardEvent<HTMLElement>, key: string) => {
    if (e.target !== e.currentTarget) return
    if (e.key === 'e' || e.key === 'E') { e.preventDefault(); remove(key, 'archive') }
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); remove(key, 'delete') }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const rows = Array.from(root.current?.querySelectorAll<HTMLElement>('[data-row][tabindex="0"]') ?? [])
      rows[rows.indexOf(e.currentTarget) + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
    }
  }
  const onBarKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && phase === 'pending') { e.stopPropagation(); void commit() }
  }

  const visibleCount = items.filter((i) => !batch.some((b) => b.key === i.id)).length
  const message = phase === 'pending' ? donePhrase(batch) : phase === 'restored' ? restoredPhrase(count) : `Could not ${failedKind} ${nouns(count)}`

  return (
    <div data-house="" ref={root} className={cx(s.root, className)} style={style}>
      <div className={s.head}>
        <h3 className={s.title}>{title}</h3>
        <span className={s.count}><AnimatedCounter value={visibleCount} transition={reduced ? { duration: 0 } : transitions.number} /> {nouns(visibleCount)}</span>
      </div>

      <ul className={s.list} aria-label={title}>
        <GlideHighlight hover="li:not([inert])" className={s.highlight} />
        {items.map((item) => {
          const order = restored[item.id]
          return (
            <Row
              key={item.id}
              item={item}
              removed={batch.some((b) => b.key === item.id)}
              reduced={reduced}
              glow={order !== undefined}
              delay={order !== undefined && !reduced ? (order % 100) * stagger.item : 0}
              onRemove={(kind) => remove(item.id, kind)}
              onKeyDown={(e) => onRowKey(e, item.id)}
            />
          )
        })}
      </ul>

      <AnimatePresence initial={false}>
        {visibleCount === 0 && (
          <motion.div key="empty" className={s.clip} {...(reduced ? fade : collapse)}>
            <div className={s.empty}>
              <motion.span className={s.emptyIcon} {...(reduced ? fade : success)}><Inbox size={iconSize.lg} aria-hidden="true" /></motion.span>
              <p>No {noun[1]} left to triage.</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence initial={false}>
        {phase !== 'idle' && (
          <motion.div key="slot" className={s.clip} {...(reduced ? fade : collapse)}>
            <div className={s.slot}>
              <div
                ref={bar} className={s.bar} data-phase={phase} role="group" aria-label="Undo"
                onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)} onKeyDown={onBarKey}
              >
                <span className={s.lead} aria-hidden="true">
                  {phase === 'pending' && <span className={s.seconds}>{Math.max(1, Math.ceil(remaining / 1000))}s</span>}
                  {phase === 'restored' && <motion.span className={s.icon} {...(reduced ? fade : success)}><Check size={iconSize.md} /></motion.span>}
                  {phase === 'failed' && <span className={s.icon}><AlertCircle size={iconSize.md} /></span>}
                </span>
                <span className={s.message}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={message} className={s.messageText} {...(reduced ? fade : textSwap())}>{message}</motion.span>
                  </AnimatePresence>
                </span>
                {phase === 'pending' && (
                  <motion.button ref={undoButton} type="button" className={s.undo} aria-keyshortcuts={undoShortcut ? shortcut.replace(' ', '+') : undefined} {...(reduced ? {} : press)} onClick={undo}>
                    Undo{undoShortcut && <span className={s.hint} aria-hidden="true">{shortcut}</span>}
                  </motion.button>
                )}
                {phase === 'pending' && (
                  <motion.span className={s.countdown} aria-hidden="true" initial={false} animate={{ scaleX: remaining / total }} transition={transitions.instant} />
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <p className={s.visuallyHidden} role="status" aria-live="polite">{live}</p>
    </div>
  )
}

/** A sample inbox with a button that puts every message back. */
export function UndoableListDemo() {
  const [round, setRound] = useState(0)
  return (
    <div data-house="" className={s.demo}>
      <UndoableList key={round} />
      <Button size="sm" variant="ghost" onClick={() => setRound((n) => n + 1)}>
        <RotateCcw size={iconSize.sm} aria-hidden="true" /> Reset sample
      </Button>
      <p className={s.caption}>Sample messages. Nothing is deleted.</p>
    </div>
  )
}
