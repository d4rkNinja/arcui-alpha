'use client'
import { iconSize, scale, zIndex } from '../../../design-system/tokens/tokens'
import { AnimatePresence, DragControls, LayoutGroup, motion, type PanInfo } from 'motion/react'
import { ChevronLeft, ChevronRight, GripVertical, Plus, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Announce, InlineCounter } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import s from './kanban.module.css'

export type Card = { id: string; title: string; column: string; tag?: string; /** Who is on it. Shows their avatar. */ assignee?: string }
const defaultColumns = ['To do', 'In progress', 'Done']
const sample: Card[] = [
  { id: '1', title: 'Add single sign-on for Okta', column: 'Done', tag: 'Auth', assignee: 'Ava Mitchell' },
  { id: '2', title: 'Fix invoice PDF totals', column: 'In progress', tag: 'Billing', assignee: 'Daniel Kim' },
  { id: '3', title: 'Write docs', column: 'To do', tag: 'Docs', assignee: 'Emma Collins' },
  { id: '4', title: 'Rate limit the public API', column: 'To do', tag: 'API' },
]
const tagTones = ['var(--tone-teal)', 'var(--tone-violet)', 'var(--tone-amber)', 'var(--tone-sky)']
const toneOf = (tag: string) => tagTones[[...tag].reduce((a, c) => a + c.charCodeAt(0), 0) % tagTones.length]

type Target = { column: string; /** Card the dragged one lands before. Null means the end of the lane. */ before: string | null }

/**
 * Board with drag between and within lanes, arrow buttons, Alt with the arrow keys, a drag handle on touch,
 * a quick add in every lane and optional work-in-progress limits.
 */
