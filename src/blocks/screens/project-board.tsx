'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { FolderKanban, ListChecks, Plus, Trash2 } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import Toast from '../../components/feedback/toast/toast'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, ShellSearch, type NavItem } from '../navigation/app-shell'
import {
  healthLabels, sampleActivity, sampleProjects, sampleTasks, sampleViewer, stageLabel,
  type BoardActivity, type BoardProject, type BoardTask, type Health, type Stage,
} from './project-board-data'
import { ActivityList, Overview } from './project-board-overview'
import { TaskDetail } from './project-board-panel'
import { TaskList, TaskRow } from './project-board-tasks'
import { useReturnFocus } from '../../components/kit/kit'
import css from './project-board.module.css'

export type { BoardActivity, BoardProject, BoardTask }

export type ProjectBoardProps = {
  /** Workspace name shown above the sidebar. */
  brand?: string
  /** Projects with their milestones and members. */
  projects?: BoardProject[]
  /** Tasks across all projects, in board order. Edits are kept in local state. */
  tasks?: BoardTask[]
  /** What already happened, newest first. */
  activity?: BoardActivity[]
  /** The signed in person, for My tasks, comments and the activity log. */
  viewer?: string
  /** The project shown first. */
  defaultProject?: string
  /** The project view shown first. */
  defaultTab?: 'overview' | 'tasks' | 'activity'
  /** Called after any task edit. */
  onTaskChange?: (task: BoardTask) => void
  /** Called when a task changes stage. */
  onTaskMove?: (task: BoardTask) => void
  /** `loading` shows a placeholder and `error` offers a retry while the project is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

type Notice = { open: boolean; title: string; description?: string; undo?: () => void }

/** The first milestone that still has open work. */
const nextMilestone = (project: BoardProject, tasks: BoardTask[]) =>
  (project.milestones.find((m) => tasks.some((t) => t.milestoneId === m.id && t.stage !== 'done')) ?? project.milestones[0]).id

function NewTask({ open, onOpenChange, project, milestone, viewer, onCreate }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: BoardProject
  milestone: string
  viewer: string
  onCreate: (task: { title: string; milestoneId: string; assignee: string }) => void
}) {
  const mine = project.members.includes(viewer) ? viewer : project.members[0]
  const [title, setTitle] = useState('')
  const [pickedMilestone, setMilestone] = useState<string>()
  const [assignee, setAssignee] = useState<string>()
  const [error, setError] = useState('')
  const back = useReturnFocus()
  const close = (next: boolean) => {
    onOpenChange(next)
    if (!next) { setTitle(''); setError(''); setMilestone(undefined); setAssignee(undefined) }
  }
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!title.trim()) return setError('Give the task a title.')
    onCreate({ title: title.trim(), milestoneId: pickedMilestone ?? milestone, assignee: assignee ?? mine })
    close(false)
  }
  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent title="New task" description={project.name} size="sm" {...back.dialog}>
        <form className={css.newTask} onSubmit={submit} noValidate>
          <Input label="Title" value={title} error={error} autoComplete="off" onChange={(e) => { setTitle(e.target.value); setError('') }} />
          <Select label="Milestone" value={pickedMilestone ?? milestone} onValueChange={setMilestone} options={project.milestones.map((m) => ({ value: m.id, label: m.name }))} />
          <Select label="Assignee" value={assignee ?? mine} onValueChange={setAssignee} options={project.members.map((m) => ({ value: m, label: m }))} />
          <div className={css.dialogFoot}>
            <Button type="button" variant="ghost" onClick={() => close(false)}>Cancel</Button>
            <Button type="submit">Add task</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** A project workspace: progress and milestones, a task list you drag between stages, activity, and a task panel. */
