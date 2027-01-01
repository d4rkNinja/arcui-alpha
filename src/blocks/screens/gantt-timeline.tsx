'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { ChartGantt, CircleAlert, CircleCheck, CircleDashed, CircleDot, Clock3, ListFilter, ListTodo, Plus, Rss, Undo2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge, type BadgeTone } from '../../components/data-display/badge/badge'
import { SortableDataTable } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import Toast from '../../components/feedback/toast/toast'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { DatePicker } from '../../components/inputs/date-picker/date-picker'
import { Input } from '../../components/inputs/input/input'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Slider } from '../../components/inputs/slider/slider'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { UserMenu } from '../../components/overlays/user-menu/user-menu'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, type ShellPanel, type NavItem } from '../navigation/app-shell'
import { GanttChart, conflictsOf, rangeText, shortDate, statusOf, statusWords, type GanttStatus, type GanttTask, type GanttZoom } from './gantt-timeline-part'
import { addDays, dayDiff, fromLocalDate, toLocalDate, weekStart } from './week-calendar-part'
import styles from './gantt-timeline.module.css'

export type { GanttStatus, GanttTask, GanttZoom } from './gantt-timeline-part'

export type GanttUpdate = { id: string; who: string; text: string; when: string; taskId?: string }
export type GanttGroupBy = 'phase' | 'team' | 'owner'

const task = (id: string, name: string, phase: string, team: string, owner: string, start: string, end: string, progress: number, dependsOn?: string[], milestone?: boolean): GanttTask =>
  ({ id, name, phase, team, owner, start, end, progress, dependsOn, milestone })

const sampleTasks: GanttTask[] = [
  task('interviews', 'Customer interviews', 'Discovery', 'Growth', 'Sofia Lindqvist', '2026-10-19', '2026-10-28', 100),
  task('usage', 'Usage analysis', 'Discovery', 'Platform', 'Leo Martins', '2026-10-22', '2026-10-30', 100),
  task('structure', 'Navigation structure', 'Design', 'Web', 'Priya Raman', '2026-10-29', '2026-11-04', 100, ['interviews']),
  task('visual', 'Visual design', 'Design', 'Web', 'Priya Raman', '2026-11-05', '2026-11-18', 70, ['structure']),
  task('testing', 'Prototype testing', 'Design', 'Growth', 'Sofia Lindqvist', '2026-11-16', '2026-11-24', 0, ['visual']),
  task('signoff', 'Design sign-off', 'Design', 'Web', 'Mei Tanaka', '2026-11-27', '2026-11-27', 0, ['testing'], true),
  task('api', 'API contracts', 'Build', 'Platform', 'Jonas Weber', '2026-11-02', '2026-11-06', 100, ['usage']),
  task('sync', 'Offline sync', 'Build', 'Platform', 'Jonas Weber', '2026-11-09', '2026-12-04', 20, ['api']),
  task('billing', 'Billing integration', 'Build', 'Platform', 'Leo Martins', '2026-11-09', '2026-11-27', 30, ['api']),
  task('shell', 'Web app shell', 'Build', 'Web', 'Amara Okafor', '2026-11-02', '2026-11-27', 15),
  task('mobile', 'Mobile app', 'Build', 'Mobile', 'Mei Tanaka', '2026-11-16', '2026-12-11', 0, ['api']),
  task('docs', 'Help centre articles', 'Launch', 'Growth', 'Amara Okafor', '2026-11-30', '2026-12-11', 0, ['billing']),
  task('freeze', 'Beta freeze', 'Launch', 'Platform', 'Jonas Weber', '2026-12-07', '2026-12-07', 0, ['sync'], true),
  task('release', 'Public launch', 'Launch', 'Growth', 'Sofia Lindqvist', '2026-12-17', '2026-12-17', 0, ['mobile', 'docs', 'freeze'], true),
]

