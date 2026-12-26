'use client'
import { AnimatePresence, MotionConfig, motion, type PanInfo } from 'motion/react'
import {
  CalendarDays, CircleAlert, CircleCheck, CircleDashed, CircleDot, CircleDotDashed, Circle, Database, GitPullRequest, Inbox, Layers, Link2, ListTodo, MessageSquare, Menu, Monitor, Palette, Pin, Plus, Search, SignalHigh, SignalLow, SignalMedium, Tag, TrendingUp, User, X, Timer, Keyboard,
} from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../design-system/motion/presets'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { InlineCounter } from '../components/kit/kit'
import { Button } from '../components/actions/button/button'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import s from './project-board.module.css'

export type KanbanKind = 'backlog' | 'unstarted' | 'started' | 'review' | 'done'
export type KanbanPriority = 'urgent' | 'high' | 'medium' | 'low'
export interface KanbanColumn {
  id: string
  title: string
  kind: KanbanKind
  /** Work in progress limit. Drops past it are refused. */
  limit?: number
}
export interface KanbanPerson {
  id: string
  name: string
}
export interface KanbanProject {
  id: string
  name: string
  /** Prefix for new card ids. */
  key: string
  tone: 'teal' | 'sky' | 'orchid' | 'violet' | 'rose' | 'amber'
  /** Lists the project under Pinned instead of Boards. */
  pinned?: boolean
}
export interface KanbanSubIssue {
  id: string
  text: string
  done: boolean
}
export interface KanbanComment {
  id: string
  who: string
  text: string
}
export interface KanbanCard {
  id: string
  title: string
  status: string
  assignee: string
  priority: KanbanPriority
  labels: string[]
  project: string
  /** Due date in the "Nov 12" form. */
  due?: string
  estimate: number
  /** A linked pull request, shown on the card. */
  pr?: { name: string; state: 'open' | 'merged' }
  subs: KanbanSubIssue[]
  comments: KanbanComment[]
}

