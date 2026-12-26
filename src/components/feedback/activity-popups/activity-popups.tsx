'use client'
import { AnimatePresence, motion } from 'motion/react'
import { X } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { Initials, kit, Stack } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const events = ['A team in Lisbon started a trial', 'Sample Co upgraded to Team', 'A studio in Osaka joined', 'Demo Labs invited 4 people']

/** A small stack of recent events that pauses and fans out on hover or focus. Label it honestly: sample or real. */
export function ActivityPopups({ messages = events, ms = 2200, note = 'Sample activity' }: { messages?: string[]; ms?: number; note?: string }) {
  const [items, setItems] = useState([0])
  const [next, setNext] = useState(1)
  const [paused, setPaused] = useState(false)
  useInterval(() => { setItems([next, ...items].slice(0, 3)); setNext(next + 1) }, paused ? null : ms)
  return (
    <Stack>
      <span className={kit.muted}>{note}</span>
      <ul className={kit.list} aria-label="Recent activity" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)} style={{ position: 'relative', minHeight: '12rem', justifyContent: 'flex-end' }}>
        <AnimatePresence initial={false} mode="popLayout">
          {items.map((id, i) => (
            <motion.li key={id} layout initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1 - (paused ? 0 : i * 0.2), y: 0, scale: paused ? 1 : 1 - i * 0.04 }} exit={{ opacity: 0, x: -40 }} transition={transitions.layout} className={kit.item} style={{ boxShadow: 'var(--shadow-raised)' }}>
              <Initials name={messages[id % messages.length]} />
              <span className={kit.grow}>{messages[id % messages.length]}</span>
              <Button size="sm" iconOnly variant="ghost" aria-label={`Dismiss: ${messages[id % messages.length]}`} onClick={() => setItems(items.filter((x) => x !== id))}><X size={14} /></Button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </Stack>
  )
}
