'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Plus, Redo2, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import s from './undo-history.module.css'

/** One labelled state in a history. */
export interface HistoryEntry<T> {
  id: number
  label: string
  value: T
}

type HistoryState<T> = { entries: HistoryEntry<T>[]; index: number; nextId: number }
type HistoryAction<T> =
  | { type: 'set'; value: T | ((previous: T) => T); label: string; limit: number }
  | { type: 'undo' }
  | { type: 'redo' }
  | { type: 'jump'; index: number }
  | { type: 'reset'; value: T; label: string }

function reducer<T>(state: HistoryState<T>, action: HistoryAction<T>): HistoryState<T> {
  switch (action.type) {
    case 'set': {
      const current = state.entries[state.index].value
      const value = typeof action.value === 'function' ? (action.value as (previous: T) => T)(current) : action.value
      // A new change drops whatever was undone.
      let entries = [...state.entries.slice(0, state.index + 1), { id: state.nextId, label: action.label, value }]
      if (entries.length > action.limit) entries = entries.slice(entries.length - action.limit)
      return { entries, index: entries.length - 1, nextId: state.nextId + 1 }
    }
    case 'undo':
      return state.index > 0 ? { ...state, index: state.index - 1 } : state
    case 'redo':
      return state.index < state.entries.length - 1 ? { ...state, index: state.index + 1 } : state
    case 'jump':
      return { ...state, index: Math.max(0, Math.min(state.entries.length - 1, action.index)) }
    case 'reset':
      return { entries: [{ id: state.nextId, label: action.label, value: action.value }], index: 0, nextId: state.nextId + 1 }
  }
}

export interface UseHistoryOptions {
  /** Most entries kept. The oldest are dropped first. */
  limit?: number
  /** Label of the first entry. */
  initialLabel?: string
}

/** Keeps an undo and redo stack of labelled values. Setting a new value drops anything that was undone. */
export function useHistory<T>(initial: T, { limit = 100, initialLabel = 'Initial state' }: UseHistoryOptions = {}) {
  const [state, dispatch] = useReducer(reducer<T>, undefined, () => ({ entries: [{ id: 0, label: initialLabel, value: initial }], index: 0, nextId: 1 }))
  const set = useCallback((value: T | ((previous: T) => T), label = 'Change') => dispatch({ type: 'set', value, label, limit }), [limit])
  const undo = useCallback(() => dispatch({ type: 'undo' }), [])
  const redo = useCallback(() => dispatch({ type: 'redo' }), [])
  const jump = useCallback((index: number) => dispatch({ type: 'jump', index }), [])
  const reset = useCallback((value: T, label = initialLabel) => dispatch({ type: 'reset', value, label }), [initialLabel])
  return {
    /** The value at the current point in the history. */
    value: state.entries[state.index].value,
    /** Every entry, oldest first, including the ones that were undone. */
    entries: state.entries,
    /** Position of the current entry. */
    index: state.index,
    canUndo: state.index > 0,
    canRedo: state.index < state.entries.length - 1,
    set,
    undo,
    redo,
    jump,
    reset,
  }
}

export interface UndoHistoryProps {
  /** The labelled changes, oldest first. Only id and label are shown. */
  entries?: { id: number | string; label: string }[]
  /** Position of the current entry. Leave it out to let the component track it. */
  index?: number
  /** Called by the Undo button and mod+z. */
  onUndo?: () => void
  /** Called by the Redo button and shift+mod+z. */
  onRedo?: () => void
  /** Called with an entry's position when it is clicked. */
  onJump?: (index: number) => void
  /** Heading above the timeline. */
  title?: string
  /** Listens for mod+z and shift+mod+z on the window. Native text undo is left alone while a field has text. */
  shortcuts?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

const sample = [
  { id: 0, label: 'Initial state' },
  { id: 1, label: 'Added "Milk"' },
  { id: 2, label: 'Renamed to "Oat milk"' },
  { id: 3, label: 'Moved to top' },
]

/** Fields keep their own text undo while they hold text. */
function ownsUndo(target: EventTarget | null) {
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLInputElement) return target.value.length > 0
  return target instanceof HTMLElement && target.isContentEditable
}