export function Kanban({ columns = defaultColumns, cards: initial = sample, onMove, addable = true, onAdd, limits }: {
  columns?: string[]
  cards?: Card[]
  onMove?: (id: string, column: string) => void
  /** Shows an "Add card" control at the foot of each lane. */
  addable?: boolean
  onAdd?: (card: Card) => void
  /** Most cards a lane should hold, by lane name. The lane is marked when it goes over. */
  limits?: Record<string, number>
}) {
  const reduced = useReducedMotion()
  const [cards, setCards] = useState(initial)
  const [note, setNote] = useState('')
  const [target, setTarget] = useState<Target | null>(null)
  const [held, setHeld] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [canDrag, setCanDrag] = useState(true)
  // One set of drag controls per card, so a touch handle starts its own card and no other.
  const [handles] = useState(() => new Map<string, DragControls>())
  const handleFor = (id: string) => handles.get(id) ?? handles.set(id, new DragControls()).get(id)!
  const lanes = useRef<Record<string, HTMLElement | null>>({})
  const board = useRef<HTMLDivElement>(null)
  const added = useRef(0)
  const refocus = useRef<{ id: string; column: string; direction: -1 | 1 } | null>(null)
  const cancelled = useRef(false)

  // Escape during a drag puts the card back: the drop is ignored and the lane highlight goes away.
  useEffect(() => {
    if (held === null) return
    const onKey = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') { cancelled.current = true; setTarget(null); setNote('Move cancelled') } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [held])

  // On touch a finger on a card has to scroll the page, so only the handle drags there.
  useEffect(() => {
    setCanDrag(!window.matchMedia?.('(pointer: coarse)').matches)
  }, [])

  // A card that changes lane remounts, which would drop keyboard focus. Put it back on the same control.
  useEffect(() => {
    const wanted = refocus.current
    if (!wanted) return
    refocus.current = null
    // Look in the destination lane: the leaving copy of the card is still in the old one.
    const find = (direction: -1 | 1) => lanes.current[wanted.column]?.querySelector<HTMLButtonElement>(`[data-move="${direction}"][data-card="${CSS.escape(wanted.id)}"]:not(:disabled)`)
    // A card that returns to a lane it has only just left is still hidden for a frame or two, so try until focus lands.
    let frame = 0
    let tries = 0
    const attempt = () => {
      const control = find(wanted.direction) ?? find(wanted.direction === 1 ? -1 : 1)
      control?.focus({ preventScroll: true })
      if (document.activeElement !== control && tries++ < 12) frame = requestAnimationFrame(attempt)
    }
    attempt()
    return () => cancelAnimationFrame(frame)
  }, [cards])

  const move = (id: string, column: string, before: string | null = null) => {
    const card = cards.find((x) => x.id === id)
    if (!card) return
    const rest = cards.filter((x) => x.id !== id)
    const at = before === null ? rest.length : rest.findIndex((x) => x.id === before)
    rest.splice(at < 0 ? rest.length : at, 0, { ...card, column })
    setCards(rest)
    if (card.column !== column) {
      setNote(`Moved ${card.title} to ${column}`)
      onMove?.(id, column)
    } else {
      const lane = rest.filter((x) => x.column === column)
      setNote(`Moved ${card.title} to position ${lane.findIndex((x) => x.id === id) + 1} of ${lane.length}`)
    }
  }
  const step = (id: string, from: number, direction: -1 | 1) => {
    refocus.current = { id, column: columns[from + direction]!, direction }
    move(id, columns[from + direction]!)
  }
  const reorder = (event: KeyboardEvent, card: Card) => {
    if (!event.altKey) return
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      const direction = event.key === 'ArrowLeft' ? -1 : 1
      const from = columns.indexOf(card.column)
      // Also stops the browser's back and forward shortcut while a card has focus.
      event.preventDefault()
      if (columns[from + direction] !== undefined) step(card.id, from, direction)
      return
    }
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    const lane = cards.filter((x) => x.column === card.column)
    const to = lane.findIndex((x) => x.id === card.id) + (event.key === 'ArrowUp' ? -1 : 1)
    if (to < 0 || to >= lane.length) return
    move(card.id, card.column, event.key === 'ArrowUp' ? lane[to]!.id : (lane[to + 1]?.id ?? null))
  }
  const targetAt = (id: string, info: PanInfo): Target | null => {
    // Pointer positions are in page coordinates; the rects are relative to the viewport.
    const x = info.point.x - window.scrollX
    const y = info.point.y - window.scrollY
    const column = columns.find((c) => {
      const r = lanes.current[c]?.getBoundingClientRect()
      return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    })
    if (!column) return null
    const next = [...(lanes.current[column]?.querySelectorAll<HTMLElement>('[data-id]') ?? [])]
      .filter((el) => el.dataset.id !== id)
      .find((el) => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2 })
    return { column, before: next?.dataset.id ?? null }
  }
  const drop = (card: Card, info: PanInfo) => {
    const to = cancelled.current ? null : targetAt(card.id, info)
    cancelled.current = false
    setTarget(null)
    setHeld(null)
    if (!to) return
    const lane = cards.filter((x) => x.column === card.column)
    const current = lane[lane.findIndex((x) => x.id === card.id) + 1]?.id ?? null
    if (to.column !== card.column || to.before !== current) move(card.id, to.column, to.before)
  }
  const add = (event: FormEvent, column: string) => {
    event.preventDefault()
    const title = draft.trim()
    if (!title) return setAdding(null)
    const card: Card = { id: `new-${++added.current}`, title, column }
    setCards((c) => [...c, card])
    setDraft('')
    setNote(`Added ${title} to ${column}`)
    onAdd?.(card)
  }
  const close = (column: string) => {
    setAdding(null)
    setDraft('')
    requestAnimationFrame(() => lanes.current[column]?.querySelector<HTMLButtonElement>('[data-add]')?.focus())
  }

  const slot = (key: string, column: string) => (
    <motion.li key={key} layout={!reduced} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'var(--control-height-lg)', opacity: 1 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.instant }} style={{ minHeight: 0, overflow: 'hidden' }} transition={reduced ? { duration: 0 } : transitions.layout} className={s.slot} aria-hidden="true">Move to {column}</motion.li>
  )

  return (
    <LayoutGroup>
      <div ref={board} className={s.board} data-dragging={held !== null || undefined}>
        {columns.map((column, ci) => {
          const inLane = cards.filter((c) => c.column === column)
          const limit = limits?.[column]
          const exceeded = limit !== undefined && inLane.length > limit
          const incoming = held !== null && target?.column === column
          return (
            <section key={column} ref={(n) => { lanes.current[column] = n }} className={s.lane} aria-label={column} data-over={incoming || undefined} data-exceeded={exceeded || undefined}>
              <header className={s.head}>
                <span className={s.stage} data-stage={ci === 0 ? 'start' : ci === columns.length - 1 ? 'end' : 'middle'} aria-hidden="true" />
                <h4 className={s.title}>{column}</h4>
                <span className={s.count}>
                  <InlineCounter value={inLane.length} />
                  {limit !== undefined && <span aria-label={`, limit ${limit}`}>/ {limit}</span>}
                </span>
              </header>
              <AnimatePresence initial={false}>
                {exceeded && (
                  <motion.div key="limit" className={s.clip} {...collapse} {...(reduced ? { initial: false, transition: { duration: 0 } } : null)}>
                    <p className={s.warning}><TriangleAlert size={iconSize.sm} aria-hidden="true" />Over the limit of {limit}</p>
                  </motion.div>
                )}
              </AnimatePresence>
              <ul className={s.cards}>
                <AnimatePresence initial={false} mode="popLayout">
                  {inLane.flatMap((card) => [
                    incoming && target?.before === card.id && slot('slot', column),
                    // A moved card travels between lanes as one object, so only a card just typed in fades up. No blur: it smears the shadow.
                    <motion.li key={card.id} data-id={card.id} layout={!reduced} layoutId={reduced ? undefined : `card-${card.id}`} layoutCrossfade={false} initial={!reduced && card.id.startsWith('new-') ? { opacity: 0, scale: scale.enter } : false} animate={{ opacity: 1, scale: 1 }} transition={transitions.layout}
                      drag dragListener={canDrag} dragControls={handleFor(card.id)} dragSnapToOrigin whileDrag={{ ...(reduced ? {} : { scale: scale.drag }), zIndex: Number(zIndex.dropdown) }}
                      onDragStart={() => { cancelled.current = false; setHeld(card.id) }} onDrag={(_: unknown, i: PanInfo) => { if (!cancelled.current) setTarget(targetAt(card.id, i)) }} onDragEnd={(_: unknown, i: PanInfo) => drop(card, i)}
                      onKeyDown={(e: KeyboardEvent) => reorder(e, card)}
                      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
                      className={s.card} data-held={held === card.id || undefined}>
                      <span className={s.name}>{card.title}</span>
                      <div className={s.foot}>
                        {card.tag && <span className={s.tag}><i style={{ background: toneOf(card.tag) }} aria-hidden="true" />{card.tag}</span>}
                        <span className={s.moves}>
                          {!canDrag && <Button size="xs" iconOnly variant="ghost" className={s.grip} aria-label={`Reorder ${card.title}`} aria-description="Drag, or press Alt with an arrow key" onPointerDown={(e) => { e.preventDefault(); handleFor(card.id).start(e) }}><GripVertical size={iconSize.sm} aria-hidden="true" /></Button>}
                          <Button size="xs" iconOnly variant="ghost" data-move="-1" data-card={card.id} aria-label={`Move ${card.title} left`} aria-keyshortcuts="Alt+ArrowLeft" disabled={ci === 0} onClick={() => step(card.id, ci, -1)}><ChevronLeft size={iconSize.sm} /></Button>
                          <Button size="xs" iconOnly variant="ghost" data-move="1" data-card={card.id} aria-label={`Move ${card.title} right`} aria-keyshortcuts="Alt+ArrowRight" disabled={ci === columns.length - 1} onClick={() => step(card.id, ci, 1)}><ChevronRight size={iconSize.sm} /></Button>
                        </span>
                        {card.assignee && <img className={s.face} src={v2Avatar(card.assignee)} alt={`Assigned to ${card.assignee}`} title={card.assignee} draggable={false} />}
                      </div>
                    </motion.li>,
                  ])}
                  {incoming && target?.before === null && slot('slot', column)}
                </AnimatePresence>
                {inLane.length === 0 && !incoming && adding !== column && <li className={s.slot}>No cards yet</li>}
              </ul>
              {/* Follows the cards, so it never sits on top of one that is still sliding into place. */}
              {addable && <motion.div layout={reduced ? false : 'position'} transition={transitions.layout}>{adding === column ? (
                <form className={s.composer} onSubmit={(e) => add(e, column)}>
                  <input className={cx(kit.input, s.draft)} autoFocus aria-label={`New card in ${column}`} placeholder="Card title, then Enter" value={draft}
                    onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(column) } }} onBlur={() => { if (!draft.trim()) setAdding(null) }} />
                </form>
              ) : (
                <Button className={s.add} data-add size="sm" variant="ghost" aria-label={`Add card to ${column}`} onClick={() => { setAdding(column); setDraft('') }}><Plus size={iconSize.sm} aria-hidden="true" /> Add card</Button>
              )}</motion.div>}
            </section>
          )
        })}
      </div>
      <Announce>{note}</Announce>
    </LayoutGroup>
  )
}

export { KanbanDemo } from './kanban-demo'
