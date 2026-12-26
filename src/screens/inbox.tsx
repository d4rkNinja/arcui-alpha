'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AtSign, Check, ChevronDown, ChevronRight, ChevronUp, CircleCheck, CircleDashed, Clock, Flag, Inbox as InboxIcon, Mail, MessageCircle, Search, Tag, Undo2, Users, X, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { cx } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Button } from '../components/actions/button/button'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Switch } from '../components/inputs/switch/switch'
import { DropdownMenu } from '../components/overlays/dropdown-menu/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { ScreenShell } from './helpdesk-shell'
import {
  sampleAgents, sampleConversations, sampleCustomers, sampleTags, savedReplies,
  type TriageAgent, type TriageConversation, type TriageCustomer, type TriageStatus, type TriageTag,
} from './inbox-data'
import styles from './inbox.module.css'

export type { TriageAgent, TriageConversation, TriageCustomer, TriageTag } from './inbox-data'

export interface InboxProps {
  /** Starting conversations. Defaults to the Fieldnote sample. */
  defaultConversations?: TriageConversation[]
  /** Customers referenced by conversations. */
  customers?: TriageCustomer[]
  /** Teammates in the assign menu and the sidebar team list. The first one is the current agent unless currentAgent is set. */
  agents?: TriageAgent[]
  /** Tags with a tone, shown in the sidebar and the conversation header. */
  tags?: TriageTag[]
  /** Agent id of the person using the inbox. */
  currentAgent?: string
  /** Workspace name in the sidebar switcher. */
  workspace?: string
  /** Called with the full list after every triage action, reply or undo. */
  onConversationsChange?: (conversations: TriageConversation[]) => void
  /** Class on the root, which fills its parent's height. */
  className?: string
}

type Filter = 'all' | 'unread' | 'due'
type Sort = 'newest' | 'oldest' | 'due'