const sampleUpdates: GanttUpdate[] = [
  { id: 'u1', who: 'Priya Raman', text: 'Raised Visual design to 70% done.', when: 'Today, 9:05 AM', taskId: 'visual' },
  { id: 'u2', who: 'Amara Okafor', text: 'Flagged Web app shell: waiting on the new tokens.', when: 'Yesterday', taskId: 'shell' },
  { id: 'u3', who: 'Jonas Weber', text: 'Marked API contracts done.', when: 'Nov 6', taskId: 'api' },
]

const statusIcons: Record<GanttStatus, typeof CircleCheck> = { done: CircleCheck, conflict: CircleAlert, behind: Clock3, planned: CircleDashed, active: CircleDot }
const statusTones: Record<GanttStatus, BadgeTone> = { done: 'success', conflict: 'danger', behind: 'warning', planned: 'neutral', active: 'info' }
const StatusBadge = ({ status }: { status: GanttStatus }) => {
  const Icon = statusIcons[status]
  return <Badge tone={statusTones[status]} size="sm" icon={<Icon size={iconSize.xs} aria-hidden="true" />}>{statusWords[status]}</Badge>
}

export type GanttTimelineProps = {
  /** The plan when the screen opens. Edits are kept inside the screen. */
  defaultTasks?: GanttTask[]
  /** Called with the whole plan after every move, resize, edit, delete and undo. */
  onTasksChange?: (tasks: GanttTask[]) => void
  /** Project name shown as the page heading. */
  project?: string
  /** The day treated as today, as YYYY-MM-DD. Pass the real date in your app. */
  today?: string
  /** Changes made by the team, newest first. */
  updates?: GanttUpdate[]
  /** How the rows are grouped at first. */
  defaultGroupBy?: GanttGroupBy
  /** How much time fits across the chart at first. */
  defaultZoom?: GanttZoom
  /** Workspace name shown above the navigation. */
  workspace?: string
  /** The signed in person. */
  user?: { name: string; email: string }
  /** `loading` shows a placeholder and `error` offers a retry while the timeline is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

export function GanttTimeline({
  defaultTasks = sampleTasks,
  onTasksChange,
  project = 'Atlas 4.0 roadmap',
  today = '2026-11-12',
  updates = sampleUpdates,
  defaultGroupBy = 'phase',
  defaultZoom = 'week',
  workspace = 'Northline',
  user = { name: 'Alex Moreno', email: 'alex@northline.example' }, status = 'ready', onRetry,
}: GanttTimelineProps) {
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status
  const [tasks, setTasks] = useState(defaultTasks)
  const [history, setHistory] = useState<GanttTask[][]>([])
  const [feed, setFeed] = useState(updates)
  const [notice, setNotice] = useState({ open: false, title: '' })
  const [zoom, setZoom] = useState<GanttZoom>(defaultZoom)
  const [groupBy, setGroupBy] = useState<GanttGroupBy>(defaultGroupBy)
  const [collapsed, setCollapsed] = useState(() => new Set<string>())
  const [query, setQuery] = useState('')
  const [owners, setOwners] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string>()
  const [draft, setDraft] = useState<GanttTask | null>(null)
  const [todayRequest, setTodayRequest] = useState(0)
  const count = useRef(0)
  /** The plan before a run of silent edits, so typing or sliding undoes in one step. */
  const before = useRef<GanttTask[] | null>(null)

  // The axis is fixed when the screen opens, so dragging never shifts it underneath the pointer.
  const [axis] = useState(() => {
    const starts = [...defaultTasks.map((x) => x.start), today].sort()
    const ends = [...defaultTasks.map((x) => x.end), today].sort()
    return { from: weekStart(addDays(starts[0], -7)), to: addDays(weekStart(addDays(ends[ends.length - 1], 35)), 6) }
  })

  const store = (next: GanttTask[]) => {
    setTasks(next)
    onTasksChange?.(next)
  }
  const commit = (next: GanttTask[], message: string, taskId?: string) => {
    const previous = before.current ?? tasks
    before.current = null
    setHistory((all) => [...all.slice(-29), previous])
    store(next)
    setNotice({ open: true, title: message })
    setFeed((all) => [{ id: `new-${++count.current}`, who: user.name, text: `${message}.`, when: 'Just now', taskId }, ...all])
  }
  const patch = (id: string, change: Partial<GanttTask>) => tasks.map((x) => (x.id === id ? { ...x, ...change } : x))
  const change = (id: string, next: Partial<GanttTask>, message: string) => commit(patch(id, next), message, id)
  const edit = (id: string, next: Partial<GanttTask>) => {
    before.current ??= tasks
    store(patch(id, next))
  }
  const settle = () => {
    const was = before.current
    before.current = null
    if (was) setHistory((all) => [...all.slice(-29), was])
  }
  const undo = () => {
    const previous = history[history.length - 1]
    if (!previous) return
    setHistory((all) => all.slice(0, -1))
    store(previous)
    setNotice({ open: true, title: 'Change undone' })
  }

  const needle = query.trim().toLowerCase()
  const people = useMemo(() => [...new Set(tasks.map((x) => x.owner))].sort(), [tasks])
  const shown = tasks.filter((x) => (!needle || x.name.toLowerCase().includes(needle)) && (!owners.length || owners.includes(x.owner)))
  const groups = [...new Set(tasks.map((x) => x[groupBy]))]
    .map((name) => ({ id: name, name, tasks: shown.filter((x) => x[groupBy] === name) }))
    .filter((g) => g.tasks.length)
  const statuses = tasks.map((x) => statusOf(x, tasks, today))
  const atRisk = statuses.filter((s) => s === 'conflict' || s === 'behind').length
  const done = Math.round(tasks.reduce((n, x) => n + x.progress, 0) / Math.max(1, tasks.length))
  const selected = tasks.find((x) => x.id === selectedId)
  const filtering = Boolean(needle || owners.length)
  const clear = () => { setQuery(''); setOwners([]) }

  const open = (id: string) => {
    settle()
    setDraft(null)
    setSelectedId(id)
  }
  const close = () => {
    settle()
    setSelectedId(undefined)
    setDraft(null)
  }
  const create = () => {
    setSelectedId(undefined)
    setDraft({ id: 'draft', name: '', phase: tasks[0]?.phase ?? 'Build', team: tasks[0]?.team ?? 'Web', owner: user.name, start: today, end: addDays(today, 6), progress: 0 })
  }
  const add = (event: FormEvent) => {
    event.preventDefault()
    if (!draft) return
    const added = { ...draft, id: `task-${++count.current}`, name: draft.name.trim() || 'Untitled task' }
    commit([...tasks, added], `Added ${added.name}`, added.id)
    clear()
    setDraft(null)
  }
  const remove = (gone: GanttTask) => {
    commit(tasks.filter((x) => x.id !== gone.id).map((x) => (x.dependsOn?.includes(gone.id) ? { ...x, dependsOn: x.dependsOn.filter((d) => d !== gone.id) } : x)), `Deleted ${gone.name}`)
    close()
  }

  const panel: ShellPanel | null = draft
    ? {
        id: 'draft',
        title: 'New task',
        description: rangeText(draft),
        content: <TaskForm task={draft} tasks={tasks} people={[...new Set([user.name, ...people])]} autoFocus today={today} onEdit={(x) => setDraft((d) => d && { ...d, ...x })} onSettle={() => {}} />,
        footer: <form className={styles.panelActions} onSubmit={add}><Button type="button" variant="ghost" onClick={close}>Cancel</Button><Button type="submit">Add task</Button></form>,
      }
    : selected
      ? {
          id: selected.id,
          title: selected.name || 'Untitled task',
          description: `${rangeText(selected)}, ${selected.milestone ? 'milestone' : `${dayDiff(selected.start, selected.end) + 1} days`}`,
          content: <TaskForm task={selected} tasks={tasks} people={people} today={today} onEdit={(x) => edit(selected.id, x)} onSettle={settle} onOpen={open} />,
          footer: <div className={styles.panelActions}><Button variant="ghost" onClick={() => remove(selected)}>Delete task</Button><Button variant="secondary" onClick={close}>Done</Button></div>,
        }
      : null

  const filters = (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="sm" variant="secondary" aria-label={filtering ? 'Filter, on' : 'Filter'}>
          <ListFilter size={iconSize.sm} aria-hidden="true" /> Filter
          {filtering && <span className={styles.filterDot} aria-hidden="true" />}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className={styles.filters} aria-label="Filter tasks">
        <SearchField label="Task name" value={query} onValueChange={setQuery} resultCount={needle ? shown.length : undefined} placeholder="Search tasks" />
        <fieldset>
          <legend>Owner</legend>
          {people.map((name) => <Checkbox key={name} label={name} checked={owners.includes(name)} onCheckedChange={(on) => setOwners((all) => (on === true ? [...all, name] : all.filter((x) => x !== name)))} />)}
        </fieldset>
        {filtering && <Button size="sm" variant="ghost" onClick={clear}>Clear filter</Button>}
      </PopoverContent>
    </Popover>
  )

  const empty = <EmptyState title="No tasks match" description="Try another name or owner." action={<Button variant="secondary" onClick={clear}>Clear filter</Button>} />
  const milestones = tasks.filter((x) => x.milestone).sort((a, b) => a.start.localeCompare(b.start))

  const timeline = (
    <div className={styles.app}>
      <div className={styles.intro}>
        <h1>{project}</h1>
        <p>
          <AnimatedCounter value={done} size="sm" suffix="%" /> done across {tasks.length} tasks,{' '}
          {atRisk ? <span className={styles.risk}>{atRisk} at risk</span> : 'nothing at risk'}
        </p>
        <ul aria-label="Milestones">
          {milestones.map((m) => (
            // reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label
            <li key={m.id}><button type="button" onClick={() => open(m.id)}><i aria-hidden="true" />{m.name}<span>{shortDate(m.start)}</span></button></li>
          ))}
        </ul>
      </div>
      <div className={styles.toolbar}>
        {filters}
        <div className={styles.group}>
          <Select variant="inline" label="Group by" value={groupBy} onValueChange={(v) => { setGroupBy(v as GanttGroupBy); setCollapsed(new Set()) }} options={[{ value: 'phase', label: 'Phase' }, { value: 'team', label: 'Team' }, { value: 'owner', label: 'Owner' }]} />
        </div>
        <span className={styles.spacer} />
        <SegmentedControl label="Zoom" value={zoom} onValueChange={(v) => setZoom(v as GanttZoom)} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
        <Button size="sm" variant="secondary" className={styles.todayButton} onClick={() => setTodayRequest((n) => n + 1)}>Today</Button>
        <Button iconOnly size="sm" variant="ghost" aria-label="Undo last change" disabled={!history.length} onClick={undo}><Undo2 size={iconSize.md} aria-hidden="true" /></Button>
      </div>
      {groups.length === 0 ? <div className={styles.emptyWrap}>{empty}</div> : (
        <GanttChart
          groups={groups}
          tasks={tasks}
          today={today}
          from={axis.from}
          to={axis.to}
          zoom={zoom}
          collapsed={collapsed}
          selectedId={selectedId}
          todayRequest={todayRequest}
          onToggle={(id) => setCollapsed((set) => { const copy = new Set(set); if (!copy.delete(id)) copy.add(id); return copy })}
          onOpen={open}
          onChange={change}
        />
      )}
    </div>
  )

  const list = (
    <div className={styles.page}>
      <div className={styles.listBar}>{filters}</div>
      {shown.length === 0 ? empty : (
        <SortableDataTable
          caption="Tasks"
          rowKey="id"
          defaultSort={{ key: 'start', direction: 'asc' }}
          rows={shown.map((x) => ({ ...x, status: statusWords[statusOf(x, tasks, today)] }))}
          columns={[
            // reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label
            { key: 'name', label: 'Task', sortable: true, render: (_, row) => <button type="button" className={styles.link} onClick={() => open(row.id)}>{row.name}</button> },
            { key: 'owner', label: 'Owner', sortable: true },
            { key: 'start', label: 'Start', sortable: true, render: (_, row) => shortDate(row.start) },
            { key: 'end', label: 'Due', sortable: true, render: (_, row) => shortDate(row.end) },
            { key: 'progress', label: 'Done', sortable: true, numeric: true, render: (_, row) => `${row.progress}%` },
            { key: 'status', label: 'Status', sortable: true, render: (_, row) => <StatusBadge status={statusOf(row, tasks, today)} /> },
          ]}
        />
      )}
    </div>
  )

  const activity = (
    <div className={styles.page}>
      {feed.length === 0 && <EmptyState title="No updates yet" description="Changes to the plan are listed here." />}
      <ul className={styles.feed}>
        <AnimatePresence initial={false}>
          {feed.map((u) => (
            <motion.li key={u.id} {...collapse}>
              <div>
                <Avatar name={u.who} size="md" aria-hidden="true" />
                <p><strong>{u.who}</strong><span>{u.text}</span><small>{u.when}</small></p>
                {u.taskId && tasks.some((x) => x.id === u.taskId) && <Button size="sm" variant="ghost" aria-label={`Open task: ${tasks.find((x) => x.id === u.taskId)!.name}`} onClick={() => open(u.taskId!)}>Open</Button>}
              </div>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </div>
  )

  const newTask = <Button size="sm" onClick={create}><Plus size={iconSize.sm} aria-hidden="true" /> New task</Button>

  const placeholder = load === 'loading' ? <Skeleton label="Loading timeline" variant="rows" lines={8} />
    : (
      <Alert tone="danger" title="The timeline did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    )
  const loaded = (items: NavItem[]) => (load === 'ready' ? items : items.map((item) => ({ ...item, content: placeholder, actions: undefined, tabs: undefined, flush: false })))

  return (
    <>
      <AppShell
        brand={workspace}
        height="full"
        footer={<UserMenu user={user} showName showTheme={false} align="start" />}
        panel={panel}
        onPanelClose={close}
        items={loaded([
          { id: 'timeline', label: 'Timeline', icon: <ChartGantt size={iconSize.md} aria-hidden="true" />, flush: true, actions: newTask, content: timeline },
          { id: 'list', label: 'List', icon: <ListTodo size={iconSize.md} aria-hidden="true" />, actions: newTask, content: list },
          { id: 'updates', label: 'Updates', icon: <Rss size={iconSize.md} aria-hidden="true" />, content: activity },
        ])}
      />
      <div className={styles.notice}>
        <Toast open={notice.open} title={notice.title} duration={5000} onOpenChange={(next) => !next && setNotice((n) => ({ ...n, open: false }))} action={history.length && notice.title !== 'Change undone' ? { label: 'Undo', onClick: undo } : undefined} />
      </div>
    </>
  )
}

/** The body of the task panel. Edits apply as they are made. */
function TaskForm({ task: current, tasks, people, today, autoFocus, onEdit, onSettle, onOpen }: {
  task: GanttTask
  tasks: GanttTask[]
  people: string[]
  today: string
  autoFocus?: boolean
  onEdit: (patch: Partial<GanttTask>) => void
  onSettle: () => void
  onOpen?: (id: string) => void
}) {
  const name = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!autoFocus) return
    const frame = requestAnimationFrame(() => name.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [autoFocus])

  const options = (values: string[]) => values.map((value) => ({ value, label: value }))
  const conflicts = conflictsOf(current, tasks)
  const depends = (current.dependsOn ?? []).map((id) => tasks.find((x) => x.id === id)).filter((x): x is GanttTask => Boolean(x))
  const blocks = tasks.filter((x) => x.dependsOn?.includes(current.id))
  // Anything that already waits on this task would make a loop.
  const waiting = new Set([current.id])
  for (let grew = true; grew;) {
    grew = false
    for (const x of tasks) if (!waiting.has(x.id) && x.dependsOn?.some((d) => waiting.has(d))) { waiting.add(x.id); grew = true }
  }
  const candidates = tasks.filter((x) => !waiting.has(x.id) && !current.dependsOn?.includes(x.id))
  const setDates = (start: string, end: string) => {
    onEdit(current.milestone ? { start, end: start } : { start, end: end < start ? start : end })
    onSettle()
  }

  return (
    <div className={styles.form}>
      <div><StatusBadge status={statusOf(current, tasks, today)} /></div>
      {conflicts.length > 0 && (
        <div className={styles.warning} role="status">
          <p>Starts before {conflicts.map((x) => x.name).join(' and ')} {conflicts.length === 1 ? 'ends' : 'end'}.</p>
          <Button size="sm" variant="secondary" onClick={() => {
            const start = addDays(conflicts.map((x) => x.end).sort().reverse()[0], 1)
            onEdit({ start, end: addDays(start, dayDiff(current.start, current.end)) })
            onSettle()
          }}>Move after</Button>
        </div>
      )}
      <Input ref={name} label="Name" value={current.name} placeholder="Name the task" onChange={(e) => onEdit({ name: e.target.value })} onBlur={onSettle} />
      <Select label="Owner" value={current.owner} onValueChange={(owner) => { onEdit({ owner }); onSettle() }} options={options(people)} />
      <div className={styles.pair}>
        <Select label="Team" value={current.team} onValueChange={(team) => { onEdit({ team }); onSettle() }} options={options([...new Set([...tasks.map((x) => x.team), current.team])])} />
        <Select label="Phase" value={current.phase} onValueChange={(phase) => { onEdit({ phase }); onSettle() }} options={options([...new Set([...tasks.map((x) => x.phase), current.phase])])} />
      </div>
      <div className={styles.pair}>
        <DatePicker label={current.milestone ? 'Date' : 'Start'} value={toLocalDate(current.start)} onChange={(d) => d && setDates(fromLocalDate(d), current.end)} />
        {!current.milestone && <DatePicker label="Due" value={toLocalDate(current.end)} minDate={toLocalDate(current.start)} onChange={(d) => d && setDates(current.start, fromLocalDate(d))} />}
      </div>
      <Slider label="Progress" value={current.progress} step={5} format={(v) => `${v}%`} onValueChange={(progress) => onEdit({ progress })} onValueCommit={onSettle} />
      <section className={styles.links} aria-label="Dependencies">
        <h4>Waits for</h4>
        {depends.length === 0 && <p>Nothing has to finish first.</p>}
        <ul>
          {depends.map((x) => (
            <li key={x.id}>
              {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
              <button type="button" className={styles.link} onClick={() => onOpen?.(x.id)}>{x.name}</button>
              <span>ends {shortDate(x.end)}</span>
              <Button iconOnly size="xs" variant="ghost" aria-label={`Remove dependency on ${x.name}`} onClick={() => { onEdit({ dependsOn: current.dependsOn!.filter((d) => d !== x.id) }); onSettle() }}><X size={iconSize.sm} aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
        {candidates.length > 0 && <Select key={current.dependsOn?.length ?? 0} label="Add a dependency" placeholder="Choose a task" onValueChange={(id) => { onEdit({ dependsOn: [...(current.dependsOn ?? []), id] }); onSettle() }} options={candidates.map((x) => ({ value: x.id, label: x.name }))} />}
        {blocks.length > 0 && (
          <>
            <h4>Holds up</h4>
            <ul>
              {/* reuse-ok: a grid cell, row or chip that is one hit area with its own layout; Button centres one label */}
              {blocks.map((x) => <li key={x.id}><button type="button" className={styles.link} onClick={() => onOpen?.(x.id)}>{x.name}</button><span>starts {shortDate(x.start)}</span></li>)}
            </ul>
          </>
        )}
      </section>
    </div>
  )
}
