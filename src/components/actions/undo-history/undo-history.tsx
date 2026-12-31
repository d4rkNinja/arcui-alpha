'use client'
import { distance, duration, iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Plus, Redo2, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { Checkbox } from '../../inputs/checkbox/checkbox'
import { Input } from '../../inputs/input/input'
import { Slider } from '../../inputs/slider/slider'
import { useIsMac } from '../action-system/action-system'
import { Button } from '../button/button'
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

export interface UseHistoryOptions<T = unknown> {
  /** Most entries kept. The oldest are dropped first. */
  limit?: number
  /** Label of the first entry. Ignored when initialEntries is supplied. */
  initialLabel?: string
  /** A ready-made starting timeline, oldest first. Useful when opening an existing document. */
  initialEntries?: readonly { label: string; value: T }[]
}

/** Keeps an undo and redo stack of labelled values. Setting a new value drops anything that was undone. */
export function useHistory<T>(initial: T, { limit = 100, initialLabel = 'Initial state', initialEntries }: UseHistoryOptions<T> = {}) {
  const [state, dispatch] = useReducer(reducer<T>, undefined, () => {
    const seed = initialEntries?.length ? initialEntries.slice(-limit) : [{ label: initialLabel, value: initial }]
    return {
      entries: seed.map((entry, id) => ({ id, label: entry.label, value: entry.value })),
      index: seed.length - 1,
      nextId: seed.length,
    }
  })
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
  /** Shows a slider under the timeline that drags through the history. */
  scrubber?: boolean
  /** Listens for mod+z and shift+mod+z on the window. Native text undo is left alone while a field has text. */
  shortcuts?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

const sample = [
  { id: 0, label: 'Opened the checklist' },
  { id: 1, label: 'Added "Write release notes"' },
  { id: 2, label: 'Completed "Update pricing page"' },
  { id: 3, label: 'Removed "Old banner"' },
]

/** Fields keep their own text undo while they hold text. */
function ownsUndo(target: EventTarget | null) {
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLInputElement) return target.value.length > 0
  return target instanceof HTMLElement && target.isContentEditable
}

/** An undo and redo control with a timeline of labelled changes, where any entry can be clicked to jump there. */
export function UndoHistory({ entries = sample, index, onUndo, onRedo, onJump, title = 'History', scrubber = true, shortcuts = true, className, style }: UndoHistoryProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(entries.length - 1)
  const last = entries.length - 1
  const current = Math.max(0, Math.min(last, index ?? inner))
  const canUndo = current > 0
  const canRedo = current < last
  const list = useRef<HTMLDivElement>(null)
  const mac = useIsMac()
  /** Set by the keyboard shortcuts, so the marker jumps instead of travelling on a move people repeat quickly. */
  const [typed, setTyped] = useState(false)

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
      setTyped(true)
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
    : { initial: { opacity: 0, y: distance.md }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -distance.sm }, transition: transitions.spring }

  return (
    <section className={cx(s.root, className)} style={style} aria-label={title} onPointerDown={() => setTyped(false)}>
      <header className={s.head}>
        <div className={s.heading}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.count} aria-live="polite">
            <span className={s.srOnly}>Step {current + 1} of {entries.length}</span>
            <span aria-hidden="true" className={s.countLine}>Step <AnimatedCounter value={current + 1} /> of <AnimatedCounter value={entries.length} /></span>
          </p>
        </div>
        <div className={s.buttons}>
          <Button type="button" variant="secondary" size="sm" onClick={() => { setTyped(false); undo() }} disabled={!canUndo} title={mac ? 'Undo (⌘Z)' : 'Undo (Ctrl Z)'} aria-keyshortcuts="Control+Z Meta+Z">
            <Undo2 size={iconSize.md} aria-hidden />
            Undo
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => { setTyped(false); redo() }} disabled={!canRedo} title={mac ? 'Redo (⇧⌘Z)' : 'Redo (Ctrl Shift Z)'} aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z">
            <Redo2 size={iconSize.md} aria-hidden />
            Redo
          </Button>
        </div>
      </header>
      <div ref={list} className={s.list}>
        <GlideHighlight hover="li" className={s.highlight} />
        <ElasticIndicator selector='[aria-current="step"]' instant={typed} className={s.marker} />
        <ol className={s.entries}>
          <AnimatePresence initial={false}>
            {entries.map((entry, i) => {
              const state = i === current ? 'current' : i < current ? 'past' : 'future'
              return (
                <motion.li key={entry.id} className={cx(s.item, s[state])} {...rise}>
                  <button type="button" className={s.entry} onClick={() => { setTyped(false); jump(i) }} aria-current={i === current ? 'step' : undefined}>
                    <span className={s.dot} aria-hidden />
                    <span className={s.label}>{entry.label}</span>
                    {state === 'future' && <span className={s.undone}>Undone</span>}
                  </button>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ol>
      </div>
      {scrubber && entries.length > 1 && (
        <div className={s.scrubber}>
          <Slider label="Travel through time" min={0} max={last} step={1} value={current} onValueChange={jump} showValue={false} bubble={false} format={(v) => entries[v]?.label ?? `Step ${v + 1}`} />
        </div>
      )}
    </section>
  )
}

type Task = { name: string; done: boolean }
const tasks = (...list: [string, boolean][]): Task[] => list.map(([name, done]) => ({ name, done }))

/** A release checklist whose every edit is recorded, so it can be undone, redone or scrubbed back to. */
export function UndoHistoryDemo() {
  const history = useHistory<Task[]>(tasks(['Update pricing page', false]), {
    initialEntries: [
      { label: 'Opened the checklist', value: tasks(['Update pricing page', false], ['Email the beta list', false]) },
      { label: 'Added "Write release notes"', value: tasks(['Update pricing page', false], ['Email the beta list', false], ['Write release notes', false]) },
      { label: 'Completed "Update pricing page"', value: tasks(['Update pricing page', true], ['Email the beta list', false], ['Write release notes', false]) },
      { label: 'Completed "Email the beta list"', value: tasks(['Update pricing page', true], ['Email the beta list', true], ['Write release notes', false]) },
    ],
  })
  const reduced = useReducedMotion()
  const [draft, setDraft] = useState('')
  const items = history.value

  const add = (event: FormEvent) => {
    event.preventDefault()
    const name = draft.trim()
    if (!name || items.some((item) => item.name === name)) return
    history.set((list) => [...list, { name, done: false }], `Added "${name}"`)
    setDraft('')
  }
  const toggle = (name: string, done: boolean) => history.set((list) => list.map((item) => (item.name === name ? { ...item, done } : item)), `${done ? 'Completed' : 'Reopened'} "${name}"`)
  const remove = (name: string, button: HTMLElement) => {
    // The pressed button leaves with its row, so focus moves to a neighbouring one.
    const row = button.closest('li')
    const next = (row?.nextElementSibling ?? row?.previousElementSibling)?.querySelector<HTMLElement>('button')
    history.set((list) => list.filter((item) => item.name !== name), `Removed "${name}"`)
    next?.focus()
  }

  return (
    <div className={s.demo}>
      <section className={s.card} data-house aria-label="Release checklist">
        <div className={s.heading}>
          <h3 className={s.title}>Release checklist</h3>
          <p className={s.count}>Sample list, nothing is saved</p>
        </div>
        <ul className={s.items}>
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <motion.li
                key={item.name} className={s.row} layout={reduced ? false : 'position'} initial={reduced ? false : { opacity: 0, y: -distance.md }} animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0 } }}
                // A returning row waits for the rows below to make room before it shows.
                transition={reduced ? { duration: 0 } : { ...transitions.layout, opacity: { ...transitions.enter, delay: duration.fast } }}
              >
                <span className={cx(s.check, item.done && s.done)}>
                  <Checkbox label={item.name} checked={item.done} onCheckedChange={(value) => toggle(item.name, value === true)} />
                </span>
                <Button type="button" variant="ghost" size="sm" iconOnly className={s.remove} onClick={(event) => remove(item.name, event.currentTarget)} aria-label={`Remove ${item.name}`}>
                  <Trash2 size={iconSize.md} aria-hidden />
                </Button>
              </motion.li>
            ))}
          </AnimatePresence>
          {items.length === 0 && <li className={s.empty}>Nothing left. Undo to bring tasks back.</li>}
        </ul>
        <form className={s.form} onSubmit={add}>
          <div className={s.field}>
            <Input label="New task" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add a task" autoComplete="off" />
          </div>
          <Button type="submit">
            <Plus size={iconSize.md} aria-hidden />
            Add
          </Button>
        </form>
      </section>
      <UndoHistory entries={history.entries} index={history.index} onUndo={history.undo} onRedo={history.redo} onJump={history.jump} />
    </div>
  )
}