/** An undo and redo control with a timeline of labelled changes, where any entry can be clicked to jump there. */
export function UndoHistory({ entries = sample, index, onUndo, onRedo, onJump, title = 'History', shortcuts = true, className, style }: UndoHistoryProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(entries.length - 1)
  const last = entries.length - 1
  const current = Math.max(0, Math.min(last, index ?? inner))
  const canUndo = current > 0
  const canRedo = current < last
  const list = useRef<HTMLOListElement>(null)

  const undo = () => {
    if (!canUndo) return
    if (index === undefined) setInner(current - 1)
    onUndo?.()
  }
  const redo = () => {
    if (!canRedo) return
    if (index === undefined) setInner(current + 1)
    onRedo?.()
  }
  const jump = (to: number) => {
    if (to === current) return
    if (index === undefined) setInner(to)
    onJump?.(to)
  }

  const latest = useRef({ undo, redo })
  useEffect(() => {
    latest.current = { undo, redo }
  })
  useEffect(() => {
    if (!shortcuts) return
    const onKey = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.altKey || event.key.toLowerCase() !== 'z') return
      if (ownsUndo(event.target)) return
      event.preventDefault()
      if (event.shiftKey) latest.current.redo()
      else latest.current.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcuts])

  // Keep the current entry in view inside the scrolling list, without moving the page.
  useLayoutEffect(() => {
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[aria-current="step"]')
    if (!box || !row) return
    const top = row.offsetTop
    const bottom = top + row.offsetHeight
    if (top < box.scrollTop) box.scrollTop = top
    else if (bottom > box.scrollTop + box.clientHeight) box.scrollTop = bottom - box.clientHeight
  }, [current, entries.length])

  const rise = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -4 }, transition: transitions.spring }

  return (
    <section className={cx(s.root, className)} style={style} aria-label={title}>
      <header className={s.head}>
        <h3 className={s.title}>{title}</h3>
        <div className={s.buttons}>
          <button type="button" className={s.button} onClick={undo} disabled={!canUndo} aria-keyshortcuts="Control+Z Meta+Z">
            <Undo2 size={15} aria-hidden />
            Undo
          </button>
          <button type="button" className={s.button} onClick={redo} disabled={!canRedo} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">
            <Redo2 size={15} aria-hidden />
            Redo
          </button>
        </div>
      </header>
      <ol ref={list} className={s.list}>
        <AnimatePresence initial={false}>
          {entries.map((entry, i) => {
            const state = i === current ? 'current' : i < current ? 'past' : 'future'
            return (
              <motion.li key={entry.id} className={cx(s.item, s[state])} layout={reduced ? false : 'position'} {...rise}>
                <button type="button" className={s.entry} onClick={() => jump(i)} aria-current={i === current ? 'step' : undefined}>
                  <span className={s.dot} aria-hidden />
                  <span className={s.label}>{entry.label}</span>
                  {state === 'future' && <span className={s.hidden}> (undone)</span>}
                </button>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ol>
      <p className={s.count} aria-live="polite">
        Step {current + 1} of {entries.length}
      </p>
    </section>
  )
}

/** A small shopping list whose every edit is recorded in an UndoHistory timeline. */
export function UndoHistoryDemo() {
  const history = useHistory<string[]>(['Milk', 'Eggs'])
  const [draft, setDraft] = useState('')
  const items = history.value

  const add = (event: FormEvent) => {
    event.preventDefault()
    const name = draft.trim()
    if (!name || items.includes(name)) return
    history.set((list) => [...list, name], `Added "${name}"`)
    setDraft('')
  }
  const remove = (name: string) => history.set((list) => list.filter((item) => item !== name), `Removed "${name}"`)

  return (
    <div className={s.demo}>
      <div className={s.card}>
        <h3 className={s.title}>Shopping list</h3>
        <form className={s.form} onSubmit={add}>
          <input className={s.input} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add an item" aria-label="New item" />
          <button type="submit" className={s.add}>
            <Plus size={15} aria-hidden />
            Add
          </button>
        </form>
        <ul className={s.items}>
          <AnimatePresence initial={false}>
            {items.map((name) => (
              <motion.li key={name} className={s.row} layout="position" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                <span className={s.name}>{name}</span>
                <button type="button" className={s.remove} onClick={() => remove(name)} aria-label={`Remove ${name}`}>
                  <Trash2 size={15} aria-hidden />
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
          {items.length === 0 && <li className={s.empty}>The list is empty. Undo to bring items back.</li>}
        </ul>
      </div>
      <UndoHistory entries={history.entries} index={history.index} onUndo={history.undo} onRedo={history.redo} onJump={history.jump} />
    </div>
  )
}
