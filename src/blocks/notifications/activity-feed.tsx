'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { AnimatedList, Collapse, Initials, kit, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

type Ev = { id: number; who: string; what: string; type: string; day: string; detail: string }
const start: Ev[] = [{ id: 3, who: 'Ana Ruiz', what: 'commented on Tokens', type: 'comment', day: 'Today', detail: 'Can we add a spacious density?' }, { id: 2, who: 'Marc Bell', what: 'merged the chart core', type: 'code', day: 'Today', detail: '12 files changed.' }, { id: 1, who: 'Ines Okafor', what: 'uploaded research', type: 'file', day: 'Yesterday', detail: 'interviews.pdf' }]

/** Grouped team activity with filters, a new updates button, details and mark all read. */
export function ActivityFeed() {
  const [events, setEvents] = useState(start)
  const [filter, setFilter] = useState('all')
  const [pending, setPending] = useState(1)
  const [read, setRead] = useState<number[]>([1])
  const [open, setOpen] = useState(0)
  const shown = events.filter((e) => filter === 'all' || e.type === filter)
  return (
    <Panel title="Activity" actions={<Button size="sm" variant="ghost" onClick={() => setRead(events.map((e) => e.id))}>Mark all read</Button>}>
      <SegmentedControl label="Type" value={filter} onValueChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'comment', label: 'Comments' }, { value: 'code', label: 'Code' }, { value: 'file', label: 'Files' }]} />
      {pending > 0 && <Button size="sm" variant="secondary" onClick={() => { setEvents([{ id: 4, who: 'Theo Park', what: 'updated the docs', type: 'file', day: 'Today', detail: 'Installation guide.' }, ...events]); setPending(0) }}>{pending} new update</Button>}
      {['Today', 'Yesterday'].map((day) => shown.some((e) => e.day === day) && (
        <section key={day} className={kit.stack} aria-label={day}>
          <h4 className={kit.muted}>{day}</h4>
          <AnimatedList items={shown.filter((e) => e.day === day)} getKey={(e) => e.id}>
            {(e) => (
              <div>
                <button type="button" className={kit.choice} aria-expanded={open === e.id} onClick={() => { setOpen(open === e.id ? 0 : e.id); setRead([...read, e.id]) }}>
                  <Initials name={e.who} /><span className={kit.grow}>{e.who} {e.what}</span>
                  <motion.span aria-label={read.includes(e.id) ? 'Read' : 'Unread'} role="img" animate={{ scale: read.includes(e.id) ? 0 : 1 }} transition={transitions.press} style={{ width: 'var(--space-2)', height: 'var(--space-2)', borderRadius: '50%', background: 'var(--accent)' }} />
                </button>
                <Collapse open={open === e.id}><Row className={kit.tile} style={{ flexDirection: 'row' }}>{e.detail}</Row></Collapse>
              </div>
            )}
          </AnimatedList>
        </section>
      ))}
    </Panel>
  )
}
