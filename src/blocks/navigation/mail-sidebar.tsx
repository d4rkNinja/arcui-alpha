'use client'
import { AnimatePresence, motion, useMotionValue } from 'motion/react'
import { Archive, AlarmClock, FileText, Inbox, PanelLeft, PenLine, Reply, Send, ShieldAlert, Star, Trash2, FolderInput } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { ActionMenu } from '../../components/actions/action-menu/action-menu'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { InlineCounter } from '../../components/kit/kit'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, enter, swap, transitions } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { AppShellMark } from './app-shell-mark'
import { MailComposer } from './mail-sidebar-composer'
import { mailLabels, sampleAccount, sampleMail, type MailDraft, type MailFolderId, type MailMessage } from './mail-sidebar-data'
import s from './mail-sidebar.module.css'

export type { MailDraft, MailFolderId, MailLabelId, MailMessage } from './mail-sidebar-data'

type Props = {
  /** The mailbox at first. */
  messages?: MailMessage[]
  /** The signed in person, shown under the folders and used as the sender. */
  account?: { name: string; address: string }
  /** Called with a sent draft. Sending is simulated on screen either way. */
  onSend?: (draft: MailDraft) => void
  /** Called when a message changes folder. */
  onMove?: (id: number, to: MailFolderId) => void
}

const folders: { id: MailFolderId | 'starred'; name: string; icon: ReactNode }[] = [
  { id: 'inbox', name: 'Inbox', icon: <Inbox size={iconSize.md} /> },
  { id: 'starred', name: 'Starred', icon: <Star size={iconSize.md} /> },
  { id: 'snoozed', name: 'Snoozed', icon: <AlarmClock size={iconSize.md} /> },
  { id: 'sent', name: 'Sent', icon: <Send size={iconSize.md} /> },
  { id: 'drafts', name: 'Drafts', icon: <FileText size={iconSize.md} /> },
  { id: 'archive', name: 'Archive', icon: <Archive size={iconSize.md} /> },
  { id: 'spam', name: 'Spam', icon: <ShieldAlert size={iconSize.md} /> },
  { id: 'trash', name: 'Trash', icon: <Trash2 size={iconSize.md} /> },
]
const targets: MailFolderId[] = ['inbox', 'snoozed', 'archive', 'spam', 'trash']
const folderName = (id: string) => folders.find((f) => f.id === id)?.name ?? id
const labelName = (id: string) => mailLabels.find((l) => l.id === id)?.name ?? id
const emptyDraft: MailDraft = { to: '', subject: '', body: '' }

