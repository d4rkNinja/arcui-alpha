'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { AnimatePresence, motion } from 'motion/react'
import { AtSign, BellOff, Check, ChevronDown, ChevronUp, CircleDashed, Clock, Flag, Inbox, MessageCircle, Paperclip, PanelRight, RotateCcw } from 'lucide-react'
import { useEffect, useState, type DragEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { useWidth } from '../../components/charts/core/chart'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import Toast from '../../components/feedback/toast/toast'
import { Switch } from '../../components/inputs/switch/switch'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { fade } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, ShellSearch, type NavItem } from '../navigation/app-shell'
import { SupportContext } from './support-conversation-context'
import { dueLabel, dueTone, sampleAgent, sampleConversations, sampleTeam, type SupportConversationRecord } from './support-conversation-data'
import { useSupportDesk, type OutgoingReply } from './support-conversation-state'
import { emptyDraft, SupportComposer, SupportThread, type SupportDraft } from './support-conversation-thread'
import styles from './support-conversation.module.css'

export type { SupportConversationRecord, SupportMessage } from './support-conversation-data'
export type { OutgoingReply } from './support-conversation-state'

export type SupportConversationProps = {
  /** Conversations in the inbox. Replies from the customer are simulated from each record's answer. */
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
  /** Called when a conversation is closed or reopened. */
  onResolve?: (conversation: string, resolved: boolean) => void
  /** Called whenever conversations change. */
  onConversationsChange?: (list: SupportConversationRecord[]) => void
  /** Class on the screen, for setting --app-shell-height. */
  className?: string
  /** `loading` shows a placeholder and `error` offers a retry while the conversation is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

const snoozes = ['in 1 hour', 'tomorrow 09:00', 'Monday 09:00']
/** Below this width the customer details open in a panel over the thread. */
const DOCK = 900
/** Below this width assigning and snoozing move under the subject, so the top bar stays one row. */
const ROOMY = 660

/**
 * A helpdesk conversation screen: inbox views, a thread with internal notes and screenshots, a composer for replies, notes,
 * saved replies, articles and dropped files, and the customer's details alongside. Sample data; nothing is sent.
 */
export function SupportConversation({
  conversations = sampleConversations, defaultConversation, agent = sampleAgent, team = sampleTeam, workspace = 'Northline support',
  onSend, onResolve, onConversationsChange, className, status = 'ready', onRetry,
}: SupportConversationProps) {
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status
  const desk = useSupportDesk(conversations, agent, { onSend, onChange: onConversationsChange })
  const [page, setPage] = useState(`c:${defaultConversation ?? conversations[0]?.id}`)
  const [drafts, setDrafts] = useState<Record<string, SupportDraft>>({})
  const [available, setAvailable] = useState(true)
  const [docked, setDocked] = useState(true)
  const [sheet, setSheet] = useState(false)
  const [dropping, setDropping] = useState(false)
  const [measure, width] = useWidth(1000)
  const wide = width >= DOCK
  const roomy = width >= ROOMY

  const open = desk.list.filter((c) => c.status === 'open')
  const views = [
    { id: 'mine', label: 'Your inbox', icon: <Inbox size={iconSize.md} />, list: open.filter((c) => c.assignee === agent), empty: 'Nothing assigned to you. Take one from Unassigned.' },
    { id: 'mentions', label: 'Mentions', icon: <AtSign size={iconSize.md} />, list: desk.list.filter((c) => c.mention && c.status !== 'closed'), empty: 'No notes mention you.' },
    { id: 'unassigned', label: 'Unassigned', icon: <CircleDashed size={iconSize.md} />, list: open.filter((c) => !c.assignee), empty: 'Every open conversation has an owner.' },
    { id: 'all', label: 'All open', icon: <MessageCircle size={iconSize.md} />, list: open, empty: 'No open conversations.' },
    { id: 'snoozed', label: 'Snoozed', icon: <BellOff size={iconSize.md} />, list: desk.list.filter((c) => c.status === 'snoozed'), empty: 'Nothing is snoozed.' },
    { id: 'closed', label: 'Closed', icon: <Check size={iconSize.md} />, list: desk.list.filter((c) => c.status === 'closed'), empty: 'Closed conversations appear here.' },
  ]
  const waiting = open.filter((c) => c.assignee === agent && c.due !== null).sort((a, b) => a.due! - b.due!)
  const current = desk.list.find((c) => `c:${c.id}` === page)
  // J and K walk the queue the sidebar shows, then the rest of what is open.
  const queue = [...waiting, ...open.filter((c) => !waiting.includes(c))]
  const at = queue.findIndex((c) => c.id === current?.id)
  const draft = (current && drafts[current.id]) || emptyDraft
  const setDraft = (next: SupportDraft) => current && setDrafts((all) => ({ ...all, [current.id]: next }))

  const go = (id: string) => { setPage(id); setSheet(false) }
  const step = (by: number) => {
    const next = queue[at + by] ?? (at === -1 ? queue[0] : undefined)
    if (next) go(`c:${next.id}`)
  }
  const resolve = (c: SupportConversationRecord) => {
    const closing = c.status !== 'closed'
    desk.change([c.id], closing ? { status: 'closed', due: null, unread: false } : { status: 'open' }, closing ? `Closed ${c.customer.name}’s conversation` : 'Conversation reopened', `${agent} ${closing ? 'closed' : 'reopened'} the conversation`)
    onResolve?.(c.id, closing)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      // reuse-ok: these selectors only skip shortcuts while a dialog or menu has the keys
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || target.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="menu"]')) return
      const key = e.key.toLowerCase()
      if (key === 'j') step(1)
      else if (key === 'k') step(-1)
      else if (key === 'e' && current) resolve(current)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const drop = (e: DragEvent) => {
    e.preventDefault()
    setDropping(false)
    const files = Array.from(e.dataTransfer.files)
    if (files.length) setDraft({ ...draft, files: [...draft.files, ...files] })
  }

  const context = (c: SupportConversationRecord, compact: boolean) => (
    <SupportContext compact={compact} conversation={c} onPatch={(values) => desk.patch(c.id, () => values)} onChange={(values, title, event) => desk.change([c.id], values, title, event)} />
  )

  const conversation = (c: SupportConversationRecord) => (
    <div ref={measure} className={styles.screenBody}>
      <div
        className={styles.main}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('Files') && c.status !== 'closed') { e.preventDefault(); setDropping(true) } }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropping(false)}
        onDrop={drop}
      >
        <div className={styles.subject}>
          <h3>{c.subject}</h3>
          <div className={styles.chips}>
            {c.due !== null && c.status === 'open' && <Badge tone={dueTone(c.due) === 'late' ? 'danger' : dueTone(c.due) === 'soon' ? 'warning' : 'neutral'} icon={<Clock size={iconSize.xs} aria-hidden="true" />}>{dueLabel(c.due)}</Badge>}
            <Badge>{c.channel}</Badge>
            <Button variant={c.priority === 'normal' ? 'ghost' : 'soft'} size="xs" aria-pressed={c.priority !== 'normal'} onClick={() => desk.patch(c.id, () => ({ priority: c.priority === 'normal' ? 'high' : 'normal' }))}>
              <Flag size={iconSize.xs} aria-hidden="true" /> {c.priority === 'urgent' ? 'Urgent' : 'Priority'}
            </Button>
            {!roomy && triage(c)}
          </div>
        </div>
        <SupportThread conversation={c} agent={agent} typing={desk.typing.includes(c.id)} />
        <AnimatePresence mode="wait" initial={false}>
          {c.status === 'closed' ? (
            <motion.div key="closed" className={styles.notice} {...fade}>
              <span>This conversation is closed.</span>
              <Button variant="secondary" size="sm" onClick={() => resolve(c)}><RotateCcw size={iconSize.sm} aria-hidden="true" /> Reopen</Button>
            </motion.div>
          ) : (
            <motion.div key="compose" className={styles.dock} {...fade}>
              {c.status === 'snoozed' && (
                <div className={styles.notice}>
                  <span>Snoozed until {c.snoozedUntil}.</span>
                  <Button variant="ghost" size="sm" onClick={() => desk.change([c.id], { status: 'open' }, 'Conversation is awake', `${agent} ended the snooze`)}>Wake now</Button>
                </div>
              )}
              <SupportComposer key={c.id} customer={c.customer.name} draft={draft} onDraft={setDraft} onSend={(reply) => desk.send(c.id, reply)} />
            </motion.div>
          )}
        </AnimatePresence>
        {dropping && <div className={styles.drop} aria-hidden="true"><Paperclip size={iconSize.lg} />Drop files to attach them</div>}
      </div>
      {wide && docked && <aside className={styles.aside} aria-label="Customer details">{context(c, false)}</aside>}
    </div>
  )

  const list = (view: (typeof views)[number]) => (
    <div ref={measure} className={styles.listPage}>
      {view.list.length ? (
        <ul className={styles.rows}>
          <GlideHighlight hover="li" className={styles.glide} />
          {view.list.map((c) => (
            <li key={c.id}>
              {/* reuse-ok: the whole conversation row is one hit area with avatar, two lines and a time */}
              <button type="button" className={styles.row} onClick={() => go(`c:${c.id}`)}>
                <Avatar name={c.customer.name} size="md" aria-hidden="true" />
                <span className={styles.rowText}>
                  <span className={styles.rowName}>{c.customer.name} <span>{c.customer.company}</span></span>
                  <span className={styles.rowSubject} data-unread={c.unread || undefined}>{c.subject}{c.unread && <span className={styles.srOnly}>, unread</span>}</span>
                </span>
                <span className={styles.rowDue} data-tone={dueTone(c.due)}>{c.status === 'snoozed' ? c.snoozedUntil : dueLabel(c.due)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : <EmptyState icon={<Inbox aria-hidden="true" />} title={`${view.label} is empty`} description={view.empty} />}
    </div>
  )

  const triage = (c: SupportConversationRecord) => (
    <>
      <DropdownMenu
        label={c.assignee === agent ? 'You' : c.assignee ?? 'Unassigned'}
        icon={c.assignee ? <Avatar name={c.assignee} size="sm" aria-hidden="true" /> : <CircleDashed size={iconSize.sm} aria-hidden="true" />}
        title="Assign to"
        items={[...team, null].map((name) => ({ label: name === agent ? 'You' : name ?? 'Nobody', checked: c.assignee === name, onSelect: () => desk.change([c.id], { assignee: name }, name ? `Assigned to ${name === agent ? 'you' : name}` : 'Unassigned', name ? `Assigned to ${name}` : 'Removed the assignee') }))}
      />
      <DropdownMenu label="Snooze" icon={<Clock size={iconSize.sm} aria-hidden="true" />} title="Snooze until" items={snoozes.map((when) => ({ label: when[0].toUpperCase() + when.slice(1), onSelect: () => desk.change([c.id], { status: 'snoozed', snoozedUntil: when }, `Snoozed until ${when}`, `${agent} snoozed this until ${when}`) }))} />
    </>
  )

  const actions = (c: SupportConversationRecord) => (
    <>
      {roomy && <span className={styles.pager}>
        <Button iconOnly variant="ghost" size="sm" aria-label="Previous conversation" aria-keyshortcuts="K" disabled={at <= 0} onClick={() => step(-1)}><ChevronUp size={iconSize.md} aria-hidden="true" /></Button>
        <Button iconOnly variant="ghost" size="sm" aria-label="Next conversation" aria-keyshortcuts="J" disabled={at === queue.length - 1} onClick={() => step(1)}><ChevronDown size={iconSize.md} aria-hidden="true" /></Button>
      </span>}
      {roomy && triage(c)}
      <Button size="sm" className={styles.resolve} shortcut={roomy ? 'E' : undefined} onClick={() => resolve(c)}>{c.status === 'closed' ? 'Reopen' : <><Check size={iconSize.sm} aria-hidden="true" /> Close</>}</Button>
      <Button iconOnly variant="ghost" size="sm" aria-label="Customer details" aria-pressed={wide ? docked : sheet} onClick={() => (wide ? setDocked(!docked) : setSheet(!sheet))}><PanelRight size={iconSize.md} aria-hidden="true" /></Button>
    </>
  )

  const items: NavItem[] = [
    ...views.map((v) => ({ id: `view:${v.id}`, label: v.label, icon: v.icon, badge: v.list.length || undefined, content: list(v), flush: true })),
    // Every conversation is a page; only the ones waiting on you are listed, earliest deadline first.
    ...[...waiting, ...desk.list.filter((c) => !waiting.includes(c))].map((c) => ({
      id: `c:${c.id}`,
      label: c.customer.name,
      title: c.customer.name,
      icon: <Avatar name={c.customer.name} size="sm" aria-hidden="true" />,
      group: waiting.includes(c) ? 'Waiting on you' : undefined,
      hidden: !waiting.includes(c),
      badge: dueLabel(c.due) || undefined,
      flush: true,
      content: conversation(c),
      actions: actions(c),
    })),
  ]

  const placeholder = load === 'loading' ? <Skeleton label="Loading conversation" variant="rows" lines={8} />
    : (
      <Alert tone="danger" title="This conversation did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    )
  const loaded = (items: NavItem[]) => (load === 'ready' ? items : items.map((item) => ({ ...item, content: placeholder, actions: undefined, tabs: undefined, flush: false })))

  return (
    <div className={className ? `${styles.screen} ${className}` : styles.screen}>
      <AppShell
        brand={workspace}
        height="full"
        className={styles.shell}
        items={loaded(items)}
        page={page}
        onPageChange={go}
        search={<ShellSearch items={desk.list.map((c) => ({ id: `c:${c.id}`, label: c.customer.name, description: c.subject, group: 'Conversations' }))} onSelect={(command) => go(command.id)} />}
        footer={(
          <div className={styles.foot}>
            <Avatar name={agent} size="sm" status={available ? 'online' : 'away'} />
            <span className={styles.footName}>{agent}</span>
            <Switch label={available ? 'Available' : 'Away'} checked={available} onCheckedChange={setAvailable} />
          </div>
        )}
        panel={!wide && sheet && current ? { id: current.id, title: current.customer.name, description: `${current.customer.title}, ${current.customer.company}`, content: context(current, true) } : null}
        onPanelClose={() => setSheet(false)}
      />
      <p className={styles.srOnly} role="status">{desk.announcement}</p>
      <div className={styles.toast}>
        <Toast key={desk.toast?.id} title={desk.toast?.title ?? ''} open={Boolean(desk.toast)} onOpenChange={(next) => !next && desk.setToast(null)} duration={6000} action={desk.toast?.undo ? { label: 'Undo', onClick: desk.toast.undo } : undefined} />
      </div>
    </div>
  )
}
