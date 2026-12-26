'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AtSign, BookOpen, Check, ChevronDown, ChevronRight, ChevronUp, CircleCheck, CircleDashed, Clock, Flag, Inbox, LayoutGrid, Paperclip, Users, X, Zap, CornerDownRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { cx } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Button } from '../components/actions/button/button'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { DropdownMenu } from '../components/overlays/dropdown-menu/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { ScreenShell } from './helpdesk-shell'
import {
  articles, replyTarget, sampleAgents, sampleConversations, sampleCustomers, savedReplies,
  type SupportAgent, type SupportConversationRecord, type SupportCustomer, type SupportThreadItem,
} from './helpdesk-data'
import styles from './helpdesk.module.css'

export type { SupportAgent, SupportConversationRecord, SupportCustomer, SupportThreadItem } from './helpdesk-data'

export interface HelpdeskProps {
  /** Called with the text of each reply you send (not notes). */
  onSend?: (message: string) => void
  /** Called when the open conversation is closed (true) or reopened (false). */
  onResolve?: (resolved: boolean) => void
  /** Starting conversations. Defaults to the Kitewing sample. */
  defaultConversations?: SupportConversationRecord[]
  /** Customers referenced by conversations. */
  customers?: SupportCustomer[]
  /** Teammates in the assign menu and note authors. The first one is you unless currentAgent is set. */
  agents?: SupportAgent[]
  /** Agent id of the person using the screen. */
  currentAgent?: string
  /** The conversation open on first render. Defaults to the first one. */
  defaultConversationId?: string
  /** Workspace name in the sidebar switcher. */
  workspace?: string
  /** Class on the root, which fills its parent's height. */
  className?: string
}

type View = { id: string; label: string; icon: ReactNode; test: (c: SupportConversationRecord, me: string) => boolean; count?: boolean }

const views: View[] = [
  { id: 'inbox', label: 'Your inbox', icon: <Inbox size={14} aria-hidden />, test: (c, me) => c.status === 'open' && c.assignee === me, count: true },
  { id: 'mentions', label: 'Mentions', icon: <AtSign size={14} aria-hidden />, test: (c) => c.status === 'open' && !!c.mention, count: true },
  { id: 'unassigned', label: 'Unassigned', icon: <CircleDashed size={14} aria-hidden />, test: (c) => c.status === 'open' && !c.assignee, count: true },
  { id: 'all', label: 'All open', icon: <CircleCheck size={14} aria-hidden />, test: (c) => c.status === 'open', count: true },
  { id: 'snoozed', label: 'Snoozed', icon: <Clock size={14} aria-hidden />, test: (c) => c.status === 'snoozed', count: true },
  { id: 'closed', label: 'Closed', icon: <Check size={14} aria-hidden />, test: (c) => c.status === 'closed' },
]

const shortcuts: Array<[string, string]> = [
  ['J / K', 'Next or previous conversation'],
  ['R / N', 'Write a reply or an internal note'],
  ['/', 'Open saved replies; Enter inserts the first'],
  ['Ctrl + Enter', 'Send. Add Shift to send and close'],
  ['E', 'Close or reopen the conversation'],
  ['S', 'Snooze until tomorrow'],
  ['A', 'Assign to you'],
  ['?', 'Show this list'],
  ['Escape', 'Close a menu or this dialog'],
]

const span = (mins: number) => (mins < 60 ? `${mins}m` : `${Math.round(mins / 60)}h`)
const firstName = (name: string) => name.split(' ')[0]
const clock = () => new Date().toTimeString().slice(0, 5)
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')

