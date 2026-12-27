'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import {
  BatteryCharging,
  Check,
  Factory,
  GripVertical,
  House,
  Link2,
  Plus,
  Users,
  X,
  Zap,
} from 'lucide-react'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { InlineCounter } from '../components/kit/kit'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { transitions } from '../design-system/motion/presets'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { inboxItems, projectActivity, projectRecords, projectTasks, stages, today } from './project-overview-data'
import type { ActivityEntry, Health, ProjectRecord, ProjectTask, Stage } from './project-overview-data'
import styles from './project-overview.module.css'

type Where = 'project' | 'mine' | 'inbox'

export interface ProjectOverviewProps {
  /** Job that opens first: barn, school, terrace or yard. */
  defaultProject?: string
  /** Name of the signed-in person. */
  viewer?: string
  /** Workspace name, shown at the left of the top strip. */
  workspaceName?: string
  /** Called after a task changes stage. */
  onTaskMove?: (task: { id: string; title: string; stage: Stage }) => void
}

const projectIcon: Record<string, ReactNode> = {
  barn: <House size={14} />,
  school: <BatteryCharging size={14} />,
  terrace: <Zap size={14} />,
  yard: <Factory size={14} />,
}
const healthOptions: Health[] = ['On track', 'Behind', 'Blocked']
const healthClass: Record<Health, string> = { 'On track': styles.good, Behind: styles.warn, Blocked: styles.bad }
const viewOptions = [{ value: 'project', label: 'Lanes' }, { value: 'mine', label: 'Mine' }, { value: 'inbox', label: 'Notices' }]

/** Circle that fills with the stage: empty, half, three quarters, then a check. */
function StageRing({ stage }: { stage: Stage }) {
  const reduced = useReducedMotion()
  const fill = stage === 'To do' ? 0 : stage === 'In hand' ? 0.5 : stage === 'Checking' ? 0.75 : 1
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" className={`${styles.ring} ${stage === 'Closed' ? styles.ringDone : ''}`} aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="6.25" className={styles.ringTrack} />
      <motion.circle
        cx="8" cy="8" r="6.25" className={styles.ringFill} fill="none" strokeLinecap="butt" transform="rotate(-90 8 8)"
        initial={false} animate={{ pathLength: fill }} transition={reduced ? transitions.instant : transitions.number}
      />
      {stage === 'Closed' ? <path d="M5 8.2 7.1 10.3 11 6" className={styles.ringCheck} fill="none" /> : null}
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
  onShift: (task: ProjectTask, dir: -1 | 1) => void
}

function TaskRow({ task, showMilestone, reorder, selected, onOpen, onToggle, onNudge, onShift }: RowProps) {
  const controls = useDragControls()
  const reduced = useReducedMotion()
  const done = task.stage === 'Closed'
  const overdue = !done && task.dueKey < today
  const onKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const button = e.currentTarget
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      onNudge(task, e.key === 'ArrowUp' ? -1 : 1)
      return
    }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      onShift(task, e.key === 'ArrowLeft' ? -1 : 1)
      return
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const rows = Array.from(button.closest('ul')?.querySelectorAll<HTMLElement>('[data-task-open]') ?? [])
      const next = rows[rows.indexOf(button) + (e.key === 'ArrowUp' ? -1 : 1)]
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
      <button type="button" data-task-open={task.id} className={done ? `${styles.taskTitle} ${styles.struck}` : styles.taskTitle} aria-current={selected ? 'true' : undefined} onClick={() => onOpen(task)} onKeyDown={onKey}>
        {task.title}
        <span className={styles.srOnly}>{`, ${task.stage}`}{overdue ? ', overdue' : ''}</span>
      </button>
      <span className={styles.meta}>
        {showMilestone ? <span className={styles.tag}>{showMilestone}</span> : null}
        <span className={overdue ? `${styles.due} ${styles.overdue}` : styles.due}>{task.due}</span>
        <img className={styles.assignee} src={v2Avatar(task.assignee)} alt="" title={task.assignee} width={20} height={20} />
      </span>
    </>
  )
  return reorder ? (
    <Reorder.Item
      as="li" value={task.id} className={styles.task} dragListener={false} dragControls={controls}
      initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={transitions.layout}
    >{inner}</Reorder.Item>
  ) : (
    <li className={styles.task}>{inner}</li>
  )
}