const sampleColumns: KanbanColumn[] = [
  { id: 'backlog', title: 'Backlog', kind: 'backlog' },
  { id: 'todo', title: 'Todo', kind: 'unstarted' },
  { id: 'progress', title: 'In progress', kind: 'started', limit: 4 },
  { id: 'review', title: 'In review', kind: 'review' },
  { id: 'done', title: 'Done', kind: 'done' },
]
const samplePeople: KanbanPerson[] = [
  { id: 'emma', name: 'Emma Collins' },
  { id: 'mara', name: 'Mara Lind' },
  { id: 'theo', name: 'Theo Park' },
  { id: 'ines', name: 'Ines Costa' },
  { id: 'jonas', name: 'Jonas Weber' },
]
const sampleProjects: KanbanProject[] = [
  { id: 'checkout', name: 'Checkout v3', key: 'CHK', tone: 'sky', pinned: true },
  { id: 'ios', name: 'iOS 4.2', key: 'IOS', tone: 'orchid' },
  { id: 'payments', name: 'Payments API', key: 'API', tone: 'violet' },
  { id: 'design', name: 'Design system', key: 'DSN', tone: 'amber' },
]
const sub = (id: string, text: string, done = false): KanbanSubIssue => ({ id, text, done })
const talk = (n: number): KanbanComment[] => Array.from({ length: n }, (_, i) => ({ id: `t${i}`, who: 'Mara Lind', text: 'Sample comment.' }))
const card = (id: string, title: string, status: string, assignee: string, priority: KanbanPriority, project: string, extra: Partial<KanbanCard> = {}): KanbanCard => ({
  id, title, status, assignee, priority, project, labels: [], estimate: 2, subs: [], comments: [], ...extra,
})
const sampleCards: KanbanCard[] = [
  card('CHK-231', 'Save cards for later with network tokens', 'backlog', 'emma', 'medium', 'checkout', { labels: ['Backend'] }),
  card('CHK-236', 'Address autocomplete for UK postcodes', 'backlog', 'mara', 'low', 'checkout', { labels: ['Frontend'], comments: talk(2) }),
  card('CHK-240', 'One page checkout for returning buyers', 'backlog', 'theo', 'medium', 'checkout', { labels: ['Growth'] }),
  card('CHK-242', 'Localise payment errors for nine markets', 'backlog', 'ines', 'low', 'checkout', { labels: ['Frontend'] }),
  card('CHK-219', 'Apple Pay sheet on product pages', 'todo', 'jonas', 'high', 'checkout', { labels: ['Frontend'], due: 'Nov 18' }),
  card('CHK-221', 'Retry 3DS challenge when the bank times out', 'todo', 'emma', 'high', 'checkout', { labels: ['Backend'], due: 'Nov 14' }),
  card('CHK-224', 'Order summary skeleton while totals load', 'todo', 'mara', 'medium', 'checkout', { labels: ['Design'] }),
  card('CHK-226', 'Tax line for Canadian provinces', 'todo', 'theo', 'medium', 'checkout', { labels: ['Backend'], due: 'Nov 20' }),
  card('CHK-229', 'Promo code field collapses on small screens', 'todo', 'ines', 'medium', 'checkout', { labels: ['Frontend'], comments: talk(3) }),
  card('CHK-208', 'Split shipping and billing into separate steps', 'progress', 'theo', 'high', 'checkout', { labels: ['Frontend'], due: 'Nov 13' }),
  card('CHK-211', 'Idempotency keys for payment intents', 'progress', 'jonas', 'high', 'checkout', { labels: ['Backend'], due: 'Nov 12' }),
  card('CHK-214', 'New payment method picker', 'progress', 'mara', 'medium', 'checkout', { labels: ['Design'], comments: talk(4) }),
  card('CHK-216', 'Cart total animates when shipping changes', 'progress', 'ines', 'low', 'checkout', { labels: ['Frontend'] }),
  card('CHK-203', 'Express pay buttons keep their order', 'review', 'mara', 'medium', 'checkout', { labels: ['Frontend'], subs: [sub('a', 'Apple Pay', true), sub('b', 'Google Pay', true)] }),
  card('CHK-205', 'Webhook signature check for refunds', 'review', 'jonas', 'high', 'checkout', { labels: ['Backend'] }),
  card('CHK-207', 'Receipt email layout on narrow clients', 'review', 'ines', 'low', 'checkout', { labels: ['Design'] }),
  card('CHK-198', 'Remove the legacy coupon endpoint', 'done', 'theo', 'low', 'checkout', { labels: ['Backend'] }),
  card('IOS-301', 'Sheet snaps back on rotate', 'progress', 'emma', 'high', 'ios', { labels: ['Frontend'] }),
  card('IOS-304', 'Offline queue for drafts', 'todo', 'theo', 'medium', 'ios', { labels: ['Backend'] }),
  card('IOS-308', 'Haptics on pull to refresh', 'todo', 'mara', 'low', 'ios', { labels: ['Design'] }),
  card('IOS-311', 'Widget for open orders', 'backlog', 'ines', 'low', 'ios', { labels: ['Growth'] }),
  card('IOS-315', 'Biometric prompt copy', 'backlog', 'jonas', 'low', 'ios', { labels: ['Design'] }),
  card('API-120', 'Proration for seat changes', 'progress', 'emma', 'high', 'payments', { labels: ['Backend'] }),
  card('API-124', 'Webhook retries with backoff', 'todo', 'jonas', 'medium', 'payments', { labels: ['Backend'] }),
  card('API-127', 'Tax rates by country', 'todo', 'ines', 'medium', 'payments', { labels: ['Backend'] }),
  card('API-131', 'Refund reason codes', 'backlog', 'theo', 'low', 'payments', { labels: ['Backend'] }),
  card('DSN-41', 'Dark theme contrast pass', 'progress', 'mara', 'medium', 'design', { labels: ['Design'] }),
  card('DSN-44', 'Empty state illustrations', 'todo', 'ines', 'low', 'design', { labels: ['Design'] }),
  card('DSN-47', 'Keyboard shortcuts sheet', 'backlog', 'theo', 'low', 'design', { labels: ['Design'] }),
]
const priorities: KanbanPriority[] = ['urgent', 'high', 'medium', 'low']
const priorityLabel: Record<KanbanPriority, string> = { urgent: 'Urgent', high: 'High', medium: 'Medium', low: 'Low' }
const labelNames = ['Backend', 'Frontend', 'Growth', 'Design']
const labelIcon = (l: string) => {
  const p = { size: 12, 'aria-hidden': true as const }
  return l === 'Backend' ? <Database {...p} /> : l === 'Frontend' ? <Monitor {...p} /> : l === 'Growth' ? <TrendingUp {...p} /> : l === 'Design' ? <Palette {...p} /> : <Tag {...p} />
}
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayNo = (d: string) => {
  const [m, n] = d.split(' ')
  return Date.UTC(2000, Math.max(0, months.indexOf(m)), Number(n)) / 86400000
}