/** A mailbox: folders and labels in a sidebar, two line message rows that drag onto a folder or move from a menu, and a composer that grows out of the Compose button. Sample data; nothing is sent. */
export function MailSidebar({ messages = sampleMail, account = sampleAccount, onSend, onMove }: Props) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [mail, setMail] = useState(messages)
  const [view, setView] = useState('inbox')
  const [rail, setRail] = useState(false)
  const [openId, setOpenId] = useState<number | null>(null)
  const [draft, setDraft] = useState<MailDraft | null>(null)
  const [toast, setToast] = useState<{ key: number; text: string; undo?: MailMessage[] } | null>(null)
  const [drag, setDrag] = useState<{ id: number; subject: string } | null>(null)
  const [over, setOver] = useState<MailFolderId | null>(null)
  const [pulse, setPulse] = useState<{ id: MailFolderId; key: number } | null>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const root = useRef<HTMLDivElement>(null)
  const compose = useRef<HTMLDivElement>(null)
  const dragged = useRef(false)
  const composing = draft !== null
  const layoutId = `${uid}compose`

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), duration.considered * 20000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const inView = (m: MailMessage) => (view === 'starred' ? m.starred && m.folder !== 'trash' : view.startsWith('label:') ? m.label === view.slice(6) && m.folder !== 'trash' : m.folder === view)
  const visible = mail.filter(inView)
  const unread = visible.filter((m) => m.unread).length
  const title = view.startsWith('label:') ? labelName(view.slice(6)) : folderName(view)
  const badge = (id: string) => (id === 'inbox' ? mail.filter((m) => m.folder === 'inbox' && m.unread).length : id === 'drafts' || id === 'snoozed' ? mail.filter((m) => m.folder === id).length : 0)
  const announce = (text: string, undo?: MailMessage[]) => setToast((t) => ({ key: (t?.key ?? 0) + 1, text, undo }))

  const move = (id: number, to: MailFolderId) => {
    const message = mail.find((m) => m.id === id)
    if (!message || message.folder === to) return
    announce(`Moved to ${folderName(to)}`, mail)
    setMail(mail.map((m) => (m.id === id ? { ...m, folder: to } : m)))
    setPulse((p) => ({ id: to, key: (p?.key ?? 0) + 1 }))
    if (openId === id) setOpenId(null)
    onMove?.(id, to)
  }
  const toggle = (message: MailMessage) => {
    setOpenId(openId === message.id ? null : message.id)
    if (message.unread) setMail((all) => all.map((m) => (m.id === message.id ? { ...m, unread: false } : m)))
  }
  const star = (message: MailMessage) => setMail((all) => all.map((m) => (m.id === message.id ? { ...m, starred: !m.starred } : m)))
  const closeComposer = () => {
    setDraft(null)
    window.requestAnimationFrame(() => compose.current?.querySelector('button')?.focus({ preventScroll: true }))
  }
  const send = (value: MailDraft) => {
    setMail((all) => [{ id: Math.max(0, ...all.map((m) => m.id)) + 1, from: account.name, label: 'product', time: 'Now', subject: value.subject.trim(), body: value.body.trim() || 'No message text.', folder: 'sent', unread: false, starred: false }, ...all])
    announce('Added to Sent. Nothing left this page.')
    onSend?.(value)
    closeComposer()
  }

  // Mouse drag onto a folder. Touch and keyboard use the move menu, so scrolling is never captured.
  const grab = (event: ReactPointerEvent, message: MailMessage) => {
    dragged.current = false
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    const from = { x: event.clientX, y: event.clientY }
    let active = false
    let target: MailFolderId | null = null
    const moveTo = (e: PointerEvent) => {
      if (!active && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 6) return
      const box = root.current?.getBoundingClientRect()
      if (!box) return
      x.set(e.clientX - box.left)
      y.set(e.clientY - box.top)
      if (!active) { active = true; dragged.current = true; setDrag({ id: message.id, subject: message.subject }) }
      const folder = document.elementFromPoint?.(e.clientX, e.clientY)?.closest<HTMLElement>('[data-folder]')?.dataset.folder as MailFolderId | undefined
      target = folder && targets.includes(folder) && root.current?.contains(document.elementFromPoint(e.clientX, e.clientY)) ? folder : null
      setOver(target)
    }
    const end = (commit: boolean) => {
      window.removeEventListener('pointermove', moveTo)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('keydown', cancel)
      setDrag(null)
      setOver(null)
      if (commit && active && target) move(message.id, target)
    }
    const up = () => end(true)
    const cancel = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') end(false) }
    window.addEventListener('pointermove', moveTo)
    window.addEventListener('pointerup', up)
    window.addEventListener('keydown', cancel)
  }

  const rootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement
    // reuse-ok: this is a selector string that skips the [ shortcut inside menus and dialogs, not a hand-rolled one
    if (e.key === '[' && !t.closest('input, textarea, [role="menu"], [role="dialog"]')) setRail((r) => !r)
  }

  const row = (id: string, name: string, icon: ReactNode, count: number) => {
    const button = (
      // reuse-ok: the whole folder row is one hit area and a drop target; Button centres one label
      <button type="button" className={s.navRow} data-folder={id} data-drop={over === id || undefined} aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id); setOpenId(null) }}>
        <motion.span key={pulse?.id === id ? pulse.key : 'still'} className={s.navIcon} aria-hidden="true" initial={pulse?.id === id && !reduced ? { scale: 1.35 } : false} animate={{ scale: 1 }} transition={transitions.gesture}>{icon}</motion.span>
        <span className={s.navLabel}>{name}</span>
        {count > 0 && <span className={s.navCount}><InlineCounter value={count} /></span>}
      </button>
    )
    return <li key={id}>{rail ? <Tooltip content={name} side="right">{button}</Tooltip> : button}</li>
  }

  return (
    <div className={s.shell} data-house="">
      <div ref={root} className={s.root} data-rail={rail || undefined} data-dragging={drag ? '' : undefined} onKeyDown={rootKey}>
        <aside className={s.side} aria-label="Mailbox">
          <div ref={compose} className={s.composeSlot}>
            {/* reuse-ok: the button's surface is a shared layout element that grows into the composer, which Button cannot hand over */}
            <button type="button" className={s.compose} data-open={composing || undefined} aria-haspopup="dialog" aria-expanded={composing} aria-label={rail ? 'Compose' : undefined} onClick={() => (composing ? closeComposer() : setDraft(emptyDraft))}>
              {/* reuse-ok: the compose surface grows into the composer, not a selection marker */}
              {!composing && <motion.span aria-hidden="true" className={s.composeSurface} layoutId={reduced ? undefined : layoutId} transition={transitions.layout} />}
              <span className={s.composeLabel}><PenLine size={iconSize.md} aria-hidden="true" />{!rail && <span>Compose</span>}</span>
            </button>
          </div>
          <div className={s.scroll}>
            <nav aria-label="Folders" className={s.nav}>
              <GlideHighlight hover="[data-folder]" className={s.glide} />
              <AppShellMark className={s.mark} />
              <ul className={s.list}>{folders.map((f) => row(f.id, f.name, f.icon, badge(f.id)))}</ul>
              {!rail && <p className={s.groupLabel} id={`${uid}labels`}>Labels</p>}
              <ul className={s.list} aria-label="Labels">
                {mailLabels.map((l) => row(`label:${l.id}`, l.name, <span className={s.swatch} data-label={l.id} />, 0))}
              </ul>
            </nav>
          </div>
          <div className={s.account}>
            <Avatar name={account.name} size="sm" />
            <span className={s.accountText}><span className={s.accountName}>{account.name}</span><span className={s.accountMail}>{account.address}</span></span>
          </div>
        </aside>

        <section className={s.main} aria-label={title}>
          <header className={s.head}>
            <Button iconOnly size="sm" variant="ghost" aria-label={rail ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!rail} onClick={() => setRail(!rail)}><PanelLeft size={iconSize.md} aria-hidden="true" /></Button>
            <div className={s.headText}>
              <h3><AnimatePresence mode="popLayout" initial={false}><motion.span key={title} {...swap(1)}>{title}</motion.span></AnimatePresence></h3>
              <p>{visible.length} {visible.length === 1 ? 'message' : 'messages'}{unread > 0 && <>, {unread} unread</>}</p>
            </div>
          </header>

          <div className={s.body}>
            <ul className={s.messages} aria-label={`${title} messages`}>
              <AnimatePresence initial={false} mode="popLayout">
                {visible.map((m) => {
                  const open = openId === m.id
                  return (
                    <motion.li key={m.id} layout={reduced ? false : 'position'} className={s.message} data-unread={m.unread || undefined} data-open={open || undefined} data-lifted={drag?.id === m.id || undefined} {...enter} exit={{ opacity: 0, transition: transitions.exit }} transition={transitions.layout}>
                      {/* reuse-ok: the whole message row is one hit area with avatar and two lines */}
                      <button type="button" className={s.messageButton} aria-expanded={open} onPointerDown={(e) => grab(e, m)} onClick={() => { if (dragged.current) { dragged.current = false; return } toggle(m) }}>
                        <Avatar name={m.from} size="md" />
                        <span className={s.messageText}>
                          <span className={s.line}>
                            <span className={s.from}>{m.from}</span>
                            <span className={s.swatch} data-label={m.label} aria-hidden="true" />
                            <span className={s.srOnly}>{labelName(m.label)}{m.unread ? ', unread' : ''}{m.starred ? ', starred' : ''}</span>
                            <span className={s.meta}>{m.starred && <Star size={iconSize.sm} className={s.starred} fill="currentColor" aria-hidden="true" />}{m.time}</span>
                          </span>
                          <span className={s.summary}><span className={s.subject}>{m.subject}</span>{!open && <span className={s.snippet}>{m.body}</span>}</span>
                        </span>
                      </button>
                      <div className={s.actions}>
                        {m.folder !== 'archive' && <Button iconOnly size="sm" variant="ghost" className={s.hoverAction} aria-label={`Archive: ${m.subject}`} onClick={() => move(m.id, 'archive')}><Archive size={iconSize.md} aria-hidden="true" /></Button>}
                        <Button iconOnly size="sm" variant="ghost" className={s.hoverAction} aria-pressed={m.starred} aria-label={`Star: ${m.subject}`} onClick={() => star(m)}><Star size={iconSize.md} fill={m.starred ? 'currentColor' : 'none'} aria-hidden="true" /></Button>
                        <ActionMenu
                          align="end"
                          shortcuts={false}
                          announce={false}
                          trigger={<Button iconOnly size="sm" variant="ghost" aria-label={`Move to: ${m.subject}`}><FolderInput size={iconSize.md} aria-hidden="true" /></Button>}
                          actions={targets.filter((t) => t !== m.folder).map((t) => ({ id: t, label: folderName(t), group: 'Move to', icon: folders.find((f) => f.id === t)?.icon, run: () => move(m.id, t) }))}
                        />
                      </div>
                      <AnimatePresence initial={false}>
                        {open && (
                          <motion.div className={s.full} {...collapse}>
                            <div className={s.fullInner}>
                              <p>{m.body}</p>
                              <Button size="sm" variant="secondary" onClick={() => setDraft({ to: m.from, subject: m.subject.startsWith('Re: ') ? m.subject : `Re: ${m.subject}`, body: '' })}><Reply size={iconSize.md} aria-hidden="true" /> Reply</Button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
            {visible.length === 0 && (
              <EmptyState title={`Nothing in ${title}`} description="Messages moved here will show up in this list." icon={<Inbox size={iconSize.lg} aria-hidden="true" />} action={<Button size="sm" variant="secondary" onClick={() => setView('inbox')}>Back to Inbox</Button>} />
            )}
          </div>

          <div className={s.toastSlot} role="status" aria-live="polite">
            <AnimatePresence mode="popLayout">
              {toast && (
                <motion.div key={toast.key} className={s.toast} {...enter}>
                  <span>{toast.text}</span>
                  {toast.undo && <Button size="sm" variant="ghost" onClick={() => { setMail(toast.undo!); setToast(null) }}>Undo</Button>}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </section>

        <AnimatePresence>
          {/* reuse-ok: an element flying between two places through a shared layout, not a selection marker */}
          {draft && <MailComposer key={`${draft.to}${draft.subject}`} draft={draft} layoutId={layoutId} onSend={send} onClose={closeComposer} />}
        </AnimatePresence>
        {drag && (
          <motion.div aria-hidden="true" className={s.ghost} style={{ x, y }} data-over={over || undefined}>
            <span>{over ? `Move to ${folderName(over)}` : drag.subject}</span>
          </motion.div>
        )}
      </div>
    </div>
  )
}
