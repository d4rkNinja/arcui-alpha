'use client'
import { iconSize, zIndex } from '../../../design-system/tokens/tokens'
import { AnimatePresence, LayoutGroup, motion, type PanInfo } from 'motion/react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { dragging, pop, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Announce, InlineCounter, Pill } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import s from './kanban.module.css'

export type Card = { id: string; title: string; column: string; tag?: string; /** Who is on it. Shows their avatar. */ assignee?: string }
const defaultColumns = ['To do', 'In progress', 'Done']
const sample: Card[] = [
  { id: '1', title: 'Define tokens', column: 'Done', tag: 'Design', assignee: 'Ava Mitchell' },
  { id: '2', title: 'Build chart core', column: 'In progress', tag: 'Code', assignee: 'Daniel Kim' },
  { id: '3', title: 'Write docs', column: 'To do', tag: 'Docs', assignee: 'Emma Collins' },
  { id: '4', title: 'Audit focus order', column: 'To do', tag: 'A11y' },
]

/**
 * Board with drag between lanes, arrow buttons for keyboard users, a quick add in every lane and optional work-in-progress limits.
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
  const [over, setOver] = useState<string | null>(null)
  const [held, setHeld] = useState<string | null>(null)
  const [adding, setAdding] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const lanes = useRef<Record<string, HTMLElement | null>>({})
  const board = useRef<HTMLDivElement>(null)
  const added = useRef(0)
  const refocus = useRef<{ id: string; direction: -1 | 1 } | null>(null)

  // A card that changes lane remounts, which would drop keyboard focus. Put it back on the same control.
  useEffect(() => {
    const target = refocus.current
    if (!target) return
    refocus.current = null
    const find = (direction: -1 | 1) => board.current?.querySelector<HTMLButtonElement>(`[data-move="${direction}"][data-card="${CSS.escape(target.id)}"]:not(:disabled)`)
    ;(find(target.direction) ?? find(target.direction === 1 ? -1 : 1))?.focus({ preventScroll: true })
  }, [cards])

  const move = (id: string, column: string) => {
    setCards((c) => [...c.filter((x) => x.id !== id), { ...c.find((x) => x.id === id)!, column }])
    setNote(`Moved ${cards.find((x) => x.id === id)?.title} to ${column}`)
    onMove?.(id, column)
  }
  const step = (id: string, from: number, direction: -1 | 1) => {
    refocus.current = { id, direction }
    move(id, columns[from + direction]!)
  }
  const laneAt = (info: PanInfo) => columns.find((c) => {
    const r = lanes.current[c]?.getBoundingClientRect()
    // Pointer positions are in page coordinates; the rects are relative to the viewport.
    const x = info.point.x - window.scrollX
    const y = info.point.y - window.scrollY
    return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
  })
  const drop = (card: Card, info: PanInfo) => {
    const target = laneAt(info)
    setOver(null)
    setHeld(null)
    if (target && target !== card.column) move(card.id, target)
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

  return (
    <LayoutGroup>
      <div ref={board} className={s.board}>
        {columns.map((column, ci) => {
          const inLane = cards.filter((c) => c.column === column)
          const limit = limits?.[column]
          const exceeded = limit !== undefined && inLane.length > limit
          const incoming = held !== null && over === column && cards.find((c) => c.id === held)?.column !== column
          return (
            <section key={column} ref={(n) => { lanes.current[column] = n }} className={s.lane} aria-label={column} data-stage={ci === 0 ? 'start' : ci === columns.length - 1 ? 'end' : 'middle'} data-over={incoming || undefined} data-exceeded={exceeded || undefined}>
              <header className={s.head}>
                <span className={s.stage} aria-hidden="true" />
                <h4 className={s.title}>{column}</h4>
                <Pill tone={exceeded ? 'warning' : 'neutral'}>
                  <InlineCounter value={inLane.length} />
                  {limit !== undefined && <span aria-label={`, limit ${limit}`}>/ {limit}</span>}
                </Pill>
              </header>
              <ul className={s.cards}>
                <AnimatePresence initial={false}>
                  {inLane.map((card) => (
                    <motion.li key={card.id} layout={!reduced} layoutId={reduced ? undefined : `card-${card.id}`} {...(reduced ? {} : pop)} transition={transitions.layout}
                      drag dragSnapToOrigin whileDrag={{ ...(reduced ? {} : dragging), zIndex: Number(zIndex.dropdown) }}
                      onDragStart={() => setHeld(card.id)} onDrag={(_: unknown, i: PanInfo) => setOver(laneAt(i) ?? null)} onDragEnd={(_: unknown, i: PanInfo) => drop(card, i)}
                      className={s.card} data-held={held === card.id || undefined}>
                      <span className={s.name}>{card.title}</span>
                      <div className={s.foot}>
                        {card.tag && <Pill tone="accent">{card.tag}</Pill>}
                        {card.assignee && <img className={s.face} src={v2Avatar(card.assignee)} alt={`Assigned to ${card.assignee}`} title={card.assignee} draggable={false} />}
                        <span className={s.moves}>
                          <Button size="xs" iconOnly variant="ghost" data-move="-1" data-card={card.id} aria-label={`Move ${card.title} left`} disabled={ci === 0} onClick={() => step(card.id, ci, -1)}><ChevronLeft size={iconSize.sm} /></Button>
                          <Button size="xs" iconOnly variant="ghost" data-move="1" data-card={card.id} aria-label={`Move ${card.title} right`} disabled={ci === columns.length - 1} onClick={() => step(card.id, ci, 1)}><ChevronRight size={iconSize.sm} /></Button>
                        </span>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
                {(incoming || (inLane.length === 0 && adding !== column)) && <li className={s.slot} aria-hidden={incoming || undefined}>{incoming ? `Move to ${column}` : 'No cards'}</li>}
              </ul>
              {addable && (adding === column ? (
                <form className={s.composer} onSubmit={(e) => add(e, column)}>
                  <input className={cx(kit.input, s.draft)} autoFocus aria-label={`New card in ${column}`} placeholder="Card title, then Enter" value={draft}
                    onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close(column) } }} onBlur={() => { if (!draft.trim()) setAdding(null) }} />
                </form>
              ) : (
                <Button className={s.add} data-add size="sm" variant="ghost" aria-label={`Add card to ${column}`} onClick={() => { setAdding(column); setDraft('') }}><Plus size={iconSize.sm} aria-hidden="true" /> Add card</Button>
              ))}
            </section>
          )
        })}
      </div>
      <Announce>{note}</Announce>
    </LayoutGroup>
  )
}

export { KanbanDemo } from './kanban-demo'
