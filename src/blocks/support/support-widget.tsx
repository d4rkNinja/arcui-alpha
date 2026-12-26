'use client'
import { motion } from 'motion/react'
import { useState, type FormEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useTimeout } from '../../hooks/use-timers'
import { AnimatedList, kit, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const articles = [{ title: 'Reset your password', body: 'Use the sign in page and choose Forgot password.' }, { title: 'Invite your team', body: 'Open Settings, then Members, and add emails.' }, { title: 'Export data', body: 'Every table has an export action in its menu.' }]

/** A launcher that grows into article search, reading and a team chat. Replies are simulated. */
export function SupportWidget() {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState('search')
  const [query, setQuery] = useState('')
  const [chat, setChat] = useState([{ id: 0, me: false, text: 'Hi. How can we help?' }])
  const [draft, setDraft] = useState('')
  const later = useTimeout()
  const article = articles.find((a) => a.title === view)
  const send = (e: FormEvent) => { e.preventDefault(); if (!draft.trim()) return; setChat((c) => [...c, { id: c.length, me: true, text: draft.trim() }]); setDraft(''); later(() => setChat((c) => [...c, { id: c.length, me: false, text: 'Thanks. A teammate will reply here (demo).' }]), 800) }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--space-2)', minHeight: '22rem', justifyContent: 'flex-end' }}>
      {open && (
        <motion.div className={kit.panel} role="dialog" aria-label="Help" initial={{ opacity: 0, scale: 0.9, y: 16 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={transitions.spring} style={{ transformOrigin: 'bottom right', maxWidth: 'var(--width-panel)', boxShadow: 'var(--shadow-floating)' }} onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
          <Step id={view}>
            {view === 'search' && (<><input className={kit.input} type="search" aria-label="Search help" placeholder="Search help" value={query} onChange={(e) => setQuery(e.target.value)} />{articles.filter((a) => a.title.toLowerCase().includes(query.toLowerCase())).map((a) => <button key={a.title} type="button" className={kit.choice} onClick={() => setView(a.title)}>{a.title}</button>)}<Button variant="secondary" onClick={() => setView('chat')}>Chat with us</Button></>)}
            {article && (<><h3 className={kit.heading}>{article.title}</h3><p>{article.body}</p><Row><Button size="sm" variant="ghost" onClick={() => setView('search')}>Back</Button><Button size="sm" onClick={() => setView('chat')}>Still stuck?</Button></Row></>)}
            {view === 'chat' && (<><Button size="sm" variant="ghost" onClick={() => setView('search')}>Back</Button><AnimatedList items={chat} getKey={(m) => m.id} label="Conversation">{(m) => <div className={kit.tile} style={{ marginInlineStart: m.me ? 'var(--space-10)' : 0, background: m.me ? 'var(--accent-subtle)' : undefined }}>{m.text}</div>}</AnimatedList><form onSubmit={send}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Message" value={draft} onChange={(e) => setDraft(e.target.value)} /><Button type="submit">Send</Button></Row></form></>)}
          </Step>
        </motion.div>
      )}
      <Button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close help' : 'Help'}</Button>
    </div>
  )
}
