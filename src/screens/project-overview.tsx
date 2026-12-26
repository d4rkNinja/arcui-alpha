'use client'
import { useEffect, useId, useMemo, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import {
  Check,
  ChevronDown,
  ChevronRight,
  GripVertical,
  Inbox,
  Link2,
  ListChecks,
  PanelRight,
  Plus,
  ShoppingCart,
  Smartphone,
  Webhook,
  Palette,
  X,
} from 'lucide-react'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { InlineCounter } from '../components/kit/kit'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { transitions } from '../design-system/motion/presets'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { AppFrame, FrameMark } from './team-directory-shell'
import type { FrameItem, FrameSection } from './team-directory-shell'
import { inboxItems, projectActivity, projectRecords, projectTasks, stages, today } from './project-overview-data'
import type { ActivityEntry, Health, ProjectRecord, ProjectTask, Stage } from './project-overview-data'
import styles from './project-overview.module.css'

type Tab = 'overview' | 'tasks' | 'activity'
type Where = 'project' | 'mine' | 'inbox'

export interface ProjectOverviewProps {
  /** Project that opens first: checkout, mobile, api or brand. */
  defaultProject?: string
  /** Name of the signed-in person. */
  viewer?: string
  /** Workspace name. */
  workspaceName?: string
  /** Called after a task changes stage. */
  onTaskMove?: (task: { id: string; title: string; stage: Stage }) => void
}

const projectIcon: Record<string, ReactNode> = {
  checkout: <ShoppingCart size={14} />,
  mobile: <Smartphone size={14} />,
  api: <Webhook size={14} />,
  brand: <Palette size={14} />,
}
const healthOptions: Health[] = ['On track', 'At risk', 'Off track']
const healthClass: Record<Health, string> = { 'On track': styles.good, 'At risk': styles.warn, 'Off track': styles.bad }
const tabOptions = (open: number): { id: Tab; label: string; count?: number }[] => [
  { id: 'overview', label: 'Overview' },
  { id: 'tasks', label: 'Tasks', count: open },
  { id: 'activity', label: 'Activity' },
]

/** Circle that fills with the stage: empty, half, three quarters, then a check. */
function StageRing({ stage }: { stage: Stage }) {
  const reduced = useReducedMotion()
  const fill = stage === 'Planned' ? 0 : stage === 'In progress' ? 0.5 : stage === 'Review' ? 0.75 : 1
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" className={`${styles.ring} ${stage === 'Done' ? styles.ringDone : ''}`} aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6.25" className={styles.ringTrack} />
      <motion.circle
        cx="8" cy="8" r="6.25" className={styles.ringFill} fill="none" strokeLinecap="butt" transform="rotate(-90 8 8)"
        initial={false} animate={{ pathLength: fill }} transition={reduced ? { duration: 0 } : transitions.number}
      />
      {stage === 'Done' ? <path d="M5 8.2 7.1 10.3 11 6" className={styles.ringCheck} fill="none" /> : null}
    </svg>
  )
}

function HealthRing({ value, health }: { value: number; health: Health }) {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" className={`${styles.mini} ${healthClass[health]}`} aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6" fill="none" className={styles.miniTrack} />
      <circle cx="8" cy="8" r="6" fill="none" className={styles.miniFill} transform="rotate(-90 8 8)" pathLength={100} strokeDasharray={`${value} 100`} />
    </svg>
  )
}

interface RowProps {
  task: ProjectTask
  showMilestone?: string
  reorder: boolean
  selected: boolean
  onOpen: (task: ProjectTask) => void
  onToggle: (task: ProjectTask) => void
  onNudge: (task: ProjectTask, dir: -1 | 1) => void
}

