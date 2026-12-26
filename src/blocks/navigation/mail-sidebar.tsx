'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, LayoutGroup, motion, type PanInfo } from 'motion/react'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Archive, Check, ChevronDown, ChevronRight, CircleCheck, Clock, FileText, FolderInput, Inbox, PanelLeft, PenLine, Send, Star, Tag, X } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { collapse, enter, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './mail-sidebar.module.css'

type FolderId = 'inbox' | 'snoozed' | 'sent' | 'drafts' | 'archive' | 'spam' | 'trash'
type LabelId = 'design' | 'launch' | 'research' | 'hiring'
interface Mail { id: number; from: string; label: LabelId; time: string; subject: string; snippet: string; body: string; folder: FolderId; unread: boolean; starred: boolean }

const labels: Array<{ id: LabelId; name: string; tone: string }> = [
  { id: 'design', name: 'Design review', tone: 'var(--tone-violet)' },
  { id: 'launch', name: 'Launch', tone: 'var(--tone-teal)' },
  { id: 'research', name: 'Research', tone: 'var(--tone-sky)' },
  { id: 'hiring', name: 'Hiring', tone: 'var(--tone-amber)' },
]
const folderMeta: Array<{ id: FolderId; name: string; icon: ReactNode }> = [
  { id: 'inbox', name: 'Inbox', icon: <Inbox size={16} /> },
  { id: 'snoozed', name: 'Snoozed', icon: <Clock size={16} /> },
  { id: 'sent', name: 'Sent', icon: <Send size={16} /> },
  { id: 'drafts', name: 'Drafts', icon: <FileText size={16} /> },
  { id: 'archive', name: 'Archive', icon: <Archive size={16} /> },
]
const extraFolders: Array<{ id: FolderId; name: string; icon: ReactNode }> = [
  { id: 'spam', name: 'Spam', icon: <CircleCheck size={16} /> },
  { id: 'trash', name: 'Trash', icon: <X size={16} /> },
]
const moveTargets: Array<{ id: FolderId; name: string }> = [{ id: 'inbox', name: 'Inbox' }, { id: 'snoozed', name: 'Snoozed' }, { id: 'archive', name: 'Archive' }, { id: 'trash', name: 'Trash' }]

const seed: Mail[] = [
  { id: 1, from: 'Emma Collins', label: 'design', time: '9:42 AM', subject: 'Onboarding prototype, round two', snippet: 'I tightened the handoff between steps and…', body: 'I tightened the handoff between steps and removed the second confirmation. Can you try the flow on a phone before Thursday?', folder: 'inbox', unread: true, starred: false },
  { id: 2, from: 'Ava Mitchell', label: 'launch', time: '9:10 AM', subject: 'Launch checklist: four items left', snippet: 'Pricing copy and the status page are…', body: 'Pricing copy and the status page are the two blockers. Support macros and the changelog entry are drafted already.', folder: 'inbox', unread: true, starred: true },
  { id: 3, from: 'Marcus Johnson', label: 'design', time: '8:18 AM', subject: 'Menu and table states for Thursday', snippet: 'Two interaction questions before…', body: 'Two interaction questions before the review: should hover rows show actions, and how do we show sorting on touch?', folder: 'inbox', unread: true, starred: false },
  { id: 4, from: 'Jasmine Brooks', label: 'launch', time: 'Yesterday', subject: 'Preview build 412 is live', snippet: 'Keyboard fixes and the reduced motion pass…', body: 'Keyboard fixes and the reduced motion pass are in. Please check the sheet focus order when you get a minute.', folder: 'inbox', unread: false, starred: false },
  { id: 5, from: 'Emma Collins', label: 'research', time: 'Yesterday', subject: 'Interview notes from the Lisbon sessions', snippet: 'Six sessions, three strong…', body: 'Six sessions, three strong signals about setup friction. Notes and clips are in the shared folder.', folder: 'inbox', unread: false, starred: false },
  { id: 6, from: 'Marcus Johnson', label: 'hiring', time: 'Sun', subject: 'Portfolio review for the senior role', snippet: 'Two candidates stood out. Could…', body: 'Two candidates stood out. Could you review their portfolios before the panel on Tuesday?', folder: 'inbox', unread: true, starred: false },
  { id: 7, from: 'Ava Mitchell', label: 'launch', time: 'Sat', subject: 'Status page copy, final pass', snippet: 'I shortened the incident states and matc…', body: 'I shortened the incident states and matched the tone of the in-app banners. Ready for sign-off.', folder: 'inbox', unread: false, starred: false },
  { id: 8, from: 'Jasmine Brooks', label: 'design', time: 'Fri', subject: 'Icon set audit', snippet: 'Snoozed until Monday.', body: 'Snoozed until Monday. Twelve icons still use the old stroke width.', folder: 'snoozed', unread: false, starred: false },
  { id: 9, from: 'Ryan Sullivan', label: 'design', time: 'Thu', subject: 'Empty states, a few options', snippet: 'Snoozed until the sprint review.', body: 'Snoozed until the sprint review. Three directions for the empty inbox illustration.', folder: 'snoozed', unread: false, starred: false },
  { id: 10, from: 'Sofia Ramirez', label: 'launch', time: 'Wed', subject: 'Re: Launch announcement', snippet: 'Draft: thanks for the notes, I will…', body: 'Draft: thanks for the notes, I will fold them into the announcement tonight.', folder: 'drafts', unread: false, starred: false },
  { id: 11, from: 'Hannah Walsh', label: 'research', time: 'Aug 30', subject: 'Survey results, onboarding', snippet: 'Archived for the quarterly review.', body: 'Archived for the quarterly review. Completion rate rose after the shorter first step.', folder: 'archive', unread: false, starred: true },
]
const hint = 'Drag a message onto a folder, or use Move to'

