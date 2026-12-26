'use client'
import { motion } from 'motion/react'
import { ArrowBigUp } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Row } from '../../components/kit/kit'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const seedRows = [{ title: 'Dark mode for exports', votes: 128, age: 40, recent: 6, mine: false }, { title: 'Keyboard shortcuts editor', votes: 96, age: 12, recent: 22, mine: false }, { title: 'CSV import', votes: 74, age: 3, recent: 14, mine: false }]

/** Public voting with Top, New and Trending orders and duplicate suggestions while typing. */
export function VotingBoard() {
  const [rows, setRows] = useState(seedRows)
  const [sort, setSort] = useState('top')
  const [draft, setDraft] = useState('')
  const sorted = [...rows].sort((a, b) => (sort === 'top' ? b.votes - a.votes : sort === 'new' ? a.age - b.age : b.recent - a.recent))
  const similar = draft.length > 2 ? rows.filter((r) => draft.toLowerCase().split(' ').some((w) => w.length > 2 && r.title.toLowerCase().includes(w))) : []
  const vote = (title: string) => setRows(rows.map((r) => (r.title === title ? { ...r, mine: !r.mine, votes: r.votes + (r.mine ? -1 : 1) } : r)))
  const add = (e: FormEvent) => { e.preventDefault(); if (draft.trim() && !rows.some((r) => r.title === draft.trim())) { setRows([...rows, { title: draft.trim(), votes: 1, age: 0, recent: 1, mine: true }]); setDraft('') } }
  return (
    <Panel title="Feature requests" actions={<SegmentedControl label="Order" value={sort} onValueChange={setSort} options={[{ value: 'top', label: 'Top' }, { value: 'new', label: 'New' }, { value: 'trending', label: 'Trending' }]} />}>
      <ul className={kit.list}>
        {sorted.map((r) => (
          <motion.li key={r.title} layout transition={transitions.layout} className={kit.item}>
            <Button variant={r.mine ? 'primary' : 'secondary'} size="sm" aria-pressed={r.mine} onClick={() => vote(r.title)}><ArrowBigUp size={14} aria-hidden="true" /> <span className={kit.srOnly}>Vote for {r.title}, </span><AnimatedCounter value={r.votes} /></Button>
            <span className={kit.grow}>{r.title}</span>
          </motion.li>
        ))}
      </ul>
      <form onSubmit={add}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Suggest a feature" placeholder="Suggest a feature" value={draft} onChange={(e) => setDraft(e.target.value)} /><Button type="submit" disabled={!draft.trim()}>Post</Button></Row></form>
      {similar.length > 0 && <div className={kit.tile} role="status">Similar requests, vote instead: {similar.map((s) => <Button key={s.title} size="sm" variant="ghost" onClick={() => { vote(s.title); setDraft('') }}>{s.title}</Button>)}</div>}
    </Panel>
  )
}