const age = (m: number) => (m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`)
const first = (n: string) => n.split(' ')[0]
const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const isTyping = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"], [role="switch"]')

const shortcuts: Array<[string, string]> = [
  ['J / K', 'Next or previous conversation'],
  ['E', 'Resolve, or reopen from Snoozed and Resolved'],
  ['H', 'Snooze until tomorrow at 9:00 AM'],
  ['A', 'Assign to you'],
  ['X', 'Check the open conversation'],
  ['R / N', 'Write a reply or an internal note'],
  ['Ctrl + Enter', 'Send the reply or note'],
  ['/', 'Search conversations'],
  ['Escape', 'Clear checked rows'],
]

/** A support inbox where a team assigns, snoozes, resolves and replies to conversations, with undo and keyboard triage. */
export function Inbox({
  defaultConversations = sampleConversations, customers = sampleCustomers, agents = sampleAgents, tags = sampleTags,
  currentAgent, workspace = 'Fieldnote', onConversationsChange, className,
}: InboxProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const me = agents.find((a) => a.id === currentAgent) ?? agents[0]
  const mine = me?.id ?? ''
  const [list, setList] = useState(defaultConversations)
  const [view, setView] = useState('inbox')
  const [currentId, setCurrentId] = useState(defaultConversations[0]?.id ?? '')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('newest')
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState<string[]>([])
  const [mode, setMode] = useState<'reply' | 'note'>('reply')
  const [draft, setDraft] = useState('')
  const [undo, setUndo] = useState<{ label: string; before: TriageConversation[] } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [online, setOnline] = useState(true)
  const [labelsOpen, setLabelsOpen] = useState(true)
  const [teamOpen, setTeamOpen] = useState(false)
  const [help, setHelp] = useState(false)
  const [showThread, setShowThread] = useState(true)
  const [refunded, setRefunded] = useState<string[]>([])
  const [savedOpen, setSavedOpen] = useState(false)
  const [focusTick, setFocusTick] = useState(0)
  const seq = useRef(0)
  const area = useRef<HTMLTextAreaElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const thread = useRef<HTMLDivElement>(null)
  const helpOpener = useRef<HTMLElement | null>(null)
  const helpClose = useRef<HTMLButtonElement>(null)
  const skipFirst = useRef(true)

  const customerOf = (id: string) => customers.find((c) => c.id === id)
  const toneOf = (name: string) => tags.find((t) => t.name === name)?.tone ?? 'neutral'
  useEffect(() => {
    if (skipFirst.current) { skipFirst.current = false; return }
    onConversationsChange?.(list)
  }, [list, onConversationsChange])

  const base = (v: string) => {
    if (v === 'inbox') return list.filter((c) => c.status === 'open')
    if (v === 'mine') return list.filter((c) => c.status === 'open' && c.assignee === mine)
    if (v === 'unassigned') return list.filter((c) => c.status === 'open' && !c.assignee)
    if (v === 'snoozed') return list.filter((c) => c.status === 'snoozed')
    if (v === 'resolved') return list.filter((c) => c.status === 'resolved')
    if (v.startsWith('tag:')) return list.filter((c) => c.status === 'open' && c.tags.includes(v.slice(4)))
    if (v.startsWith('agent:')) return list.filter((c) => c.status === 'open' && c.assignee === v.slice(6))
    return list
  }
  const inBase = base(view)
  const counts = {
    all: inBase.length,
    unread: inBase.filter((c) => c.unread).length,
    due: inBase.filter((c) => c.dueMins !== null && c.dueMins <= 30).length,
  }
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const out = inBase.filter((c) => (filter === 'unread' ? c.unread : filter === 'due' ? c.dueMins !== null && c.dueMins <= 30 : true)
      && (!q || c.subject.toLowerCase().includes(q) || (customers.find((x) => x.id === c.customerId)?.name ?? '').toLowerCase().includes(q)))
    return [...out].sort((a, b) => (sort === 'newest' ? a.ageMins - b.ageMins : sort === 'oldest' ? b.ageMins - a.ageMins : (a.dueMins ?? 9999) - (b.dueMins ?? 9999)))
  }, [inBase, filter, query, sort, customers])
  const active = list.find((c) => c.id === currentId)
  const customer = active ? customerOf(active.customerId) : undefined
  const position = rows.findIndex((c) => c.id === currentId)

  useEffect(() => {
    const node = thread.current
    if (node) node.scrollTop = 0
  }, [currentId])
  useEffect(() => { if (focusTick) area.current?.focus() }, [focusTick])
  useEffect(() => {
    if (help) helpClose.current?.focus()
    else helpOpener.current?.focus?.()
  }, [help])

  const select = (id: string) => {
    setCurrentId(id)
    setShowThread(true)
    setList((all) => all.map((c) => (c.id === id && c.unread ? { ...c, unread: false } : c)))
  }
  const step = (d: number) => {
    if (!rows.length) return
    const i = position < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, position + d))
    select(rows[i].id)
  }
  const goView = (v: string) => {
    setView(v); setFilter('all'); setChecked([]); setQuery('')
    const head = base(v)[0]
    if (head) select(head.id)
  }

  const commit = (label: string, ids: string[], change: (c: TriageConversation) => TriageConversation, advance = true) => {
    if (!ids.length) return
    setList((all) => all.map((c) => (ids.includes(c.id) ? change(c) : c)))
    setUndo({ label, before: list })
    setChecked([])
    setAnnounce(label)
    later(() => setUndo(null), 7000)
    if (advance && ids.includes(currentId)) {
      const survivors = rows.filter((r) => !ids.includes(r.id))
      const nxt = survivors[Math.min(Math.max(position, 0), survivors.length - 1)]
      if (nxt) setCurrentId(nxt.id)
    }
  }
  const targets = () => (checked.length ? checked : active ? [active.id] : [])
  const noun = (n: number) => `${n} conversation${n === 1 ? '' : 's'}`
  const resolve = () => {
    const ids = targets()
    if (!ids.length) return
    const reopen = list.find((c) => c.id === ids[0])?.status !== 'open'
    commit(reopen ? `Reopened ${noun(ids.length)}` : `Resolved ${noun(ids.length)}`, ids, (c) => ({ ...c, status: (reopen ? 'open' : 'resolved') as TriageStatus, unread: false }))
  }
  const snooze = () => commit(`Snoozed ${noun(targets().length)} until tomorrow at 9:00 AM`, targets(), (c) => ({ ...c, status: 'snoozed' }))
  const assign = (id: string | null) => {
    const ids = targets()
    if (!ids.length) return
    commit(id ? `Assigned ${noun(ids.length)} to ${id === mine ? 'you' : agents.find((a) => a.id === id)?.name ?? id}` : `Unassigned ${noun(ids.length)}`, ids, (c) => ({ ...c, assignee: id }), false)
  }
  const undoLast = () => {
    if (!undo) return
    setList(undo.before)
    setAnnounce(`Undid: ${undo.label}`)
    setUndo(null)
  }
  const toggleCheck = (id: string, on: boolean) => setChecked((c) => (on ? [...c, id] : c.filter((x) => x !== id)))

  const send = () => {
    if (!active || !draft.trim()) return
    const id = `${active.id}-s${++seq.current}`
    const note = mode === 'note'
    setList((all) => all.map((c) => (c.id === active.id ? { ...c, dueMins: note ? c.dueMins : null, unread: false, messages: [...c.messages, { id, from: note ? 'note' : 'agent', author: me?.name ?? 'You', text: draft.trim(), time: clock() }] } : c)))
    setAnnounce(note ? 'Internal note added' : 'Reply sent')
    setDraft('')
  }
  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() }
  }
  const focusComposer = (m: 'reply' | 'note') => { setMode(m); setShowThread(true); setFocusTick((n) => n + 1) }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && checked.length && !help) { setChecked([]); return }
    if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return
    const k = e.key
    if (k === 'j') { e.preventDefault(); step(1) }
    else if (k === 'k') { e.preventDefault(); step(-1) }
    else if (k === 'e') resolve()
    else if (k === 'h') snooze()
    else if (k === 'a') assign(mine)
    else if (k === 'x') { if (active) toggleCheck(active.id, !checked.includes(active.id)) }
    else if (k === 'r') { e.preventDefault(); focusComposer('reply') }
    else if (k === 'n') { e.preventDefault(); focusComposer('note') }
    else if (k === '/') { e.preventDefault(); search.current?.focus() }
    else if (k === '?') { helpOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setHelp(true) }
  }

  const nav: Array<{ id: string; label: string; icon: ReactNode; n?: number }> = [
    { id: 'inbox', label: 'Inbox', icon: <InboxIcon size={14} aria-hidden />, n: list.filter((c) => c.status === 'open').length },
    { id: 'mine', label: 'Assigned to me', icon: <AtSign size={14} aria-hidden />, n: list.filter((c) => c.status === 'open' && c.assignee === mine).length },
    { id: 'unassigned', label: 'Unassigned', icon: <CircleDashed size={14} aria-hidden />, n: list.filter((c) => c.status === 'open' && !c.assignee).length },
    { id: 'snoozed', label: 'Snoozed', icon: <Clock size={14} aria-hidden />, n: list.filter((c) => c.status === 'snoozed').length },
    { id: 'resolved', label: 'Resolved', icon: <CircleCheck size={14} aria-hidden /> },
  ]

  const panel = customer && active ? (
    <div className={styles.customer}>
      <div className={styles.custHead}>
        <img className={styles.avatar} src={v2Avatar(customer.name)} alt="" width={40} height={40} />
        <div><p className={styles.custName}>{customer.name}</p><p className={styles.muted}>{customer.email}</p></div>
      </div>
      <dl className={styles.facts}>
        <div><dt>Company</dt><dd>{customer.company}, {customer.seats} seats</dd></div>
        <div><dt>Local time</dt><dd>{customer.localTime}</dd></div>
        <div><dt>Billing</dt><dd>{customer.plan}, ${customer.mrr} a month, {customer.invoices} invoices</dd></div>
        <div><dt>Priority</dt><dd>{active.urgent ? 'Urgent' : 'Normal'}</dd></div>
        <div><dt>Tags</dt><dd className={styles.tagRow}>{active.tags.length ? active.tags.map((t) => <span key={t} className={cx(styles.tag, styles[`tone_${toneOf(t)}`])}>{t}</span>) : 'None'}</dd></div>
        {customer.issue && <div><dt>Linked issue</dt><dd>{customer.issue}</dd></div>}
        <div><dt>Past conversations</dt><dd><ul className={styles.plain}>{customer.past.map((p) => <li key={p}>{p}</li>)}</ul></dd></div>
      </dl>
      {customer.duplicateCharge && (
        <div className={styles.refund}>
          <p>{customer.duplicateCharge}</p>
          <Button size="sm" variant="secondary" disabled={refunded.includes(customer.id)} onClick={() => { setRefunded((r) => [...r, customer.id]); setAnnounce('Refund requested (sample)') }}>{refunded.includes(customer.id) ? 'Refund requested' : 'Refund duplicate'}</Button>
        </div>
      )}
    </div>
  ) : null

  const lift = reduced ? false : ({ opacity: 0, y: 6 } as const)

  return (
    <div className={cx(styles.screen, className)} onKeyDown={onKey}>
      <ScreenShell
        label={`${workspace} support inbox`}
        panel={panel}
        panelLabel="Customer"
        sidebar={(collapse) => (
          <>
            <div className={styles.brandRow}>
              <span className={styles.brand}><span className={styles.logo} aria-hidden /> {workspace} support</span>
              {collapse}
            </div>
            <nav aria-label="Queues">
              <ul className={styles.plain}>
                {nav.map((n) => (
                  <li key={n.id}>
                    <button type="button" className={cx(styles.navItem, view === n.id && styles.navActive)} aria-current={view === n.id ? 'page' : undefined} onClick={() => goView(n.id)}>
                      {n.icon}<span className={styles.grow}>{n.label}</span>{n.n !== undefined && <span className={styles.num}>{n.n}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            <div>
              <button type="button" className={styles.section} aria-expanded={labelsOpen} onClick={() => setLabelsOpen((v) => !v)}>Labels <ChevronDown size={12} className={cx(styles.chev, !labelsOpen && styles.chevClosed)} aria-hidden /></button>
              {labelsOpen && (
                <ul className={styles.plain}>
                  {tags.map((t) => (
                    <li key={t.name}>
                      <button type="button" className={cx(styles.navItem, view === `tag:${t.name}` && styles.navActive)} onClick={() => goView(`tag:${t.name}`)}>
                        <Tag size={14} aria-hidden /><span className={styles.grow}>{t.name}</span><span className={styles.num}>{list.filter((c) => c.status === 'open' && c.tags.includes(t.name)).length}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <button type="button" className={styles.section} aria-expanded={teamOpen} onClick={() => setTeamOpen((v) => !v)}><Users size={14} aria-hidden /> Team <ChevronRight size={12} className={cx(styles.chev, teamOpen && styles.chevOpen)} aria-hidden /></button>
              {teamOpen && (
                <ul className={styles.plain}>
                  {agents.map((a) => {
                    const load = list.filter((c) => c.status === 'open' && c.assignee === a.id).length
                    return (
                      <li key={a.id}>
                        <button type="button" className={cx(styles.navItem, view === `agent:${a.id}` && styles.navActive)} onClick={() => goView(`agent:${a.id}`)} aria-label={`${a.name}, ${a.away ?? `${load} of ${a.capacity} open`}`}>
                          <img className={styles.avatarSm} src={v2Avatar(a.name)} alt="" width={16} height={16} />
                          <span className={styles.grow}>{first(a.name)}</span>
                          {a.away ? <span className={styles.muted}>{a.away}</span> : <span className={styles.load} aria-hidden><span style={{ width: `${Math.min(100, (load / a.capacity) * 100)}%` }} /></span>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
            <div className={styles.foot}>
              <label className={styles.avail}><span>{online ? 'Available' : 'Away'}</span><Switch aria-label="Available for conversations" checked={online} onCheckedChange={setOnline} /></label>
              <div className={styles.account}>
                <img className={styles.avatarSm} src={v2Avatar(me?.name ?? 'Hannah Walsh')} alt="" width={24} height={24} />
                <span><span className={styles.accountName}>{me?.name}</span><span className={styles.muted}>{me?.role}</span></span>
              </div>
            </div>
          </>
        )}
        main={({ panelToggle, sidebarReopen }) => (
          <div className={styles.split} data-pane={showThread ? 'thread' : 'list'}>
            <section className={styles.listPane} aria-label="Conversations">
              <div className={styles.listTop}>
                {sidebarReopen}
                {checked.length > 0 ? (
                  <div className={styles.bulk} role="toolbar" aria-label="Bulk actions">
                    <span className={styles.bulkCount}>{checked.length} selected</span>
                    <Button size="sm" variant="secondary" onClick={resolve}>Resolve</Button>
                    <Button size="sm" variant="ghost" onClick={snooze}>Snooze</Button>
                    <button type="button" className={styles.navButton} aria-label="Clear selection" onClick={() => setChecked([])}><X size={14} aria-hidden /></button>
                  </div>
                ) : (
                  <>
                    <label className={styles.search}>
                      <Search size={14} aria-hidden />
                      <input ref={search} type="search" placeholder="Search" aria-label="Search conversations" value={query} onChange={(e) => setQuery(e.target.value)} />
                    </label>
                    <DropdownMenu label={sort === 'newest' ? 'Newest' : sort === 'oldest' ? 'Oldest' : 'Due first'} items={[{ label: 'Newest', onSelect: () => setSort('newest') }, { label: 'Oldest', onSelect: () => setSort('oldest') }, { label: 'Due first', onSelect: () => setSort('due') }]} />
                  </>
                )}
              </div>
              <div className={styles.filters}>
                <SegmentedControl
                  label="Filter conversations"
                  fullWidth
                  value={filter}
                  onValueChange={(v) => setFilter(v as Filter)}
                  options={[
                    { value: 'all', label: 'All', accessory: <span className={styles.num}>{counts.all}</span> },
                    { value: 'unread', label: 'Unread', accessory: <span className={styles.num}>{counts.unread}</span> },
                    { value: 'due', label: 'Due soon', accessory: <span className={styles.num}>{counts.due}</span> },
                  ]}
                />
              </div>
              <ul className={styles.rows} aria-label="Conversation list">
                <AnimatePresence initial={false}>
                  {rows.map((c) => {
                    const cust = customerOf(c.customerId)
                    const on = c.id === currentId
                    return (
                      <motion.li key={c.id} layout={reduced ? false : 'position'} initial={lift} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }} transition={reduced ? transitions.instant : transitions.spring} className={cx(styles.item, on && styles.itemOn, checked.includes(c.id) && styles.itemChecked)}>
                        <span className={styles.check}><Checkbox aria-label={`Select ${c.subject}`} checked={checked.includes(c.id)} onCheckedChange={(v) => toggleCheck(c.id, v === true)} /></span>
                        <button type="button" className={styles.itemButton} aria-current={on ? 'true' : undefined} onClick={() => select(c.id)}>
                          <img className={styles.avatar} src={v2Avatar(cust?.name ?? c.customerId)} alt="" width={28} height={28} />
                          <span className={styles.itemText}>
                            <span className={styles.itemTop}><span className={cx(styles.itemName, c.unread && styles.unread)}>{cust?.name}</span><span className={styles.time}>{age(c.ageMins)}</span></span>
                            <span className={styles.subjectLine}>{c.subject}</span>
                          </span>
                          {c.unread && <span className={styles.srOnly}>, unread</span>}
                        </button>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
                {!rows.length && <li className={styles.empty} role="status">{view === 'inbox' && !query ? 'Inbox zero. Nice work.' : 'No conversations match.'}</li>}
              </ul>
              <AnimatePresence>
                {undo && (
                  <motion.div className={styles.toast} role="status" initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.spring}>
                    <span className={styles.grow}>{undo.label}</span>
                    <Button size="sm" variant="ghost" onClick={undoLast}><Undo2 size={14} aria-hidden /> Undo</Button>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>

            <section className={styles.threadPane} aria-label="Conversation">
              <header className={styles.header}>
                <button type="button" className={cx(styles.navButton, styles.back)} aria-label="Back to the list" onClick={() => setShowThread(false)}><ChevronRight size={14} className={styles.flip} aria-hidden /></button>
                <div className={styles.headNav}>
                  <button type="button" className={styles.navButton} aria-label="Previous conversation" disabled={position <= 0} onClick={() => step(-1)}><ChevronUp size={14} aria-hidden /></button>
                  <button type="button" className={styles.navButton} aria-label="Next conversation" disabled={position < 0 || position >= rows.length - 1} onClick={() => step(1)}><ChevronDown size={14} aria-hidden /></button>
                  <span className={styles.muted}>{position >= 0 ? `${position + 1} of ${rows.length}` : `${rows.length} shown`}</span>
                </div>
                <span className={styles.grow} />
                {active && (
                  <>
                    <DropdownMenu
                      label={active.assignee ? (active.assignee === mine ? 'You' : first(agents.find((a) => a.id === active.assignee)?.name ?? 'Assigned')) : 'Unassigned'}
                      icon={<img className={styles.avatarSm} src={v2Avatar(agents.find((a) => a.id === active.assignee)?.name ?? 'Unassigned')} alt="" width={16} height={16} />}
                      items={[...agents.map((a) => ({ label: a.id === mine ? 'You' : a.name, onSelect: () => assign(a.id) })), { label: 'Unassigned', onSelect: () => assign(null), separatorBefore: true }]}
                    />
                    <Button size="sm" variant="secondary" onClick={snooze}><Clock size={14} aria-hidden /> Snooze</Button>
                    <Button size="sm" variant={active.status === 'open' ? 'primary' : 'secondary'} onClick={resolve}>{active.status === 'open' ? <><Check size={14} aria-hidden /> Resolve</> : 'Reopen'}</Button>
                  </>
                )}
                {panelToggle}
              </header>
              {active && customer ? (
                <>
                  <div className={styles.thread} ref={thread} tabIndex={0} aria-label="Messages">
                    <motion.div key={active.id} className={styles.threadInner} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                      <h2 className={styles.subject}>{active.subject}</h2>
                      <div className={styles.badges}>
                        <span className={styles.badge}>{active.channel === 'email' ? <Mail size={12} aria-hidden /> : <MessageCircle size={12} aria-hidden />}{active.channel === 'email' ? 'Email' : 'Chat'}</span>
                        {active.urgent && <span className={cx(styles.badge, styles.urgent)}><Flag size={12} aria-hidden />Urgent</span>}
                        {active.tags.map((t) => <span key={t} className={cx(styles.badge, styles[`tone_${toneOf(t)}`])}><Tag size={12} aria-hidden />{t}</span>)}
                        {active.dueMins !== null && <span className={cx(styles.badge, styles.due)}><Clock size={12} aria-hidden />Reply in {age(active.dueMins)}</span>}
                      </div>
                      <ol className={styles.messages} aria-label="Conversation thread">
                        {active.messages.map((m) => m.from === 'event' ? (
                          <li key={m.id} className={styles.event}>{m.text} <span>{m.time.replace(/ (AM|PM)$/, '')}</span></li>
                        ) : (
                          <li key={m.id} className={cx(styles.msg, m.from === 'note' && styles.note)}>
                            <img className={styles.avatar} src={v2Avatar(m.author)} alt="" width={28} height={28} />
                            <div className={styles.msgBody}>
                              <div className={styles.msgHead}>
                                <span className={styles.author}>{m.author}</span>
                                {m.from === 'note' && <span className={styles.noteTag}>Internal note</span>}
                                <span className={styles.time}>{m.time}</span>
                              </div>
                              {m.text.split('\n\n').map((p, i) => <p key={i} className={styles.text}>{p}</p>)}
                            </div>
                          </li>
                        ))}
                      </ol>
                    </motion.div>
                  </div>
                  <form className={cx(styles.composer, mode === 'note' && styles.composerNote)} onSubmit={(e) => { e.preventDefault(); send() }}>
                    <div className={styles.composeTop}>
                      <SegmentedControl label="Composer mode" value={mode} onValueChange={(v) => setMode(v as 'reply' | 'note')} options={[{ value: 'reply', label: 'Reply' }, { value: 'note', label: 'Internal note' }]} />
                      {mode === 'reply' && <span className={styles.to}>To <span className={styles.link}>{customer.email}</span></span>}
                    </div>
                    <textarea ref={area} className={styles.textarea} rows={2} aria-label={mode === 'note' ? 'Internal note' : 'Reply'} placeholder={mode === 'note' ? 'Write a note only your team can see' : `Write a reply to ${first(customer.name)}`} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onComposerKey} />
                    <div className={styles.toolbar}>
                      {mode === 'reply' && (
                        <Popover open={savedOpen} onOpenChange={setSavedOpen}>
                          <PopoverTrigger asChild><button type="button" className={styles.tool}><Zap size={12} aria-hidden /> Saved reply <ChevronDown size={12} aria-hidden /></button></PopoverTrigger>
                          <PopoverContent aria-label="Saved replies" align="start">
                            <ul className={cx(styles.plain, styles.menuList)}>{savedReplies.map((r) => <li key={r.id}><button type="button" onClick={() => { setDraft(r.text); setSavedOpen(false); area.current?.focus() }}>{r.title}</button></li>)}</ul>
                          </PopoverContent>
                        </Popover>
                      )}
                      <span className={styles.grow} />
                      <span className={styles.hint} aria-hidden><kbd>Ctrl</kbd><kbd>Enter</kbd></span>
                      <Button type="submit" size="sm" disabled={!draft.trim()}>{mode === 'note' ? 'Add note' : 'Send'}</Button>
                    </div>
                  </form>
                </>
              ) : (
                <div className={styles.emptyThread} role="status">Select a conversation.</div>
              )}
            </section>
          </div>
        )}
      />
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
      <AnimatePresence>
        {help && (
          <motion.div className={styles.scrim} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter} onClick={() => setHelp(false)}>
            <motion.div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className={styles.dialog} initial={reduced ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setHelp(false) } }}>
              <div className={styles.dialogHead}><h3>Keyboard shortcuts</h3><button ref={helpClose} type="button" className={styles.navButton} aria-label="Close shortcuts" onClick={() => setHelp(false)}><X size={14} aria-hidden /></button></div>
              <dl className={styles.keys}>{shortcuts.map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}</dl>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export { Inbox as InboxScreen, Inbox as InboxTriage }
