'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Check, ChevronDown, ChevronUp, CircleDashed, Clock, Inbox, Keyboard, Mail, MessageCircle, MessagesSquare, PanelRight, RotateCcw, SearchX, Tag, UserRound, Users } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent as RowKeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { useWidth } from '../../components/charts/core/chart'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { Kbd } from '../../components/data-display/kbd/kbd'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import Toast from '../../components/feedback/toast/toast'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Switch } from '../../components/inputs/switch/switch'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, fade } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, type NavItem } from '../navigation/app-shell'
import { SelectionToolbar } from '../navigation/selection-toolbar'
import { sampleQueue } from './inbox-triage-data'
import { sampleTags, SupportContext } from './support-conversation-context'
import { dueLabel, dueTone, sampleAgent, sampleTeam, type SupportConversationRecord, type SupportPriority } from './support-conversation-data'
import { useSupportDesk, type OutgoingReply } from './support-conversation-state'
import { emptyDraft, SupportComposer, SupportThread, type SupportDraft } from './support-conversation-thread'
import styles from './inbox-triage.module.css'

export type InboxTriageProps = {
  /** The queue. Customer replies are simulated from each record's answer. */
  conversations?: SupportConversationRecord[]
  /** The conversation open first. */
  defaultConversation?: string
  /** The signed in agent. */
  agent?: string
  /** Names a conversation can be assigned to. */
  team?: string[]
  /** Helpdesk name in the sidebar. */
  workspace?: string
  /** Called with each reply or note. */
  onSend?: (conversation: string, reply: OutgoingReply) => void
  /** Called whenever conversations are assigned, snoozed, resolved, tagged or replied to. */
  onConversationsChange?: (list: SupportConversationRecord[]) => void
  /** Class on the screen, for setting --app-shell-height. */
  className?: string
  /** `loading` shows a placeholder and `error` offers a retry while the inbox is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

type Filter = 'all' | 'unread' | 'due'
type Sort = 'due' | 'priority' | 'newest'

const sorts: Record<Sort, string> = { due: 'Due first', priority: 'Priority', newest: 'Newest' }
const rank: Record<SupportPriority, number> = { urgent: 0, high: 1, normal: 2 }
const priorityLabel: Record<SupportPriority, string> = { urgent: 'Urgent', high: 'High', normal: 'Normal' }
const channels = [{ id: 'Chat', icon: MessageCircle }, { id: 'Email', icon: Mail }, { id: 'Slack', icon: MessagesSquare }] as const
const shortcuts: [string, string][] = [['j', 'Next conversation'], ['k', 'Previous conversation'], ['x', 'Select conversation'], ['e', 'Resolve or reopen'], ['h', 'Snooze until tomorrow'], ['r', 'Write a reply'], ['esc', 'Clear the selection'], ['?', 'Show shortcuts']]
/** Below this width the list and the conversation take turns. */
const SPLIT = 680
/** From this width the customer details sit beside the conversation. */
const DOCK = 960

/**
 * A support inbox for a team: views, channels and tags in the sidebar, a searchable queue with bulk actions, the open
 * conversation with replies and notes, and the customer beside it. Keyboard triage, undo on every move. Sample data.
 */
export function InboxTriage({
  conversations = sampleQueue, defaultConversation, agent = sampleAgent, team = sampleTeam, workspace = 'Northline support',
  onSend, onConversationsChange, className, status = 'ready', onRetry,
}: InboxTriageProps) {
  const [retried, setRetried] = useState(false)
  const gate = retried ? 'ready' : status
  const desk = useSupportDesk(conversations, agent, { onSend, onChange: onConversationsChange })
  const [page, setPage] = useState('inbox')
  const [openId, setOpenId] = useState(defaultConversation ?? conversations[0]?.id)
  const [checked, setChecked] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [sort, setSort] = useState<Sort>('due')
  const [drafts, setDrafts] = useState<Record<string, SupportDraft>>({})
  const [available, setAvailable] = useState(true)
  const [docked, setDocked] = useState(true)
  const [sheet, setSheet] = useState(false)
  const [reading, setReading] = useState(false)
  const [help, setHelp] = useState(false)
  const [measure, width] = useWidth(1000)
  const root = useRef<HTMLDivElement>(null)
  const focusRow = useRef<string | null>(null)
  const split = width >= SPLIT
  const wide = width >= DOCK

  const open = desk.list.filter((c) => c.status === 'open')
  const active = desk.list.filter((c) => c.status !== 'closed')
  const view = (id: string, label: string, icon: React.ReactNode, list: SupportConversationRecord[], group?: string) => ({ id, label, icon, list, group })
  const views = [
    view('inbox', 'Inbox', <Inbox size={iconSize.md} />, open),
    view('mine', 'Assigned to me', <UserRound size={iconSize.md} />, open.filter((c) => c.assignee === agent)),
    view('unassigned', 'Unassigned', <CircleDashed size={iconSize.md} />, open.filter((c) => !c.assignee)),
    view('snoozed', 'Snoozed', <Clock size={iconSize.md} />, desk.list.filter((c) => c.status === 'snoozed')),
    view('resolved', 'Resolved', <Check size={iconSize.md} />, desk.list.filter((c) => c.status === 'closed')),
    ...channels.map(({ id, icon: Icon }) => view(id, id, <Icon size={iconSize.md} />, open.filter((c) => c.channel === id), 'Channels')),
    ...sampleTags.filter((t) => desk.list.some((c) => c.tags.includes(t))).map((t) => view(`tag:${t}`, t, <Tag size={iconSize.md} />, active.filter((c) => c.tags.includes(t)), 'Tags')),
  ]
  const here = views.find((v) => v.id === page) ?? views[0]
  const q = query.trim().toLowerCase()
  const matches = here.list.filter((c) => !q || `${c.customer.name} ${c.customer.company} ${c.subject}`.toLowerCase().includes(q))
  const due = (c: SupportConversationRecord) => c.due !== null && c.due <= 30
  const rows = matches
    .filter((c) => (filter === 'unread' ? c.unread : filter === 'due' ? due(c) : true))
    .sort((a, b) => (sort === 'due' ? (a.due ?? Infinity) - (b.due ?? Infinity) : sort === 'priority' ? rank[a.priority] - rank[b.priority] : desk.list.indexOf(b) - desk.list.indexOf(a)))
  // The open conversation stays put while it is being read, even once a reply takes it out of the filter.
  const current = here.list.find((c) => c.id === openId) ?? rows[0]
  const at = rows.findIndex((c) => c.id === current?.id)
  const picked = checked.filter((id) => rows.some((c) => c.id === id))
  const draft = (current && drafts[current.id]) || emptyDraft
  const setDraft = (next: SupportDraft) => current && setDrafts((all) => ({ ...all, [current.id]: next }))

  const show = (id: string) => {
    setOpenId(id)
    setReading(true)
    if (desk.list.find((c) => c.id === id)?.unread) desk.patch(id, () => ({ unread: false }))
  }
  const go = (id: string) => { setPage(id); setChecked([]); setReading(false); setSheet(false) }
  const step = (by: number) => { const next = rows[at + by] ?? (at === -1 ? rows[0] : undefined); if (next) show(next.id) }

  /** Moves conversations out of the list: the next one opens, and keyboard focus stays in the queue. */
  const move = (ids: string[], values: Partial<SupportConversationRecord>, title: string, event: string) => {
    if (!ids.length) return
    const index = rows.findIndex((c) => ids.includes(c.id))
    const left = rows.filter((c) => !ids.includes(c.id))
    const next = left[Math.min(Math.max(index, 0), left.length - 1)]
    if (current && ids.includes(current.id)) { setOpenId(next?.id ?? ''); setReading(false) }
    if (document.activeElement?.closest('[data-queue]')) focusRow.current = next?.id ?? null
    setChecked((all) => all.filter((id) => !ids.includes(id)))
    desk.change(ids, values, title, event)
  }
  const count = (ids: string[]) => (ids.length === 1 ? desk.list.find((c) => c.id === ids[0])!.customer.name : `${ids.length} conversations`)
  const resolve = (ids: string[]) => move(ids, { status: 'closed', due: null, unread: false }, `Resolved ${count(ids)}`, `${agent} resolved the conversation`)
  const reopen = (ids: string[]) => move(ids, { status: 'open' }, `Reopened ${count(ids)}`, `${agent} reopened the conversation`)
  const snooze = (ids: string[], until = 'tomorrow 09:00') => move(ids, { status: 'snoozed', snoozedUntil: until }, `Snoozed ${count(ids)} until ${until}`, `${agent} snoozed this until ${until}`)
  const assign = (ids: string[], name: string | null) => desk.change(ids, { assignee: name }, name ? `Assigned ${count(ids)} to ${name === agent ? 'you' : name}` : `Unassigned ${count(ids)}`, name ? `Assigned to ${name}` : 'Removed the assignee')
  const toggle = (id: string) => setChecked((all) => (all.includes(id) ? all.filter((x) => x !== id) : [...all, id]))

  useEffect(() => {
    const id = focusRow.current
    if (!id) return
    focusRow.current = null
    root.current?.querySelector<HTMLElement>(`[data-row="${id}"]`)?.focus()
  })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      // reuse-ok: these selectors only skip shortcuts while a dialog or menu has the keys
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || target.closest('input:not([type="checkbox"]), textarea, select, [contenteditable], [role="dialog"], [role="menu"]')) return
      // Single keys act on the row that has focus, or else on the open conversation.
      const focused = target.closest<HTMLElement>('[data-row]')?.dataset.row ?? current?.id
      const ids = picked.length ? picked : focused ? [focused] : []
      const key = e.key.toLowerCase()
      if (e.key === '?') setHelp(true)
      else if (key === 'j') step(1)
      else if (key === 'k') step(-1)
      else if (key === 'x' && focused) toggle(focused)
      else if (key === 'e') (here.id === 'resolved' ? reopen : resolve)(ids)
      else if (key === 'h' && here.id !== 'resolved') snooze(ids)
      else if (key === 'r' && current) root.current?.querySelector<HTMLElement>('textarea[aria-haspopup="listbox"]')?.focus()
      else if (e.key === 'Escape' && picked.length) setChecked([])
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const roving = (e: RowKeyboardEvent<HTMLUListElement>) => {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-row]')]
    const index = all.indexOf(document.activeElement as HTMLElement)
    if (index === -1) return
    const next = e.key === 'ArrowDown' ? index + 1 : e.key === 'ArrowUp' ? index - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : null
    if (next === null) return
    e.preventDefault()
    all[Math.max(0, Math.min(all.length - 1, next))]?.focus()
  }

  const context = (c: SupportConversationRecord, compact: boolean) => (
    <SupportContext compact={compact} conversation={c} onPatch={(values) => desk.patch(c.id, () => values)} onChange={(values, title, event) => desk.change([c.id], values, title, event)} />
  )

  const queue = (
    <div className={styles.queue} data-queue="">
      <div className={styles.tools}>
        <div className={styles.searchRow}>
          <div className={styles.search}><SearchField label="Search conversations" placeholder="Search" shortcut="/" value={query} onValueChange={setQuery} resultCount={q ? rows.length : undefined} /></div>
          <DropdownMenu label={sorts[sort]} title="Sort by" items={(Object.keys(sorts) as Sort[]).map((s) => ({ label: sorts[s], checked: s === sort, onSelect: () => setSort(s) }))} />
        </div>
        <SegmentedControl fullWidth label="Show" value={filter} onValueChange={(v) => setFilter(v as Filter)} options={[
          { value: 'all', label: 'All', accessory: <span className={styles.total}>{matches.length}</span> },
          { value: 'unread', label: 'Unread', accessory: <span className={styles.total}>{matches.filter((c) => c.unread).length}</span> },
          { value: 'due', label: 'Due soon', accessory: <span className={styles.total}>{matches.filter(due).length}</span> },
        ]} />
        {rows.length > 0 && (
          <div className={styles.selectAll}>
            <Checkbox label={picked.length ? `${picked.length} selected` : 'Select all'} checked={picked.length === 0 ? false : picked.length === rows.length ? true : 'indeterminate'} onCheckedChange={() => setChecked(picked.length === rows.length ? [] : rows.map((c) => c.id))} />
          </div>
        )}
      </div>
      <div className={styles.scroll}>
        {rows.length ? (
          <ul className={styles.rows} onKeyDown={roving}>
            <GlideHighlight hover="li" className={styles.glide} />
            {/* Filtering and sorting change the list at once; only rows that leave through triage collapse. */}
            <AnimatePresence key={`${here.id}|${filter}|${q}|${sort}`} initial={false}>
              {rows.map((c) => (
                <motion.li key={c.id} {...collapse}>
                  <div className={styles.item} data-selected={current?.id === c.id && split ? true : undefined} data-checked={checked.includes(c.id) || undefined}>
                    <span className={styles.check}><Checkbox aria-label={`Select ${c.customer.name}`} checked={checked.includes(c.id)} onCheckedChange={() => toggle(c.id)} /></span>
                    {/* reuse-ok: the whole conversation row is one hit area with avatar, two lines and a time */}
                    <button type="button" className={styles.row} data-row={c.id} tabIndex={c.id === (rows[at] ?? rows[0]).id ? 0 : -1} aria-current={current?.id === c.id ? 'true' : undefined} onClick={() => show(c.id)}>
                      <span className={styles.line}>
                        <span className={styles.name} data-unread={c.unread || undefined}>{c.unread && <span className={styles.dot} aria-hidden="true" />}{c.customer.name}{c.unread && <span className={styles.srOnly}>, unread</span>}</span>
                        <span className={styles.due} data-tone={dueTone(c.due)}>{c.status === 'snoozed' ? c.snoozedUntil : dueLabel(c.due)}</span>
                      </span>
                      <span className={styles.subject}>{c.subject}</span>
                      <span className={styles.line}>
                        <span className={styles.meta}>{c.channel}, {c.customer.company}</span>
                        <span className={styles.meta}>{c.priority !== 'normal' && <span className={styles.priority} data-priority={c.priority}>{priorityLabel[c.priority]}</span>}{c.assignee ? c.assignee === agent ? 'You' : c.assignee.split(' ')[0] : 'No owner'}</span>
                      </span>
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        ) : q || filter !== 'all' ? (
          <EmptyState icon={<SearchX aria-hidden="true" />} title="Nothing matches" description="No conversation here fits this search and filter." action={<Button variant="secondary" size="sm" onClick={() => { setQuery(''); setFilter('all') }}>Show everything</Button>} />
        ) : (
          <EmptyState tone="success" icon={<Check aria-hidden="true" />} title={`${here.label} is clear`} description="Nothing is waiting here." />
        )}
      </div>
      <div className={styles.bulk}>
        <SelectionToolbar
          count={picked.length}
          noun="conversation"
          onClear={() => setChecked([])}
          actions={here.id === 'resolved'
            ? [{ label: 'Reopen', icon: <RotateCcw size={iconSize.sm} aria-hidden="true" />, onClick: () => reopen(picked) }]
            : [
              { label: 'Resolve', icon: <Check size={iconSize.sm} aria-hidden="true" />, onClick: () => resolve(picked) },
              { label: 'Snooze', icon: <Clock size={iconSize.sm} aria-hidden="true" />, onClick: () => snooze(picked) },
              { label: 'Assign to me', icon: <UserRound size={iconSize.sm} aria-hidden="true" />, onClick: () => { assign(picked, agent); setChecked([]) } },
            ]}
        />
      </div>
    </div>
  )

  const conversation = (c: SupportConversationRecord | undefined) => (
    <div className={styles.conversation}>
      {c ? (
        <>
          <div className={styles.head}>
            <div className={styles.headTop}>
              {!split && <Button variant="ghost" size="sm" onClick={() => setReading(false)}><ArrowLeft size={iconSize.sm} aria-hidden="true" /> Back</Button>}
              {split && <span className={styles.pager}>
                <Button iconOnly variant="ghost" size="sm" aria-label="Previous conversation" aria-keyshortcuts="K" disabled={at <= 0} onClick={() => step(-1)}><ChevronUp size={iconSize.md} aria-hidden="true" /></Button>
                <Button iconOnly variant="ghost" size="sm" aria-label="Next conversation" aria-keyshortcuts="J" disabled={at >= rows.length - 1} onClick={() => step(1)}><ChevronDown size={iconSize.md} aria-hidden="true" /></Button>
                <span className={styles.position}>{at >= 0 ? `${at + 1} of ${rows.length}` : 'Outside this filter'}</span>
              </span>}
              <span className={styles.headEnd}>
                {c.status === 'closed'
                  ? <Button size="sm" onClick={() => reopen([c.id])}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reopen</Button>
                  : <Button size="sm" onClick={() => resolve([c.id])}><Check size={iconSize.sm} aria-hidden="true" /> Resolve</Button>}
                <Button iconOnly variant="ghost" size="sm" aria-label="Customer details" aria-pressed={wide ? docked : sheet} onClick={() => (wide ? setDocked(!docked) : setSheet(!sheet))}><PanelRight size={iconSize.md} aria-hidden="true" /></Button>
              </span>
            </div>
            <h3>{c.subject}</h3>
            <div className={styles.chips}>
              <span className={styles.from}>{c.customer.name}, {c.customer.company}</span>
              {c.due !== null && <Badge tone={dueTone(c.due) === 'late' ? 'danger' : dueTone(c.due) === 'soon' ? 'warning' : 'neutral'}>{dueLabel(c.due)}</Badge>}
              {c.status === 'snoozed' && <Badge tone="info">Snoozed until {c.snoozedUntil}</Badge>}
              <DropdownMenu label={c.assignee === agent ? 'You' : c.assignee ?? 'Unassigned'} icon={c.assignee ? <Avatar name={c.assignee} size="sm" aria-hidden="true" /> : <CircleDashed size={iconSize.sm} aria-hidden="true" />} title="Assign to" items={[...team, null].map((name) => ({ label: name === agent ? 'You' : name ?? 'Nobody', checked: c.assignee === name, onSelect: () => assign([c.id], name) }))} />
              <DropdownMenu label={`${priorityLabel[c.priority]} priority`} title="Priority" items={(Object.keys(rank) as SupportPriority[]).map((p) => ({ label: priorityLabel[p], checked: c.priority === p, onSelect: () => desk.patch(c.id, () => ({ priority: p })) }))} />
              {c.status !== 'closed' && <DropdownMenu label="Snooze" icon={<Clock size={iconSize.sm} aria-hidden="true" />} title="Snooze until" items={['in 1 hour', 'tomorrow 09:00', 'Monday 09:00'].map((when) => ({ label: when[0].toUpperCase() + when.slice(1), onSelect: () => snooze([c.id], when) }))} />}
            </div>
          </div>
          <SupportThread conversation={c} agent={agent} typing={desk.typing.includes(c.id)} />
          {c.status === 'closed'
            ? <motion.p key="resolved" className={styles.notice} {...fade}>Resolved. Reopen it to reply.</motion.p>
            : <SupportComposer key={c.id} customer={c.customer.name} draft={draft} onDraft={setDraft} onSend={(reply) => desk.send(c.id, reply)} />}
        </>
      ) : <EmptyState icon={<Inbox aria-hidden="true" />} title="No conversation open" description="Choose a conversation from the list." />}
    </div>
  )

  const triage = (
    <div ref={measure} className={styles.triage} data-split={split || undefined}>
      {(split || !reading || !current) && queue}
      {(split || (reading && current)) && conversation(current)}
      {wide && docked && current && <aside className={styles.aside} aria-label="Customer details">{context(current, false)}</aside>}
    </div>
  )

  const load = team.map((name) => ({ name, list: open.filter((c) => c.assignee === name) }))
  const unowned = open.filter((c) => !c.assignee).length
  const teamPage = (
    <div className={styles.team}>
      <ul>
        {load.map(({ name, list }) => (
          <li key={name}>
            <Avatar name={name} size="md" aria-hidden="true" status={name === agent ? (available ? 'online' : 'away') : 'online'} />
            <span className={styles.teamName}>{name === agent ? `${name} (you)` : name}<span className={styles.meta}>{list.length ? `${list.filter(due).length} due soon` : 'Nothing open'}</span></span>
            <span className={styles.track} aria-hidden="true"><span style={{ transform: `scaleX(${open.length ? list.length / open.length : 0})` }} /></span>
            <span className={styles.teamCount}>{list.length}<span className={styles.srOnly}> open</span></span>
          </li>
        ))}
      </ul>
      <p className={styles.meta}>{unowned ? `${unowned} open without an owner.` : 'Every open conversation has an owner.'}</p>
      {unowned > 0 && <Button size="sm" onClick={() => go('unassigned')}>Triage unassigned</Button>}
    </div>
  )

  const helpButton = <Button variant="ghost" size="sm" iconOnly aria-label="Keyboard shortcuts" aria-keyshortcuts="?" onClick={() => setHelp(true)}><Keyboard size={iconSize.md} aria-hidden="true" /></Button>
  const items: NavItem[] = [
    ...views.map((v) => ({ id: v.id, label: v.label, icon: v.icon, group: v.group, badge: v.list.length || undefined, content: triage, flush: true })),
    { id: 'team', label: 'Team load', icon: <Users size={iconSize.md} />, group: 'Team', content: teamPage, description: 'Open conversations by owner.' },
  ]

  const placeholder = gate === 'loading' ? <Skeleton label="Loading inbox" variant="rows" lines={8} />
    : (
      <Alert tone="danger" title="The inbox did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    )
  const loaded = (items: NavItem[]) => (gate === 'ready' ? items : items.map((item) => ({ ...item, content: placeholder, actions: undefined, tabs: undefined, flush: false })))

  return (
    <div ref={root} className={className ? `${styles.screen} ${className}` : styles.screen}>
      <AppShell
        brand={workspace}
        height="full"
        className={styles.shell}
        items={loaded(items)}
        page={page}
        onPageChange={go}
        actions={helpButton}
        footer={(
          <div className={styles.foot}>
            <Avatar name={agent} size="sm" status={available ? 'online' : 'away'} />
            <span className={styles.footName}>{agent}</span>
            <Switch label={available ? 'Available' : 'Away'} checked={available} onCheckedChange={setAvailable} />
          </div>
        )}
        panel={!wide && sheet && current && page !== 'team' ? { id: current.id, title: current.customer.name, description: `${current.customer.title}, ${current.customer.company}`, content: context(current, true) } : null}
        onPanelClose={() => setSheet(false)}
      />
      <Dialog open={help} onOpenChange={setHelp}>
        <DialogContent title="Keyboard shortcuts" description="Keys act on the selected rows, the focused row or the open conversation." size="sm">
          <dl className={styles.keys}>{shortcuts.map(([key, what]) => <div key={key}><dt>{what}</dt><dd><Kbd keys={key} /></dd></div>)}</dl>
        </DialogContent>
      </Dialog>
      <p className={styles.srOnly} role="status">{desk.announcement}</p>
      <div className={styles.toast}>
        <Toast key={desk.toast?.id} title={desk.toast?.title ?? ''} open={Boolean(desk.toast)} onOpenChange={(next) => !next && desk.setToast(null)} duration={6000} action={desk.toast?.undo ? { label: 'Undo', onClick: desk.toast.undo } : undefined} />
      </div>
    </div>
  )
}
