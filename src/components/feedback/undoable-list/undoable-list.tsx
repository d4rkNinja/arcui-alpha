'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Archive } from 'lucide-react'
import { useState } from 'react'
import { enter } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { AnimatedList, kit, Meter, Panel, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Remove rows immediately and offer a timed undo that restores original order. */
export function UndoableList({ items = ['Quarterly report', 'Design review notes', 'Hiring plan', 'Launch checklist'], seconds = 6 }: { items?: string[]; seconds?: number }) {
  const [gone, setGone] = useState<string[]>([])
  const [left, setLeft] = useState(0)
  useInterval(() => setLeft((v) => Math.max(0, v - 0.25)), left > 0 ? 250 : null)
  const remove = (item: string) => {
    setGone((g) => [...(left > 0 ? g : []), item])
    setLeft(seconds)
  }
  const [committed, setCommitted] = useState<string[]>([])
  if (left === 0 && gone.length) {
    setCommitted((c) => [...c, ...gone])
    setGone([])
  }
  const visible = items.filter((i) => !gone.includes(i) && !committed.includes(i))
  return (
    <Panel title="Inbox" description={`${visible.length} open`}>
      <AnimatedList items={visible} getKey={(i) => i} label="Items">
        {(i) => (
          <div className={kit.item}>
            <span className={kit.grow}>{i}</span>
            <Button size="sm" variant="ghost" iconOnly aria-label={`Archive ${i}`} onClick={() => remove(i)}><Archive size={16} aria-hidden="true" /></Button>
          </div>
        )}
      </AnimatedList>
      <AnimatePresence>
        {gone.length > 0 && (
          <motion.div className={kit.tile} {...enter}>
            <Row between>
              <span role="status">{gone.length === 1 ? `Archived ${gone[0]}` : `Archived ${gone.length} items`}</span>
              <Button size="sm" variant="secondary" onClick={() => { setGone([]); setLeft(0) }}>Undo</Button>
            </Row>
            <Meter label="Seconds left to undo" value={left} max={seconds} />
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  )
}
