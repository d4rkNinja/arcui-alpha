'use client'
import { Inbox as InboxIcon, Clock, CheckCheck } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { Screen, nav } from './screen-kit'
import { AnimatedList, kit, Panel, Pill, Row, Step } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import { ChatThread } from '../components/data-display/chat-thread/chat-thread'
import { MailSidebar } from '../blocks/navigation/mail-sidebar'

const threads = [{ id: 1, who: 'Dana Li', subject: 'Invoice question', tag: 'Billing', state: 'open' }, { id: 2, who: 'Omar Haddad', subject: 'Login loop', tag: 'Bug', state: 'open' }, { id: 3, who: 'Priya Nair', subject: 'Feature idea', tag: 'Product', state: 'open' }]

function Triage() {
  const [list, setList] = useState(threads)
  const [at, setAt] = useState(1)
  const [sel, setSel] = useState<number[]>([])
  const [history, setHistory] = useState<typeof threads[]>([])
  const open = list.filter((t) => t.state === 'open')
  const apply = (ids: number[], state: string) => { setHistory([...history, list]); setList(list.map((t) => (ids.includes(t.id) ? { ...t, state } : t))); setSel([]); setAt(open.find((t) => !ids.includes(t.id))?.id ?? 0) }
  const key = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea')) return
    const i = open.findIndex((t) => t.id === at)
    if (e.key === 'j') setAt(open[Math.min(open.length - 1, i + 1)]?.id ?? at)
    if (e.key === 'k') setAt(open[Math.max(0, i - 1)]?.id ?? at)
    if (e.key === 'e' && at) apply([at], 'done')
    if (e.key === 'h' && at) apply([at], 'snoozed')
  }
  const current = open.find((t) => t.id === at)
  return (
    <div className={kit.split} onKeyDown={key}>
      <Panel title="Open" description="J and K move, E resolves, H snoozes">
        {sel.length > 0 && <Row><Button size="sm" onClick={() => apply(sel, 'done')}>Resolve {sel.length}</Button><Button size="sm" variant="secondary" onClick={() => apply(sel, 'snoozed')}>Snooze</Button></Row>}
        <AnimatedList items={open} getKey={(t) => t.id} label="Conversations">{(t) => <Row><Checkbox aria-label={`Select ${t.subject}`} checked={sel.includes(t.id)} onCheckedChange={(v) => setSel(v === true ? [...sel, t.id] : sel.filter((x) => x !== t.id))} /><button type="button" className={`${kit.choice} ${kit.grow}`} aria-current={at === t.id} onClick={() => setAt(t.id)}><span className={kit.grow}>{t.who}: {t.subject}</span><Pill>{t.tag}</Pill></button></Row>}</AnimatedList>
        {!open.length && <p className={kit.muted} role="status">Inbox zero.</p>}
        {history.length > 0 && <Button size="sm" variant="ghost" onClick={() => { setList(history[history.length - 1]); setHistory(history.slice(0, -1)) }}>Undo</Button>}
      </Panel>
      <Panel title={current?.subject ?? 'Nothing selected'}><Step id={at}>{current ? <ChatThread currentUserId="me" participants={[{ id: 'me', name: 'You' }, { id: 'them', name: current.who }]} defaultMessages={[{ id: '1', authorId: 'them', text: `Hi, about: ${current.subject.toLowerCase()}.`, createdAt: '2026-03-04T09:00:00Z' }]} /> : <p>Select a conversation.</p>}</Step></Panel>
    </div>
  )
}

/** Shared inbox triage with bulk actions, keyboard shortcuts, undo and a mail view. */
export function InboxScreen() {
  return <Screen brand="Inbox" items={[
    nav('triage', 'Triage', <InboxIcon size={16} />, <Triage />),
    nav('mail', 'Mail', <CheckCheck size={16} />, <MailSidebar />),
    nav('later', 'Schedule', <Clock size={16} />, <Panel title="Snoozed"><p>Snoozed conversations return tomorrow.</p></Panel>),
  ]} />
}
