'use client'
import { useState, type FormEvent } from 'react'
import { useStream } from '../../hooks/use-timers'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { AnswerRating } from '../../components/feedback/answer-rating/answer-rating'

type Msg = { id: number; role: 'user' | 'assistant'; text: string; versions?: string[] }
type Chat = { id: string; title: string; messages: Msg[] }
const reply = (q: string, v: number) => `Here is draft ${v} for “${q}”. Start with the tokens, then compose existing components, and verify at five widths.`

function Answer({ msg, live }: { msg: Msg; live: boolean }) {
  const stream = useStream(msg.text, live)
  const [why, setWhy] = useState(false)
  return (
    <div className={kit.stack}>
      <Button size="sm" variant="ghost" aria-expanded={why} onClick={() => setWhy(!why)}>Reasoning</Button>
      <Collapse open={why}><p className={kit.tile}>Looked up existing components before proposing new code.</p></Collapse>
      <p aria-live="polite">{live ? stream.text : msg.text}</p>
      <Row wrap><Pill tone="accent">search_registry</Pill><Pill>Source: component inventory</Pill></Row>
    </div>
  )
}

/** A chat app with several threads, streaming answers, versions on retry, edit and stop. Replies are local samples. */
export function ChatWorkspace() {
  const [chats, setChats] = useState<Chat[]>([{ id: 'a', title: 'Plan a dashboard', messages: [] }])
  const [active, setActive] = useState('a')
  const [text, setText] = useState('')
  const [liveId, setLiveId] = useState(0)
  const chat = chats.find((c) => c.id === active)!
  const update = (messages: Msg[], title = chat.title) => setChats(chats.map((c) => (c.id === active ? { ...c, messages, title } : c)))
  const send = (e: FormEvent) => {
    e.preventDefault()
    const q = text.trim()
    if (!q) return
    const id = Date.now()
    update([...chat.messages, { id, role: 'user', text: q }, { id: id + 1, role: 'assistant', text: reply(q, 1), versions: [reply(q, 1)] }], chat.messages.length ? chat.title : q)
    setLiveId(id + 1)
    setText('')
  }
  const retry = (m: Msg) => {
    const q = chat.messages[chat.messages.indexOf(m) - 1].text
    const next = reply(q, (m.versions?.length ?? 1) + 1)
    update(chat.messages.map((x) => (x === m ? { ...x, text: next, versions: [...(x.versions ?? []), next] } : x)))
    setLiveId(m.id)
  }
  return (
    <div className={kit.split} style={{ ['--split-b' as string]: '3fr' }}>
      <Panel title="Chats" actions={<Button size="sm" onClick={() => { const id = `c${chats.length}${Date.now()}`; setChats([{ id, title: 'New chat', messages: [] }, ...chats]); setActive(id) }}>New</Button>}>
        {chats.map((c) => <button key={c.id} type="button" className={kit.choice} aria-current={c.id === active} onClick={() => { setActive(c.id); setLiveId(0) }}><span className={kit.truncate}>{c.title}</span></button>)}
      </Panel>
      <Panel title={chat.title}>
        <AnimatedList items={chat.messages} getKey={(m) => m.id} label="Messages">
          {(m) => m.role === 'user' ? (
            <div className={kit.tile} style={{ marginInlineStart: 'var(--space-12)', background: 'var(--accent-subtle)' }}>{m.text}<Button size="sm" variant="ghost" onClick={() => { setText(m.text); update(chat.messages.slice(0, chat.messages.indexOf(m))) }}>Edit</Button></div>
          ) : (
            <div className={kit.stack}>
              <Answer key={`${m.id}-${m.versions?.length}`} msg={m} live={m.id === liveId} />
              <Row wrap><Button size="sm" variant="secondary" onClick={() => retry(m)}>Retry</Button>{m.id === liveId && <Button size="sm" variant="ghost" onClick={() => setLiveId(0)}>Stop</Button>}<span className={kit.muted}>Version {(m.versions?.indexOf(m.text) ?? 0) + 1} of {m.versions?.length ?? 1}</span></Row>
              <AnswerRating />
            </div>
          )}
        </AnimatedList>
        {!chat.messages.length && <p className={kit.muted}>Ask a question to begin.</p>}
        <form onSubmit={send}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Message" value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" disabled={!text.trim()}>Send</Button></Row></form>
      </Panel>
    </div>
  )
}
