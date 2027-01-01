'use client'
import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Button from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { enter, transitions } from '../../../design-system/motion/presets'
import SegmentedControl from '../segmented-control/segmented-control'
import { ChipGroup } from './chip-group'
import styles from './chip-group-demo.module.css'

const tickets = [
  { id: 'T-482', title: 'Invoice PDF shows the wrong tax line', tags: ['Billing', 'Export'] },
  { id: 'T-479', title: 'Sign-in link expires before it arrives', tags: ['Login', 'Bug'] },
  { id: 'T-476', title: 'Board takes eight seconds to open', tags: ['Performance', 'Bug'] },
  { id: 'T-471', title: 'Push alerts repeat on Android', tags: ['Mobile', 'Bug'] },
  { id: 'T-468', title: 'Rate limit headers missing on 429', tags: ['API'] },
  { id: 'T-462', title: 'Card update fails for EU customers', tags: ['Billing', 'Bug'] },
  { id: 'T-455', title: 'Slack sync drops thread replies', tags: ['Integrations'] },
  { id: 'T-449', title: 'CSV export cuts long comments', tags: ['Export'] },
]
// Outgoing rows leave, and the rows that stay make room, before incoming ones show, so two tickets are never legible in one slot.
const row = { ...enter, exit: { opacity: 0, transition: transitions.instant }, transition: { ...transitions.enter, delay: transitions.enter.duration, layout: transitions.layout } }
const labels = ['Bug', 'Billing', 'Login', 'Performance', 'Mobile', 'API', 'Export', 'Integrations', 'Security']
// A label with nothing behind it is shown but cannot be picked.
const options = labels.map((label) => {
  const count = tickets.filter((ticket) => ticket.tags.includes(label)).length
  return { value: label, label, count, disabled: count === 0 }
})

/** Ticket labels: any or every match, an unavailable label, and an honest empty result. */
export function ChipGroupDemo() {
  const [value, setValue] = useState(['Billing'])
  const [match, setMatch] = useState('any')
  const matches = tickets.filter((ticket) => !value.length || (match === 'any' ? value.some((label) => ticket.tags.includes(label)) : value.every((label) => ticket.tags.includes(label))))
  const hidden = matches.length - 3

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.bar}>
          <h2 className={styles.title}>Open tickets</h2>
          <p className={styles.note} role="status"><AnimatedCounter value={matches.length} /> of {tickets.length}</p>
        </div>
        <ChipGroup label="Labels" options={options} value={value} onValueChange={setValue} maxVisible={5} />
        <ul className={styles.rows}>
          <AnimatePresence initial={false} mode="popLayout">
            {matches.slice(0, 3).map((ticket) => (
              <motion.li key={ticket.id} layout="position" {...row} className={styles.row}>
                <span className={styles.name}>{ticket.title}</span>
                <span className={styles.note}>{ticket.id}, {ticket.tags.join(', ')}</span>
              </motion.li>
            ))}
            {!matches.length && (
              <motion.li key="empty" layout="position" {...row} className={styles.row}>
                <span className={styles.name}>No ticket has every label you picked</span>
                <span className={styles.note}>Match any label, or clear one.</span>
              </motion.li>
            )}
          </AnimatePresence>
        </ul>
        <p className={styles.note}>{hidden > 0 ? `${hidden} more ${hidden === 1 ? 'ticket' : 'tickets'}` : '\u00a0'}</p>
        <div className={styles.bar}>
          <SegmentedControl label="Match" value={match} onValueChange={setMatch} options={[{ value: 'any', label: 'Any label' }, { value: 'every', label: 'Every label' }]} />
          <Button variant="ghost" className={styles.clear} disabled={!value.length} onClick={() => setValue([])}>Clear</Button>
        </div>
      </div>
      <p className={styles.note}>Sample tickets.</p>
    </div>
  )
}