function TaskRow({ task, showMilestone, reorder, selected, onOpen, onToggle, onNudge }: RowProps) {
  const controls = useDragControls()
  const done = task.stage === 'Done'
  const overdue = !done && task.dueKey < today
  const onKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      onNudge(task, e.key === 'ArrowUp' ? -1 : 1)
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const rows = Array.from(e.currentTarget.closest('ul')?.querySelectorAll<HTMLElement>('[data-task-open]') ?? [])
      const next = rows[rows.indexOf(e.currentTarget) + (e.key === 'ArrowUp' ? -1 : 1)]
      next?.focus()
    } else if (e.key.toLowerCase() === 'x' && !e.metaKey && !e.ctrlKey) {
      e.preventDefault()
      onToggle(task)
    }
  }
  const inner = (
    <>
      {reorder ? (
        <span className={styles.grip} onPointerDown={(e) => controls.start(e)} aria-hidden="true"><GripVertical size={14} /></span>
      ) : null}
      <button type="button" className={styles.stage} aria-pressed={done} aria-label={`${done ? 'Reopen' : 'Complete'} ${task.title}`} onClick={() => onToggle(task)}>
        <StageRing stage={task.stage} />
      </button>
      <button type="button" data-task-open="" className={done ? `${styles.taskTitle} ${styles.struck}` : styles.taskTitle} aria-current={selected ? 'true' : undefined} onClick={() => onOpen(task)} onKeyDown={onKey}>
        {task.title}
        <span className={styles.srOnly}>{`, ${task.stage}`}{overdue ? ', overdue' : ''}</span>
      </button>
      {showMilestone ? <span className={styles.tag}>{showMilestone}</span> : null}
      <span className={overdue ? `${styles.due} ${styles.overdue}` : styles.due}>{task.due}</span>
      <img className={styles.assignee} src={v2Avatar(task.assignee)} alt="" title={task.assignee} width={20} height={20} />
    </>
  )
  return reorder ? (
    <Reorder.Item as="li" value={task.id} className={styles.task} dragListener={false} dragControls={controls} transition={transitions.layout}>{inner}</Reorder.Item>
  ) : (
    <li className={styles.task}>{inner}</li>
  )
}

