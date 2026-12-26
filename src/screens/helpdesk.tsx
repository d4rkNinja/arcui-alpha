'use client'
import { Inbox, User, Bot } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Screen, nav } from './screen-kit'
import { AnimatedList, Initials, kit, Panel, Pill, Row } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { TriageLanes } from '../components/data-display/triage-lanes/triage-lanes'
import { AccountHealth } from '../blocks/crm/account-health'

type Msg = { id: number; from: string; text: string; note?: boolean }
const saved = ['Thanks for the report. Looking now.', 'Could you share a screenshot?']

function Conversation() {
  const [messages, setMessages] = useState<Msg[]>([{ id: 1, from: 'Dana Li', text: 'Export fails on large projects.' }])
  const [mode, setMode] = useState('reply')
  const [draft, setDraft] = useState('')
  const [solved, setSolved] = useState(false)
  const send = (e: FormEvent) => { e.preventDefault(); if (draft.trim()) { setMessages([...messages, { id: messages.length + 1, from: 'You', text: draft.trim(), note: mode === 'note' }]); setDraft('') } }
  return (
    <div className={kit.split} style={{ ['--split-a' as string]: '2fr' }}>
      <Panel title="Export fails on large projects" actions={<Button size="sm" variant={solved ? 'secondary' : 'primary'} onClick={() => setSolved(!solved)}>{solved ? 'Reopen' : 'Resolve'}</Button>}>
        <Pill tone={solved ? 'success' : 'warning'}>{solved ? 'Resolved' : 'Open'}</Pill>
        <AnimatedList items={messages} getKey={(m) => m.id} label="Conversation">{(m) => <div className={kit.tile} style={{ background: m.note ? 'color-mix(in oklab, var(--warning) 12%, var(--surface))' : undefined }}><Row><Initials name={m.from} /><strong>{m.from}</strong>{m.note && <Pill tone="warning">Internal note</Pill>}</Row><p>{m.text}</p></div>}</AnimatedList>
        <form className={kit.stack} onSubmit={send}>
          <SegmentedControl label="Mode" value={mode} onValueChange={setMode} options={[{ value: 'reply', label: 'Reply' }, { value: 'note', label: 'Note' }]} />
          <Row wrap>{saved.map((s) => <Button key={s} size="sm" variant="ghost" onClick={() => setDraft(s)}>{s}</Button>)}</Row>
          <textarea className={kit.input} aria-label="Message" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" disabled={!draft.trim()}>{mode === 'note' ? 'Add note' : 'Send reply'}</Button>
        </form>
      </Panel>
      <Panel title="Customer"><Row><Initials name="Dana Li" /><span>Dana Li<span className={kit.muted} style={{ display: 'block' }}>Northwind, Team plan</span></span></Row><p className={kit.muted}>Linked issue: EXP-42. Two past conversations.</p></Panel>
    </div>
  )
}

/** A conversation workspace with replies, notes, routing and customer context. */
export function Helpdesk() {
  return <Screen brand="Helpdesk" items={[
    nav('conversation', 'Conversation', <Inbox size={16} />, <Conversation />),
    nav('routing', 'Routing', <Bot size={16} />, <TriageLanes />),
    nav('customers', 'Customers', <User size={16} />, <AccountHealth />),
  ]} />
}