/** A helpdesk conversation screen: views, a live thread with notes, a reply and note composer, and the customer panel. */
export function Helpdesk({
  onSend, onResolve, defaultConversations = sampleConversations, customers = sampleCustomers, agents = sampleAgents,
  currentAgent, defaultConversationId, workspace = 'Kitewing', className,
}: HelpdeskProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const me = agents.find((a) => a.id === currentAgent) ?? agents[0]
  const [list, setList] = useState(defaultConversations)
  const [view, setView] = useState('inbox')
  const [currentId, setCurrentId] = useState(defaultConversationId ?? defaultConversations[0]?.id ?? '')
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const [draft, setDraft] = useState('')
  const [files, setFiles] = useState<Array<{ name: string; size: string }>>([])
  const [article, setArticle] = useState('')
  const [typing, setTyping] = useState('')
  const [announce, setAnnounce] = useState('')
  const [fresh, setFresh] = useState<string[]>([])
  const [help, setHelp] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const [teamsOpen, setTeamsOpen] = useState(false)
  const [waitingOpen, setWaitingOpen] = useState(true)
  const [tab, setTab] = useState('details')
  const [savedOpen, setSavedOpen] = useState(false)
  const [articleOpen, setArticleOpen] = useState(false)
  const instant = useRef(false)
  const seq = useRef(0)
  const replyAt = useRef<Record<string, number>>({})
  const area = useRef<HTMLTextAreaElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const helpOpener = useRef<HTMLElement | null>(null)
  const helpClose = useRef<HTMLButtonElement>(null)

  const mine = me?.id ?? ''
  const customerOf = (id: string) => customers.find((c) => c.id === id)
  const active = list.find((c) => c.id === currentId)
  const customer = active ? customerOf(active.customerId) : undefined
  const inView = useMemo(() => {
    if (view.startsWith('team:')) return list.filter((c) => c.status === 'open' && c.team === view.slice(5))
    return list.filter((c) => (views.find((v) => v.id === view) ?? views[0]).test(c, mine))
  }, [list, view, mine])
  const position = inView.findIndex((c) => c.id === currentId)
  const teams = useMemo(() => [...new Set(list.map((c) => c.team))], [list])
  const waiting = useMemo(
    () => list
      .filter((c) => c.status === 'open' && c.waitingMins !== null)
      .map((c) => ({ c, left: replyTarget[c.channel] - (c.waitingMins ?? 0) }))
      .sort((a, b) => a.left - b.left),
    [list],
  )

  const patch = (id: string, change: Partial<SupportConversationRecord>) =>
    setList((all) => all.map((c) => (c.id === id ? { ...c, ...change } : c)))
  const append = (id: string, item: SupportThreadItem, change: Partial<SupportConversationRecord> = {}) => {
    setFresh((f) => [...f, item.id])
    setList((all) => all.map((c) => (c.id === id ? { ...c, ...change, thread: [...c.thread, item] } : c)))
  }
  const nextId = (prefix: string) => `${prefix}${++seq.current}`
  const open = (id: string, quick = false) => {
    instant.current = quick
    setCurrentId(id)
    setTyping('')
    patch(id, { unread: false })
  }
  const step = (delta: number) => {
    if (!inView.length) return
    const i = position < 0 ? (delta > 0 ? 0 : inView.length - 1) : Math.max(0, Math.min(inView.length - 1, position + delta))
    open(inView[i].id, true)
  }
  const goView = (id: string) => {
    setView(id)
    const next = (id.startsWith('team:') ? list.filter((c) => c.status === 'open' && c.team === id.slice(5)) : list.filter((c) => (views.find((v) => v.id === id) ?? views[0]).test(c, mine)))[0]
    if (next) open(next.id)
    else setCurrentId('')
  }

  useEffect(() => {
    const node = thread.current
    if (!node) return
    if (!instant.current && !reduced && typeof node.scrollTo === 'function') node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' })
    else node.scrollTop = node.scrollHeight
  }, [currentId, active?.thread.length, typing, reduced])

  useEffect(() => {
    if (focusTick) area.current?.focus()
  }, [focusTick])

  useEffect(() => {
    if (help) helpClose.current?.focus()
    else helpOpener.current?.focus?.()
  }, [help])

  const resolve = () => {
    if (!active) return
    const closing = active.status !== 'closed'
    patch(active.id, { status: closing ? 'closed' : 'open' })
    setAnnounce(closing ? `Closed ${active.subject}` : `Reopened ${active.subject}`)
    onResolve?.(closing)
    if (closing && view !== 'closed') {
      const rest = inView.filter((c) => c.id !== active.id)
      const nxt = rest[Math.min(Math.max(position, 0), rest.length - 1)]
      if (nxt) open(nxt.id, true)
    }
  }
  const snooze = (label: string) => {
    if (!active) return
    patch(active.id, { status: 'snoozed', waitingMins: null })
    setAnnounce(`Snoozed until ${label}`)
    const rest = inView.filter((c) => c.id !== active.id)
    const nxt = rest[Math.min(Math.max(position, 0), rest.length - 1)]
    if (nxt) open(nxt.id, true)
  }
  const assign = (id: string | null) => {
    if (!active) return
    patch(active.id, { assignee: id })
    const who = agents.find((a) => a.id === id)
    setAnnounce(id ? `Assigned to ${id === mine ? 'you' : who?.name ?? id}` : 'Unassigned')
  }

  const canSend = mode === 'note' ? !!draft.trim() : !!(draft.trim() || files.length || article)
  const send = (close = false) => {
    if (!active || !canSend || active.status === 'closed') return
    const time = clock()
    if (mode === 'note') {
      append(active.id, { kind: 'note', id: nextId('n'), author: me?.name ?? 'You', text: draft.trim(), time })
      setAnnounce('Internal note added')
    } else {
      const text = draft.trim() || (article ? 'Here is an article that should help.' : 'Sharing a file.')
      append(active.id, { kind: 'message', id: nextId('m'), from: 'agent', author: 'You', text, time, file: files[0], article: article || undefined }, { waitingMins: null, unread: false })
      setAnnounce('Reply sent')
      onSend?.(text)
      const script = active.replies ?? []
      const done = replyAt.current[active.id] ?? 0
      if (!close && done < script.length) {
        const id = active.id
        replyAt.current[id] = done + 1
        setTyping(id)
        later(() => {
          setTyping('')
          append(id, { kind: 'message', id: nextId('c'), from: 'customer', author: customerOf(active.customerId)?.name ?? 'Customer', text: script[done], time: clock() }, { waitingMins: 1 })
        }, 1600)
      }
      if (close) {
        patch(active.id, { status: 'closed' })
        onResolve?.(true)
      }
    }
    setDraft('')
    setFiles([])
    setArticle('')
  }

  const showSaved = mode === 'reply' && /^\/\S*$/.test(draft)
  const matches = showSaved ? savedReplies.filter((r) => r.title.toLowerCase().includes(draft.slice(1).toLowerCase())) : []
  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(e.shiftKey) }
    else if (e.key === 'Enter' && showSaved && matches[0]) { e.preventDefault(); setDraft(matches[0].text) }
  }
  const focusComposer = (next: 'reply' | 'note') => { setMode(next); setFocusTick((n) => n + 1) }

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
    const k = e.key
    if (k === 'j') step(1)
    else if (k === 'k') step(-1)
    else if (k === 'r') { e.preventDefault(); focusComposer('reply') }
    else if (k === 'n') { e.preventDefault(); focusComposer('note') }
    else if (k === 'e') resolve()
    else if (k === 's') snooze('tomorrow 9:00')
    else if (k === 'a') assign(mine)
    else if (k === '?') { helpOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setHelp(true) }
  }

  const renderItem = (item: SupportThreadItem) => {
    const cust = customer
    const lift = fresh.includes(item.id) && !reduced
    const props = { initial: lift ? { opacity: 0, y: 6 } : false, animate: { opacity: 1, y: 0 }, transition: transitions.spring } as const
    if (item.kind === 'event') return <motion.li key={item.id} className={styles.event} {...props}>{item.text}</motion.li>
    if (item.kind === 'note') {
      return (
        <motion.li key={item.id} className={cx(styles.row, styles.theirs)} {...props}>
          <img className={styles.avatar} src={v2Avatar(item.author)} alt="" width={20} height={20} />
          <div className={styles.noteCard}>
            <div className={styles.noteHead}>
              <span className={styles.author}>{item.author}</span>
              <span className={styles.noteTag}>Internal note</span>
              <span className={styles.time}>{item.time}</span>
            </div>
            <p className={styles.noteText}>{item.text.split(/(@\w+)/).map((part, i) => (part.startsWith('@') ? <span key={i} className={styles.mention}>{part}</span> : part))}</p>
          </div>
        </motion.li>
      )
    }
    const mineMsg = item.from === 'agent'
    return (
      <motion.li key={item.id} className={cx(styles.row, mineMsg ? styles.mine : styles.theirs)} {...props}>
        {!mineMsg && <img className={styles.avatar} src={v2Avatar(item.author)} alt="" width={20} height={20} />}
        <div className={styles.messageCol}>
          <div className={styles.meta}><span className={styles.author}>{item.author}</span><span className={styles.time}>{item.time}</span></div>
          <p className={cx(styles.bubble, mineMsg && styles.bubbleMine)}>{item.text}</p>
          {item.file && <span className={styles.file}><Paperclip size={12} aria-hidden /><span className={styles.fileName}>{item.file.name}</span><span className={styles.time}>{item.file.size}</span></span>}
          {item.article && <span className={styles.articleCard}><BookOpen size={12} aria-hidden />{item.article}</span>}
          {item.seen && <span className={styles.seen}>{item.seen}</span>}
        </div>
        {!mineMsg && cust && <span className={styles.srOnly}>from {cust.name}</span>}
      </motion.li>
    )
  }

  const panel = customer ? (
    <div className={styles.customer}>
      <div className={styles.customerHead}>
        <img className={styles.portrait} src={v2Avatar(customer.name)} alt="" width={48} height={48} />
        <div><p className={styles.customerName}>{customer.name}</p><p className={styles.muted}>{customer.company}</p></div>
      </div>
      <SegmentedControl label="Customer panel" value={tab} onValueChange={setTab} options={[{ value: 'details', label: 'Details' }, { value: 'activity', label: 'Activity' }]} />
      {tab === 'details' ? (
        <dl className={styles.facts}>
          <div><dt>Email</dt><dd><span className={styles.break}>{customer.email}</span><CopyButton value={customer.email} iconOnly variant="plain" label={`Copy ${firstName(customer.name)}'s email`} /></dd></div>
          <div><dt>Plan</dt><dd>{customer.plan}, {customer.seats} seats</dd></div>
          <div><dt>Local time</dt><dd>{customer.localTime}</dd></div>
          <div><dt>Browser</dt><dd>{customer.browser}</dd></div>
          {customer.issue && <div><dt>Linked issue</dt><dd>{customer.issue}</dd></div>}
          {customer.note && <div><dt>Note</dt><dd>{customer.note}</dd></div>}
          <div>
            <dt>Previous conversations</dt>
            <dd>{customer.past.length ? <ul className={styles.plain}>{customer.past.map((p) => <li key={p.id}><span>{p.subject}</span><span className={styles.muted}>{p.when}</span></li>)}</ul> : 'None yet'}</dd>
          </div>
        </dl>
      ) : (
        <ol className={styles.timeline} aria-label="Activity">
          {customer.activity.length ? customer.activity.map((a) => <li key={a.id}><span>{a.text}</span><span className={styles.muted}>{a.when}</span></li>) : <li className={styles.muted}>No activity yet.</li>}
        </ol>
      )}
    </div>
  ) : null

  const assigneeLabel = active?.assignee ? (active.assignee === mine ? 'You' : firstName(agents.find((a) => a.id === active.assignee)?.name ?? 'Assigned')) : 'Unassigned'
  const closed = active?.status === 'closed'

  return (
    <div className={cx(styles.screen, className)} onKeyDown={onKey}>
      <ScreenShell
        label={`${workspace} support`}
        panel={panel}
        panelLabel="Customer"
        sidebar={(collapse) => (
          <>
            <div className={styles.brandRow}>
              <span className={styles.brand}><span className={styles.logo} aria-hidden /> {workspace}</span>
              {collapse}
            </div>
            <nav aria-label="Views">
              <ul className={styles.plain}>
                {views.map((v) => {
                  const n = list.filter((c) => v.test(c, mine)).length
                  return (
                    <li key={v.id}>
                      <button type="button" className={cx(styles.navItem, view === v.id && styles.navActive)} aria-current={view === v.id ? 'page' : undefined} onClick={() => goView(v.id)}>
                        {v.icon}<span className={styles.grow}>{v.label}</span>{v.count && <span className={styles.count}>{n}</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </nav>
            <div>
              <button type="button" className={styles.sectionToggle} aria-expanded={teamsOpen} onClick={() => setTeamsOpen((v) => !v)}>
                <Users size={14} aria-hidden /><span className={styles.grow}>Team queues</span><ChevronRight size={12} className={cx(styles.chev, teamsOpen && styles.chevOpen)} aria-hidden />
              </button>
              {teamsOpen && (
                <ul className={styles.plain}>
                  {teams.map((t) => (
                    <li key={t}><button type="button" className={cx(styles.navItem, view === `team:${t}` && styles.navActive)} onClick={() => goView(`team:${t}`)}><LayoutGrid size={14} aria-hidden /><span className={styles.grow}>{t}</span></button></li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <button type="button" className={styles.sectionToggle} aria-expanded={waitingOpen} onClick={() => setWaitingOpen((v) => !v)}>
                <Clock size={14} aria-hidden /><span className={styles.grow}>Waiting on you</span><ChevronDown size={12} className={cx(styles.chev, !waitingOpen && styles.chevClosed)} aria-hidden />
              </button>
              {waitingOpen && (
                <ul className={styles.plain} aria-label="Waiting on you">
                  {waiting.map(({ c, left }) => {
                    const name = customerOf(c.customerId)?.name ?? c.subject
                    const late = left < 0
                    const label = late ? `${span(-left)} late` : `${span(left)} left`
                    return (
                      <li key={c.id}>
                        <button type="button" className={cx(styles.waitRow, currentId === c.id && styles.navActive)} aria-current={c.id === currentId ? 'true' : undefined} onClick={() => open(c.id)}>
                          <img className={styles.avatar} src={v2Avatar(name)} alt="" width={16} height={16} />
                          <span className={cx(styles.grow, c.unread && styles.unread)}>{name}</span>
                          <span className={cx(styles.left, late && styles.late, !late && left <= 5 && styles.soon)}>{label}</span>
                          <span className={styles.srOnly}>{`, ${c.subject}${c.unread ? ', unread' : ''}`}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
            <div className={styles.account}>
              <img className={styles.avatar} src={v2Avatar(me?.name ?? 'Jordan Reyes')} alt="" width={24} height={24} />
              <span className={styles.grow}><span className={styles.accountName}>{me?.name}</span><span className={styles.muted}>{me?.role === 'Available' || !me ? 'Available' : me.role}</span></span>
            </div>
          </>
        )}
        main={({ panelToggle, sidebarReopen }) => (
          <>
            <header className={styles.header}>
              {sidebarReopen}
              <h2 className={styles.headTitle}>{customer ? <>{customer.name}<span className={styles.company}> {customer.company}</span></> : 'No conversation'}</h2>
              <div className={styles.headActions}>
                <button type="button" className={styles.navButton} aria-label="Previous conversation" disabled={position <= 0} onClick={() => step(-1)}><ChevronUp size={14} aria-hidden /></button>
                <button type="button" className={styles.navButton} aria-label="Next conversation" disabled={position < 0 || position >= inView.length - 1} onClick={() => step(1)}><ChevronDown size={14} aria-hidden /></button>
                {active && (
                  <>
                    <DropdownMenu
                      label={assigneeLabel}
                      icon={<img className={styles.avatar} src={v2Avatar(agents.find((a) => a.id === active.assignee)?.name ?? 'Unassigned')} alt="" width={16} height={16} />}
                      items={[
                        ...agents.map((a) => ({ label: a.id === mine ? 'You' : a.name, onSelect: () => assign(a.id) })),
                        { label: 'Unassigned', onSelect: () => assign(null), separatorBefore: true },
                      ]}
                    />
                    <DropdownMenu
                      label="Snooze"
                      icon={<Clock size={14} />}
                      items={[
                        { label: 'In 1 hour', onSelect: () => snooze('in 1 hour') },
                        { label: 'Tomorrow, 9:00', onSelect: () => snooze('tomorrow 9:00') },
                        { label: 'Next week', onSelect: () => snooze('next week') },
                      ]}
                    />
                    <Button size="sm" variant={closed ? 'secondary' : 'primary'} onClick={resolve}>{closed ? 'Reopen' : <><Check size={14} aria-hidden /> Close</>}</Button>
                  </>
                )}
                {panelToggle}
              </div>
            </header>
            {active && customer ? (
              <>
                <div className={styles.thread} ref={thread} tabIndex={0} aria-label="Conversation thread">
                  <motion.div key={active.id} className={styles.threadInner} initial={instant.current || reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                    <div className={styles.titleRow}>
                      <h3 className={styles.subject}>{active.subject}</h3>
                      {active.waitingMins !== null && <span className={cx(styles.pill, styles.pillWait)}><Clock size={11} aria-hidden /> Waiting {span(active.waitingMins)}</span>}
                      {active.priority && <span className={cx(styles.pill, styles.pillPriority)}><Flag size={11} aria-hidden /> Priority</span>}
                      {active.status !== 'open' && <span className={styles.pill}>{active.status === 'closed' ? 'Closed' : 'Snoozed'}</span>}
                    </div>
                    <ol className={styles.items} aria-label="Messages">
                      {active.thread.map(renderItem)}
                      {typing === active.id && (
                        <li className={cx(styles.row, styles.theirs)} role="status">
                          <img className={styles.avatar} src={v2Avatar(customer.name)} alt="" width={20} height={20} />
                          <span className={cx(styles.bubble, styles.typing)}><span className={styles.dots} aria-hidden><i /><i /><i /></span><span className={styles.srOnly}>{firstName(customer.name)} is typing</span></span>
                        </li>
                      )}
                    </ol>
                  </motion.div>
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  {closed ? (
                    <motion.div key="closed" className={styles.closedNotice} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                      <span>This conversation is closed.</span>
                      <Button size="sm" variant="secondary" onClick={resolve}>Reopen</Button>
                    </motion.div>
                  ) : (
                    <motion.form key="composer" className={cx(styles.composer, mode === 'note' && styles.composerNote)} onSubmit={(e) => { e.preventDefault(); send() }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                      <div className={styles.modeRow}>
                        <SegmentedControl label="Composer mode" value={mode} onValueChange={(v) => setMode(v as 'reply' | 'note')} options={[{ value: 'reply', label: 'Reply' }, { value: 'note', label: 'Note' }]} />
                      </div>
                      <textarea
                        ref={area}
                        className={styles.textarea}
                        rows={2}
                        aria-label={mode === 'note' ? 'Internal note' : 'Reply'}
                        placeholder={mode === 'note' ? 'Write a note only your team can see' : `Reply to ${firstName(customer.name)}, or type / for saved replies`}
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        onKeyDown={onComposerKey}
                      />
                      {showSaved && matches.length > 0 && (
                        <ul className={cx(styles.plain, styles.suggest)} aria-label="Saved replies">
                          {matches.map((r) => <li key={r.id}><button type="button" onClick={() => { setDraft(r.text); area.current?.focus() }}>{r.title}</button></li>)}
                        </ul>
                      )}
                      {(files.length > 0 || article) && (
                        <div className={styles.chips}>
                          {files.map((f) => <span key={f.name} className={styles.chip}><Paperclip size={12} aria-hidden />{f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((all) => all.filter((x) => x !== f))}><X size={12} aria-hidden /></button></span>)}
                          {article && <span className={styles.chip}><BookOpen size={12} aria-hidden />{article}<button type="button" aria-label="Remove article" onClick={() => setArticle('')}><X size={12} aria-hidden /></button></span>}
                        </div>
                      )}
                      <div className={styles.toolbar}>
                        {mode === 'reply' && (
                          <>
                            <Popover open={savedOpen} onOpenChange={setSavedOpen}>
                              <PopoverTrigger asChild><button type="button" className={styles.tool}><Zap size={12} aria-hidden /> Saved replies</button></PopoverTrigger>
                              <PopoverContent aria-label="Saved replies" align="start">
                                <ul className={cx(styles.plain, styles.menuList)}>
                                  {savedReplies.map((r) => <li key={r.id}><button type="button" onClick={() => { setDraft(r.text); setSavedOpen(false); area.current?.focus() }}>{r.title}</button></li>)}
                                </ul>
                              </PopoverContent>
                            </Popover>
                            <Popover open={articleOpen} onOpenChange={setArticleOpen}>
                              <PopoverTrigger asChild><button type="button" className={styles.tool}><BookOpen size={12} aria-hidden /> Article</button></PopoverTrigger>
                              <PopoverContent aria-label="Articles" align="start">
                                <ul className={cx(styles.plain, styles.menuList)}>
                                  {articles.map((a) => <li key={a.id}><button type="button" onClick={() => { setArticle(a.title); setArticleOpen(false); area.current?.focus() }}>{a.title}</button></li>)}
                                </ul>
                              </PopoverContent>
                            </Popover>
                            <button type="button" className={styles.tool} aria-label="Attach a file" onClick={() => picker.current?.click()}><Paperclip size={12} aria-hidden /></button>
                            <input ref={picker} type="file" className={styles.srOnly} tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setFiles([{ name: f.name, size: `${Math.max(1, Math.round(f.size / 1024))} KB` }]); e.target.value = '' }} />
                          </>
                        )}
                        <span className={styles.grow} />
                        <Button type="submit" size="sm" disabled={!canSend}>{mode === 'note' ? 'Add note' : 'Send'}</Button>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </>
            ) : (
              <div className={styles.empty} role="status"><CornerDownRight size={16} aria-hidden /> No conversations in this view.</div>
            )}
          </>
        )}
      />
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
      <AnimatePresence>
        {help && (
          <motion.div className={styles.scrim} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter} onClick={() => setHelp(false)}>
            <motion.div
              role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className={styles.dialog}
              initial={reduced ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}
              onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setHelp(false) } }}
            >
              <div className={styles.dialogHead}><h3>Keyboard shortcuts</h3><button ref={helpClose} type="button" className={styles.navButton} aria-label="Close shortcuts" onClick={() => setHelp(false)}><X size={14} aria-hidden /></button></div>
              <dl className={styles.keys}>{shortcuts.map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}</dl>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export { Helpdesk as SupportConversation }
