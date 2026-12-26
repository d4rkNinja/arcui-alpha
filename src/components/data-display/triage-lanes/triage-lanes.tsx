'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { useState } from 'react'
import { pop, transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Panel, Pill } from '../../kit/kit'
import { Button } from '../../actions/button/button'

type Ticket = { id: number; text: string; team: string; confidence: number }
const sample: Ticket[] = [{ id: 1, text: 'Charged twice this month', team: 'Billing', confidence: 0.96 }, { id: 2, text: 'App crashes on upload', team: 'Engineering', confidence: 0.91 }, { id: 3, text: 'Can you help me?', team: 'Support', confidence: 0.42 }, { id: 4, text: 'Refund for annual plan', team: 'Billing', confidence: 0.88 }]

/** Incoming tickets are routed to lanes; low confidence waits for a person. Sample classifications. */
export function TriageLanes({ tickets = sample, threshold = 0.6 }: { tickets?: Ticket[]; threshold?: number }) {
  const [arrived, setArrived] = useState(1)
  const [approved, setApproved] = useState<number[]>([])
  useInterval(() => setArrived(arrived + 1), arrived < tickets.length ? 1000 : null)
  const lanes = ['Review', ...new Set(tickets.map((t) => t.team))]
  const laneOf = (t: Ticket) => (t.confidence < threshold && !approved.includes(t.id) ? 'Review' : t.team)
  return (
    <Panel title="Ticket routing" actions={<Button size="sm" variant="ghost" onClick={() => { setArrived(1); setApproved([]) }}>Replay</Button>}>
      <LayoutGroup>
        <div className={kit.grid} style={{ ['--grid-min' as string]: '10rem' }}>
          {lanes.map((lane) => (
            <section key={lane} className={kit.tile} aria-label={`${lane} lane`}>
              <h4 className={kit.heading}>{lane}</h4>
              <AnimatePresence>
                {tickets.slice(0, arrived).filter((t) => laneOf(t) === lane).map((t) => (
                  <motion.div key={t.id} layoutId={`ticket-${t.id}`} {...pop} transition={transitions.layout} className={kit.item} style={{ flexDirection: 'column', alignItems: 'flex-start' }}>
                    <span>{t.text}</span>
                    <Pill tone={t.confidence < threshold ? 'warning' : 'success'}>{Math.round(t.confidence * 100)}% sure</Pill>
                    {lane === 'Review' && <Button size="sm" onClick={() => setApproved([...approved, t.id])}>Send to {t.team}</Button>}
                  </motion.div>
                ))}
              </AnimatePresence>
            </section>
          ))}
        </div>
      </LayoutGroup>
    </Panel>
  )
}
