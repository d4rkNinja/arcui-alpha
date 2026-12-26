'use client'
import { CalendarDays, CalendarRange, Link2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { Screen, nav } from './screen-kit'
import { transitions, pop } from '../design-system/motion/presets'
import { kit, Panel, Row } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import { SmartScheduler } from '../blocks/ai/smart-scheduler'

type Ev = { id: number; day: number; title: string }

function Grid({ view }: { view: 'month' | 'week' }) {
  const [events, setEvents] = useState<Ev[]>([{ id: 1, day: 3, title: 'Design review' }, { id: 2, day: 10, title: 'Release' }, { id: 3, day: 11, title: 'Retro' }])
  const [day, setDay] = useState(10)
  const [title, setTitle] = useState('')
  const days = view === 'month' ? Array.from({ length: 30 }, (_, i) => i + 1) : Array.from({ length: 7 }, (_, i) => Math.floor((day - 1) / 7) * 7 + i + 1).filter((d) => d <= 30)
  const add = (e: FormEvent) => { e.preventDefault(); if (title.trim()) { setEvents([...events, { id: Date.now(), day, title: title.trim() }]); setTitle('') } }
  const move = (id: number, d: number) => setEvents(events.map((x) => (x.id === id ? { ...x, day: Math.max(1, Math.min(30, x.day + d)) } : x)))
  return (
    <Panel title={view === 'month' ? 'Month' : 'Week'} description="Sample month of 30 days">
      <div role="group" aria-label="Days" style={{ display: 'grid', gridTemplateColumns: view === 'month' ? 'repeat(7, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(5rem, 1fr))', gap: 'var(--space-1)' }}>
        {days.map((d) => {
          const todays = events.filter((e) => e.day === d)
          return (
            <motion.button layout key={d} type="button" transition={transitions.layout} className={kit.choice} aria-pressed={day === d} onClick={() => setDay(d)} style={{ flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', minHeight: view === 'month' ? '3.5rem' : '8rem', padding: 'var(--space-1)', gap: 'var(--space-1)', overflow: 'hidden' }}>
              <span className={kit.num}><span className={kit.srOnly}>Day </span>{d}</span>
              {todays.slice(0, 2).map((e) => <span key={e.id} className={`${kit.truncate} ${kit.small}`} style={{ background: 'var(--accent-subtle)', borderRadius: 'var(--space-1)', paddingInline: 'var(--space-1)' }}>{e.title}</span>)}
              {todays.length > 2 && <span className={kit.small}>+{todays.length - 2} more</span>}
            </motion.button>
          )
        })}
      </div>
      <h4 className={kit.heading}>Day {day}</h4>
      <ul className={kit.list}>
        <AnimatePresence>
          {events.filter((e) => e.day === day).map((e) => (
            <motion.li key={e.id} layout {...pop} className={`${kit.item} ${kit.wrap}`}><span className={kit.grow}>{e.title}</span><Button size="sm" variant="ghost" aria-label={`Move ${e.title} earlier`} onClick={() => move(e.id, -1)}>Earlier</Button><Button size="sm" variant="ghost" aria-label={`Move ${e.title} later`} onClick={() => move(e.id, 1)}>Later</Button><Button size="sm" variant="ghost" aria-label={`Delete ${e.title}`} onClick={() => setEvents(events.filter((x) => x.id !== e.id))}>Delete</Button></motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <form onSubmit={add}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="New event title" placeholder="New event" value={title} onChange={(e) => setTitle(e.target.value)} /><Button type="submit">Add</Button></Row></form>
    </Panel>
  )
}

/** Month and week views, event editing, scheduling and a booking link. */
export function CalendarApp() {
  return <Screen brand="Calendar" items={[
    nav('month', 'Month', <CalendarDays size={16} />, <Grid view="month" />),
    nav('week', 'Week', <CalendarRange size={16} />, <Grid view="week" />),
    nav('booking', 'Booking', <Link2 size={16} />, <><Panel title="Booking link"><Row between><span className={kit.mono}>https://example.com/book/demo</span><CopyButton value="https://example.com/book/demo" /></Row></Panel><SmartScheduler /></>),
  ]} />
}