export function ProjectBoard({
  brand = 'Northline', projects: initialProjects = sampleProjects, tasks: initialTasks = sampleTasks, activity: initialActivity = sampleActivity,
  viewer = sampleViewer, defaultProject, defaultTab = 'overview', onTaskChange, onTaskMove, status = 'ready', onRetry,
}: ProjectBoardProps) {
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status
  const first = initialProjects.find((p) => p.id === defaultProject) ?? initialProjects[0]
  const [projects, setProjects] = useState(initialProjects)
  const [tasks, setTasks] = useState(initialTasks)
  const [activity, setActivity] = useState(initialActivity)
  const [page, setPage] = useState(first.id)
  const [tab, setTab] = useState<string>(defaultTab)
  const [milestones, setMilestones] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<string | null>(null)
  const [who, setWho] = useState('all')
  const [person, setPerson] = useState<string | null>(null)
  const [scope, setScope] = useState('all')
  const [kind, setKind] = useState('all')
  const [creating, setCreating] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [announce, setAnnounce] = useState('')
  const panelBack = useReturnFocus()
  const openTask = (id: string) => { panelBack.remember(); setSelected(id) }
  const counter = useRef(0)

  const project = projects.find((p) => p.id === page) ?? projects.find((p) => p.id === tasks.find((t) => t.id === selected)?.projectId) ?? first
  const mine = tasks.filter((t) => t.projectId === project.id)
  const milestone = milestones[project.id] ?? nextMilestone(project, mine)
  const say = (title: string, description?: string, undo?: () => void) => setNotice({ open: true, title, description, undo })
  const hideNotice = () => setNotice((n) => n && { ...n, open: false })
  const log = (projectId: string, text: string, logKind: BoardActivity['kind'] = 'task') =>
    setActivity((all) => [{ id: `n${++counter.current}`, projectId, who: viewer, text, kind: logKind, day: 0, time: 'just now' }, ...all])

  const change = (task: BoardTask, patch: Partial<BoardTask>, note?: string) => {
    const next = { ...task, ...patch }
    setTasks((all) => all.map((t) => (t.id === task.id ? { ...t, ...patch } : t)))
    if (note) log(task.projectId, note)
    onTaskChange?.(next)
    if (patch.stage && patch.stage !== task.stage) onTaskMove?.(next)
  }

  const toggle = (task: BoardTask) => {
    const stage: Stage = task.stage === 'done' ? 'progress' : 'done'
    change(task, { stage }, `${stage === 'done' ? 'completed' : 'reopened'} ${task.title}`)
    say(stage === 'done' ? 'Task completed' : 'Task reopened', task.title, () => setTasks((all) => all.map((t) => (t.id === task.id ? { ...t, stage: task.stage } : t))))
  }

  // The filtered rows keep their slots in the full list, so hidden tasks do not move.
  const arrange = (order: string[], moved: string, stage: Stage) =>
    setTasks((all) => {
      const byId = new Map(all.map((t) => [t.id, t]))
      const visible = new Set(order)
      // Done rows that are folded away are not in the order, so a row dropped there joins them.
      let n = 0
      return all.map((t) => (visible.has(t.id) ? byId.get(order[n++])! : t)).map((t) => (t.id === moved ? { ...t, stage } : t))
    })

  const before = useRef<{ id: string; stage: Stage } | null>(null)
  const settle = (id: string) => {
    // Runs after the state from the move has been applied.
    setTasks((all) => {
      const task = all.find((t) => t.id === id)
      if (task) queueMicrotask(() => {
        setAnnounce(`${task.title}, ${stageLabel(task.stage)}`)
        const was = before.current
        if (was && was.id === id && was.stage !== task.stage) {
          log(task.projectId, `moved ${task.title} to ${stageLabel(task.stage)}`)
          onTaskMove?.(task)
        }
        before.current = null
      })
      return all
    })
  }
  const arrangeFrom = (order: string[], moved: string, stage: Stage) => {
    if (before.current?.id !== moved) before.current = { id: moved, stage: tasks.find((t) => t.id === moved)!.stage }
    arrange(order, moved, stage)
  }

  const create = ({ title, milestoneId, assignee }: { title: string; milestoneId: string; assignee: string }) => {
    const id = `${project.id}-new-${++counter.current}`
    const due = project.milestones.find((m) => m.id === milestoneId)!.due
    setTasks((all) => [...all, { id, projectId: project.id, milestoneId, title, stage: 'planned', assignee, priority: 'Medium', due: Math.max(due, 1), subtasks: [], comments: [] }])
    setMilestones((all) => ({ ...all, [project.id]: milestoneId }))
    setWho('all'); setPerson(null); setScope('all')
    log(project.id, `added ${title}`)
    say('Task added', title, () => { setTasks((all) => all.filter((t) => t.id !== id)); setSelected((s) => (s === id ? null : s)) })
  }

  const remove = (task: BoardTask) => {
    const at = tasks.findIndex((t) => t.id === task.id)
    setTasks((all) => all.filter((t) => t.id !== task.id))
    setSelected(null)
    say('Task deleted', task.title, () => setTasks((all) => [...all.slice(0, at), task, ...all.slice(at)]))
  }

  const filtered = mine.filter((t) =>
    (who === 'all' || (who === 'mine' ? t.assignee === viewer : t.due <= 7 && t.stage !== 'done'))
    && (!person || t.assignee === person)
    && (scope === 'all' || !project.milestones.some((m) => m.id === scope) || t.milestoneId === scope))
  const clear = () => { setWho('all'); setPerson(null); setScope('all') }

  const tasksView = (
    <div className={css.tasksView}>
      <div className={css.filters}>
        <SegmentedControl label="Show" value={who} onValueChange={setWho} options={[{ value: 'all', label: 'All' }, { value: 'mine', label: 'Mine' }, { value: 'week', label: 'This week' }]} />
        <Select label="Milestone" variant="inline" value={project.milestones.some((m) => m.id === scope) ? scope : 'all'} onValueChange={setScope} options={[{ value: 'all', label: 'All milestones' }, ...project.milestones.map((m) => ({ value: m.id, label: m.name }))]} />
        <div className={css.people} role="group" aria-label="Filter by person">
          {project.members.map((name) => (
            // reuse-ok: a face used as a toggle filter; the avatar is the whole control
            <button key={name} type="button" className={css.face} aria-pressed={person === name} aria-label={name} title={name} onClick={() => setPerson((p) => (p === name ? null : name))}>
              <Avatar name={name} size="sm" aria-hidden />
            </button>
          ))}
        </div>
        <p className={css.count} role="status">{filtered.filter((t) => t.stage !== 'done').length} open</p>
      </div>
      {filtered.length === 0 ? (
        <EmptyState icon={<ListChecks size={iconSize.lg} />} title="No tasks match" description="Clear the filters to see the whole project." action={<Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button>} />
      ) : (
        <TaskList tasks={filtered} selected={selected} onOpen={openTask} onToggle={toggle} onArrange={arrangeFrom} onSettle={settle} />
      )}
      <p className={css.quiet}>Drag a row past a heading to change its stage. Keys: Alt and arrows move, X completes, Enter opens.</p>
      <p className={css.srOnly} role="status">{announce}</p>
    </div>
  )

  const history = activity.filter((a) => a.projectId === project.id)
  const shownHistory = history.filter((a) => kind === 'all' || a.kind === kind)
  const days = [...new Set(shownHistory.map((a) => a.day))]
  const activityView = (
    <div className={css.activityView}>
      <div><SegmentedControl label="Activity type" value={kind} onValueChange={setKind} options={[{ value: 'all', label: 'All' }, { value: 'task', label: 'Task changes' }, { value: 'comment', label: 'Comments' }]} /></div>
      {shownHistory.length === 0 && <EmptyState size="compact" title="Nothing here yet" description="Changes and comments will show up as they happen." />}
      {days.map((day) => (
        <section key={day} aria-label={day === 0 ? 'Today' : day === -1 ? 'Yesterday' : `${-day} days ago`}>
          <h3 className={css.subhead}>{day === 0 ? 'Today' : day === -1 ? 'Yesterday' : `${-day} days ago`}</h3>
          <ActivityList items={shownHistory.filter((a) => a.day === day)} />
        </section>
      ))}
    </div>
  )

  const header = (
    <div className={css.head}>
      <p className={css.summary}>{project.summary}</p>
      <div className={css.headSide}>
        <div className={css.health} data-health={project.health}>
          <span className={css.dot} aria-hidden="true" />
          <Select label="Health" variant="inline" value={project.health} onValueChange={(health) => { setProjects((all) => all.map((p) => (p.id === project.id ? { ...p, health: health as Health } : p))); log(project.id, `set health to ${healthLabels[health as Health]}`) }} options={Object.entries(healthLabels).map(([value, label]) => ({ value, label }))} />
        </div>
        <AvatarGroup members={project.members.map((name) => ({ name }))} size="sm" label={`${project.name} team`} />
        <CopyButton value={`https://northline.example/projects/${project.id}`} label="Copy link" />
      </div>
    </div>
  )

  const newButton = <Button size="sm" onClick={() => setCreating(true)}><Plus size={iconSize.md} aria-hidden="true" /> New task</Button>
  const myOpen = tasks.filter((t) => t.assignee === viewer && t.stage !== 'done')

  const items: NavItem[] = [
    {
      id: 'mine',
      label: 'My tasks',
      icon: <ListChecks size={iconSize.md} />,
      badge: myOpen.length,
      description: 'Open work assigned to you, by project.',
      content: myOpen.length === 0 ? (
        <EmptyState icon={<ListChecks size={iconSize.lg} />} tone="success" title="Nothing assigned" description="Tasks you own will appear here." />
      ) : (
        <div className={css.tasksView}>
          {projects.filter((p) => myOpen.some((t) => t.projectId === p.id)).map((p) => (
            <section key={p.id} aria-label={p.name}>
              <h3 className={css.subhead}>{p.name}</h3>
              <ul className={css.list}>
                <GlideHighlight hover="[data-row]" className={css.glide} />
                {myOpen.filter((t) => t.projectId === p.id).map((t) => <li key={t.id} className={css.item}><TaskRow task={t} selected={selected === t.id} onOpen={setSelected} onToggle={toggle} /></li>)}
              </ul>
            </section>
          ))}
        </div>
      ),
    },
    ...projects.map((p): NavItem => ({
      id: p.id,
      label: p.name,
      group: 'Projects',
      icon: <FolderKanban size={iconSize.md} />,
      badge: tasks.filter((t) => t.projectId === p.id && t.stage !== 'done').length,
      actions: newButton,
      content: header,
      tabs: [
        {
          id: 'overview', label: 'Overview',
          content: (
            <Overview
              project={project} tasks={mine} activity={history} milestone={milestone}
              onMilestone={(id) => setMilestones((all) => ({ ...all, [project.id]: id }))}
              selected={selected} onOpen={openTask} onToggle={toggle}
              onShowTasks={() => { clear(); setScope(milestone); setTab('tasks') }}
              onShowActivity={() => setTab('activity')}
            />
          ),
        },
        { id: 'tasks', label: 'Tasks', count: mine.filter((t) => t.stage !== 'done').length, content: tasksView },
        { id: 'activity', label: 'Activity', content: activityView },
      ],
    })),
  ]

  const task = tasks.find((t) => t.id === selected)
  const owner = task && projects.find((p) => p.id === task.projectId)

  const placeholder = load === 'loading' ? <Skeleton label="Loading project" variant="rows" lines={8} />
    : (
      <Alert tone="danger" title="This project did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    )
  const loaded = (items: NavItem[]) => (load === 'ready' ? items : items.map((item) => ({ ...item, content: placeholder, actions: undefined, tabs: undefined, flush: false })))

  return (
    <div className={css.root} data-panel={task ? '' : undefined}>
      <AppShell
        brand={brand}
        height="full"
        items={loaded(items)}
        page={page}
        onPageChange={(next) => { setPage(next); setTab('overview'); clear() }}
        tab={tab}
        onTabChange={setTab}
        search={
          <ShellSearch
            label="Find a task"
            placeholder="Search tasks by title"
            items={tasks.map((t) => ({ id: t.id, label: t.title, group: projects.find((p) => p.id === t.projectId)?.name ?? '', description: t.assignee }))}
            onSelect={(item) => { const hit = tasks.find((t) => t.id === item.id); if (!hit) return; setPage(hit.projectId); setTab('tasks'); setSelected(hit.id) }}
          />
        }
        footer={
          <div className={css.account}>
            <Avatar name={viewer} size="sm" aria-hidden />
            <span>{viewer}</span>
          </div>
        }
        panel={task && owner ? {
          id: task.id,
          title: 'Task',
          description: owner.name,
          content: (
            <TaskDetail
              key={task.id}
              task={task}
              project={owner}
              viewer={viewer}
              onChange={(patch, note) => change(task, patch, note)}
              onComment={(text) => {
                change(task, { comments: [...task.comments, { id: `m${++counter.current}`, author: viewer, text, when: 'Just now' }] })
                log(task.projectId, `commented on ${task.title}`, 'comment')
              }}
            />
          ),
          footer: (
            <>
              <Button variant="ghost" size="sm" onClick={() => remove(task)}><Trash2 size={iconSize.sm} aria-hidden="true" /> Delete task</Button>
              <Button variant="soft" size="sm" onClick={() => toggle(task)}>{task.stage === 'done' ? 'Reopen task' : 'Mark complete'}</Button>
            </>
          ),
        } : null}
        onPanelClose={() => { setSelected(null); panelBack.restore() }}
      />
      <NewTask open={creating} onOpenChange={setCreating} project={project} milestone={milestone} viewer={viewer} onCreate={create} />
      <div className={css.toastSlot}>
        {notice && (
          <Toast
            open={notice.open}
            title={notice.title}
            description={notice.description}
            duration={6000}
            onOpenChange={(next) => !next && hideNotice()}
            action={notice.undo ? { label: 'Undo', onClick: () => { notice.undo!(); hideNotice() } } : undefined}
          />
        )}
      </div>
    </div>
  )
}