/** A job board for an installer. A top strip holds the job chips and the view switch. Under the job title a milestone timeline filters four stage lanes, each with its own count and share bar. Cards reorder inside a lane and move between lanes with Alt and the left or right arrow. New task opens inside the first lane, and Copy link lives in the details panel. */
export function ProjectOverview({ defaultProject = 'barn', viewer = 'Ottilie Brandt', workspaceName = 'Sunmoor', onTaskMove }: ProjectOverviewProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [where, setWhere] = useState<Where>('project')
  const [projectId, setProjectId] = useState(defaultProject)
  const [tasks, setTasks] = useState(projectTasks)
  const [milestones, setMilestones] = useState<Record<string, string>>(() => Object.fromEntries(projectRecords.map((p) => [p.id, 'all'])))
  const [health, setHealth] = useState<Record<string, Health>>(() => Object.fromEntries(projectRecords.map((p) => [p.id, p.health])))
  const [activity, setActivity] = useState<ActivityEntry[]>(projectActivity)
  const [logOpen, setLogOpen] = useState(false)
  const [filter, setFilter] = useState('all')
  const [who, setWho] = useState('everyone')
  const [read, setRead] = useState<string[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panel, setPanel] = useState<'task' | 'team' | null>(null)
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [notice, setNotice] = useState('')
  const [nextId, setNextId] = useState(1)
  const addRef = useRef<HTMLInputElement>(null)

  const project: ProjectRecord = projectRecords.find((p) => p.id === projectId) ?? projectRecords[0]
  const picked = milestones[project.id] ?? 'all'
  const projectTasksNow = tasks.filter((x) => project.milestones.some((m) => m.id === x.milestone))
  const scoped = picked === 'all' ? projectTasksNow : projectTasksNow.filter((x) => x.milestone === picked)
  const selected = tasks.find((x) => x.id === selectedId) ?? null
  const mine = tasks.filter((x) => x.assignee === viewer && x.stage !== 'Closed')
  const unread = inboxItems.filter((i) => !read.includes(i.id)).length
  const people = useMemo(() => Array.from(new Set(tasks.map((x) => x.assignee))).sort(), [tasks])
  const projectPercent = (p: ProjectRecord) => {
    const own = tasks.filter((x) => p.milestones.some((m) => m.id === x.milestone))
    return own.length ? Math.round((own.filter((x) => x.stage === 'Closed').length / own.length) * 100) : 0
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (e.key.toLowerCase() === 'c' && !e.metaKey && !e.ctrlKey && !e.altKey && el && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !el.isContentEditable) {
        e.preventDefault()
        setWhere('project'); setAdding(true)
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
    setActivity((now) => [{ id: `n${now.length}-${task.id}`, who: viewer, text: stage === 'Closed' ? `closed ${task.title}` : `moved ${task.title} to ${stage}`, when: 'Now', kind: 'task' }, ...now])
  }
  const toggle = (task: ProjectTask) => setStage(task, task.stage === 'Closed' ? 'To do' : 'Closed')
  const shift = (task: ProjectTask, dir: -1 | 1) => {
    const next = stages[stages.indexOf(task.stage) + dir]
    if (!next) return
    setStage(task, next)
    window.requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-task-open="${task.id}"]`)?.focus())
  }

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

  const openTask = (task: ProjectTask) => { setSelectedId(task.id); setPanel('task') }

  const addTask = () => {
    const title = draft.trim()
    if (!title) return
    const id = `new${nextId}`
    const target = picked === 'all' ? project.focus : picked
    setNextId((n) => n + 1)
    setTasks((now) => [{ id, title, milestone: target, stage: 'To do', due: 'Dec 4', dueKey: 1204, assignee: viewer }, ...now])
    setDraft('')
    setAdding(false)
    setNotice(`Added ${title}.`)
  }

  const copyLink = () => {
    void navigator.clipboard?.writeText(`https://example.com/${workspaceName.toLowerCase()}/${project.id}`).catch(() => undefined)
    setNotice(`Link to ${project.name} copied. It is a demo link.`)
  }

  const rowProps = (group: ProjectTask[], reorder: boolean, label?: (x: ProjectTask) => string | undefined) =>
    group.map((x) => (
      <TaskRow key={x.id} task={x} reorder={reorder} showMilestone={label?.(x)} selected={selectedId === x.id && panel === 'task'} onOpen={openTask} onToggle={toggle} onNudge={nudge(group)} onShift={shift} />
    ))

  const list = (group: ProjectTask[], name: string, reorder = true, label?: (x: ProjectTask) => string | undefined) =>
    reorder ? (
      <Reorder.Group as="ul" axis="y" values={group.map((x) => x.id)} onReorder={reorderSubset} className={styles.tasks} aria-label={name}>
        {rowProps(group, true, label)}
      </Reorder.Group>
    ) : (
      <ul className={styles.tasks} aria-label={name}>{rowProps(group, false, label)}</ul>
    )

  const collapse = reduced ? transitions.instant : transitions.collapse
  const shownActivity = activity.filter((a) => filter === 'all' || a.kind === filter)
  const dueChoices = (current: string) => Array.from(new Set([current, ...Array.from({ length: 21 }, (_, i) => (i < 12 ? `Nov ${19 + i}` : `Dec ${i - 11}`))]))
  const milestoneName = (x: ProjectTask) => project.milestones.find((m) => m.id === x.milestone)?.name

  return (
    <div className={styles.root} data-house>
      <div className={styles.strip}>
        <span className={styles.brand}>{workspaceName}</span>
        <div className={styles.jobs} role="group" aria-label="Jobs">
          {projectRecords.map((p) => (
            <button
              key={p.id}
              type="button"
              className={styles.job}
              aria-pressed={where === 'project' && projectId === p.id}
              onClick={() => { setWhere('project'); setProjectId(p.id); setPanel(null); setAdding(false) }}
            >
              {projectIcon[p.id]}
              <span>{p.name}</span>
              <HealthRing value={projectPercent(p)} health={health[p.id] ?? p.health} />
            </button>
          ))}
        </div>
        <span className={styles.grow} />
        <SegmentedControl label="View" options={viewOptions} value={where} onValueChange={(v) => setWhere(v as Where)} />
        {unread ? <span className={styles.unread} role="img" aria-label={`${unread} unread notices`}>{unread}</span> : null}
      </div>

      <div className={styles.page}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${where}-${project.id}`}
            className={styles.inner}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }}
            transition={reduced ? transitions.instant : transitions.enter}
          >
            {where === 'mine' ? (
              <>
                <h1 className={styles.title}>Assigned to me</h1>
                {mine.length ? list(mine, 'My tasks', false, (x) => projectRecords.find((p) => p.milestones.some((m) => m.id === x.milestone))?.name) : <p className={styles.empty}>Nothing is assigned to you.</p>}
              </>
            ) : null}

            {where === 'inbox' ? (
              <>
                <h1 className={styles.title}>Notices</h1>
                <ul className={styles.inbox} aria-label="Notices">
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
              </>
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
                      <Dropdown.Content data-house className={styles.menu} sideOffset={6} align="start" collisionPadding={12}>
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
                  <span className={styles.faces} role="img" aria-label={`${project.members.length} members`}>
                    {project.members.slice(0, 4).map((m) => <img key={m} className={styles.face} src={v2Avatar(m)} alt="" title={m} width={20} height={20} />)}
                    {project.members.length > 4 ? <span className={styles.more}>+{project.members.length - 4}</span> : null}
                  </span>
                  <button type="button" className={styles.textButton} aria-pressed={panel === 'team'} onClick={() => setPanel(panel === 'team' ? null : 'team')}>
                    <Users size={14} aria-hidden="true" />Crew and link
                  </button>
                </div>
                <p className={styles.summary}>{project.summary}</p>

                <ol className={styles.timeline} aria-label="Milestones">
                  {project.milestones.map((m, i) => {
                    const own = tasks.filter((x) => x.milestone === m.id)
                    const finished = own.filter((x) => x.stage === 'Closed').length
                    const value = own.length ? Math.round((finished / own.length) * 100) : 0
                    return (
                      <li key={m.id} className={styles.step}>
                        <button type="button" className={styles.stepButton} aria-pressed={picked === m.id} onClick={() => setMilestones((now) => ({ ...now, [project.id]: picked === m.id ? 'all' : m.id }))}>
                          <span className={styles.stepName}><span className={styles.stepIndex}>{i + 1}</span>{m.name}</span>
                          <span className={styles.stepCount}><InlineCounter value={finished} /> of {own.length} closed</span>
                          <span className={styles.track} role="progressbar" aria-label={`${m.name} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
                            <motion.span className={styles.bar} initial={false} animate={{ scaleX: value / 100 }} transition={reduced ? transitions.instant : transitions.spring} />
                          </span>
                        </button>
                      </li>
                    )
                  })}
                  <li className={styles.launch}><span className={styles.stepCount}>Switch-on</span><span className={styles.launchDate}>{project.launch}</span></li>
                </ol>

                <AnimatePresence initial={false}>
                  {panel ? (
                    <motion.section
                      key={panel}
                      className={styles.panel}
                      aria-label={panel === 'task' ? 'Task details' : 'Crew and link'}
                      initial={reduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }}
                      transition={collapse}
                      onKeyDown={(e) => { if (e.key === 'Escape') setPanel(null) }}
                    >
                      <div className={styles.panelHead}>
                        <h2 className={styles.panelTitle}>{panel === 'task' && selected ? 'Task' : 'Crew and link'}</h2>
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
                              {dueChoices(selected.due).map((d) => <option key={d}>{d}</option>)}
                            </select>
                          </label>
                        </div>
                      ) : (
                        <div className={styles.fields}>
                          <p className={styles.label}>Members</p>
                          <ul className={styles.members}>
                            {project.members.map((m) => <li key={m}><img className={styles.face} src={v2Avatar(m)} alt="" width={20} height={20} />{m}</li>)}
                          </ul>
                          <div>
                            <Button size="sm" variant="secondary" onClick={copyLink}><Link2 size={14} aria-hidden="true" />Copy job link</Button>
                          </div>
                        </div>
                      )}
                    </motion.section>
                  ) : null}
                </AnimatePresence>

                <div className={styles.filters}>
                  <label className={styles.filter}>
                    <span className={styles.srOnly}>Assignee</span>
                    <select className={styles.select} value={who} onChange={(e) => setWho(e.target.value)}>
                      <option value="everyone">Everyone</option>
                      {people.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </label>
                  <span className={styles.muted}>{picked === 'all' ? 'All milestones' : project.milestones.find((m) => m.id === picked)?.name}</span>
                  <span className={styles.grow} />
                  <button type="button" className={styles.textButton} aria-expanded={logOpen} aria-controls={`${uid}-log`} onClick={() => setLogOpen((o) => !o)}>
                    {logOpen ? 'Hide history' : 'Show history'}
                  </button>
                </div>

                <div className={styles.board}>
                  {stages.map((s, laneIndex) => {
                    const lane = scoped.filter((x) => x.stage === s)
                    const group = lane.filter((x) => who === 'everyone' || x.assignee === who)
                    const share = scoped.length ? lane.length / scoped.length : 0
                    return (
                      <section key={s} className={styles.lane} aria-label={`${s} lane`}>
                        <header className={styles.laneHead}>
                          <h2 className={styles.laneTitle}>{s}</h2>
                          <span className={styles.laneCount}><InlineCounter value={group.length} /></span>
                          <span className={styles.laneShare} aria-hidden="true">
                            <motion.span className={styles.laneBar} initial={false} animate={{ scaleX: share }} transition={reduced ? transitions.instant : transitions.spring} />
                          </span>
                        </header>
                        {laneIndex === 0 ? (
                          <div className={styles.addRow}>
                            <button type="button" className={styles.addButton} aria-expanded={adding} onClick={() => { setAdding((a) => !a); window.requestAnimationFrame(() => addRef.current?.focus()) }}>
                              <Plus size={14} aria-hidden="true" />New task
                            </button>
                            <AnimatePresence initial={false}>
                              {adding ? (
                                <motion.form
                                  key="add"
                                  className={styles.addForm}
                                  initial={reduced ? false : { height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }}
                                  transition={collapse}
                                  onSubmit={(e) => { e.preventDefault(); addTask() }}
                                >
                                  <input ref={addRef} className={styles.input} aria-label="Task title" placeholder="Task title" autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') { setAdding(false); setDraft('') } }} />
                                  <Button type="submit" size="sm" disabled={!draft.trim()}>Add</Button>
                                </motion.form>
                              ) : null}
                            </AnimatePresence>
                          </div>
                        ) : null}
                        {group.length ? list(group, `${s} tasks`, true, picked === 'all' ? milestoneName : undefined) : <p className={styles.emptyCol}>Nothing here.</p>}
                      </section>
                    )
                  })}
                </div>

                <AnimatePresence initial={false}>
                  {logOpen ? (
                    <motion.section
                      key="log"
                      id={`${uid}-log`}
                      className={styles.history}
                      aria-label="History"
                      initial={reduced ? false : { height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={reduced ? { opacity: 0, transition: transitions.instant } : { height: 0, opacity: 0 }}
                      transition={collapse}
                    >
                      <div className={styles.historyBody}>
                        <SegmentedControl
                          label="History filter" value={filter} onValueChange={setFilter}
                          options={[{ value: 'all', label: 'All' }, { value: 'task', label: 'Tasks' }, { value: 'comment', label: 'Comments' }, { value: 'status', label: 'Status' }]}
                        />
                        <ul className={styles.log} aria-label="History entries">
                          <AnimatePresence initial={false}>
                            {shownActivity.map((a) => (
                              <motion.li
                                key={a.id} className={styles.logRow}
                                initial={reduced ? false : { opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}
                                exit={{ opacity: 0 }} transition={collapse}
                              >
                                <img className={styles.assignee} src={v2Avatar(a.who)} alt="" width={20} height={20} />
                                <span className={styles.logText}><strong>{a.who}</strong> {a.text}</span>
                                <span className={styles.due}>{a.when}</span>
                              </motion.li>
                            ))}
                          </AnimatePresence>
                        </ul>
                      </div>
                    </motion.section>
                  ) : null}
                </AnimatePresence>
              </>
            ) : null}
          </motion.div>
        </AnimatePresence>
      </div>

      <p className={styles.srOnly} role="status">{notice}</p>
    </div>
  )
}
