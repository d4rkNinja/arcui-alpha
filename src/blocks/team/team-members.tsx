'use client'
import { useState, type KeyboardEvent } from 'react'
import { AnimatedList, Initials, kit, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Badge } from '../../components/data-display/badge/badge'

/** Typed or pasted emails become chips, then pending invites; seats update as you go. */
export function TeamMembers({ seats = 8 }: { seats?: number }) {
  const [members, setMembers] = useState([{ email: 'ana@example.com', pending: false }, { email: 'marc@example.com', pending: false }])
  const [chips, setChips] = useState<string[]>([])
  const [text, setText] = useState('')
  const free = seats - members.length - chips.length
  const commit = (value = text) => {
    const next = value.split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter((v) => /^\S+@\S+\.\S+$/.test(v) && !chips.includes(v) && !members.some((m) => m.email === v))
    if (next.length) { setChips([...chips, ...next.slice(0, Math.max(0, free))]); setText('') }
  }
  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); commit() }
    if (e.key === 'Backspace' && !text) setChips(chips.slice(0, -1))
  }
  return (
    <Panel title="Team" description={<Swap id={members.length}>{members.length} of {seats} seats</Swap>}>
      <Row wrap>{chips.map((c) => <Badge key={c} onRemove={() => setChips(chips.filter((x) => x !== c))} removeLabel={`Remove ${c}`}>{c}</Badge>)}</Row>
      <Row><input className={`${kit.input} ${kit.grow}`} aria-label="Invite by email" placeholder="Type emails, then Enter" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={key} onBlur={() => commit()} onPaste={(e) => { e.preventDefault(); commit(e.clipboardData.getData('text')) }} />
        <Button disabled={!chips.length} onClick={() => { setMembers([...members, ...chips.map((email) => ({ email, pending: true }))]); setChips([]) }}>Send invites</Button></Row>
      {free <= 0 && <p role="status" className={kit.warning}>No seats left.</p>}
      <AnimatedList items={members} getKey={(m) => m.email} label="Members">
        {(m) => <div className={kit.item}><Initials name={m.email} /><span className={`${kit.grow} ${kit.truncate}`}>{m.email}</span>{m.pending ? <Pill tone="warning">Pending</Pill> : <Pill tone="success">Active</Pill>}<Button size="sm" variant="ghost" aria-label={`Remove ${m.email}`} onClick={() => setMembers(members.filter((x) => x !== m))}>Remove</Button></div>}
      </AnimatedList>
    </Panel>
  )
}
