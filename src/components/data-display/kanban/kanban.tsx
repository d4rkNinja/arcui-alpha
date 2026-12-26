'use client'
import { zIndex } from '../../../design-system/tokens/tokens'
import { AnimatePresence, LayoutGroup, motion, type PanInfo } from 'motion/react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useRef, useState } from 'react'
import { dragging, pop, transitions } from '../../../design-system/motion/presets'
import { kit, Announce, Pill } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type Card = { id: string; title: string; column: string; tag?: string }
const defaultColumns = ['To do', 'In progress', 'Done']
const sample: Card[] = [{ id: '1', title: 'Define tokens', column: 'Done', tag: 'Design' }, { id: '2', title: 'Build chart core', column: 'In progress', tag: 'Code' }, { id: '3', title: 'Write docs', column: 'To do', tag: 'Docs' }, { id: '4', title: 'Audit focus order', column: 'To do', tag: 'A11y' }]

/** Board with drag between columns and arrow buttons for keyboard users. */
export function Kanban({ columns = defaultColumns, cards: initial = sample, onMove }: { columns?: string[]; cards?: Card[]; onMove?: (id: string, column: string) => void }) {
  const [cards, setCards] = useState(initial)
  const [note, setNote] = useState('')
  const lanes = useRef<Record<string, HTMLElement | null>>({})
  const move = (id: string, column: string) => {
    setCards((c) => [...c.filter((x) => x.id !== id), { ...c.find((x) => x.id === id)!, column }])
    setNote(`Moved ${cards.find((x) => x.id === id)?.title} to ${column}`)
    onMove?.(id, column)
  }
  const drop = (card: Card, info: PanInfo) => {
    const target = columns.find((c) => { const r = lanes.current[c]?.getBoundingClientRect(); return r && info.point.x >= r.left && info.point.x <= r.right && info.point.y >= r.top && info.point.y <= r.bottom })
    if (target && target !== card.column) move(card.id, target)
  }
  return (
    <LayoutGroup>
      <div className={kit.grid} style={{ ['--grid-min' as string]: '12rem' }}>
        {columns.map((column, ci) => (
          <section key={column} ref={(n) => { lanes.current[column] = n }} className={kit.tile} aria-label={column}>
            <h4 className={`${kit.heading} ${kit.row} ${kit.between}`}>{column}<Pill>{cards.filter((c) => c.column === column).length}</Pill></h4>
            <AnimatePresence>
              {cards.filter((c) => c.column === column).map((card) => (
                <motion.article key={card.id} layout layoutId={`card-${card.id}`} {...pop} transition={transitions.layout} drag dragSnapToOrigin whileDrag={{ ...dragging, zIndex: Number(zIndex.dropdown) }} onDragEnd={(_: unknown, i: PanInfo) => drop(card, i)} className={kit.panel} style={{ padding: 'var(--space-3)', gap: 'var(--space-2)', cursor: 'grab' }}>
                  <span>{card.title}</span>
                  <div className={`${kit.row} ${kit.between}`}>
                    {card.tag ? <Pill tone="accent">{card.tag}</Pill> : <span />}
                    <span className={kit.row}>
                      <Button size="sm" iconOnly variant="ghost" aria-label={`Move ${card.title} left`} disabled={ci === 0} onClick={() => move(card.id, columns[ci - 1])}><ChevronLeft size={14} /></Button>
                      <Button size="sm" iconOnly variant="ghost" aria-label={`Move ${card.title} right`} disabled={ci === columns.length - 1} onClick={() => move(card.id, columns[ci + 1])}><ChevronRight size={14} /></Button>
                    </span>
                  </div>
                </motion.article>
              ))}
            </AnimatePresence>
          </section>
        ))}
      </div>
      <Announce>{note}</Announce>
    </LayoutGroup>
  )
}