export interface ProjectBoardProps {
  /** Columns in order. Set limit for a work in progress limit. */
  columns?: KanbanColumn[]
  /** Assignees, used for avatars, lanes, the filter and the picker. */
  people?: KanbanPerson[]
  /** Controlled cards in board order. Leave out for uncontrolled use. */
  cards?: KanbanCard[]
  /** Initial cards when uncontrolled. */
  defaultCards?: KanbanCard[]
  /** Called with the full ordered list after every move, edit or new card. */
  onCardsChange?: (cards: KanbanCard[]) => void
  /** Start in columns only or in swimlanes by assignee. */
  defaultGroupBy?: 'status' | 'assignee'
  /** Person id for new cards, comments and the My issues view. */
  currentUser?: string
  /** Workspace name in the sidebar. */
  workspace?: string
  /** Email shown under the current user at the foot of the sidebar. */
  userEmail?: string
  /** Project id shown first, or "all" for every project. */
  defaultProject?: string
  /** Projects in the sidebar. */
  projects?: KanbanProject[]
  /** Today's date in the "Nov 12" form. */
  today?: string
  /** The running cycle shown at the foot of the sidebar. */
  cycle?: { name: string; start: string; end: string }
  /** Extra class on the root. */
  className?: string
}

const statusIcon = (k: KanbanKind) => {
  const p = { size: 14, 'aria-hidden': true as const }
  return k === 'backlog' ? <CircleDashed {...p} /> : k === 'unstarted' ? <Circle {...p} /> : k === 'started' ? <CircleDotDashed {...p} /> : k === 'review' ? <CircleDot {...p} /> : <CircleCheck {...p} />
}
const PriorityIcon = ({ p }: { p: KanbanPriority }) => {
  const props = { size: 14, 'aria-hidden': true as const }
  return p === 'urgent' ? <CircleAlert {...props} /> : p === 'high' ? <SignalHigh {...props} /> : p === 'medium' ? <SignalMedium {...props} /> : <SignalLow {...props} />
}
const Face = ({ name, size }: { name: string; size?: 'lg' }) => <img className={size === 'lg' ? s.faceLg : s.face} src={v2Avatar(name)} alt="" />

