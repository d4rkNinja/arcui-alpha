'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, BookOpen, Check, ChevronDown, ChevronUp, Clock, Flag, Keyboard, MessageCircle, Paperclip, Mail, UserRound, X, Zap } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { cx } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Button } from '../components/actions/button/button'
import { CopyButton } from '../components/actions/copy-button/copy-button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { DeskMenu } from './helpdesk-menu'
import {
  articles, replyTarget, sampleAgents, sampleConversations, sampleCustomers, savedReplies,
  type SupportAgent, type SupportConversationRecord, type SupportCustomer, type SupportThreadItem,
} from './helpdesk-data'
import styles from './helpdesk.module.css'

export type { SupportAgent, SupportConversationRecord, SupportCustomer, SupportThreadItem } from './helpdesk-data'

export interface HelpdeskProps {
  /** Called with the text of each reply you send (not notes). */
  onSend?: (message: string) => void
  /** Called when the open conversation is marked done (true) or reopened (false). */
  onResolve?: (resolved: boolean) => void
  /** Starting conversations. Defaults to the Tallow Lane mail order sample. */
  defaultConversations?: SupportConversationRecord[]
  /** Customers referenced by conversations. */
  customers?: SupportCustomer[]
  /** Teammates in the owner menu and note authors. The first one is you unless currentAgent is set. */
  agents?: SupportAgent[]
  /** Agent id of the person using the screen. */
  currentAgent?: string
  /** The conversation open on first render. Defaults to the first one. */
  defaultConversationId?: string
  /** Shop name in the page title. */
  workspace?: string
  /** Class on the root, which fills its parent's height. */
  className?: string
}

type View = { id: string; label: string; test: (c: SupportConversationRecord, me: string) => boolean }

const views: View[] = [
  { id: 'inbox', label: 'Yours', test: (c, me) => c.status === 'open' && c.assignee === me },
  { id: 'mentions', label: 'Mentions', test: (c) => c.status === 'open' && !!c.mention },
  { id: 'unassigned', label: 'Nobody yet', test: (c) => c.status === 'open' && !c.assignee },
  { id: 'all', label: 'Everything live', test: (c) => c.status === 'open' },
  { id: 'snoozed', label: 'Parked', test: (c) => c.status === 'snoozed' },
  { id: 'closed', label: 'Done', test: (c) => c.status === 'closed' },
]

const shortcuts: Array<[string, string]> = [
  ['J / K', 'Open the next or previous conversation'],
  ['R / N', 'Write a reply or a note for the desk'],
  ['/', 'List saved replies; Enter uses the first'],
  ['Ctrl + Enter', 'Send. Add Shift to send and mark done'],
  ['E', 'Mark the conversation done, or reopen it'],
  ['S', 'Park until tomorrow at 9:00'],
  ['A', 'Take the conversation yourself'],
  ['?', 'Show this list'],
  ['Escape', 'Close a list or this dialog'],
]

const span = (mins: number) => (mins < 60 ? `${mins}m` : `${Math.round(mins / 60)}h`)
const firstName = (name: string) => name.split(' ')[0]
const clock = () => new Date().toTimeString().slice(0, 5)
const NO_LIMIT = 1_000_000
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')

