'use client'
import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

type Req = { id: number; title: string; status: string; votes: number; comments: string[] }
const data: Req[] = [{ id: 1, title: 'SAML sign in', status: 'Planned', votes: 41, comments: ['Needed for our rollout.'] }, { id: 2, title: 'Offline drafts', status: 'Building', votes: 29, comments: [] }, { id: 3, title: 'Calendar sync', status: 'Shipped', votes: 63, comments: [] }]

/** Requests with status filters, upvotes, comments and a submit form. */
export function RequestBoard() {
  const [rows, setRows] = useState(data)
  const [status, setStatus] = useState('All')
  const [open, setOpen] = useState(0)
  const [title, setTitle] = useState('')
  const [comment, setComment] = useState('')
  const shown = rows.filter((r) => status === 'All' || r.status === status)
  return (
    <Panel title="Roadmap requests">
      <Row wrap role="group" aria-label="Status">{['All', 'Planned', 'Building', 'Shipped', 'New'].map((s) => <Button key={s} size="sm" variant={status === s ? 'primary' : 'secondary'} aria-pressed={status === s} onClick={() => setStatus(s)}>{s}</Button>)}</Row>
      <AnimatedList items={shown} getKey={(r) => r.id} label="Requests">
        {(r) => (
          <div className={kit.panel} style={{ padding: 'var(--space-3)', gap: 'var(--space-2)' }}>
            <Row>
              <motion.button type="button" className={kit.choice} style={{ width: 'auto' }} whileTap={{ scale: 0.92 }} transition={transitions.press} onClick={() => setRows(rows.map((x) => (x.id === r.id ? { ...x, votes: x.votes + 1 } : x)))}><span aria-hidden="true">▲</span> <span className={kit.srOnly}>Upvote {r.title}, </span>{r.votes}</motion.button>
              <button type="button" className={`${kit.bare} ${kit.grow}`} aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? 0 : r.id)}>{r.title} ({r.comments.length} comments)</button>
              <Pill tone={r.status === 'Shipped' ? 'success' : r.status === 'Building' ? 'accent' : 'neutral'}>{r.status}</Pill>
            </Row>
            <Collapse open={open === r.id}>
              <ul className={kit.list}>{r.comments.map((c, i) => <li key={i} className={kit.tile}>{c}</li>)}</ul>
              <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (comment.trim()) { setRows(rows.map((x) => (x.id === r.id ? { ...x, comments: [...x.comments, comment.trim()] } : x))); setComment('') } }}><Row><input className={`${kit.input} ${kit.grow}`} aria-label={`Comment on ${r.title}`} value={comment} onChange={(e) => setComment(e.target.value)} /><Button size="sm" type="submit">Comment</Button></Row></form>
            </Collapse>
          </div>
        )}
      </AnimatedList>
      {!shown.length && <p className={kit.muted}>Nothing in {status} yet.</p>}
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (title.trim()) { setRows([...rows, { id: Date.now(), title: title.trim(), status: 'New', votes: 1, comments: [] }]); setTitle('') } }}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="New request" placeholder="Request something" value={title} onChange={(e) => setTitle(e.target.value)} /><Button type="submit" disabled={!title.trim()}>Submit</Button></Row></form>
    </Panel>
  )
}