/** A project home: progress stats, a milestone task list you can reorder, an all-tasks board by stage, activity and a task panel. */
export function ProjectOverview({ defaultProject = 'checkout', viewer = 'Emma Collins', workspaceName = 'Tidewater', onTaskMove }: ProjectOverviewProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [where, setWhere] = useState<Where>('project')
  const [projectId, setProjectId] = useState(defaultProject)
  const [tab, setTab] = useState<Tab>('overview')
  const [tasks, setTasks] = useState(projectTasks)
  const [milestones, setMilestones] = useState<Record<string, string>>(() => Object.fromEntries(projectRecords.map((p) => [p.id, p.focus])))
  const [health, setHealth] = useState<Record<string, Health>>(() => Object.fromEntries(projectRecords.map((p) => [p.id, p.health])))
  const [activity, setActivity] = useState<ActivityEntry[]>(projectActivity)
  const [filter, setFilter] = useState('all')
  const [who, setWho] = useState('everyone')
  const [read, setRead] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panel, setPanel] = useState<'task' | 'team' | null>(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [notice, setNotice] = useState('')
  const [nextId, setNextId] = useState(1)

  const project: ProjectRecord = projectRecords.find((p) => p.id === projectId) ?? projectRecords[0]
  const milestoneId = milestones[project.id]
  const milestone = project.milestones.find((m) => m.id === milestoneId) ?? project.milestones[0]
  const projectTasksNow = tasks.filter((x) => project.milestones.some((m) => m.id === x.milestone))
  const done = projectTasksNow.filter((x) => x.stage === 'Done').length
  const open = projectTasksNow.length - done
  const pct = projectTasksNow.length ? Math.round((done / projectTasksNow.length) * 100) : 0
  const inMilestone = tasks.filter((x) => x.milestone === milestone.id)
  const milestoneDone = inMilestone.filter((x) => x.stage === 'Done').length
  const selected = tasks.find((x) => x.id === selectedId) ?? null
  const mine = tasks.filter((x) => x.assignee === viewer && x.stage !== 'Done')
  const unread = inboxItems.filter((i) => !read.includes(i.id)).length
  const people = useMemo(() => Array.from(new Set(tasks.map((x) => x.assignee))).sort(), [tasks])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey && !e.altKey && el && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault()
        setWhere('project'); setTab('overview'); setAdding(true)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const patch = (id: string, change: Partial<ProjectTask>) => setTasks((now) => now.map((x) => (x.id === id ? { ...x, ...change } : x)))

  const setStage = (task: ProjectTask, stage: Stage) => {
    if (task.stage === stage) return
    patch(task.id, { stage })
    onTaskMove?.({ id: task.id, title: task.title, stage })
    setNotice(`${task.title} moved to ${stage}.`)
    setActivity((now) => [{ id: `n${now.length}-${task.id}`, who: viewer, text: stage === 'Done' ? `completed ${task.title}` : `moved ${task.title} to ${stage}`, when: 'Now', kind: 'task' }, ...now])
  }
  const toggle = (task: ProjectTask) => setStage(task, task.stage === 'Done' ? 'Planned' : 'Done')

  /** Writes a new order for a subset of tasks into the slots those tasks already hold. */
  const reorderSubset = (ids: string[]) => {
    setTasks((now) => {
      const slots = now.flatMap((x, i) => (ids.includes(x.id) ? [i] : []))
      const next = [...now]
      ids.forEach((id, k) => { const found = now.find((x) => x.id === id); if (found) next[slots[k]] = found })
      return next
    })
  }
  const nudge = (group: ProjectTask[]) => (task: ProjectTask, dir: -1 | 1) => {
    const ids = group.map((x) => x.id)
    const i = ids.indexOf(task.id)
    const j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorderSubset(ids)
    setNotice(`${task.title} moved to position ${j + 1} of ${ids.length}.`)
  }

  const open_ = (task: ProjectTask) => { setSelectedId(task.id); setPanel('task') }

  const addTask = () => {
    const title = draft.trim()
    if (!title) return
    const id = `new${nextId}`
    setNextId((n) => n + 1)
    setTasks((now) => [{ id, title, milestone: milestone.id, stage: 'Planned', due: 'Nov 30', dueKey: 1130, assignee: viewer }, ...now])
    setDraft('')
    setAdding(false)
    setNotice(`Added ${title}.`)
  }

  const share = () => {
    void navigator.clipboard?.writeText(`https://example.com/${workspaceName.toLowerCase()}/${project.id}`).catch(() => undefined)
    setNotice(`Link to ${project.name} copied. Demo link.`)
  }

  const rowProps = (group: ProjectTask[], reorder: boolean, label?: (x: ProjectTask) => string | undefined) =>
    group.map((x) => (
      <TaskRow key={x.id} task={x} reorder={reorder} showMilestone={label?.(x)} selected={selectedId === x.id && panel === 'task'} onOpen={open_} onToggle={toggle} onNudge={nudge(group)} />
    ))

  const list = (group: ProjectTask[], name: string, reorder = true, label?: (x: ProjectTask) => string | undefined) =>
    reorder ? (
      <Reorder.Group as="ul" axis="y" values={group.map((x) => x.id)} onReorder={reorderSubset} className={styles.tasks} aria-label={name}>
        {rowProps(group, true, label)}
      </Reorder.Group>
    ) : (
      <ul className={styles.tasks} aria-label={name}>{rowProps(group, false, label)}</ul>
    )

  const sections: FrameSection[] = [
    {
      id: 'home',
      items: [
        { id: 'mine', label: 'My tasks', icon: <ListChecks size={14} />, trailing: mine.length, active: where === 'mine', onSelect: () => setWhere('mine') },
        { id: 'inbox', label: 'Inbox', icon: <Inbox size={14} />, trailing: unread || undefined, active: where === 'inbox', onSelect: () => setWhere('inbox') },
      ],
    },
    {
      id: 'projects',
      label: 'Projects',
      action: (
        <button type="button" className={styles.addProject} aria-label="New task in this project" onClick={() => { setWhere('project'); setTab('overview'); setAdding(true) }}>
          <Plus size={14} aria-hidden="true" />
        </button>
      ),
      items: projectRecords.flatMap((p): FrameItem[] => {
        const own = tasks.filter((x) => p.milestones.some((m) => m.id === x.milestone))
        const value = own.length ? Math.round((own.filter((x) => x.stage === 'Done').length / own.length) * 100) : 0
        const here = where === 'project' && projectId === p.id
        const rows: FrameItem[] = [{
          id: p.id, label: p.name, icon: projectIcon[p.id], active: here,
          trailing: <HealthRing value={value} health={health[p.id] ?? p.health} />,
          onSelect: () => { setWhere('project'); setProjectId(p.id); setTab('overview'); setPanel(null) },
        }]
        const focus = p.milestones.find((m) => m.id === p.focus)
        if (here && focus && p.milestones.length > 1) {
          rows.push({
            id: `${p.id}-${focus.id}`, label: focus.name, nested: true,
            trailing: tasks.filter((x) => x.milestone === focus.id && x.stage !== 'Done').length,
            onSelect: () => { setWhere('project'); setMilestones((now) => ({ ...now, [p.id]: focus.id })); setTab('overview') },
          })
        }
        return rows
      }),
    },
  ]

  const tabs = tabOptions(open)
  const onTabKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const i = tabs.findIndex((x) => x.id === tab)
    const next = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length : -1
    if (next < 0) return
    e.preventDefault()
    setTab(tabs[next].id)
    window.requestAnimationFrame(() => document.getElementById(`${uid}-tab-${tabs[next].id}`)?.focus())
  }

  const slide = reduced ? { duration: 0 } : transitions.layout
  const shownActivity = activity.filter((a) => filter === 'all' || a.kind === filter)

  return (
    <AppFrame
      workspace={workspaceName}
      mark={<FrameMark />}
      label={`${project.name} project`}
      sections={sections}
      user={{ name: viewer, email: `${viewer.split(' ')[0].toLowerCase()}@${workspaceName.toLowerCase()}.studio`, avatar: v2Avatar(viewer) }}
      header={
        <>
          {where === 'project' ? (
            <div className={styles.tabs} role="tablist" aria-label="Project views">
              {tabs.map((x) => (
                <button
                  key={x.id} id={`${uid}-tab-${x.id}`} type="button" role="tab" aria-selected={tab === x.id} aria-controls={`${uid}-panel`}
                  tabIndex={tab === x.id ? 0 : -1} className={styles.tab} onKeyDown={onTabKey} onClick={() => setTab(x.id)}
                >
                  {x.label}{x.count !== undefined ? <span className={styles.tabCount}>{x.count}</span> : null}
                </button>
              ))}
            </div>
          ) : <h2 className={styles.heading}>{where === 'mine' ? 'My tasks' : 'Inbox'}</h2>}
          <span className={styles.grow} />
          <Button size="sm" variant="ghost" onClick={share}><Link2 size={14} aria-hidden="true" />Share</Button>
          <button type="button" className={styles.iconButton} aria-label="Project details" aria-pressed={panel === 'team'} onClick={() => setPanel(panel === 'team' ? null : 'team')}>
            <PanelRight size={16} aria-hidden="true" />
          </button>
        </>
      }
    >
      <div className={styles.page}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${where}-${where === 'project' ? tab : ''}-${project.id}`}
            id={`${uid}-panel`}
            role={where === 'project' ? 'tabpanel' : undefined}
            className={styles.inner}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: transitions.exit }}
            transition={reduced ? { duration: 0 } : transitions.enter}
          >
            {where === 'mine' ? (
              mine.length ? list(mine, 'My tasks', false, (x) => projectRecords.find((p) => p.milestones.some((m) => m.id === x.milestone))?.name) : <p className={styles.empty}>Nothing assigned to you.</p>
            ) : null}

            {where === 'inbox' ? (
              <ul className={styles.inbox} aria-label="Inbox">
                {inboxItems.map((i) => {
                  const isRead = read.includes(i.id)
                  return (
                    <li key={i.id}>
                      <button type="button" className={styles.inboxItem} onClick={() => setRead((now) => (now.includes(i.id) ? now : [...now, i.id]))}>
                        <span className={isRead ? styles.unreadDot : `${styles.unreadDot} ${styles.unreadOn}`} aria-hidden="true" />
                        <span className={styles.inboxText}>{isRead ? null : <span className={styles.srOnly}>Unread. </span>}{i.text}</span>
                        <span className={styles.due}>{i.when}</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            ) : null}

            {where === 'project' ? (
              <>
                <div className={styles.titleRow}>
                  <span className={styles.projectIcon} aria-hidden="true">{projectIcon[project.id]}</span>
                  <h1 className={styles.title}>{project.name}</h1>
                  <Dropdown.Root>
                    <Dropdown.Trigger className={`${styles.badge} ${healthClass[health[project.id]]}`} aria-label={`Project health: ${health[project.id]}`}>
                      {health[project.id]}
                    </Dropdown.Trigger>
                    <Dropdown.Portal>
                      <Dropdown.Content className={styles.menu} sideOffset={6} align="start" collisionPadding={12}>
                        <Dropdown.RadioGroup value={health[project.id]} onValueChange={(v) => { setHealth((now) => ({ ...now, [project.id]: v as Health })); setNotice(`${project.name} is now ${v}.`) }}>
                          {healthOptions.map((h) => (
                            <Dropdown.RadioItem key={h} value={h} className={styles.menuItem}>
                              <span>{h}</span>
                              <Dropdown.ItemIndicator className={styles.menuCheck}><Check size={14} aria-hidden="true" /></Dropdown.ItemIndicator>
                            </Dropdown.RadioItem>
                          ))}
                        </Dropdown.RadioGroup>
                      </Dropdown.Content>
                    </Dropdown.Portal>
                  </Dropdown.Root>
                  <span className={styles.grow} />
                  <span className={styles.faces} aria-label={`${project.members.length} members`}>
                    {project.members.slice(0, 4).map((m) => <img key={m} className={styles.face} src={v2Avatar(m)} alt="" title={m} width={20} height={20} />)}
                    {project.members.length > 4 ? <span className={styles.more}>+{project.members.length - 4}</span> : null}
                  </span>
                </div>
                <p className={styles.summary}>{project.summary}</p>

                {tab === 'overview' ? (
                  <>
                    <dl className={styles.stats}>
                      <div className={styles.stat}>
                        <dt>Progress</dt>
                        <dd className={styles.progress}>
                          <span className={styles.big}><InlineCounter value={pct} suffix="%" /></span>
                          <span className={styles.track} role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                            <motion.span className={styles.bar} initial={false} animate={{ scaleX: pct / 100 }} transition={reduced ? { duration: 0 } : transitions.spring} />
                          </span>
                        </dd>
                      </div>
                      <div className={styles.stat}><dt>Open tasks</dt><dd className={styles.big}><InlineCounter value={open} /></dd></div>
                      <div className={styles.stat}><dt>Launch</dt><dd className={styles.big}>{project.launch}</dd></div>
                    </dl>

                    <div className={styles.milestoneRow}>
                      <Dropdown.Root>
                        <Dropdown.Trigger className={styles.milestone} aria-label={`Milestone: ${milestone.name}`}>
                          {milestone.name}<ChevronDown size={14} aria-hidden="true" />
                        </Dropdown.Trigger>
                        <Dropdown.Portal>
                          <Dropdown.Content className={styles.menu} sideOffset={6} align="start" collisionPadding={12}>
                            <Dropdown.RadioGroup value={milestone.id} onValueChange={(v) => setMilestones((now) => ({ ...now, [project.id]: v }))}>
                              {project.milestones.map((m) => (
                                <Dropdown.RadioItem key={m.id} value={m.id} className={styles.menuItem}>
                                  <span>{m.name}</span>
                                  <Dropdown.ItemIndicator className={styles.menuCheck}><Check size={14} aria-hidden="true" /></Dropdown.ItemIndicator>
                                </Dropdown.RadioItem>
                              ))}
                            </Dropdown.RadioGroup>
                          </Dropdown.Content>
                        </Dropdown.Portal>
                      </Dropdown.Root>
                      <span className={styles.muted}>{milestoneDone} of {inMilestone.length} done</span>
                      <span className={styles.grow} />
                      <button type="button" className={styles.allTasks} onClick={() => setTab('tasks')}>All tasks<ChevronRight size={14} aria-hidden="true" /></button>
                      <Button size="sm" onClick={() => setAdding((a) => !a)} aria-expanded={adding}><Plus size={14} aria-hidden="true" />New task</Button>
                    </div>

                    <AnimatePresence initial={false}>
                      {adding ? (
                        <motion.form
                          key="add"
                          className={styles.addForm}
                          initial={reduced ? false : { height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
                          transition={reduced ? { duration: 0 } : transitions.collapse}
                          onSubmit={(e) => { e.preventDefault(); addTask() }}
                        >
                          <input className={styles.input} aria-label="Task title" placeholder="Task title" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setAdding(false); setDraft('') } }} />
                          <Button type="submit" size="sm" disabled={!draft.trim()}>Add</Button>
                        </motion.form>
                      ) : null}
                    </AnimatePresence>
                    {list(inMilestone, `${milestone.name} tasks`)}
                  </>
                ) : null}

                {tab === 'tasks' ? (
                  <>
                    <div className={styles.filters}>
                      <label className={styles.filter}>
                        <span className={styles.srOnly}>Assignee</span>
                        <select className={styles.select} value={who} onChange={(e) => setWho(e.target.value)}>
                          <option value="everyone">Everyone</option>
                          {people.map((p) => <option key={p} value={p}>{p}</option>)}
                        </select>
                      </label>
                      <span className={styles.muted}>{open} open</span>
                    </div>
                    {stages.map((s) => {
                      const group = projectTasksNow.filter((x) => x.stage === s && (who === 'everyone' || x.assignee === who))
                      if (!group.length) return null
                      return (
                        <section key={s} className={styles.group}>
                          <h3 className={styles.groupTitle}>{s} <span className={styles.muted}>{group.length}</span></h3>
                          {list(group, `${s} tasks`, true, (x) => project.milestones.find((m) => m.id === x.milestone)?.name)}
                        </section>
                      )
                    })}
                  </>
                ) : null}

                {tab === 'activity' ? (
                  <>
                    <SegmentedControl
                      label="Activity filter" value={filter} onValueChange={setFilter}
                      options={[{ value: 'all', label: 'All' }, { value: 'task', label: 'Tasks' }, { value: 'comment', label: 'Comments' }, { value: 'status', label: 'Status' }]}
                    />
                    <ul className={styles.log} aria-label="Activity">
                      <AnimatePresence initial={false}>
                        {shownActivity.map((a) => (
                          <motion.li
                            key={a.id} className={styles.logRow}
                            initial={reduced ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}
                          >
                            <img className={styles.assignee} src={v2Avatar(a.who)} alt="" width={20} height={20} />
                            <span className={styles.logText}><strong>{a.who}</strong> {a.text}</span>
                            <span className={styles.due}>{a.when}</span>
                          </motion.li>
                        ))}
                      </AnimatePresence>
                    </ul>
                  </>
                ) : null}
              </>
            ) : null}
          </motion.div>
        </AnimatePresence>

        <p className={styles.srOnly} role="status">{notice}</p>

        <AnimatePresence initial={false}>
          {panel ? (
            <motion.aside
              key={panel}
              className={styles.panel}
              aria-label={panel === 'task' ? 'Task details' : 'Project details'}
              initial={reduced ? false : { x: '100%' }}
              animate={{ x: 0 }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { x: '100%' }}
              transition={slide}
              onKeyDown={(e) => { if (e.key === 'Escape') setPanel(null) }}
            >
              <div className={styles.panelHead}>
                <h3 className={styles.panelTitle}>{panel === 'task' && selected ? 'Task' : 'Team'}</h3>
                <button type="button" className={styles.iconButton} aria-label="Close panel" onClick={() => setPanel(null)}><X size={14} aria-hidden="true" /></button>
              </div>
              {panel === 'task' && selected ? (
                <div className={styles.fields}>
                  <label className={styles.field}>Title
                    <input className={styles.input} value={selected.title} onChange={(e) => patch(selected.id, { title: e.target.value })} />
                  </label>
                  <div className={styles.field}>
                    Stage
                    <div className={styles.stageGroup} role="group" aria-label="Stage">
                      {stages.map((s) => <button key={s} type="button" aria-pressed={selected.stage === s} className={styles.stageButton} onClick={() => setStage(selected, s)}>{s}</button>)}
                    </div>
                  </div>
                  <label className={styles.field}>Assignee
                    <select className={styles.select} value={selected.assignee} onChange={(e) => patch(selected.id, { assignee: e.target.value })}>
                      {Array.from(new Set([...project.members, ...people])).map((p) => <option key={p}>{p}</option>)}
                    </select>
                  </label>
                  <label className={styles.field}>Due
                    <select className={styles.select} value={selected.due} onChange={(e) => { const [m, d] = e.target.value.split(' '); patch(selected.id, { due: e.target.value, dueKey: (m === 'Nov' ? 1100 : 1200) + Number(d) }) }}>
                      {Array.from(new Set([selected.due, ...Array.from({ length: 21 }, (_, i) => `Nov ${10 + i}`)])).map((d) => <option key={d}>{d}</option>)}
                    </select>
                  </label>
                </div>
              ) : (
                <div className={styles.fields}>
                  <p className={styles.label}>Members</p>
                  <ul className={styles.members}>
                    {project.members.map((m) => <li key={m}><img className={styles.face} src={v2Avatar(m)} alt="" width={20} height={20} />{m}</li>)}
                  </ul>
                  <p className={styles.label}>Launch</p>
                  <p className={styles.summary}>{project.launch}</p>
                </div>
              )}
            </motion.aside>
          ) : null}
        </AnimatePresence>
      </div>
    </AppFrame>
  )
}
