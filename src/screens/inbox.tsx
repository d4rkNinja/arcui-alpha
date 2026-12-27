'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Check, ChevronDown, ChevronUp, Clock, Flag, Keyboard, Mail, MessageCircle, Search, Undo2, UserRound, X, Zap } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { cx } from '../utilities/cx'
import { Button } from '../components/actions/button/button'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import { Switch } from '../components/inputs/switch/switch'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { DeskMenu } from './helpdesk-menu'
import {
  sampleAgents, sampleConversations, sampleCustomers, sampleTags, savedReplies,
  type TriageAgent, type TriageConversation, type TriageCustomer, type TriageStatus, type TriageTag,
} from './inbox-data'
import styles from './inbox.module.css'

export type { TriageAgent, TriageConversation, TriageCustomer, TriageTag } from './inbox-data'

export interface InboxProps {
  /** Starting conversations. Defaults to the Tallow Lane buying sample. */
  defaultConversations?: TriageConversation[]
  /** People who offered books, referenced by conversations. */
  customers?: TriageCustomer[]
  /** Buyers in the owner menu and the buyer list. The first one is the current buyer unless currentAgent is set. */
  agents?: TriageAgent[]
  /** Tags with a tone, shown in the label list and on each offer. */
  tags?: TriageTag[]
  /** Agent id of the person using the inbox. */
  currentAgent?: string
  /** Shop name in the page title. */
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
const sortLabel: Record<Sort, string> = { newest: 'Newest first', oldest: 'Oldest first', due: 'Closest deadline' }

const shortcuts: Array<[string, string]> = [
  ['J / K', 'Open the next or previous offer'],
  ['E', 'Settle the offer, or reopen it from Set aside and Settled'],
  ['H', 'Set aside until tomorrow at 9:00 AM'],
  ['A', 'Take the offer yourself'],
  ['X', 'Tick the open offer'],
  ['R / N', 'Write a reply or a note for the buyers'],
  ['Ctrl + Enter', 'Send the reply or note'],
  ['/', 'Search offers'],
  ['Escape', 'Clear ticked rows'],
]

/** A buying inbox for a second hand bookshop: shelf, label and buyer menus above a ruled list, a subject line with its actions beside it, an inline seller strip, stacked letters, and undoable triage with keyboard shortcuts. */
export function Inbox({
  defaultConversations = sampleConversations, customers = sampleCustomers, agents = sampleAgents, tags = sampleTags,
  currentAgent, workspace = 'Tallow Lane', onConversationsChange, className,
}: InboxProps) {
  const reduced = useReducedMotion()
  const stripId = `${useId()}-sender`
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
  const [help, setHelp] = useState(false)
  const [pane, setPane] = useState<'list' | 'thread'>('thread')
  const [senderOpen, setSenderOpen] = useState(false)
  const [voided, setVoided] = useState<string[]>([])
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
    setPane('thread')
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
    setPane('list')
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
  const noun = (n: number) => `${n} offer${n === 1 ? '' : 's'}`
  const resolve = () => {
    const ids = targets()
    if (!ids.length) return
    const reopen = list.find((c) => c.id === ids[0])?.status !== 'open'
    commit(reopen ? `Reopened ${noun(ids.length)}` : `Settled ${noun(ids.length)}`, ids, (c) => ({ ...c, status: (reopen ? 'open' : 'resolved') as TriageStatus, unread: false }))
  }
  const snooze = () => commit(`Set aside ${noun(targets().length)} until tomorrow at 9:00 AM`, targets(), (c) => ({ ...c, status: 'snoozed' }))
  const assign = (id: string | null) => {
    const ids = targets()
    if (!ids.length) return
    commit(id ? `Gave ${noun(ids.length)} to ${id === mine ? 'you' : agents.find((a) => a.id === id)?.name ?? id}` : `Released ${noun(ids.length)}`, ids, (c) => ({ ...c, assignee: id }), false)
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
    setAnnounce(note ? 'Note added for the buyers' : 'Reply sent')
    setDraft('')
  }
  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send() }
  }
  const focusComposer = (m: 'reply' | 'note') => { setMode(m); setPane('thread'); setFocusTick((n) => n + 1) }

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
    else if (k === '/') { e.preventDefault(); setPane('list'); window.requestAnimationFrame(() => search.current?.focus()) }
    else if (k === '?') { helpOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; setHelp(true) }
  }

  const shelves: Array<{ id: string; label: string; n?: number }> = [
    { id: 'inbox', label: 'Incoming', n: list.filter((c) => c.status === 'open').length },
    { id: 'mine', label: 'On my desk', n: list.filter((c) => c.status === 'open' && c.assignee === mine).length },
    { id: 'unassigned', label: 'Unclaimed', n: list.filter((c) => c.status === 'open' && !c.assignee).length },
    { id: 'snoozed', label: 'Set aside', n: list.filter((c) => c.status === 'snoozed').length },
    { id: 'resolved', label: 'Settled' },
  ]
  const filters: Array<{ id: Filter; label: string }> = [{ id: 'all', label: 'Everything' }, { id: 'unread', label: 'Unopened' }, { id: 'due', label: 'Under 30m' }]
  const openCount = (pred: (c: TriageConversation) => boolean) => list.filter((c) => c.status === 'open' && pred(c)).length
  const tagView = view.startsWith('tag:') ? view.slice(4) : ''
  const agentView = view.startsWith('agent:') ? agents.find((a) => a.id === view.slice(6)) : undefined
  const shelf = shelves.find((s) => s.id === view)
  const fadeIn = reduced ? transitions.instant : transitions.enter
  const lift = reduced ? false : ({ opacity: 0, y: 6 } as const)
  const senderMotion = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: transitions.instant } : collapse
  const ownerName = active?.assignee ? (active.assignee === mine ? 'you' : first(agents.find((a) => a.id === active.assignee)?.name ?? 'someone')) : 'nobody'

  return (
    <div className={cx(styles.root, className)} data-house data-pane={pane} role="region" aria-label={`${workspace} buying inbox`} onKeyDown={onKey}>
      <header className={styles.top}>
        <h1 className={styles.h1}>{workspace} buying inbox</h1>
        <label className={styles.avail}><span>{online ? 'Taking offers' : 'Away'}</span><Switch aria-label="Taking new offers" checked={online} onCheckedChange={setOnline} /></label>
        <button type="button" className={styles.iconButton} aria-label="Keyboard shortcuts" onClick={(e) => { helpOpener.current = e.currentTarget; setHelp(true) }}><Keyboard size={14} aria-hidden /></button>
      </header>

      <div className={styles.split}>
        <section className={styles.listPane} aria-label="Offers">
          <div className={styles.shelves} role="group" aria-label="Shelves">
            <DeskMenu
              label={shelf ? `${shelf.label}${shelf.n !== undefined ? ` (${shelf.n})` : ''}` : 'Shelves'}
              items={shelves.map((s) => ({ label: `${s.label}${s.n !== undefined ? ` (${s.n})` : ''}`, current: view === s.id, onSelect: () => goView(s.id) }))}
            />
            <DeskMenu
              label={tagView ? `Label: ${tagView}` : 'Labels'}
              items={tags.map((t) => ({ label: `${t.name} (${openCount((c) => c.tags.includes(t.name))})`, current: tagView === t.name, onSelect: () => goView(`tag:${t.name}`) }))}
            />
            <DeskMenu
              label={agentView ? `Buyer: ${first(agentView.name)}` : 'Buyers'}
              items={agents.map((a) => ({ label: `${a.name}, ${a.away ?? `${openCount((c) => c.assignee === a.id)} of ${a.capacity} open`}`, current: agentView?.id === a.id, onSelect: () => goView(`agent:${a.id}`) }))}
            />
          </div>
          <div className={styles.listTop}>
            {checked.length > 0 ? (
              <div className={styles.bulk} role="toolbar" aria-label="Bulk actions">
                <span className={styles.bulkCount}>{checked.length} ticked</span>
                <Button size="sm" variant="secondary" onClick={resolve}>Settle</Button>
                <Button size="sm" variant="ghost" onClick={snooze}>Set aside</Button>
                <button type="button" className={styles.iconButton} aria-label="Clear selection" onClick={() => setChecked([])}><X size={14} aria-hidden /></button>
              </div>
            ) : (
              <>
                <label className={styles.search}>
                  <Search size={14} aria-hidden />
                  <input ref={search} type="search" placeholder="Search by seller or subject" aria-label="Search offers" value={query} onChange={(e) => setQuery(e.target.value)} />
                </label>
                <DeskMenu label={sortLabel[sort]} items={(['newest', 'oldest', 'due'] as Sort[]).map((s) => ({ label: sortLabel[s], current: sort === s, onSelect: () => setSort(s) }))} align="end" />
              </>
            )}
          </div>
          <div className={styles.filters} role="group" aria-label="Filter offers">
            {filters.map((f) => (
              <button key={f.id} type="button" className={styles.filter} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}<span className={styles.num}>{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <ul className={styles.rows} aria-label="Offer list">
            <AnimatePresence initial={false}>
              {rows.map((c) => {
                const cust = customerOf(c.customerId)
                const on = c.id === currentId
                return (
                  <motion.li key={c.id} layout={reduced ? false : 'position'} initial={lift} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }} transition={reduced ? transitions.instant : transitions.spring} className={cx(styles.item, on && styles.itemOn, checked.includes(c.id) && styles.itemChecked)}>
                    <span className={styles.check}><Checkbox aria-label={`Select ${c.subject}`} checked={checked.includes(c.id)} onCheckedChange={(v) => toggleCheck(c.id, v === true)} /></span>
                    <button type="button" className={styles.itemButton} aria-current={on ? 'true' : undefined} onClick={() => select(c.id)}>
                      <span className={cx(styles.itemName, c.unread && styles.unread)}>{cust?.name}</span>
                      <span className={styles.time}>{age(c.ageMins)}</span>
                      <span className={styles.subjectLine}>{c.subject}</span>
                      {c.tags.length > 0 ? <span className={styles.itemTags}>{c.tags.map((t) => <span key={t} className={cx(styles.dot, styles[`tone_${toneOf(t)}`])}>{t}</span>)}</span> : null}
                      {c.unread ? <span className={styles.srOnly}>, unopened</span> : null}
                    </button>
                  </motion.li>
                )
              })}
            </AnimatePresence>
            {!rows.length ? <li className={styles.empty} role="status">{view === 'inbox' && !query ? 'Every offer has an answer.' : 'No offers match.'}</li> : null}
          </ul>
          <AnimatePresence>
            {undo ? (
              <motion.div className={styles.toast} role="status" initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.spring}>
                <span className={styles.grow}>{undo.label}</span>
                <Button size="sm" variant="ghost" onClick={undoLast}><Undo2 size={14} aria-hidden /> Undo</Button>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </section>

        <section className={styles.threadPane} aria-label="Offer">
          {active && customer ? (
            <>
              <header className={styles.band}>
                <button type="button" className={cx(styles.iconButton, styles.back)} aria-label="Back to the list" onClick={() => setPane('list')}><ArrowLeft size={14} aria-hidden /></button>
                <h2 className={styles.subject}>{active.subject}</h2>
                <div className={styles.subjectActions}>
                  <Button size="sm" variant="secondary" onClick={snooze}><Clock size={14} aria-hidden /> Set aside</Button>
                  <Button size="sm" variant={active.status === 'open' ? 'primary' : 'secondary'} onClick={resolve}>{active.status === 'open' ? <><Check size={14} aria-hidden /> Settle</> : 'Reopen'}</Button>
                </div>
              </header>
              <div className={styles.sender}>
                <div className={styles.senderRow}>
                  <button type="button" className={styles.senderToggle} aria-expanded={senderOpen} aria-controls={stripId} onClick={() => setSenderOpen((v) => !v)}>
                    <ChevronDown size={14} className={cx(styles.chev, senderOpen && styles.chevOpen)} aria-hidden />
                    <span className={styles.senderName}>{customer.name}</span>
                    <span className={styles.muted}>{customer.email}</span>
                    <span className={styles.srOnly}>, about this seller</span>
                  </button>
                  <div className={styles.senderTools}>
                    <DeskMenu
                      label={`Buyer: ${ownerName}`}
                      icon={<UserRound size={14} />}
                      align="end"
                      items={[...agents.map((a) => ({ label: a.id === mine ? 'You' : a.name, current: active.assignee === a.id, onSelect: () => assign(a.id) })), { label: 'Nobody', onSelect: () => assign(null), separatorBefore: true }]}
                    />
                    <span className={styles.stepper}>
                      <button type="button" className={styles.iconButton} aria-label="Previous offer" disabled={position <= 0} onClick={() => step(-1)}><ChevronUp size={14} aria-hidden /></button>
                      <button type="button" className={styles.iconButton} aria-label="Next offer" disabled={position < 0 || position >= rows.length - 1} onClick={() => step(1)}><ChevronDown size={14} aria-hidden /></button>
                      <span className={styles.muted}>{position >= 0 ? `${position + 1} of ${rows.length}` : `${rows.length} shown`}</span>
                    </span>
                  </div>
                </div>
                <AnimatePresence initial={false}>
                  {senderOpen ? (
                    <motion.div key="sender" className={styles.senderMotion} id={stripId} {...senderMotion}>
                      <dl className={styles.facts}>
                        <div><dt>Collection</dt><dd>{customer.company}</dd></div>
                        <div><dt>Local time</dt><dd>{customer.localTime}</dd></div>
                        <div><dt>Earlier dealings</dt><dd>{customer.plan}, {customer.seats} lots bought, ${customer.mrr} paid out over {customer.invoices} payments</dd></div>
                        <div><dt>Urgency</dt><dd>{active.urgent ? 'Time critical' : 'Ordinary'}</dd></div>
                        {customer.issue ? <div><dt>Linked job</dt><dd>{customer.issue}</dd></div> : null}
                        <div><dt>Past conversations</dt><dd><ul className={styles.plain}>{customer.past.map((p) => <li key={p}>{p}</li>)}</ul></dd></div>
                      </dl>
                      {customer.duplicateCharge ? (
                        <div className={styles.refund}>
                          <p>{customer.duplicateCharge}</p>
                          <Button size="sm" variant="secondary" disabled={voided.includes(customer.id)} onClick={() => { setVoided((r) => [...r, customer.id]); setAnnounce('Duplicate payment voided (sample)') }}>{voided.includes(customer.id) ? 'Payment voided' : 'Void duplicate payment'}</Button>
                        </div>
                      ) : null}
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
              <div className={styles.thread} ref={thread} tabIndex={0} aria-label="Messages">
                <motion.div key={active.id} className={styles.threadInner} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
                  <div className={styles.badges}>
                    <span className={styles.badge}>{active.channel === 'email' ? <Mail size={12} aria-hidden /> : <MessageCircle size={12} aria-hidden />}{active.channel === 'email' ? 'Written offer' : 'Live chat'}</span>
                    {active.urgent ? <span className={cx(styles.badge, styles.urgent)}><Flag size={12} aria-hidden />Time critical</span> : null}
                    {active.tags.map((t) => <span key={t} className={cx(styles.badge, styles[`tone_${toneOf(t)}`])}>{t}</span>)}
                    {active.dueMins !== null ? <span className={cx(styles.badge, styles.due)}><Clock size={12} aria-hidden />Answer within {age(active.dueMins)}</span> : null}
                  </div>
                  <ol className={styles.messages} aria-label="Conversation thread">
                    {active.messages.map((m) => m.from === 'event' ? (
                      <li key={m.id} className={styles.event}>{m.text} <span>{m.time.replace(/ (AM|PM)$/, '')}</span></li>
                    ) : (
                      <li key={m.id} className={cx(styles.msg, m.from === 'note' && styles.note, m.from === 'agent' && styles.ours)}>
                        <div className={styles.msgHead}>
                          <span className={styles.author}>{m.author}</span>
                          {m.from === 'note' ? <span className={styles.noteTag}>Note for the buyers</span> : null}
                          <span className={styles.time}>{m.time}</span>
                        </div>
                        <div className={styles.msgBody}>
                          {m.text.split('\n\n').map((p, i) => <p key={i} className={styles.text}>{p}</p>)}
                        </div>
                      </li>
                    ))}
                  </ol>
                </motion.div>
              </div>
              <form className={cx(styles.composer, mode === 'note' && styles.composerNote)} onSubmit={(e) => { e.preventDefault(); send() }}>
                <div className={styles.composeTop} role="group" aria-label="Composer mode">
                  <button type="button" className={styles.modeButton} aria-pressed={mode === 'reply'} onClick={() => setMode('reply')}>Reply</button>
                  <button type="button" className={styles.modeButton} aria-pressed={mode === 'note'} onClick={() => setMode('note')}>Internal note</button>
                  {mode === 'reply' ? <span className={styles.to}>To <span className={styles.link}>{customer.email}</span></span> : null}
                </div>
                <textarea ref={area} className={styles.textarea} rows={2} aria-label={mode === 'note' ? 'Internal note' : 'Reply'} placeholder={mode === 'note' ? 'Write a note only the buyers can see' : `Write a reply to ${first(customer.name)}`} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={onComposerKey} />
                <div className={styles.toolbar}>
                  {mode === 'reply' ? (
                    <Popover open={savedOpen} onOpenChange={setSavedOpen}>
                      <PopoverTrigger asChild><button type="button" className={styles.tool}><Zap size={12} aria-hidden /> Saved reply <ChevronDown size={12} aria-hidden /></button></PopoverTrigger>
                      <PopoverContent aria-label="Saved replies" align="start" data-house className={styles.pop}>
                        <ul className={cx(styles.plain, styles.menuList)}>{savedReplies.map((r) => <li key={r.id}><button type="button" onClick={() => { setDraft(r.text); setSavedOpen(false); area.current?.focus() }}>{r.title}</button></li>)}</ul>
                      </PopoverContent>
                    </Popover>
                  ) : null}
                  <span className={styles.grow} />
                  <span className={styles.hint} aria-hidden><kbd>Ctrl</kbd><kbd>Enter</kbd></span>
                  <Button type="submit" size="sm" disabled={!draft.trim()}>{mode === 'note' ? 'Add note' : 'Send'}</Button>
                </div>
              </form>
            </>
          ) : (
            <>
              <header className={styles.band}>
                <button type="button" className={cx(styles.iconButton, styles.back)} aria-label="Back to the list" onClick={() => setPane('list')}><ArrowLeft size={14} aria-hidden /></button>
                <h2 className={styles.subject}>No offer open</h2>
              </header>
              <div className={styles.emptyThread} role="status">Choose an offer from the list.</div>
            </>
          )}
        </section>
      </div>

      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
      <AnimatePresence>
        {help ? (
          <motion.div className={styles.scrim} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fadeIn} onClick={() => setHelp(false)}>
            <motion.div role="dialog" aria-modal="true" aria-label="Keyboard shortcuts" className={styles.dialog} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={fadeIn} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setHelp(false) } }}>
              <div className={styles.dialogHead}><h3>Keyboard shortcuts</h3><button ref={helpClose} type="button" className={styles.iconButton} aria-label="Close shortcuts" onClick={() => setHelp(false)}><X size={14} aria-hidden /></button></div>
              <dl className={styles.keys}>{shortcuts.map(([k, d]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{d}</dd></div>)}</dl>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  )
}

export { Inbox as InboxScreen, Inbox as InboxTriage }