/** A project board with projects, filters, drag between columns or lanes, and a details panel. */
export function ProjectBoard({
  columns = sampleColumns,
  people = samplePeople,
  cards: controlled,
  defaultCards = sampleCards,
  onCardsChange,
  defaultGroupBy = 'status',
  currentUser,
  workspace = 'Larkspur',
  userEmail = 'emma@larkspur.shop',
  defaultProject = 'checkout',
  projects = sampleProjects,
  today = 'Nov 12',
  cycle = { name: 'Cycle 24', start: 'Nov 9', end: 'Nov 22' },
  className,
}: ProjectBoardProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const me = currentUser ?? people[0].id
  const [inner, setInner] = useState(defaultCards)
  const cards = controlled ?? inner
  const [groupBy, setGroupBy] = useState<'status' | 'assignee'>(defaultGroupBy)
  const [project, setProject] = useState<string>(projects.some((p) => p.id === defaultProject) ? defaultProject : 'all')
  const [view, setView] = useState<'all' | 'mine'>('all')
  const [query, setQuery] = useState('')
  const [prio, setPrio] = useState('')
  const [label, setLabel] = useState('')
  const [who, setWho] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [activeId, setActiveId] = useState<string>(cards[0]?.id ?? '')
  const [lifted, setLifted] = useState<string | null>(null)
  const [navOpen, setNavOpen] = useState(false)
  const [help, setHelp] = useState(false)
  const [note, setNote] = useState('')
  const [dragging, setDragging] = useState<string | null>(null)
  const snapshot = useRef<KanbanCard[] | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const focusAfter = useRef<string | null>(null)
  const returnFocus = useRef<string | null>(null)
  const counter = useRef(300)

  const commit = useCallback((next: KanbanCard[]) => {
    if (controlled === undefined) setInner(next)
    onCardsChange?.(next)
  }, [controlled, onCardsChange])
  const person = (id: string) => people.find((p) => p.id === id)?.name ?? id
  const patch = (id: string, change: Partial<KanbanCard>) => commit(cards.map((c) => (c.id === id ? { ...c, ...change } : c)))

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return cards.filter((c) =>
      (project === 'all' || c.project === project) &&
      (view === 'all' || c.assignee === me) &&
      (!prio || c.priority === prio) &&
      (!label || c.labels.includes(label)) &&
      (!who || c.assignee === who) &&
      (!q || `${c.id} ${c.title}`.toLowerCase().includes(q)) ||
      c.id === openId || c.id === lifted,
    )
  }, [cards, project, view, me, prio, label, who, query, openId, lifted])

  useEffect(() => {
    if (!focusAfter.current) return
    const id = focusAfter.current
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`)
    if (el && document.activeElement !== el) el.focus()
    focusAfter.current = null
  })

  // Place a card at an index of a column (and lane), refusing past the limit.
  const place = (id: string, col: string, lane: string | null, index: number, announce = true): boolean => {
    const moving = cards.find((c) => c.id === id)
    const column = columns.find((c) => c.id === col)
    if (!moving || !column) return false
    const rest = cards.filter((c) => c.id !== id)
    const target = rest.filter((c) => c.status === col && (!lane || c.assignee === lane) && (project === 'all' || c.project === project))
    if (column.limit && moving.status !== col && target.length >= column.limit) {
      setNote(`${column.title} is at its limit of ${column.limit}.`)
      return false
    }
    const next: KanbanCard = { ...moving, status: col, assignee: lane ?? moving.assignee }
    const at = Math.max(0, Math.min(index, target.length))
    let pos = rest.length
    if (target[at]) pos = rest.indexOf(target[at])
    else if (target.length) pos = rest.indexOf(target[target.length - 1]) + 1
    const out = [...rest.slice(0, pos), next, ...rest.slice(pos)]
    commit(out)
    if (announce) setNote(`${moving.id} moved to ${column.title}, position ${at + 1} of ${target.length + 1}.`)
    return true
  }

  const dropAt = (id: string, x: number, y: number) => {
    const zone = document.elementsFromPoint(x, y).find((e) => e instanceof HTMLElement && e.dataset.drop) as HTMLElement | undefined
    if (!zone) return
    const col = zone.dataset.col ?? ''
    const lane = zone.dataset.lane || null
    const kids = [...zone.querySelectorAll<HTMLElement>('[data-card]')].filter((k) => k.dataset.card !== id)
    let index = kids.length
    for (let i = 0; i < kids.length; i++) {
      const r = kids[i].getBoundingClientRect()
      if (y < r.top + r.height / 2) { index = i; break }
    }
    place(id, col, lane, index)
  }

  const lanes = groupBy === 'assignee' ? people.map((p) => ({ id: p.id as string | null, name: p.name })) : [{ id: null as string | null, name: '' }]
  const cellCards = (col: string, lane: string | null) => visible.filter((c) => c.status === col && (!lane || c.assignee === lane))

  const dropZones = () => [...(rootRef.current?.querySelectorAll<HTMLElement>('[data-drop]') ?? [])]
  const moveFocus = (id: string, key: string) => {
    const zones = dropZones()
    const el = rootRef.current?.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`)
    const zone = el?.closest<HTMLElement>('[data-drop]')
    if (!el || !zone) return
    const list = [...zone.querySelectorAll<HTMLElement>('[data-card]')]
    const i = list.indexOf(el)
    let target: HTMLElement | undefined
    if (key === 'ArrowDown') target = list[i + 1]
    else if (key === 'ArrowUp') target = list[i - 1]
    else {
      const dir = key === 'ArrowRight' ? 1 : -1
      for (let z = zones.indexOf(zone) + dir; z >= 0 && z < zones.length && !target; z += dir) {
        const l = zones[z].querySelectorAll<HTMLElement>('[data-card]')
        if (l.length) target = l[Math.min(i, l.length - 1)]
      }
    }
    if (target) { target.focus(); setActiveId(target.dataset.card ?? id) }
  }

  const cancelLift = () => {
    if (snapshot.current) commit(snapshot.current)
    snapshot.current = null
    setLifted(null)
    setNote('Move cancelled.')
  }

  const onCardKey = (e: KeyboardEvent<HTMLElement>, c: KanbanCard, laneId: string | null) => {
    if (lifted === c.id) {
      const colIdx = columns.findIndex((x) => x.id === c.status)
      const same = cards.filter((x) => x.status === c.status && (!laneId || x.assignee === laneId))
      const idx = same.findIndex((x) => x.id === c.id)
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); snapshot.current = null; setLifted(null); setNote(`${c.id} dropped in ${columns[colIdx]?.title}.`); return }
      if (e.key === 'Escape') { e.preventDefault(); cancelLift(); return }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        const nc = columns[colIdx + (e.key === 'ArrowRight' ? 1 : -1)]
        if (nc && place(c.id, nc.id, laneId, idx)) focusAfter.current = c.id
        return
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault()
        if (e.shiftKey && groupBy === 'assignee') {
          const li = people.findIndex((p) => p.id === c.assignee)
          const np = people[li + (e.key === 'ArrowDown' ? 1 : -1)]
          if (np && place(c.id, c.status, np.id, idx)) focusAfter.current = c.id
        } else if (place(c.id, c.status, laneId, idx + (e.key === 'ArrowDown' ? 1 : -1))) focusAfter.current = c.id
      }
      return
    }
    if (e.key.startsWith('Arrow')) { e.preventDefault(); moveFocus(c.id, e.key) }
    else if (e.key === 'Enter') { e.preventDefault(); returnFocus.current = c.id; setOpenId(c.id) }
    else if (e.key === ' ') { e.preventDefault(); snapshot.current = cards; setLifted(c.id); setNote(`${c.id} lifted. Use arrow keys to move, space to drop, escape to cancel.`) }
  }

  const newIssue = (col = 'todo') => {
    const proj = projects.find((p) => p.id === project) ?? projects[0]
    counter.current += 1
    const created = card(`${proj.key}-${counter.current}`, 'Untitled issue', col, me, 'medium', proj.id, { estimate: 1 })
    commit([created, ...cards])
    returnFocus.current = created.id
    setOpenId(created.id)
    setNote(`${created.id} created.`)
  }

  useEffect(() => {
    if (!openId) return
    const t = window.requestAnimationFrame(() => panelRef.current?.focus())
    return () => window.cancelAnimationFrame(t)
  }, [openId])

  const closePanel = () => {
    const id = openId
    setOpenId(null)
    if (id) focusAfter.current = id
  }

  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement
    const typing = t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement
    if (e.key === 'Escape') {
      if (help) { setHelp(false); return }
      if (navOpen) { setNavOpen(false); return }
      if (openId && !lifted) { closePanel(); return }
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === '/') { e.preventDefault(); searchRef.current?.focus() }
    else if (e.key.toLowerCase() === 'c' && !lifted) { e.preventDefault(); newIssue() }
    else if (e.key === '?') { e.preventDefault(); setHelp((h) => !h) }
    else if ((e.key.toLowerCase() === 'j' || e.key.toLowerCase() === 'k') && openId && panelRef.current?.contains(t)) {
      const ids = visible.map((c) => c.id)
      const i = ids.indexOf(openId)
      const n = ids[i + (e.key.toLowerCase() === 'j' ? 1 : -1)]
      if (n) setOpenId(n)
    }
  }

  const open = cards.find((c) => c.id === openId)
  const cycleDays = dayNo(cycle.end) - dayNo(cycle.start) + 1
  const cycleDay = Math.min(cycleDays, Math.max(1, dayNo(today) - dayNo(cycle.start) + 1))
  const daysLeft = Math.max(0, dayNo(cycle.end) - dayNo(today))
  const filtered = [prio, label, who].filter(Boolean).length
  const projectCount = (id: string) => cards.filter((c) => c.project === id && columns.find((x) => x.id === c.status)?.kind !== 'done').length
  const mineCount = cards.filter((c) => c.assignee === me && columns.find((x) => x.id === c.status)?.kind !== 'done').length
  const cycleCount = cards.filter((c) => columns.find((x) => x.id === c.status)?.kind !== 'backlog').length
  const pinned = projects.filter((p) => p.pinned)
  const boards = projects.filter((p) => !p.pinned)
  const meName = person(me)
  const share = () => {
    void navigator.clipboard?.writeText(window.location.href)?.catch(() => undefined)
    setNote('Link copied.')
  }
  const toneVar = (t: KanbanProject['tone']) => `var(--tone-${t})`

  const due = (c: KanbanCard) => {
    if (!c.due) return null
    const kind = columns.find((x) => x.id === c.status)?.kind
    const diff = dayNo(c.due) - dayNo(today)
    const state = kind === 'done' ? 'plain' : diff < 0 ? 'overdue' : diff <= 2 ? 'soon' : 'plain'
    return { text: c.due, hint: state === 'overdue' ? 'overdue' : state === 'soon' ? 'due soon' : '', state }
  }

  const renderCard = (c: KanbanCard, laneId: string | null) => {
    const d = due(c)
    const doneSubs = c.subs.filter((x) => x.done).length
    const isLifted = lifted === c.id
    return (
      <motion.div
        key={c.id}
        layout={reduced ? false : 'position'}
        layoutId={groupBy === 'assignee' ? `${uid}-${c.id}` : undefined}
        transition={transitions.layout}
        className={s.card}
        data-card={c.id}
        data-lifted={isLifted || undefined}
        data-dragging={dragging === c.id || undefined}
        role="button"
        tabIndex={(activeId || cards[0]?.id) === c.id ? 0 : -1}
        aria-roledescription="draggable card"
        aria-pressed={isLifted}
        onFocus={() => setActiveId(c.id)}
        onKeyDown={(e) => onCardKey(e, c, laneId)}
        onClick={() => { returnFocus.current = c.id; setOpenId(c.id) }}
        drag={!lifted}
        dragSnapToOrigin
        dragMomentum={false}
        dragElastic={0.12}
        whileDrag={reduced ? undefined : { scale: 1.02, boxShadow: 'var(--shadow-floating)', zIndex: 5 }}
        onDragStart={() => setDragging(c.id)}
        onDragEnd={(_e, info: PanInfo) => { setDragging(null); dropAt(c.id, info.point.x - window.scrollX, info.point.y - window.scrollY) }}
      >
        <div className={s.cardTop}>
          <span className={s.cardId}>{c.id.replace('-', ' · ')}</span>
          <Face name={person(c.assignee)} />
        </div>
        <p className={s.cardTitle}>{c.title}</p>
        <div className={s.chips}>
          {(c.priority === 'urgent') && <span className={s.chip} data-p={c.priority}><PriorityIcon p={c.priority} />{priorityLabel[c.priority]}</span>}
          {c.labels.map((l) => <span key={l} className={s.chip}>{labelIcon(l)}{l}</span>)}
          <span className={s.cardMeta}>
            {c.pr && <span className={s.meta} data-state={c.pr.state}><GitPullRequest size={12} aria-hidden="true" />{c.pr.name} {c.pr.state}</span>}
            {c.subs.length > 0 && <span className={s.meta}><ListTodo size={12} aria-hidden="true" />{doneSubs}/{c.subs.length}</span>}
            {d && <span className={s.meta} data-due={d.state}><CalendarDays size={12} aria-hidden="true" />{d.text}{d.hint && <span className={s.sr}>, {d.hint}</span>}</span>}
            {c.comments.length > 0 && <span className={s.meta}><MessageSquare size={12} aria-hidden="true" />{c.comments.length}</span>}
          </span>
        </div>
        <span className={s.sr}>, assigned to {person(c.assignee)}, {priorityLabel[c.priority]} priority</span>
      </motion.div>
    )
  }

  return (
    <MotionConfig reducedMotion={reduced ? 'always' : 'never'}>
      <div ref={rootRef} className={`${s.root} ${className ?? ''}`} data-nav={navOpen || undefined} onKeyDown={onRootKey}>
        <aside className={s.sidebar} aria-label="Projects">
          <div className={s.workspace}><span className={s.logo} aria-hidden="true">{workspace[0]}</span><span className={s.wsName}>{workspace}</span></div>
          <Button size="sm" className={s.newBtn} onClick={() => newIssue()}><Plus size={14} aria-hidden="true" />New issue</Button>
          <nav className={s.nav} aria-label="Views">
            <button type="button" className={s.navItem} aria-current={view === 'mine' && project === 'all' ? 'true' : undefined} onClick={() => { setView('mine'); setProject('all'); setNavOpen(false) }}><Inbox size={14} aria-hidden="true" /><span className={s.navText}>My issues</span><span className={s.count}>{mineCount}</span></button>
            <button type="button" className={s.navItem} onClick={() => { setView('all'); setProject('all'); setGroupBy('status'); setNavOpen(false) }}><Timer size={14} aria-hidden="true" /><span className={s.navText}>Current cycle</span><span className={s.count}>{cycleCount}</span></button>
            <button type="button" className={s.navItem} aria-current={view === 'all' && project === 'all' ? 'true' : undefined} onClick={() => { setView('all'); setProject('all'); setNavOpen(false) }}><Layers size={14} aria-hidden="true" /><span className={s.navText}>All issues</span></button>
          </nav>
          {pinned.length > 0 && <p className={s.sideLabel}><Pin size={12} aria-hidden="true" />Pinned</p>}
          <nav className={s.nav} aria-label="Pinned projects">
            {pinned.map((p) => (
              <button key={p.id} type="button" className={s.navItem} aria-current={project === p.id ? 'true' : undefined} onClick={() => { setProject(p.id); setView('all'); setNavOpen(false) }}>
                <span className={s.projIcon} style={{ color: toneVar(p.tone) }} aria-hidden="true">{p.key[0]}</span>
                <span className={s.navText}>{p.name}</span>
                <span className={s.count}>{projectCount(p.id)}</span>
              </button>
            ))}
          </nav>
          {boards.length > 0 && <p className={s.sideLabel}>Boards</p>}
          <nav className={s.nav} aria-label="Boards">
            {boards.map((p) => (
              <button key={p.id} type="button" className={s.navItem} aria-current={project === p.id ? 'true' : undefined} onClick={() => { setProject(p.id); setView('all'); setNavOpen(false) }}>
                <span className={s.projIcon} style={{ color: toneVar(p.tone) }} aria-hidden="true">{p.key[0]}</span>
                <span className={s.navText}>{p.name}</span>
                <span className={s.count}>{projectCount(p.id)}</span>
              </button>
            ))}
          </nav>
          <div className={s.cycleCard}>
            <div className={s.cycleHead}><span className={s.cycleName}><Timer size={14} aria-hidden="true" />{cycle.name}</span><span className={s.muted}>{daysLeft} days left</span></div>
            <div className={s.bar} role="meter" aria-label={`${cycle.name} progress`} aria-valuemin={0} aria-valuemax={cycleDays} aria-valuenow={cycleDay}>
              <motion.span className={s.barFill} initial={false} animate={{ scaleX: cycleDay / cycleDays }} transition={transitions.spring} />
            </div>
          </div>
          <div className={s.user}>
            <Face name={meName} size="lg" />
            <span className={s.userText}><span className={s.userName}>{meName}</span><span className={s.muted}>{userEmail}</span></span>
            <button type="button" className={s.iconBtn} aria-label="Keyboard shortcuts" aria-expanded={help} onClick={() => setHelp((h) => !h)}><Keyboard size={14} aria-hidden="true" /></button>
          </div>
        </aside>
        <AnimatePresence>{navOpen && <motion.button type="button" aria-label="Close menu" className={s.scrim} onClick={() => setNavOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter} />}</AnimatePresence>

        <main className={s.main}>
          <header className={s.head}>
            <div className={s.headRow}>
              <button type="button" className={s.menuBtn} aria-label="Open menu" onClick={() => setNavOpen(true)}><Menu size={16} aria-hidden="true" /></button>
              <h1 className={s.h1}>{projects.find((p) => p.id === project)?.name ?? (view === 'mine' ? 'My issues' : 'All issues')}</h1>
              <span className={s.members} role="img" aria-label={`Members: ${people.slice(0, 4).map((p) => p.name).join(', ')}`}>
                {people.slice(0, 4).map((p) => <Face key={p.id} name={p.name} />)}
              </span>
              <span className={s.spacer} />
              <button type="button" className={s.pill} onClick={share}><Link2 size={14} aria-hidden="true" />Share</button>
            </div>
            <div className={s.filters}>
              <div className={s.group} role="radiogroup" aria-label="Group by">
                {(['status', 'assignee'] as const).map((g) => (
                  <button key={g} type="button" role="radio" aria-checked={groupBy === g} className={s.groupBtn} onClick={() => setGroupBy(g)}>
                    {groupBy === g && <motion.span layoutId={`${uid}-group`} className={s.groupThumb} transition={transitions.layout} />}
                    <span className={s.groupText}>{g === 'status' ? 'Status' : 'Assignee'}</span>
                  </button>
                ))}
              </div>
              <label className={s.pill}><SignalHigh size={14} aria-hidden="true" /><select className={s.pillSelect} aria-label="Priority" value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">Priority</option>{priorities.map((p) => <option key={p} value={p}>{priorityLabel[p]}</option>)}</select></label>
              <label className={s.pill}><Tag size={14} aria-hidden="true" /><select className={s.pillSelect} aria-label="Label" value={label} onChange={(e) => setLabel(e.target.value)}><option value="">Labels</option>{labelNames.map((l) => <option key={l}>{l}</option>)}</select></label>
              <label className={s.pill}><User size={14} aria-hidden="true" /><select className={s.pillSelect} aria-label="Assignee" value={who} onChange={(e) => setWho(e.target.value)}><option value="">Assignee</option>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
              <span className={s.filterCount} aria-live="polite">{filtered ? `${filtered} active` : ''}</span>
              <span className={s.spacer} />
              <label className={s.search}><Search size={14} aria-hidden="true" /><input ref={searchRef} type="search" aria-label="Filter issues" placeholder="Filter issues" value={query} onChange={(e) => setQuery(e.target.value)} /><kbd className={s.kbd} aria-hidden="true">/</kbd></label>
            </div>
          </header>

          <div className={s.board}>
            {lanes.map((lane) => (
              <section key={lane.id ?? 'all'} className={s.lane} aria-label={lane.name || 'Board'}>
                {lane.id && <h2 className={s.laneTitle}><Face name={lane.name} />{lane.name}</h2>}
                <div className={s.cols}>
                  {columns.map((col) => {
                    const list = cellCards(col.id, lane.id)
                    const total = cards.filter((c) => c.status === col.id && (project === 'all' || c.project === project)).length
                    const full = !!col.limit && total >= col.limit
                    return (
                      <div key={col.id} className={s.col} data-drop="1" data-col={col.id} data-lane={lane.id ?? ''} aria-label={`${col.title}, ${list.length} issues`} role="group">
                        <div className={s.colHead}>
                          <span className={s.colIcon} data-kind={col.kind}>{statusIcon(col.kind)}</span>
                          <h3 className={s.colTitle}>{col.title}</h3>
                          <span className={s.count} data-full={full || undefined}>
                            <InlineCounter value={list.length} />{col.limit ? `/${col.limit}` : ''}
                          </span>
                          <button type="button" className={s.addBtn} aria-label={`New issue in ${col.title}`} onClick={() => newIssue(col.id)}><Plus size={14} aria-hidden="true" /></button>
                        </div>
                        <div className={s.stack}>
                          {list.map((c) => renderCard(c, lane.id))}
                          {!list.length && <p className={s.empty}>No issues</p>}
                          <button type="button" className={s.addRow} onClick={() => newIssue(col.id)}><Plus size={14} aria-hidden="true" />New issue</button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ))}
          </div>

          <AnimatePresence>
            {help && (
              <motion.div className={s.help} role="dialog" aria-label="Keyboard shortcuts" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                <div className={s.helpHead}><strong>Shortcuts</strong><button type="button" className={s.iconBtn} aria-label="Close shortcuts" onClick={() => setHelp(false)}><X size={14} aria-hidden="true" /></button></div>
                <dl className={s.keys}>
                  {[['Arrow keys', 'Move between cards'], ['Enter', 'Open details'], ['Space', 'Lift or drop a card'], ['Shift and arrows', 'Change lane while lifted'], ['J and K', 'Next and previous issue'], ['/', 'Filter issues'], ['C', 'New issue'], ['Escape', 'Cancel or close']].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
                </dl>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {open && (
              <motion.aside key="panel" ref={panelRef} tabIndex={-1} className={s.panel} aria-label={`Details for ${open.id}`}
                initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24, transition: transitions.exit }} transition={transitions.spring}>
                <Details key={open.id} card={open} columns={columns} people={people} projects={projects} me={me} personName={person} patch={(c) => patch(open.id, c)} onClose={closePanel} />
              </motion.aside>
            )}
          </AnimatePresence>
        </main>
        <p className={s.sr} role="status" aria-live="polite">{note}</p>
      </div>
    </MotionConfig>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <label className={s.prop}><span className={s.propLabel}>{label}</span>{children}</label>
}

function Details({ card: c, columns, people, projects, me, personName, patch, onClose }: {
  card: KanbanCard; columns: KanbanColumn[]; people: KanbanPerson[]; projects: KanbanProject[]; me: string; personName: (id: string) => string; patch: (c: Partial<KanbanCard>) => void; onClose: () => void
}) {
  const [draft, setDraft] = useState('')
  const proj = projects.find((p) => p.id === c.project)
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter} className={s.panelBody}>
      <div className={s.panelHead}>
        <span className={s.cardId}>{c.id}{proj ? `, ${proj.name}` : ''}</span>
        <button type="button" className={s.iconBtn} aria-label="Close details" onClick={onClose}><X size={14} aria-hidden="true" /></button>
      </div>
      <input className={s.titleInput} aria-label="Title" value={c.title} onChange={(e) => patch({ title: e.target.value })} />
      <Row label="Status"><select className={s.select} value={c.status} onChange={(e) => patch({ status: e.target.value })}>{columns.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select></Row>
      <Row label="Priority"><select className={s.select} value={c.priority} onChange={(e) => patch({ priority: e.target.value as KanbanPriority })}>{priorities.map((p) => <option key={p} value={p}>{priorityLabel[p]}</option>)}</select></Row>
      <Row label="Assignee"><select className={s.select} value={c.assignee} onChange={(e) => patch({ assignee: e.target.value })}>{people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Row>
      <Row label="Estimate"><input className={s.select} type="number" min={0} max={40} value={c.estimate} onChange={(e) => patch({ estimate: Math.max(0, Number(e.target.value) || 0) })} /></Row>
      <Row label="Due"><input className={s.select} value={c.due ?? ''} placeholder="Nov 12" onChange={(e) => patch({ due: e.target.value || undefined })} /></Row>
      <fieldset className={s.labelsSet}><legend className={s.propLabel}>Labels</legend>
        <div className={s.chips}>{labelNames.map((l) => {
          const on = c.labels.includes(l)
          return <button key={l} type="button" className={s.chipBtn} aria-pressed={on} onClick={() => patch({ labels: on ? c.labels.filter((x) => x !== l) : [...c.labels, l] })}>{l}</button>
        })}</div>
      </fieldset>
      {c.subs.length > 0 && (
        <fieldset className={s.labelsSet}><legend className={s.propLabel}>Sub-issues</legend>
          {c.subs.map((x) => (
            <label key={x.id} className={s.subRow}><input type="checkbox" checked={x.done} onChange={() => patch({ subs: c.subs.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)) })} /><span data-done={x.done || undefined}>{x.text}</span></label>
          ))}
        </fieldset>
      )}
      <div className={s.labelsSet}><span className={s.propLabel}>Activity</span>
        <ul className={s.comments}>
          <li className={s.comment}><Face name={personName(c.assignee)} />{personName(c.assignee)} is assigned to this issue.</li>
          <AnimatePresence initial={false}>
            {c.comments.map((m) => (
              <motion.li key={m.id} className={s.comment} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}><Face name={m.who} /><span><strong className={s.who}>{m.who}</strong> {m.text}</span></motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <form className={s.commentForm} onSubmit={(e) => { e.preventDefault(); const t = draft.trim(); if (!t) return; patch({ comments: [...c.comments, { id: `n${c.comments.length + 1}`, who: personName(me), text: t }] }); setDraft('') }}>
          <input className={s.select} aria-label="Add a comment" placeholder="Add a comment" value={draft} onChange={(e) => setDraft(e.target.value)} />
          <Button type="submit" size="sm" variant="secondary" disabled={!draft.trim()}>Comment</Button>
        </form>
      </div>
    </motion.div>
  )
}