const noun = (n: number) => `${n} ${n === 1 ? 'message' : 'messages'}`
const labelOf = (id: LabelId) => labels.find((l) => l.id === id) ?? labels[0]

/** A mail app sidebar: compose, folders with live counts, labels, a message list you can drag onto folders, and a keyboard Move to menu. All mail is sample data. */
export function MailSidebar() {
  const reduced = useReducedMotion()
  const uid = useId()
  const [mail, setMail] = useState<Mail[]>(seed)
  const [view, setView] = useState('inbox')
  const [collapsed, setCollapsed] = useState(false)
  const [labelsOpen, setLabelsOpen] = useState(true)
  const [moreOpen, setMoreOpen] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const [dragId, setDragId] = useState<number | null>(null)
  const [composing, setComposing] = useState(false)
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')
  const [nextId, setNextId] = useState(100)
  const targets = useRef<Record<string, HTMLElement | null>>({})
  const composeRef = useRef<HTMLButtonElement>(null)
  const wasComposing = useRef(false)

  useEffect(() => {
    if (wasComposing.current && !composing) composeRef.current?.focus({ preventScroll: true })
    wasComposing.current = composing
  }, [composing])

  const inView = (m: Mail) => (view === 'starred' ? m.starred && m.folder !== 'trash' : view.startsWith('label:') ? m.label === view.slice(6) && m.folder !== 'trash' : m.folder === view)
  const visible = mail.filter(inView)
  const unread = visible.filter((m) => m.unread).length
  const folderName = [...folderMeta, ...extraFolders].find((f) => f.id === view)?.name
  const title = view === 'starred' ? 'Starred' : view.startsWith('label:') ? labelOf(view.slice(6) as LabelId).name : folderName ?? 'Inbox'
  const count = (f: FolderId) => mail.filter((m) => m.folder === f).length

  const move = (id: number, to: FolderId) => {
    const m = mail.find((x) => x.id === id)
    if (!m || m.folder === to) return
    setMail((list) => list.map((x) => (x.id === id ? { ...x, folder: to } : x)))
    if (openId === id) setOpenId(null)
    const name = [...folderMeta, ...extraFolders].find((f) => f.id === to)?.name ?? to
    setStatus(`Moved "${m.subject}" to ${name}.`)
  }
  const open = (m: Mail) => {
    setOpenId(openId === m.id ? null : m.id)
    if (m.unread) setMail((list) => list.map((x) => (x.id === m.id ? { ...x, unread: false } : x)))
  }
  const star = (m: Mail) => {
    setMail((list) => list.map((x) => (x.id === m.id ? { ...x, starred: !x.starred } : x)))
    setStatus(m.starred ? 'Star removed.' : 'Starred.')
  }
  const hit = (info: PanInfo) => {
    const x = info.point.x - window.scrollX
    const y = info.point.y - window.scrollY
    const found = Object.entries(targets.current).find(([, node]) => {
      const r = node?.getBoundingClientRect()
      return r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    })
    return found ? found[0] : null
  }
  const dropOn = (id: number, info: PanInfo) => {
    const target = hit(info)
    setOver(null)
    setDragId(null)
    if (target) move(id, target as FolderId)
  }
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!subject.trim()) return
    setMail((list) => [{ id: nextId, from: 'Sofia Ramirez', label: 'launch', time: 'Now', subject: subject.trim(), snippet: text.trim() || 'No message text.', body: text.trim() || 'No message text.', folder: 'sent', unread: false, starred: false }, ...list])
    setNextId(nextId + 1)
    setSubject('')
    setText('')
    setComposing(false)
    setStatus('Message sent. Simulated, nothing left this page.')
  }
  const rootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement
    if (e.key === '[' && !t.closest('input, textarea, [role="menu"], [role="dialog"]')) setCollapsed((c) => !c)
  }

  const fadeMotion = reduced ? fade : enter
  const navButton = (id: string, name: string, icon: ReactNode, badge: number | null, drop?: boolean) => (
    <li key={id}>
      <button ref={drop ? (n) => { targets.current[id] = n } : undefined} type="button" className={s.navBtn} title={collapsed ? name : undefined} aria-current={view === id} data-drop={over === id || undefined} onClick={() => { setView(id); setOpenId(null) }}>
        {view === id && <motion.span layoutId="mail-nav-pick" className={s.navPick} transition={reduced ? { duration: 0 } : transitions.layout} />}
        <span className={s.navIcon} aria-hidden="true">{icon}</span>
        <span className={s.navLabel}>{name}</span>
        {badge ? <span className={s.navCount}><InlineCounter value={badge} /></span> : null}
      </button>
    </li>
  )
  const inboxUnread = mail.filter((m) => m.folder === 'inbox' && m.unread).length
  const folderBadge = (f: FolderId) => (f === 'inbox' ? inboxUnread : f === 'snoozed' || f === 'drafts' ? count(f) : 0)

  return (
    <div className={s.shell}>
      <div className={s.root} data-collapsed={collapsed} onKeyDown={rootKey}>
        <aside className={s.side} aria-label="Mail">
          <button ref={composeRef} type="button" className={s.compose} aria-expanded={composing} aria-label="Compose" title={collapsed ? 'Compose' : undefined} onClick={() => setComposing((c) => !c)}>
            <PenLine size={16} aria-hidden="true" /><span className={s.label}>Compose</span>
          </button>
          <div className={s.scroll}>
            <LayoutGroup id={uid}>
              <nav aria-label="Folders">
                <ul className={s.nav}>
                  {folderMeta.slice(0, 1).map((f) => navButton(f.id, f.name, f.icon, folderBadge(f.id), true))}
                  {navButton('starred', 'Starred', <Star size={16} />, mail.filter((m) => m.starred && m.folder !== 'trash').length)}
                  {folderMeta.slice(1).map((f) => navButton(f.id, f.name, f.icon, folderBadge(f.id), true))}
                  <AnimatePresence initial={false}>
                    {moreOpen && extraFolders.map((f) => (
                      <motion.li key={f.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                        <button type="button" className={s.navBtn} title={collapsed ? f.name : undefined} aria-current={view === f.id} onClick={() => { setView(f.id); setOpenId(null) }}>
                          {view === f.id && <motion.span layoutId="mail-nav-pick" className={s.navPick} transition={reduced ? { duration: 0 } : transitions.layout} />}
                          <span className={s.navIcon} aria-hidden="true">{f.icon}</span><span className={s.navLabel}>{f.name}</span>
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
              </nav>
              <div>
                <button type="button" className={s.group} aria-expanded={labelsOpen} aria-controls={`${uid}-labels`} onClick={() => setLabelsOpen((o) => !o)}>
                  <span>Labels</span><ChevronDown className={s.chev} size={14} aria-hidden="true" />
                </button>
                <AnimatePresence initial={false}>
                  {labelsOpen && (
                    <motion.div id={`${uid}-labels`} style={{ overflow: 'hidden' }} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } } : collapse)}>
                      <ul className={s.nav} aria-label="Labels">
                        {labels.map((l) => navButton(`label:${l.id}`, l.name, <Tag size={16} style={{ color: l.tone }} />, mail.filter((m) => m.label === l.id && m.folder !== 'trash').length))}
                      </ul>
                    </motion.div>
                  )}
                </AnimatePresence>
                <button type="button" className={s.group} data-more="true" aria-expanded={moreOpen} onClick={() => setMoreOpen((o) => !o)}>
                  <span>More</span><ChevronRight className={s.chev} size={14} aria-hidden="true" />
                </button>
              </div>
            </LayoutGroup>
          </div>
          <div className={s.me}>
            <span className={s.avatarWrap}><img className={s.avatar} src={v2Avatar('Sofia Ramirez')} alt="" width={38} height={38} /><i className={s.online} /></span>
            <span className={s.meText}><span className={s.meName}>Sofia Ramirez</span><span className={s.meMail}>sofia@fieldnote.studio</span></span>
          </div>
        </aside>

        <section className={s.main} aria-label={title}>
          <header className={s.mainHead}>
            <button type="button" className={s.iconBtn} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-pressed={collapsed} onClick={() => setCollapsed((c) => !c)}><PanelLeft size={16} aria-hidden="true" /></button>
            <h3 className={s.heading}><AnimatePresence mode="popLayout" initial={false}><motion.span key={title} style={{ display: 'inline-block' }} {...fadeMotion}>{title}</motion.span></AnimatePresence></h3>
            <span className={s.count}>{noun(visible.length)}, {unread} unread</span>
          </header>
          <ul className={s.list} aria-label={`${title} messages`}>
            <AnimatePresence initial={false} mode="popLayout">
              {visible.map((m) => {
                const label = labelOf(m.label)
                const isOpen = openId === m.id
                return (
                  <motion.li
                    key={m.id}
                    layout="position"
                    className={s.msg}
                    data-unread={m.unread}
                    data-drag={dragId === m.id || undefined}
                    drag
                    dragSnapToOrigin
                    dragMomentum={false}
                    dragElastic={0.2}
                    onDragStart={() => setDragId(m.id)}
                    onDrag={(_e, info) => setOver(hit(info))}
                    onDragEnd={(_e, info) => dropOn(m.id, info)}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={reduced ? { duration: 0 } : transitions.layout}
                    style={{ '--tone': label.tone } as CSSProperties}
                  >
                    {m.unread && <i className={s.dot} aria-hidden="true" />}
                    <button type="button" className={s.msgBtn} aria-expanded={isOpen} onClick={() => open(m)}>
                      <img className={s.mAvatar} src={v2Avatar(m.from)} alt="" width={38} height={38} draggable={false} />
                      <span className={s.body}>
                        <span className={s.line1}>
                          <span className={s.sender}>{m.from}</span>
                          <span className={s.tag} role="img" aria-label={`Label: ${label.name}`}><Tag size={14} /></span>
                          {m.unread && <span className={s.sr}>Unread</span>}
                        </span>
                        <span className={s.line2}><span className={s.subject}>{m.subject}</span> {m.snippet}</span>
                        <AnimatePresence initial={false}>
                          {isOpen && <motion.span className={s.full} style={{ overflow: 'hidden' }} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } } : collapse)}>{m.body}</motion.span>}
                        </AnimatePresence>
                      </span>
                    </button>
                    <div className={s.acts}>
                      <Menu.Root>
                        <Menu.Trigger asChild>
                          <button type="button" className={s.mini} aria-label={`Move to: ${m.subject}`}><FolderInput size={15} aria-hidden="true" /></button>
                        </Menu.Trigger>
                        <Menu.Portal>
                          <Menu.Content className={s.menu} align="end" sideOffset={4}>
                            <Menu.Label className={s.menuLabel}>Move to</Menu.Label>
                            {moveTargets.map((t) => (
                              <Menu.Item key={t.id} className={s.menuItem} disabled={m.folder === t.id} onSelect={() => move(m.id, t.id)}>
                                {m.folder === t.id ? <Check size={14} aria-hidden="true" /> : <span style={{ width: 14 }} />}{t.name}
                              </Menu.Item>
                            ))}
                          </Menu.Content>
                        </Menu.Portal>
                      </Menu.Root>
                      <button type="button" className={s.mini} aria-pressed={m.starred} aria-label={`Star: ${m.subject}`} onClick={() => star(m)}><Star size={15} fill={m.starred ? 'currentColor' : 'none'} aria-hidden="true" /></button>
                      <span className={s.time}>{m.time}</span>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
          {!visible.length && <p className={s.empty}>Nothing in {title}.</p>}
          <AnimatePresence initial={false}>
            {composing && (
              <motion.form key="dock" className={s.dock} aria-label="New message" onSubmit={send} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setComposing(false) } }} {...(reduced ? fade : enter)}>
                <div className={s.dockHead}><span>New message</span><button type="button" className={s.iconBtn} aria-label="Close compose" onClick={() => setComposing(false)}><X size={16} aria-hidden="true" /></button></div>
                <input className={s.input} aria-label="Subject" placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} autoFocus />
                <textarea className={s.area} aria-label="Message" placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} />
                <div className={s.dockActions}><Button size="sm" type="submit" disabled={!subject.trim()}>Send</Button><Button size="sm" type="button" variant="secondary" onClick={() => setComposing(false)}>Discard</Button></div>
              </motion.form>
            )}
          </AnimatePresence>
          <footer className={s.foot}>
            <p role="status" aria-live="polite" style={{ margin: 0 }}>
              <AnimatePresence mode="popLayout" initial={false}><motion.span key={status || hint} style={{ display: 'inline-block' }} {...fadeMotion}>{status || hint}</motion.span></AnimatePresence>
            </p>
          </footer>
        </section>
      </div>
    </div>
  )
}
