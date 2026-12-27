'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Archive, Check, ChevronRight, CircleSlash, Flag, FileText, FolderInput, Inbox, PanelLeft, PenLine, Send, Trash2, X, Hourglass } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { ActionMenu } from '../../components/actions/action-menu/action-menu'
import { Input } from '../../components/inputs/input/input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, enter, fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { emptyStandArt } from './mail-sidebar-art'
import s from './mail-sidebar.module.css'

type FolderId = 'inbox' | 'snoozed' | 'sent' | 'drafts' | 'archive' | 'spam' | 'trash'
type LabelId = 'rehearsal' | 'travel' | 'venues' | 'auditions'
interface Mail { id: number; from: string; label: LabelId; time: string; subject: string; snippet: string; body: string; folder: FolderId; unread: boolean; starred: boolean }

const me = { name: 'Henrik Valloran', address: 'henrik@cobbleton-brass.example' }

const labels: Array<{ id: LabelId; name: string; tone: string }> = [
  { id: 'rehearsal', name: 'Practice nights', tone: 'var(--tone-violet)' },
  { id: 'travel', name: 'Away days', tone: 'var(--tone-teal)' },
  { id: 'venues', name: 'Halls', tone: 'var(--tone-sky)' },
  { id: 'auditions', name: 'Newcomers', tone: 'var(--tone-amber)' },
]
const folderMeta: Array<{ id: FolderId; name: string; icon: ReactNode }> = [
  { id: 'inbox', name: 'Arrivals', icon: <Inbox size={iconSize.md} /> },
  { id: 'snoozed', name: 'Parked', icon: <Hourglass size={iconSize.md} /> },
  { id: 'sent', name: 'Outgoing', icon: <Send size={iconSize.md} /> },
  { id: 'drafts', name: 'Half written', icon: <FileText size={iconSize.md} /> },
  { id: 'archive', name: 'Shelved', icon: <Archive size={iconSize.md} /> },
]
const extraFolders: Array<{ id: FolderId; name: string; icon: ReactNode }> = [
  { id: 'spam', name: 'Unwanted', icon: <CircleSlash size={iconSize.md} /> },
  { id: 'trash', name: 'Discarded', icon: <Trash2 size={iconSize.md} /> },
]
const moveTargets: Array<{ id: FolderId; name: string }> = [{ id: 'inbox', name: 'Arrivals' }, { id: 'snoozed', name: 'Parked' }, { id: 'archive', name: 'Shelved' }, { id: 'trash', name: 'Discarded' }]

const seed: Mail[] = [
  { id: 1, from: 'Ingrid Solheim', label: 'venues', time: '9:48', subject: 'Loading bay at the town hall', snippet: 'The bay is free from five, but the lift only takes two cases at a time.', body: 'The bay is free from five, but the lift only takes two cases at a time. The percussion would need to come up the back stairs, so please send two extra pairs of hands.', folder: 'inbox', unread: true, starred: false },
  { id: 2, from: 'Kasimir Adeyemi', label: 'rehearsal', time: '9:12', subject: 'Cornets need the second room', snippet: 'Seven of us on one stand is too many for the front room.', body: 'Seven of us on one stand is too many for the front room. Can the cornets move to the second room on Thursdays, with the door propped open for the conductor?', folder: 'inbox', unread: true, starred: true },
  { id: 3, from: 'Wilhelmina Tran', label: 'travel', time: '8:30', subject: 'Minibus insurance certificate', snippet: 'The hire company will not release the keys without it.', body: 'The hire company will not release the keys without it. I have the policy number but not the certificate, so could the treasurer scan it before Friday?', folder: 'inbox', unread: true, starred: false },
  { id: 4, from: 'Rafael Oduya', label: 'auditions', time: 'Yesterday', subject: 'Two trombonists want a trial night', snippet: 'They have played in a school band and can bring their own slides.', body: 'They have played in a school band and can bring their own slides. Would the second Wednesday suit, after the main rehearsal has finished?', folder: 'inbox', unread: false, starred: false },
  { id: 5, from: 'Bettina Marsh', label: 'rehearsal', time: 'Yesterday', subject: 'Mouthpiece order for the juniors', snippet: 'Nine shallow cups and three deep, all in the standard size.', body: 'Nine shallow cups and three deep, all in the standard size. The shop will hold the price until the end of the month.', folder: 'inbox', unread: false, starred: true },
  { id: 6, from: 'Sunniva Petrov', label: 'venues', time: 'Mon', subject: 'Quote for the Easter bandstand', snippet: 'Roof repairs push the hire fee up by a fifth this year.', body: 'Roof repairs push the hire fee up by a fifth this year. The council will hold the date until the first of March if we confirm in writing.', folder: 'inbox', unread: false, starred: false },
  { id: 7, from: 'Lucan Whitcombe', label: 'travel', time: 'Thu', subject: 'Ferry crossing prices', snippet: 'Parked until the festival confirms the date.', body: 'Parked until the festival confirms the date. Group fares drop by a quarter if we book more than forty days ahead.', folder: 'snoozed', unread: false, starred: false },
  { id: 8, from: me.name, label: 'rehearsal', time: 'Wed', subject: 'Re: Uniform fittings', snippet: 'Draft: the tailor can see six players per evening.', body: 'Draft: the tailor can see six players per evening, so I will split the band into three groups and post the rota on the board.', folder: 'drafts', unread: false, starred: false },
  { id: 9, from: 'Odilia Strand', label: 'auditions', time: '14 Oct', subject: 'Autumn subscriptions summary', snippet: 'Forty-one members have paid, five are still to come.', body: 'Forty-one members have paid, five are still to come. Shelved for the annual meeting in the spring.', folder: 'archive', unread: false, starred: true },
  { id: 10, from: me.name, label: 'venues', time: '12 Oct', subject: 'Thank you to the Corn Exchange', snippet: 'We left the hall tidy and returned the keys on Monday.', body: 'We left the hall tidy and returned the keys on Monday. Thank you for the extra hour on the night.', folder: 'sent', unread: false, starred: false },
]

