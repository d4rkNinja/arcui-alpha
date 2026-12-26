'use client'
import { zIndex } from '../../design-system/tokens/tokens'
import { motion, type PanInfo } from 'motion/react'
import { useRef, useState } from 'react'
import { dragging } from '../../design-system/motion/presets'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const start = [{ id: 1, from: 'Ana', subject: 'Budget draft', folder: 'Inbox' }, { id: 2, from: 'Marc', subject: 'Build is green', folder: 'Inbox' }, { id: 3, from: 'Ines', subject: 'Research notes', folder: 'Inbox' }]
const folders = ['Inbox', 'Later', 'Done', 'Sent']

/** A mail sidebar with compose, folder counts and drag (or button) filing. */
export function MailSidebar() {
  const [mail, setMail] = useState(start)
  const [folder, setFolder] = useState('Inbox')
  const [composing, setComposing] = useState(false)
  const [subject, setSubject] = useState('')
  const refs = useRef<Record<string, HTMLElement | null>>({})
  const file = (id: number, to: string) => setMail((m) => m.map((x) => (x.id === id ? { ...x, folder: to } : x)))
  const drop = (id: number, info: PanInfo) => { const hit = folders.find((f) => { const r = refs.current[f]?.getBoundingClientRect(); return r && info.point.x >= r.left && info.point.x <= r.right && info.point.y >= r.top && info.point.y <= r.bottom }); if (hit) file(id, hit) }
  return (
    <div className={kit.split} style={{ ['--split-b' as string]: '2fr' }}>
      <Panel>
        <Button aria-expanded={composing} onClick={() => setComposing(!composing)}>Compose</Button>
        <Collapse open={composing}><form className={kit.stack} onSubmit={(e) => { e.preventDefault(); if (subject.trim()) { setMail([...mail, { id: Date.now(), from: 'You', subject: subject.trim(), folder: 'Sent' }]); setSubject(''); setComposing(false) } }}><input className={kit.input} aria-label="Subject" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} /><Button size="sm" type="submit">Send</Button></form></Collapse>
        <nav aria-label="Folders" className={kit.stack}>{folders.map((f) => <button key={f} ref={(n) => { refs.current[f] = n }} type="button" className={kit.choice} aria-current={f === folder} onClick={() => setFolder(f)}><span className={kit.grow}>{f}</span><Pill>{mail.filter((m) => m.folder === f).length}</Pill></button>)}</nav>
      </Panel>
      <Panel title={folder}>
        <AnimatedList items={mail.filter((m) => m.folder === folder)} getKey={(m) => m.id}>
          {(m) => <motion.div className={`${kit.item} ${kit.wrap}`} drag dragSnapToOrigin whileDrag={{ ...dragging, zIndex: Number(zIndex.dropdown) }} onDragEnd={(_: unknown, i: PanInfo) => drop(m.id, i)} style={{ cursor: 'grab' }}><span className={kit.grow}>{m.from}: {m.subject}</span><Row>{folder !== 'Done' && <Button size="sm" variant="ghost" aria-label={`Done: ${m.subject}`} onClick={() => file(m.id, 'Done')}>Done</Button>}{folder !== 'Later' && <Button size="sm" variant="ghost" aria-label={`Later: ${m.subject}`} onClick={() => file(m.id, 'Later')}>Later</Button>}</Row></motion.div>}
        </AnimatedList>
        {!mail.some((m) => m.folder === folder) && <p className={kit.muted}>Nothing in {folder}.</p>}
      </Panel>
    </div>
  )
}
