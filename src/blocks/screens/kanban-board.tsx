'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CalendarClock, CircleUser, CreditCard, Link2, Plus, Smartphone, Trash2, Webhook } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { FilterMenu, FilterToolbar, type FilterChip } from '../../components/data-display/filter-toolbar/filter-toolbar'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Progress } from '../../components/feedback/progress/progress'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import Toast from '../../components/feedback/toast/toast'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Announce, useReturnFocus } from '../../components/kit/kit'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { AppShell, type NavItem } from '../navigation/app-shell'
import {
  labelNames, priorities, sampleIssues, samplePeople, sampleProjects, statusName,
  type BoardIssue, type BoardProject, type BoardStatus,
} from './kanban-board-data'
import { BoardIssueDetail } from './kanban-board-issue'
import { BoardColumns, type BoardSpot } from './kanban-board-lanes'
import s from './kanban-board.module.css'

export type { BoardIssue, BoardProject, BoardStatus, BoardPriority, BoardSubtask, BoardEntry } from './kanban-board-data'

const addDays = (iso: string, days: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
const projectIcons = [<CreditCard key="c" size={iconSize.md} />, <Webhook key="w" size={iconSize.md} />, <Smartphone key="s" size={iconSize.md} />]

export type KanbanBoardProps = {
  /** Workspace name at the top of the sidebar. */
  workspace?: string
  /** Boards listed in the sidebar. The key prefixes new issue ids. */
  projects?: BoardProject[]
  /** Issues across every project. Array order is the order inside each column. */
  defaultIssues?: BoardIssue[]
  /** People an issue can be assigned to. */
  people?: string[]
  /** The signed in person, used by My issues and comments. */
  currentUser?: string
  /** The day, as an ISO date, that due dates are measured against. */
  today?: string
  /** Name of the running cycle in the sidebar. */
  cycle?: string
  /** Shows a placeholder while issues load, or a retry when loading failed. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when someone asks to load again. */
  onRetry?: () => void
  /** Called with every issue after a change, so the app can save it. */
  onIssuesChange?: (issues: BoardIssue[]) => void
}

/** A project board screen: projects and views in the sidebar, filters, drag between columns or lanes, and an editable issue panel. */
export function KanbanBoard({
  workspace = 'Northline', projects = sampleProjects, defaultIssues = sampleIssues, people = samplePeople, currentUser = 'Ava Mitchell',
  today = '2026-03-10', cycle = 'Cycle 12', status = 'ready', onRetry, onIssuesChange,
}: KanbanBoardProps) {
  const [issues, setIssues] = useState(defaultIssues)
  const [page, setPage] = useState(projects[0]?.id ?? 'mine')
  const [mode, setMode] = useState('status')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterChip[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [composing, setComposing] = useState<{ status: BoardStatus; lane?: string } | null>(null)
  const back = useReturnFocus()
  const compose = (next: { status: BoardStatus; lane?: string } | null) => { if (next) back.remember(); else back.restore(); setComposing(next) }
  const openIssue = (id: string) => { back.remember(); setOpenId(id) }
  // Issues added or edited since the filters last changed stay on screen.
  const [kept, setKept] = useState<string[]>([])
  const [toast, setToast] = useState<{ id: number; title: string; undo?: BoardIssue[] } | null>(null)
  const [note, setNote] = useState('')
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status

  const commit = (next: BoardIssue[]) => {
    setIssues(next)
    onIssuesChange?.(next)
    // An older Undo would also revert this change, so it is withdrawn.
    setToast((t) => (t?.undo ? { ...t, undo: undefined } : t))
  }
  const tell = (title: string, undo?: BoardIssue[]) => { setToast((t) => ({ id: (t?.id ?? 0) + 1, title, undo })); setNote(title) }

  const inScope = (id: string) => issues.filter((i) =>
    id === 'mine' ? i.assignee === currentUser
      : id === 'due' ? i.status !== 'done' && i.due !== undefined && i.due <= addDays(today, 7)
        : i.project === id)
  const scope = inScope(page)
  const needle = query.trim().toLowerCase()
  const matches = (i: BoardIssue) =>
    (!needle || `${i.id} ${i.title}`.toLowerCase().includes(needle)) &&
    filters.every((f) =>
      f.id === 'priority' ? priorities.find((p) => p.id === i.priority)!.name === f.value
        : f.id === 'label' ? i.labels.includes(f.value!)
          : (i.assignee ?? 'Unassigned') === f.value)
  const shown = scope.filter((i) => kept.includes(i.id) || matches(i))
  const filtering = needle !== '' || filters.length > 0
  const lanes = mode === 'people' ? [...people, ''].filter((name) => shown.some((i) => (i.assignee ?? '') === name)) : undefined
  const open = issues.find((i) => i.id === openId)

  const refilter = () => setKept([])
  const clearFilters = () => { setQuery(''); setFilters([]); refilter() }

  const move = (id: string, spot: BoardSpot) => {
    const card = issues.find((i) => i.id === id)
    if (!card) return
    const assignee = spot.lane === undefined ? card.assignee : spot.lane || undefined
    const changed = card.status !== spot.status ? `Moved ${id} to ${statusName(spot.status)}` : assignee !== card.assignee ? `Assigned ${id} to ${assignee ?? 'no one'}` : null
    const rest = issues.filter((i) => i.id !== id)
    const at = spot.before === null ? rest.length : rest.findIndex((i) => i.id === spot.before)
    const activity = card.status === spot.status ? card.activity : [...card.activity, { id: `m${card.activity.length}`, who: currentUser, text: `moved this to ${statusName(spot.status)}`, when: 'Just now' }]
    rest.splice(at < 0 ? rest.length : at, 0, { ...card, status: spot.status, assignee, activity })
    commit(rest)
    setKept((k) => [...k, id])
    if (changed) tell(changed, issues)
    else {
      const column = rest.filter((i) => i.status === spot.status && i.project === card.project)
      setNote(`Moved ${id} to position ${column.findIndex((i) => i.id === id) + 1} of ${column.length}`)
    }
  }

  const edit = (id: string, patch: Partial<BoardIssue>) => {
    commit(issues.map((i) => (i.id === id ? { ...i, ...patch } : i)))
    setKept((k) => (k.includes(id) ? k : [...k, id]))
  }

  const add = (column: BoardStatus, title: string, lane?: string) => {
    const project = projects.find((p) => p.id === page) ?? projects[0]!
    const last = Math.max(100, ...issues.filter((i) => i.project === project.id).map((i) => Number(i.id.split('-')[1]) || 0))
    const id = `${project.key}-${last + 1}`
    commit([...issues, {
      id, project: project.id, title, status: column, priority: 'medium', labels: [], subtasks: [],
      assignee: lane !== undefined ? lane || undefined : page === 'mine' ? currentUser : undefined,
      due: page === 'due' ? addDays(today, 2) : undefined,
      activity: [{ id: 'created', who: currentUser, text: 'created the issue', when: 'Just now' }],
    }])
    setKept((k) => [...k, id])
    setNote(`Added ${id} to ${statusName(column)}`)
  }

  const remove = (id: string) => {
    commit(issues.filter((i) => i.id !== id))
    setOpenId(null)
    tell(`Deleted ${id}`, issues)
  }

  const goTo = (next: string) => { setPage(next); setComposing(null); refilter() }

  const newIssue = (
    <Button size="sm" variant="primary" onClick={() => compose({ status: 'todo', lane: lanes?.[0] })}>
      <Plus size={iconSize.sm} aria-hidden="true" />New issue
    </Button>
  )

  const board = (
    <div className={s.screen}>
      <div className={s.toolbar}>
        <SegmentedControl className={s.mode} label="Group the board" value={mode} onValueChange={(v) => { setMode(v); setComposing(null) }}
          options={[{ value: 'status', label: 'Board' }, { value: 'people', label: 'By assignee' }]} />
        <FilterMenu
          label="Filter"
          align="start"
          active={filters}
          fields={[
            { id: 'priority', label: 'Priority', options: priorities.map((p) => p.name) },
            { id: 'label', label: 'Label', options: labelNames },
            { id: 'assignee', label: 'Assignee', options: [...people, 'Unassigned'] },
          ]}
          onSelect={(chip) => { setFilters((f) => [...f.filter((x) => x.id !== chip.id), chip]); refilter() }}
        />
        <div className={s.search}><SearchField label="Search issues" placeholder="Search issues" shortcut="/" value={query} onValueChange={(v) => { setQuery(v); refilter() }} /></div>
      </div>
      <AnimatePresence initial={false}>
        {filters.length > 0 && (
          <motion.div key="chips" {...collapse}>
            <div className={s.chips}>
              <FilterToolbar variant="plain" label="Applied filters" filters={filters} onRemove={(id) => { setFilters((f) => f.filter((x) => x.id !== id)); refilter() }} onClearAll={clearFilters} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      {load === 'loading' ? (
        <div className={s.state}><Skeleton variant="rows" lines={6} label="Loading issues" /></div>
      ) : load === 'error' ? (
        <div className={s.state}>
          <EmptyState title="The board did not load" description="Your issues are safe. Check the connection and try again."
            action={<Button variant="secondary" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>} />
        </div>
      ) : filtering && shown.length === 0 ? (
        <div className={s.state}>
          <EmptyState title="No issues match" description="Try another word or remove a filter." action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />
        </div>
      ) : (
        <BoardColumns
          issues={shown} all={scope} lanes={lanes} today={today} openId={openId}
          onOpen={openIssue} onMove={move} onAdd={add} composing={composing} onCompose={compose}
        />
      )}
    </div>
  )

  const openCount = (id: string) => inScope(id).filter((i) => i.status !== 'done').length
  const view = (id: string, label: string, group: string, icon: NavItem['icon']): NavItem => {
    const faces = [...new Set(inScope(id).map((i) => i.assignee).filter((n): n is string => !!n))]
    return {
      id, label, group, icon, badge: openCount(id), flush: true, content: board,
      actions: (
        <div className={s.pageActions}>
          {faces.length > 1 && <div className={s.faces}><AvatarGroup size="sm" label={`${label} team`} members={faces.map((name) => ({ name, src: v2Avatar(name) }))} /></div>}
          {newIssue}
        </div>
      ),
    }
  }
  const items: NavItem[] = [
    view('mine', 'My issues', 'Views', <CircleUser size={iconSize.md} />),
    view('due', 'Due this week', 'Views', <CalendarClock size={iconSize.md} />),
    ...projects.map((p, i) => view(p.id, p.name, 'Projects', projectIcons[i % projectIcons.length])),
  ]

  const counted = issues.filter((i) => i.status !== 'backlog')
  const finished = counted.filter((i) => i.status === 'done').length

  return (
    <>
      <AppShell
        brand={workspace}
        height="full"
        items={items}
        page={page}
        onPageChange={goTo}
        footer={
          <div className={s.footer}>
            <Progress label={cycle} value={finished} max={Math.max(1, counted.length)} detail={`${finished} of ${counted.length} done, ends Mar 20`} />
            <p className={s.account}>
              <Avatar name={currentUser} src={v2Avatar(currentUser)} size="sm" />
              <span>{currentUser}<small>Sample workspace</small></span>
            </p>
          </div>
        }
        panel={open ? {
          id: open.id,
          title: open.id,
          description: projects.find((p) => p.id === open.project)?.name,
          content: <BoardIssueDetail key={open.id} issue={open} people={people} currentUser={currentUser} onChange={(patch) => edit(open.id, patch)} />,
          footer: (
            <div className={s.panelFoot}>
              <Button size="sm" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(`${window.location.href.split('?')[0]}?issue=${open.id}`).catch(() => {}); tell(`Copied link to ${open.id}`) }}>
                <Link2 size={iconSize.sm} aria-hidden="true" /> Copy link
              </Button>
              <Button size="sm" variant="ghost" onClick={() => remove(open.id)}><Trash2 size={iconSize.sm} aria-hidden="true" /> Delete issue</Button>
            </div>
          ),
        } : null}
        onPanelClose={() => { setOpenId(null); back.restore() }}
      />
      {toast && (
        <div className={s.toast}>
          <Toast key={toast.id} title={toast.title} duration={6000} onOpenChange={(o) => { if (!o) setToast(null) }}
            action={toast.undo ? { label: 'Undo', onClick: () => { commit(toast.undo!); setNote('Undone') } } : undefined} />
        </div>
      )}
      <Announce>{note}</Announce>
    </>
  )
}