const noun = (n: number) => `${n} ${n === 1 ? 'message' : 'messages'}`
const labelOf = (id: LabelId) => labels.find((l) => l.id === id) ?? labels[0]
const allFolders = [...folderMeta, ...extraFolders]

/** A brass band office mailbox. A folder rail on the left holds the Write button, folder counts and topic chips. Messages sit in a list of two line cards that can be dragged onto a folder, moved from a keyboard menu or opened in place. Write opens an inline composer. All mail is sample data. */
export function MailSidebar() {
  const reduced = useReducedMotion()
  const uid = useId()
  const [mail, setMail] = useState<Mail[]>(seed)
  const [view, setView] = useState('inbox')
  const [collapsed, setCollapsed] = useState(false)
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
  const folderName = allFolders.find((f) => f.id === view)?.name
  const title = view === 'starred' ? 'Flagged' : view.startsWith('label:') ? labelOf(view.slice(6) as LabelId).name : folderName ?? 'Arrivals'
  const count = (f: FolderId) => mail.filter((m) => m.folder === f).length

  const move = (id: number, to: FolderId) => {
    const m = mail.find((x) => x.id === id)
    if (!m || m.folder === to) return
    setMail((list) => list.map((x) => (x.id === id ? { ...x, folder: to } : x)))
    if (openId === id) setOpenId(null)
    const name = allFolders.find((f) => f.id === to)?.name ?? to
    setStatus(`"${m.subject}" is now in ${name}.`)
  }
  const open = (m: Mail) => {
    setOpenId(openId === m.id ? null : m.id)
    if (m.unread) setMail((list) => list.map((x) => (x.id === m.id ? { ...x, unread: false } : x)))
  }
  const flag = (m: Mail) => {
    setMail((list) => list.map((x) => (x.id === m.id ? { ...x, starred: !x.starred } : x)))
    setStatus(m.starred ? 'Flag removed.' : 'Message flagged.')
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
    setMail((list) => [{ id: nextId, from: me.name, label: 'travel', time: 'Now', subject: subject.trim(), snippet: text.trim() || 'No message text.', body: text.trim() || 'No message text.', folder: 'sent', unread: false, starred: false }, ...list])
    setNextId(nextId + 1)
    setSubject('')
    setText('')
    setComposing(false)
    setStatus('Message sent. This is a simulation, nothing left the page.')
  }
  const rootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement
    // reuse-ok: this is a selector string that skips the [ shortcut inside menus and dialogs, not a hand-rolled one
    if (e.key === '[' && !t.closest('input, textarea, [role="menu"], [role="dialog"]')) setCollapsed((c) => !c)
  }

  const still = transitions.instant
  const fadeMotion = reduced ? fade : enter
  const expand = reduced ? fade : collapse
  const navButton = (id: string, name: string, icon: ReactNode, badge: number | null, drop?: boolean) => (
    <li key={id}>
      {/* reuse-ok: the whole folder row is one hit area and a drop target; Button centres one label */}
      <button ref={drop ? (n) => { targets.current[id] = n } : undefined} type="button" className={s.navBtn} title={collapsed ? name : undefined} aria-current={view === id} data-drop={over === id || undefined} onClick={() => { setView(id); setOpenId(null) }}>
        <span className={s.navIcon} aria-hidden="true">{icon}</span>
        <span className={s.navLabel}>{name}</span>
        {badge ? <span className={s.navCount}><InlineCounter value={badge} /></span> : null}
      </button>
    </li>
  )
  const inboxUnread = mail.filter((m) => m.folder === 'inbox' && m.unread).length
  const folderBadge = (f: FolderId) => (f === 'inbox' ? inboxUnread : f === 'snoozed' || f === 'drafts' ? count(f) : 0)

  return (
    <div className={s.shell} data-house>
      <div className={s.root} data-collapsed={collapsed} onKeyDown={rootKey}>
        <aside className={s.side} aria-label="Band office mail">
          <div className={s.sideHead}>
            <Button ref={composeRef} size="sm" variant={composing ? 'soft' : 'primary'} aria-expanded={composing} title={collapsed ? 'Write' : undefined} onClick={() => setComposing((c) => !c)}>
              <PenLine size={iconSize.md} aria-hidden="true" /><span className={s.composeText}>Write</span>
            </Button>
            <Button iconOnly size="sm" variant="ghost" aria-label={collapsed ? 'Expand folder rail' : 'Collapse folder rail'} aria-pressed={collapsed} onClick={() => setCollapsed((c) => !c)}><PanelLeft size={iconSize.md} aria-hidden="true" /></Button>
          </div>
          <div className={s.scroll}>
              <nav aria-label="Folders">
                <ul className={s.nav}>
                  {folderMeta.slice(0, 1).map((f) => navButton(f.id, f.name, f.icon, folderBadge(f.id), true))}
                  {navButton('starred', 'Flagged', <Flag size={iconSize.md} />, mail.filter((m) => m.starred && m.folder !== 'trash').length)}
                  {folderMeta.slice(1).map((f) => navButton(f.id, f.name, f.icon, folderBadge(f.id), true))}
                  <AnimatePresence initial={false}>
                    {moreOpen && extraFolders.map((f) => (
                      <motion.li key={f.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? still : transitions.enter}>
                        {/* reuse-ok: the whole folder row is one hit area; Button centres one label */}
                        <button type="button" className={s.navBtn} title={collapsed ? f.name : undefined} aria-current={view === f.id} onClick={() => { setView(f.id); setOpenId(null) }}>
                          <span className={s.navIcon} aria-hidden="true">{f.icon}</span><span className={s.navLabel}>{f.name}</span>
                        </button>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>
                <GlideHighlight selector='[aria-current="true"]' className={s.navPick} />
              </nav>
              {/* reuse-ok: left-aligned rail row that lines up with the folder rows above it */}
              <button type="button" className={s.more} aria-expanded={moreOpen} title={collapsed ? 'More folders' : undefined} onClick={() => setMoreOpen((o) => !o)}>
                <ChevronRight className={s.chev} size={iconSize.sm} aria-hidden="true" /><span className={s.moreText}>{moreOpen ? 'Fewer folders' : 'More folders'}</span>
              </button>
              <div className={s.topics}>
                <p className={s.topicsLabel} id={`${uid}-topics`}>Topics</p>
                <ul className={s.chips} aria-labelledby={`${uid}-topics`}>
                  {labels.map((l) => {
                    const id = `label:${l.id}`
                    const n = mail.filter((m) => m.label === l.id && m.folder !== 'trash').length
                    return (
                      <li key={l.id}>
                        <Button size="xs" variant="secondary" className={s.chipBtn} aria-current={view === id} title={collapsed ? l.name : undefined} style={{ '--tone': l.tone } as CSSProperties} onClick={() => { setView(id); setOpenId(null) }}>
                          <i className={s.swatch} aria-hidden="true" /><span className={s.chipText}>{l.name}</span><span className={s.chipCount}>{n}</span>
                        </Button>
                      </li>
                    )
                  })}
                </ul>
              </div>
          </div>
          <div className={s.me}>
            <span className={s.avatarWrap}><img className={s.avatar} src={v2Avatar(me.name)} alt="" width={38} height={38} /><i className={s.online} /></span>
            <span className={s.meText}><span className={s.meName}>{me.name}</span><span className={s.meMail}>{me.address}</span></span>
          </div>
        </aside>

        <section className={s.main} aria-label={title}>
          <header className={s.mainHead}>
            <h3 className={s.heading}><AnimatePresence mode="popLayout" initial={false}><motion.span key={title} style={{ display: 'inline-block' }} {...fadeMotion}>{title}</motion.span></AnimatePresence></h3>
            <span className={s.count}>{noun(visible.length)}{unread ? `, ${unread} unread` : ''}</span>
          </header>
          <AnimatePresence initial={false}>
            {composing && (
              <motion.form key="dock" className={s.dock} style={{ overflow: 'hidden' }} aria-label="New message" onSubmit={send} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setComposing(false) } }} {...expand}>
                <div className={s.dockHead}><span>New message</span><Button iconOnly size="sm" variant="ghost" type="button" aria-label="Close composer" onClick={() => setComposing(false)}><X size={iconSize.md} aria-hidden="true" /></Button></div>
                <Input label="Subject" placeholder="Subject line" value={subject} onChange={(e) => setSubject(e.target.value)} autoFocus />
                <Textarea label="Message" placeholder="Message to the band" value={text} onChange={(e) => setText(e.target.value)} />
                <div className={s.dockActions}><Button size="sm" type="submit" disabled={!subject.trim()}>Send</Button><Button size="sm" type="button" variant="secondary" onClick={() => setComposing(false)}>Discard</Button></div>
              </motion.form>
            )}
          </AnimatePresence>
          <ul className={s.list} aria-label={`${title} messages`}>
            <AnimatePresence initial={false} mode="popLayout">
              {visible.map((m) => {
                const label = labelOf(m.label)
                const isOpen = openId === m.id
                return (
                  <motion.li
                    key={m.id}
                    layout="position"
                    className={s.card}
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
                    transition={reduced ? still : transitions.layout}
                    style={{ '--tone': label.tone } as CSSProperties}
                  >
                    {/* reuse-ok: the whole message card is one hit area with avatar and several lines */}
                    <button type="button" className={s.cardBtn} aria-expanded={isOpen} onClick={() => open(m)}>
                      <img className={s.mAvatar} src={v2Avatar(m.from)} alt="" width={36} height={36} draggable={false} />
                      <span className={s.cardText}>
                        <span className={s.topLine}>
                          {m.unread && <i className={s.dot} aria-hidden="true" />}
                          <span className={s.sender}>{m.from}</span>
                          {m.unread && <span className={s.sr}>Unread</span>}
                          <span className={s.time}>{m.time}</span>
                        </span>
                        <span className={s.subject}>{m.subject}</span>
                        <span className={s.snippet}>{m.snippet}</span>
                        <AnimatePresence initial={false}>
                          {isOpen && <motion.span className={s.full} style={{ overflow: 'hidden' }} {...expand}>{m.body}</motion.span>}
                        </AnimatePresence>
                        <span className={s.tag}><i className={s.swatch} aria-hidden="true" /><span>{label.name}</span></span>
                      </span>
                    </button>
                    <div className={s.acts}>
                      <ActionMenu
                        align="end"
                        shortcuts={false}
                        announce={false}
                        trigger={<Button iconOnly size="xs" variant="ghost" className={s.mini} aria-label={`Move to: ${m.subject}`}><FolderInput size={iconSize.md} aria-hidden="true" /></Button>}
                        actions={moveTargets.map((t) => ({
                          id: t.id,
                          label: t.name,
                          group: 'Move to',
                          icon: m.folder === t.id ? <Check size={iconSize.sm} aria-hidden="true" /> : <span className={s.menuGap} />,
                          disabled: m.folder === t.id,
                          run: () => move(m.id, t.id),
                        }))}
                      />
                      <Button iconOnly size="xs" variant="ghost" className={s.mini} aria-pressed={m.starred} aria-label={`Flag: ${m.subject}`} onClick={() => flag(m)}><Flag size={iconSize.md} fill={m.starred ? 'currentColor' : 'none'} aria-hidden="true" /></Button>
                    </div>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
          {!visible.length && (
            <div className={s.empty}>
              <img className={s.emptyArt} src={emptyStandArt} alt="" width={160} height={96} />
              <p>Nothing in {title} right now.</p>
            </div>
          )}
          <footer className={s.foot}>
            <p role="status" aria-live="polite" style={{ margin: 0 }}>
              <AnimatePresence mode="popLayout" initial={false}><motion.span key={status || 'idle'} style={{ display: 'inline-block' }} {...fadeMotion}>{status || 'Open a card to read the whole message.'}</motion.span></AnimatePresence>
            </p>
          </footer>
        </section>
      </div>
    </div>
  )
}