/** A mail order desk for a bookshop: a ranked queue with a vertical wait lane on each row, a ruled conversation log, a customer strip with owner and park menus, and a reply and note composer with a mark done button in its footer. */
export function Helpdesk({
  onSend, onResolve, defaultConversations = sampleConversations, customers = sampleCustomers, agents = sampleAgents,
  currentAgent, defaultConversationId, workspace = 'Tallow Lane', className,
}: HelpdeskProps) {
  const reduced = useReducedMotion()
  const cardId = `${useId()}-card`
  const later = useTimeout()
  const me = agents.find((a) => a.id === currentAgent) ?? agents[0]
  const [list, setList] = useState(defaultConversations)
  const [view, setView] = useState('inbox')
  const [currentId, setCurrentId] = useState(defaultConversationId ?? defaultConversations[0]?.id ?? '')
  const [pane, setPane] = useState<'list' | 'thread'>('thread')
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const [draft, setDraft] = useState('')
  const [files, setFiles] = useState<Array<{ name: string; size: string }>>([])
  const [article, setArticle] = useState('')
  const [typing, setTyping] = useState('')
  const [announce, setAnnounce] = useState('')
  const [fresh, setFresh] = useState<string[]>([])
  const [help, setHelp] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const [cardOpen, setCardOpen] = useState(false)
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
  const teams = useMemo(() => [...new Set(list.map((c) => c.team))], [list])
  const matchView = (c: SupportConversationRecord, id: string) =>
    id.startsWith('team:') ? c.status === 'open' && c.team === id.slice(5) : (views.find((v) => v.id === id) ?? views[0]).test(c, mine)
  const leftOf = (c: SupportConversationRecord) => (c.status === 'open' && c.waitingMins !== null ? replyTarget[c.channel] - c.waitingMins : NO_LIMIT)
  const inView = list.filter((c) => matchView(c, view)).sort((a, b) => leftOf(a) - leftOf(b))
  const position = inView.findIndex((c) => c.id === currentId)
  const viewLabel = view.startsWith('team:') ? `${view.slice(5)} desk` : (views.find((v) => v.id === view) ?? views[0]).label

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
    setPane('thread')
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
    const next = list.filter((c) => matchView(c, id))[0]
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
    setAnnounce(closing ? `Marked done: ${active.subject}` : `Reopened ${active.subject}`)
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
    setAnnounce(`Parked until ${label}`)
    const rest = inView.filter((c) => c.id !== active.id)
    const nxt = rest[Math.min(Math.max(position, 0), rest.length - 1)]
    if (nxt) open(nxt.id, true)
  }
  const assign = (id: string | null) => {
    if (!active) return
    patch(active.id, { assignee: id })
    const who = agents.find((a) => a.id === id)
    setAnnounce(id ? `Owner is now ${id === mine ? 'you' : who?.name ?? id}` : 'No owner')
  }

  const canSend = mode === 'note' ? !!draft.trim() : !!(draft.trim() || files.length || article)
  const send = (close = false) => {
    if (!active || !canSend || active.status === 'closed') return
    const time = clock()
    if (mode === 'note') {
      append(active.id, { kind: 'note', id: nextId('n'), author: me?.name ?? 'You', text: draft.trim(), time })
      setAnnounce('Note added for the desk')
    } else {
      const text = draft.trim() || (article ? 'This sheet should answer it.' : 'Sending a file.')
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
  const focusComposer = (next: 'reply' | 'note') => { setMode(next); setPane('thread'); setFocusTick((n) => n + 1) }

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
    const k = e.key
    if (k === 'j') step(1)
    else if (k === 'k') step(-1)
    else if (k === 'r') { e.preventDefault(); focusComposer('reply') }
    else if (k === 'n') { e.preventDefault(); focusComposer('note') }
    else if (k === 'e') resolve()
    else if (k === 's') snooze('tomorrow at 9:00')
    else if (k === 'a') assign(mine)
    else if (k === '?') { helpOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setHelp(true) }
  }

  const renderItem = (item: SupportThreadItem) => {
    const lift = fresh.includes(item.id) && !reduced
    const props = { initial: lift ? { opacity: 0, y: 6 } : false, animate: { opacity: 1, y: 0 }, transition: transitions.spring } as const
    if (item.kind === 'event') return <motion.li key={item.id} className={styles.event} {...props}>{item.text}</motion.li>
    const note = item.kind === 'note'
    const mineMsg = item.kind === 'message' && item.from === 'agent'
    return (
      <motion.li key={item.id} className={cx(styles.entry, note && styles.noteEntry, mineMsg && styles.ourEntry)} {...props}>
        <div className={styles.who}>
          <img className={styles.avatar} src={v2Avatar(item.author === 'You' ? me?.name ?? 'You' : item.author)} alt="" width={20} height={20} />
          <span className={styles.author}>{item.author}</span>
          <span className={styles.time}>{item.time}</span>
        </div>
        <div className={styles.what}>
          {note ? <span className={styles.noteTag}>Note for the desk</span> : null}
          <p className={styles.text}>{note ? item.text.split(/(@\w+)/).map((part, i) => (part.startsWith('@') ? <span key={i} className={styles.mention}>{part}</span> : part)) : item.text}</p>
          {item.kind === 'message' && item.file ? <span className={styles.file}><Paperclip size={12} aria-hidden /><span className={styles.fileName}>{item.file.name}</span><span className={styles.time}>{item.file.size}</span></span> : null}
          {item.kind === 'message' && item.article ? <span className={styles.articleCard}><BookOpen size={12} aria-hidden />{item.article}</span> : null}
          {item.kind === 'message' && item.seen ? <span className={styles.seen}>{item.seen}</span> : null}
        </div>
      </motion.li>
    )
  }

  const card = customer ? (
    <div className={styles.card} id={cardId}>
      <div className={styles.cardTop}>
        <img className={styles.portrait} src={v2Avatar(customer.name)} alt="" width={40} height={40} />
        <div><p className={styles.customerName}>{customer.name}</p><p className={styles.muted}>{customer.company}</p></div>
        <SegmentedControl label="Customer card" value={tab} onValueChange={setTab} options={[{ value: 'details', label: 'Details' }, { value: 'activity', label: 'Activity' }]} />
      </div>
      {tab === 'details' ? (
        <dl className={styles.facts}>
          <div><dt>Email</dt><dd><span className={styles.break}>{customer.email}</span><CopyButton value={customer.email} iconOnly variant="plain" label={`Copy ${firstName(customer.name)}'s email`} /></dd></div>
          <div><dt>Account</dt><dd>{customer.plan}, {customer.seats} orders this year</dd></div>
          <div><dt>Local time</dt><dd>{customer.localTime}</dd></div>
          <div><dt>Prefers</dt><dd>{customer.browser}</dd></div>
          {customer.issue ? <div><dt>Linked job</dt><dd>{customer.issue}</dd></div> : null}
          {customer.note ? <div><dt>Note</dt><dd>{customer.note}</dd></div> : null}
          <div>
            <dt>Earlier conversations</dt>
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

  const ownerLabel = active?.assignee ? (active.assignee === mine ? 'you' : firstName(agents.find((a) => a.id === active.assignee)?.name ?? 'someone')) : 'nobody'
  const closed = active?.status === 'closed'
  const fadeIn = reduced ? transitions.instant : transitions.enter
  const cardMotion = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: transitions.instant } : collapse

  return (
    <div className={cx(styles.root, className)} data-house data-pane={pane} role="region" aria-label={`${workspace} customer desk`} onKeyDown={onKey}>
      <section className={styles.queue} aria-label="Queue">
        <header className={styles.band}>
          <h1 className={styles.h1}>{workspace} customer desk</h1>
        </header>
        <div className={styles.queueTools}>
          <DeskMenu
            label={viewLabel}
            items={[
              ...views.map((v) => ({ label: `${v.label} (${list.filter((c) => v.test(c, mine)).length})`, current: view === v.id, onSelect: () => goView(v.id) })),
              ...teams.map((t, i) => ({ label: `${t} desk`, current: view === `team:${t}`, separatorBefore: i === 0, onSelect: () => goView(`team:${t}`) })),
            ]}
          />
          <span className={styles.muted}>{inView.length} {inView.length === 1 ? 'conversation' : 'conversations'}, most urgent first</span>
        </div>
        <ul className={styles.rows} aria-label="Conversations">
          {inView.map((c) => {
            const cust = customerOf(c.customerId)
            const waiting = c.status === 'open' && c.waitingMins !== null
            const left = waiting ? replyTarget[c.channel] - (c.waitingMins ?? 0) : 0
            const over = waiting && left < 0
            const used = waiting ? Math.min(1, (c.waitingMins ?? 0) / replyTarget[c.channel]) : 0
            return (
              <li key={c.id}>
                <button type="button" className={styles.row} aria-current={c.id === currentId ? 'true' : undefined} onClick={() => open(c.id)}>
                  {waiting ? (
                    <span className={styles.lane} aria-hidden="true">
                      <motion.span className={cx(styles.laneFill, over && styles.laneOver)} initial={false} animate={{ scaleY: used }} transition={reduced ? transitions.instant : transitions.spring} />
                    </span>
                  ) : null}
                  <span className={cx(styles.rowName, c.unread && styles.unread)}>{cust?.name ?? c.subject}</span>
                  <span className={cx(styles.rowDue, over && styles.over)}>{waiting ? (over ? `Over by ${span(-left)}` : `Due in ${span(left)}`) : c.status === 'open' ? 'Answered' : c.status === 'snoozed' ? 'Parked' : 'Done'}</span>
                  <span className={styles.rowSubject}>{c.subject}{c.unread ? <span className={styles.srOnly}>, unread</span> : null}</span>
                  <span className={styles.rowMeta}>
                    {c.channel === 'chat' ? <MessageCircle size={12} aria-hidden /> : <Mail size={12} aria-hidden />}
                    {c.team} desk
                  </span>
                </button>
              </li>
            )
          })}
          {!inView.length ? <li className={styles.empty} role="status">Nothing in this queue.</li> : null}
        </ul>
        <footer className={styles.foot}>
          <img className={styles.avatar} src={v2Avatar(me?.name ?? 'Ines Varga')} alt="" width={24} height={24} />
          <span className={styles.grow}><span className={styles.accountName}>{me?.name}</span><span className={styles.muted}>{me?.role}</span></span>
          <button type="button" className={styles.iconButton} aria-label="Keyboard shortcuts" onClick={(e) => { helpOpener.current = e.currentTarget; setHelp(true) }}><Keyboard size={14} aria-hidden /></button>
        </footer>
      </section>

      <section className={styles.convo} aria-label="Conversation">
        <header className={styles.band}>
          <button type="button" className={cx(styles.iconButton, styles.back)} aria-label="Back to the queue" onClick={() => setPane('list')}><ArrowLeft size={14} aria-hidden /></button>
          <h2 className={styles.headTitle}>{customer ? <>{customer.name}<span className={styles.company}> {customer.company}</span></> : 'No conversation'}</h2>
          <div className={styles.headActions}>
            <button type="button" className={styles.iconButton} aria-label="Previous conversation" disabled={position <= 0} onClick={() => step(-1)}><ChevronUp size={14} aria-hidden /></button>
            <button type="button" className={styles.iconButton} aria-label="Next conversation" disabled={position < 0 || position >= inView.length - 1} onClick={() => step(1)}><ChevronDown size={14} aria-hidden /></button>
          </div>
        </header>
        {active && customer ? (
          <div className={styles.cardWrap}>
            <div className={styles.strip}>
              <button type="button" className={styles.cardToggle} aria-expanded={cardOpen} aria-controls={cardId} onClick={() => setCardOpen((v) => !v)}>
                <ChevronDown size={14} className={cx(styles.chev, cardOpen && styles.chevOpen)} aria-hidden />Customer details
              </button>
              <div className={styles.stripActions}>
                <DeskMenu
                  label={`Owner: ${ownerLabel}`}
                  icon={<UserRound size={14} />}
                  align="end"
                  items={[
                    ...agents.map((a) => ({ label: a.id === mine ? 'You' : a.name, current: active.assignee === a.id, onSelect: () => assign(a.id) })),
                    { label: 'Nobody', onSelect: () => assign(null), separatorBefore: true },
                  ]}
                />
                <DeskMenu
                  label="Park"
                  icon={<Clock size={14} />}
                  align="end"
                  items={[
                    { label: 'For an hour', onSelect: () => snooze('in an hour') },
                    { label: 'Until tomorrow, 9:00', onSelect: () => snooze('tomorrow at 9:00') },
                    { label: 'Until next Monday', onSelect: () => snooze('next Monday') },
                  ]}
                />
              </div>
            </div>
            <AnimatePresence initial={false}>
              {cardOpen ? <motion.div key="card" className={styles.cardMotion} {...cardMotion}>{card}</motion.div> : null}
            </AnimatePresence>
          </div>
        ) : null}
        {active && customer ? (
          <>
            <div className={styles.thread} ref={thread} tabIndex={0} aria-label="Conversation log">
              <motion.div key={active.id} className={styles.threadInner} initial={instant.current || reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                <div className={styles.titleRow}>
                  <h3 className={styles.subject}>{active.subject}</h3>
                  {active.waitingMins !== null ? <span className={cx(styles.pill, styles.pillWait)}><Clock size={11} aria-hidden /> Unanswered for {span(active.waitingMins)}</span> : null}
                  {active.priority ? <span className={cx(styles.pill, styles.pillPriority)}><Flag size={11} aria-hidden /> Needs a same-hour answer</span> : null}
                  {active.status !== 'open' ? <span className={styles.pill}>{active.status === 'closed' ? 'Done' : 'Parked'}</span> : null}
                </div>
                <ol className={styles.items} aria-label="Messages">
                  {active.thread.map(renderItem)}
                  {typing === active.id ? (
                    <li className={styles.entry} role="status">
                      <div className={styles.who}>
                        <img className={styles.avatar} src={v2Avatar(customer.name)} alt="" width={20} height={20} />
                        <span className={styles.author}>{customer.name}</span>
                      </div>
                      <div className={styles.what}><span className={styles.dots} aria-hidden><i /><i /><i /></span><span className={styles.srOnly}>{firstName(customer.name)} is typing</span></div>
                    </li>
                  ) : null}
                </ol>
              </motion.div>
            </div>
            <AnimatePresence mode="wait" initial={false}>
              {closed ? (
                <motion.div key="closed" className={styles.closedNotice} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fadeIn}>
                  <span>This conversation is marked done.</span>
                  <Button size="sm" variant="secondary" onClick={resolve}>Reopen</Button>
                </motion.div>
              ) : (
                <motion.form key="composer" className={cx(styles.composer, mode === 'note' && styles.composerNote)} onSubmit={(e) => { e.preventDefault(); send() }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fadeIn}>
                  <div className={styles.modeRow}>
                    <SegmentedControl label="Composer mode" value={mode} onValueChange={(v) => setMode(v as 'reply' | 'note')} options={[{ value: 'reply', label: 'Reply' }, { value: 'note', label: 'Note' }]} />
                  </div>
                  <textarea
                    ref={area}
                    className={styles.textarea}
                    rows={2}
                    aria-label={mode === 'note' ? 'Note for the desk' : 'Reply'}
                    placeholder={mode === 'note' ? 'Write a note only the desk can see' : `Reply to ${firstName(customer.name)}, or type / for saved replies`}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={onComposerKey}
                  />
                  {showSaved && matches.length > 0 ? (
                    <ul className={cx(styles.plain, styles.suggest)} aria-label="Saved replies">
                      {matches.map((r) => <li key={r.id}><button type="button" onClick={() => { setDraft(r.text); area.current?.focus() }}>{r.title}</button></li>)}
                    </ul>
                  ) : null}
                  {files.length > 0 || article ? (
                    <div className={styles.chips}>
                      {files.map((f) => <span key={f.name} className={styles.chip}><Paperclip size={12} aria-hidden />{f.name}<button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles((all) => all.filter((x) => x !== f))}><X size={12} aria-hidden /></button></span>)}
                      {article ? <span className={styles.chip}><BookOpen size={12} aria-hidden />{article}<button type="button" aria-label="Remove sheet" onClick={() => setArticle('')}><X size={12} aria-hidden /></button></span> : null}
                    </div>
                  ) : null}
                  <div className={styles.toolbar}>
                    {mode === 'reply' ? (
                      <>
                        <Popover open={savedOpen} onOpenChange={setSavedOpen}>
                          <PopoverTrigger asChild><button type="button" className={styles.tool}><Zap size={12} aria-hidden /> Saved replies</button></PopoverTrigger>
                          <PopoverContent aria-label="Saved replies" align="start" data-house className={styles.pop}>
                            <ul className={cx(styles.plain, styles.menuList)}>
                              {savedReplies.map((r) => <li key={r.id}><button type="button" onClick={() => { setDraft(r.text); setSavedOpen(false); area.current?.focus() }}>{r.title}</button></li>)}
                            </ul>
                          </PopoverContent>
                        </Popover>
                        <Popover open={articleOpen} onOpenChange={setArticleOpen}>
                          <PopoverTrigger asChild><button type="button" className={styles.tool}><BookOpen size={12} aria-hidden /> Help sheet</button></PopoverTrigger>
                          <PopoverContent aria-label="Help sheets" align="start" data-house className={styles.pop}>
                            <ul className={cx(styles.plain, styles.menuList)}>
                              {articles.map((a) => <li key={a.id}><button type="button" onClick={() => { setArticle(a.title); setArticleOpen(false); area.current?.focus() }}>{a.title}</button></li>)}
                            </ul>
                          </PopoverContent>
                        </Popover>
                        <button type="button" className={styles.tool} aria-label="Attach a file" onClick={() => picker.current?.click()}><Paperclip size={12} aria-hidden /></button>
                        <input ref={picker} type="file" className={styles.srOnly} tabIndex={-1} aria-hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setFiles([{ name: f.name, size: `${Math.max(1, Math.round(f.size / 1024))} KB` }]); e.target.value = '' }} />
                      </>
                    ) : null}
                    <span className={styles.grow} />
                    <Button type="button" size="sm" variant="secondary" onClick={resolve}><Check size={14} aria-hidden /> Mark done</Button>
                    <Button type="submit" size="sm" disabled={!canSend}>{mode === 'note' ? 'Add note' : 'Send'}</Button>
                  </div>
                </motion.form>
              )}
            </AnimatePresence>
          </>
        ) : (
          <div className={styles.emptyThread} role="status">Choose a conversation from the queue.</div>
        )}
      </section>

      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
      <AnimatePresence>
        {help ? (
          <motion.div className={styles.scrim} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fadeIn} onClick={() => setHelp(false)}>
            <motion.div
              role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className={styles.dialog}
              initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fadeIn}
              onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setHelp(false) } }}
            >
              <div className={styles.dialogHead}><h3>Keyboard shortcuts</h3><button ref={helpClose} type="button" className={styles.iconButton} aria-label="Close shortcuts" onClick={() => setHelp(false)}><X size={14} aria-hidden /></button></div>
              <dl className={styles.keys}>{shortcuts.map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}</dl>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

export { Helpdesk as SupportConversation }
