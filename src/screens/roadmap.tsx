'use client'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import {
  AlertCircle, CalendarDays, ChartNoAxesGantt, ChevronDown, ChevronRight, Diamond, List as ListIcon, PanelRight, Plus, RotateCcw, Rss, Search, Share2, Undo2, UserRound, X,
} from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { fade, sheet, transitions } from '../design-system/motion/presets'
import { duration } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { Slider } from '../components/inputs/slider/slider'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import {
  GROUPS, PEOPLE, TASKS, TEAMS, TODAY, UPDATES, addDays, diffDays, formatDate, monthNames, rangeOf, statusLabel, statusOf, toMs,
  type GanttChange, type GanttGroup, type GanttGrouping, type GanttStatus, type GanttTask, type GanttTeam, type GanttUpdate, type GanttZoom,
} from './roadmap-data'
import s from './roadmap.module.css'

export type { GanttChange, GanttGroup, GanttTask, GanttTeam, GanttUpdate, GanttZoom, GanttGrouping }

const ROW = 36
const HEAD = 56
const DAY_WIDTH: Record<GanttZoom, number> = { day: 28, week: 8, month: 3 }
type View = 'timeline' | 'list' | 'updates'
type Saved = 'all' | 'mine' | 'risk' | 'soon'
type Lane = { id: string; key: string; name: string; tasks: GanttTask[] }
type Row = { kind: 'lane'; id: string; lane: Lane } | { kind: 'task'; id: string; task: GanttTask }
type Preview = { id: string; start: string; end: string }

export interface GanttTimelineProps {
  /** Project name in the breadcrumbs and header. */
  title?: string
  /** Workspace name in the sidebar switcher. */
  workspace?: string
  /** Phases in display order. */
  groups?: GanttGroup[]
  /** Teams used when grouping by team. */
  teams?: GanttTeam[]
  /** Starting tasks. Reset restores them. */
  defaultTasks?: GanttTask[]
  /** ISO date that places the today line and decides every status. */
  today?: string
  /** Starting zoom level. */
  defaultZoom?: GanttZoom
  /** Ids of lanes folded at the start. */
  defaultCollapsed?: string[]
  /** Starting grouping of the rows. */
  defaultGrouping?: GanttGrouping
  /** Entries at the top of the updates feed, newest first. */
  updates?: GanttUpdate[]
  /** Called after a move, resize, edit, add, delete, undo or reset. */
  onTasksChange?: (tasks: GanttTask[], change: GanttChange) => void
}

const avg = (tasks: GanttTask[]) => (tasks.length ? tasks.reduce((n, t) => n + (t.progress ?? 0), 0) / tasks.length : 0)

/** A roadmap with a schedulable timeline: drag bars to move or resize them, fold phases, zoom, filter, and open a task to edit it. Sample data, saved in memory only. */
export function GanttTimeline({
  title = 'Atlas 4.0', workspace = 'Waypoint', groups = GROUPS, teams = TEAMS, defaultTasks = TASKS, today = TODAY, defaultZoom = 'week',
  defaultCollapsed = ['discovery', 'design', 'launch'], defaultGrouping = 'phase', updates: seedUpdates = UPDATES, onTasksChange,
}: GanttTimelineProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const scroller = useRef<HTMLDivElement>(null)
  const filterInput = useRef<HTMLInputElement>(null)
  const nextId = useRef(1)
  const progressBefore = useRef<GanttTask[] | null>(null)
  const range = useMemo(() => rangeOf(defaultTasks, today), [defaultTasks, today])
  const [tasks, setTasks] = useState(defaultTasks)
  const [history, setHistory] = useState<GanttTask[][]>([])
  const [feed, setFeed] = useState(seedUpdates)
  const [zoom, setZoom] = useState<GanttZoom>(defaultZoom)
  const [grouping, setGrouping] = useState<GanttGrouping>(defaultGrouping)
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [view, setView] = useState<View>('timeline')
  const [saved, setSaved] = useState<Saved>('all')
  const [query, setQuery] = useState('')
  const [owners, setOwners] = useState<string[]>([])
  const [ownerOpen, setOwnerOpen] = useState(false)
  const [selected, setSelected] = useState('')
  const [panel, setPanel] = useState(false)
  const [sidebar, setSidebar] = useState(false)
  const [milestonesOpen, setMilestonesOpen] = useState(true)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [status, setStatus] = useState('')
  const [flash, setFlash] = useState('')
  const [sort, setSort] = useState<{ key: 'name' | 'start' | 'end' | 'progress'; dir: 1 | -1 }>({ key: 'start', dir: 1 })
  const dw = useMotionValue(DAY_WIDTH[defaultZoom])
  const innerWidth = useTransform(dw, (v) => `calc(var(--lw) + ${range.days * v}px)`)

  const todayIdx = diffDays(range.start, today)
  const dayOf = (iso: string) => diffDays(range.start, iso)
  const eff = tasks.map((t) => (preview && preview.id === t.id ? { ...t, start: preview.start, end: preview.end } : t))
  const effOf = (id: string) => eff.find((t) => t.id === id)

  const matches = (t: GanttTask) => {
    if (query && !t.name.toLowerCase().includes(query.toLowerCase())) return false
    if (owners.length && !(t.assignee && owners.includes(t.assignee))) return false
    if (saved === 'mine') return t.assignee === 'Emma Collins'
    if (saved === 'risk') return ['conflict', 'behind'].includes(statusOf(t, eff, today))
    if (saved === 'soon') return t.end >= today && t.start <= addDays(today, 14) && (t.progress ?? 0) < 1
    return true
  }
  const visible = eff.filter(matches)
  const savedCount = (kind: Saved) => eff.filter((t) => {
    if (kind === 'mine') return t.assignee === 'Emma Collins'
    if (kind === 'risk') return ['conflict', 'behind'].includes(statusOf(t, eff, today))
    return t.end >= today && t.start <= addDays(today, 14) && (t.progress ?? 0) < 1
  }).length

  const lanes: Lane[] = (() => {
    const list = grouping === 'phase'
      ? groups.map((g) => ({ id: g.id, key: g.id, name: g.name, tasks: visible.filter((t) => t.group === g.id) }))
      : grouping === 'team'
        ? teams.map((t) => ({ id: t.id, key: `team:${t.id}`, name: t.name, tasks: visible.filter((x) => x.team === t.id) }))
        : [...new Set(eff.map((t) => t.assignee ?? 'Unassigned'))].map((name) => ({ id: name, key: `owner:${name}`, name, tasks: visible.filter((x) => (x.assignee ?? 'Unassigned') === name) }))
    return list.filter((l) => l.tasks.length)
  })()

  const rows: Row[] = lanes.flatMap((lane): Row[] => [{ kind: 'lane', id: `lane-${lane.key}`, lane }, ...(collapsed.includes(lane.key) ? [] : lane.tasks.map((task): Row => ({ kind: 'task', id: task.id, task })))])
  const rowIndex = new Map(rows.map((r, i) => [r.id, i]))
  const taskRows = rows.filter((r): r is Extract<Row, { kind: 'task' }> => r.kind === 'task')
  const doneShare = Math.round(avg(tasks) * 100)

  const labelWidth = () => parseFloat(scroller.current ? getComputedStyle(scroller.current).getPropertyValue('--lw') : '') || 200
  useEffect(() => {
    const node = scroller.current
    if (!node) return
    node.style.setProperty('--dw', `${dw.get()}px`)
    node.scrollLeft = Math.max(0, (todayIdx - 14) * dw.get())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useMotionValueEvent(dw, 'change', (v) => scroller.current?.style.setProperty('--dw', `${v}px`))
  const firstZoom = useRef(true)
  useEffect(() => {
    if (firstZoom.current) { firstZoom.current = false; return undefined }
    const node = scroller.current
    const target = DAY_WIDTH[zoom]
    if (!node) { dw.set(target); return undefined }
    const span = node.clientWidth - labelWidth()
    const centre = (node.scrollLeft + span / 2) / dw.get()
    const controls = animate(dw, target, reduced ? { duration: 0 } : transitions.spring)
    const stop = dw.on('change', (v) => { node.scrollLeft = centre * v - span / 2 })
    void controls.then(() => stop())
    return () => { controls.stop(); stop() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom])

  const goToday = () => scroller.current?.scrollTo({ left: Math.max(0, todayIdx * dw.get() - (scroller.current.clientWidth - labelWidth()) * 0.3), behavior: reduced ? 'auto' : 'smooth' })
  const say = (text: string) => setStatus(text)
  const conflictCount = (list: GanttTask[]) => list.filter((t) => statusOf(t, list, today) === 'conflict').length
  const note = (person: string, text: string) => setFeed((f) => [{ id: `n${nextId.current++}`, person, text, at: 'Just now' }, ...f])

  const commit = (next: GanttTask[], change: GanttChange, text: string, record = true) => {
    if (record) setHistory((h) => [...h.slice(-29), tasks])
    setTasks(next)
    const conflicts = conflictCount(next)
    say(`${text}${conflicts ? `. ${conflicts} conflict${conflicts > 1 ? 's' : ''}` : ''}`)
    if (change.kind !== 'undo' && change.kind !== 'reset') note('Emma Collins', text)
    onTasksChange?.(next, change)
  }
  const setDates = (id: string, start: string, end: string, kind: 'move' | 'resize') => {
    const task = tasks.find((t) => t.id === id)
    if (!task || (task.start === start && task.end === end)) return
    commit(tasks.map((t) => (t.id === id ? { ...t, start, end } : t)), { id, start, end, kind }, `${kind === 'move' ? 'Moved' : 'Resized'} ${task.name} to ${formatDate(start)}${task.milestone ? '' : ` to ${formatDate(end)}`}`)
  }
  const patch = (id: string, change: Partial<GanttTask>, text: string) => {
    const next = tasks.map((t) => (t.id === id ? { ...t, ...change } : t))
    const t = next.find((x) => x.id === id)
    if (t) commit(next, { id, start: t.start, end: t.end, kind: 'edit' }, text)
  }
  const undo = () => {
    const last = history[history.length - 1]
    if (!last) return
    setHistory(history.slice(0, -1))
    setTasks(last)
    say('Undid the last change')
    onTasksChange?.(last, { id: '', start: '', end: '', kind: 'undo' })
  }
  const reset = () => {
    setTasks(defaultTasks)
    setHistory([])
    setCollapsed(defaultCollapsed)
    setSaved('all')
    setQuery('')
    setOwners([])
    setSelected('')
    setPanel(false)
    say('Plan reset')
    onTasksChange?.(defaultTasks, { id: '', start: '', end: '', kind: 'reset' })
  }
  const addTask = () => {
    const id = `new${nextId.current++}`
    const groupId = grouping === 'phase' ? (lanes.find((l) => !collapsed.includes(l.key))?.id ?? groups[0].id) : groups[0].id
    const task: GanttTask = { id, name: 'New task', group: groupId, start: today, end: addDays(today, 4), progress: 0, assignee: 'Emma Collins' }
    commit([...tasks, task], { id, start: task.start, end: task.end, kind: 'add' }, 'Added New task')
    setCollapsed((c) => c.filter((x) => x !== task.group))
    setSelected(id)
    setPanel(true)
    setView('timeline')
  }
  const removeTask = (id: string) => {
    const task = tasks.find((t) => t.id === id)
    if (!task) return
    commit(tasks.filter((t) => t.id !== id).map((t) => ({ ...t, dependsOn: t.dependsOn?.filter((d) => d !== id) })), { id, start: task.start, end: task.end, kind: 'delete' }, `Deleted ${task.name}`)
    setSelected('')
    setPanel(false)
  }
  const select = (id: string) => { setSelected(id); setPanel(true) }
  const jumpTo = (task: GanttTask) => {
    setView('timeline')
    setSaved('all')
    setQuery('')
    setOwners([])
    setSidebar(false)
    setCollapsed((c) => c.filter((x) => x !== task.group && x !== `team:${task.team}`))
    setSelected(task.id)
    setFlash(task.id)
    later(() => setFlash(''), 1600)
    scroller.current?.scrollTo({ left: Math.max(0, dayOf(task.start) * dw.get() - (scroller.current.clientWidth - labelWidth()) * 0.3), behavior: reduced ? 'auto' : 'smooth' })
  }
  const toggleLane = (key: string) => setCollapsed((c) => (c.includes(key) ? c.filter((x) => x !== key) : [...c, key]))

  useEffect(() => {
    if (!ownerOpen) return undefined
    const close = (e: PointerEvent) => { if (!(e.target as Element).closest?.(`[data-owner-menu="${uid}"]`)) setOwnerOpen(false) }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [ownerOpen, uid])

  const onFrameKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
    if (e.key === '/' && !typing) { e.preventDefault(); filterInput.current?.focus() }
    else if (e.key === 'Escape') {
      if (ownerOpen) setOwnerOpen(false)
      else if (panel) setPanel(false)
      else if (query) setQuery('')
      else if (sidebar) setSidebar(false)
    }
  }

  const milestones = [...tasks.filter((t) => t.milestone)].sort((a, b) => a.start.localeCompare(b.start))
  const selectedTask = tasks.find((t) => t.id === selected)
  const allOwners = PEOPLE
  const sortedList = [...visible].sort((a, b) => {
    const k = sort.key
    const av = k === 'progress' ? (a.progress ?? 0) : a[k]
    const bv = k === 'progress' ? (b.progress ?? 0) : b[k]
    return (av < bv ? -1 : av > bv ? 1 : 0) * sort.dir
  })
  const sortBy = (key: 'name' | 'start' | 'end' | 'progress') => setSort((cur) => ({ key, dir: cur.key === key && cur.dir === 1 ? -1 : 1 }))
  const groupName = (task: GanttTask) => groups.find((g) => g.id === task.group)?.name ?? ''

  const navItem = (id: View, label: string, icon: ReactNode, count?: number) => (
    <button type="button" className={s.navItem} aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id); setSidebar(false) }}>
      {icon}<span className={s.grow}>{label}</span>{count ? <span className={s.count}>{count}</span> : null}
    </button>
  )

  return (
    <div className={s.frame} onKeyDown={onFrameKey}>
      <aside className={s.sidebar} data-open={sidebar ? '' : undefined} aria-label="Roadmap navigation">
        <div className={s.switcher}>
          <span className={s.logo} aria-hidden="true"><ChartNoAxesGantt size={14} /></span>
          <span className={s.workspace}>{workspace}</span>
          <ChevronDown size={14} aria-hidden="true" className={s.dim} />
        </div>
        <nav className={s.nav} aria-label="Views">
          {navItem('timeline', 'Timeline', <ChartNoAxesGantt size={16} aria-hidden="true" />)}
          {navItem('list', 'List', <ListIcon size={16} aria-hidden="true" />)}
          {navItem('updates', 'Updates', <Rss size={16} aria-hidden="true" />, feed.length)}
        </nav>
        <div className={s.group}>
          <button type="button" className={s.groupHead} aria-expanded={milestonesOpen} onClick={() => setMilestonesOpen(!milestonesOpen)}>
            <Diamond size={14} aria-hidden="true" />{title} milestones<ChevronDown size={12} aria-hidden="true" className={s.chev} data-open={milestonesOpen ? '' : undefined} />
          </button>
          <AnimatePresence initial={false}>
            {milestonesOpen && (
              <motion.ul className={s.milestones} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
                {milestones.map((m) => {
                  const st = statusOf(m, eff, today)
                  return (
                    <li key={m.id}>
                      <button type="button" className={s.milestone} aria-pressed={selected === m.id} onClick={() => jumpTo(m)}>
                        <i className={s.diamond} data-state={st} aria-hidden="true" /><span className={s.grow}>{m.name}</span><span className={s.dim}>{formatDate(m.start)}</span><span className={s.srOnly}>, {st === 'done' ? 'reached' : st === 'conflict' ? 'in conflict' : 'not reached'}</span>
                      </button>
                    </li>
                  )
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        <div className={s.group}>
          <p className={s.groupHead}>Saved views</p>
          {([['mine', 'My tasks', <UserRound key="m" size={14} aria-hidden="true" />], ['risk', 'At risk', <AlertCircle key="r" size={14} aria-hidden="true" />], ['soon', 'Next two weeks', <CalendarDays key="s" size={14} aria-hidden="true" />]] as const).map(([id, label, icon]) => (
            <button key={id} type="button" className={s.navItem} aria-pressed={saved === id} onClick={() => { setSaved(saved === id ? 'all' : id); setView('timeline'); setSidebar(false) }}>
              {icon}<span className={s.grow}>{label}</span><span className={s.count}>{savedCount(id)}</span>
            </button>
          ))}
        </div>
        <div className={s.user}>
          <img className={s.userAvatar} src={v2Avatar('Emma Collins')} alt="" />
          <span className={s.userText}><span>Emma Collins</span><span className={s.dim}>emma@waypoint.studio</span></span>
        </div>
      </aside>

      <div className={s.main}>
        <header className={s.header}>
          <button type="button" className={s.menu} aria-label="Open navigation" aria-expanded={sidebar} onClick={() => setSidebar(!sidebar)}><ListIcon size={16} aria-hidden="true" /></button>
          <nav aria-label="Breadcrumb" className={s.crumbs}>
            <span className={s.dim}>{title}</span><span className={s.dim}>/</span><h3 className={s.crumbCurrent}>{view === 'timeline' ? 'Timeline' : view === 'list' ? 'List' : 'Updates'}</h3>
            <span className={s.dim}>{tasks.length} tasks · {doneShare}% done</span>
          </nav>
          <button type="button" className={s.ghost} onClick={() => say('Link copied (demo)')}><Share2 size={14} aria-hidden="true" /><span className={s.hideNarrow}>Share</span></button>
          <button type="button" className={s.iconButton} aria-label="Toggle details" aria-pressed={panel} onClick={() => setPanel(!panel)}><PanelRight size={16} aria-hidden="true" /></button>
        </header>

        {view === 'timeline' && (
          <div className={s.toolbar}>
            <label className={s.search}>
              <Search size={14} aria-hidden="true" />
              <input ref={filterInput} aria-label="Filter tasks" placeholder="Filter tasks" value={query} onChange={(e) => setQuery(e.target.value)} />
              <kbd>/</kbd>
            </label>
            <div className={s.ownerWrap} data-owner-menu={uid}>
              <button type="button" className={s.pillButton} aria-haspopup="true" aria-expanded={ownerOpen} onClick={() => setOwnerOpen(!ownerOpen)}>
                <UserRound size={14} aria-hidden="true" /><span className={s.hideNarrow}>Owner{owners.length ? ` (${owners.length})` : ''}</span><ChevronDown size={12} aria-hidden="true" />
              </button>
              <AnimatePresence>
                {ownerOpen && (
                  <motion.div className={s.popover} role="group" aria-label="Filter by owner" {...fade}>
                    {allOwners.map((p) => (
                      <label key={p} className={s.check}>
                        <input type="checkbox" checked={owners.includes(p)} onChange={(e) => setOwners(e.target.checked ? [...owners, p] : owners.filter((x) => x !== p))} />
                        <img src={v2Avatar(p)} alt="" className={s.miniAvatar} />{p}
                      </label>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
            <label className={s.pillButton}>
              <span className={s.srOnly}>Group rows</span>
              <select value={grouping} onChange={(e) => { setGrouping(e.target.value as GanttGrouping); say(`Grouped by ${e.target.value}`) }}>
                <option value="phase">By phase</option>
                <option value="team">By team</option>
                <option value="owner">By owner</option>
              </select>
            </label>
            <span className={s.spacer} />
            <SegmentedControl label="Zoom" value={zoom} onValueChange={(v) => setZoom(v as GanttZoom)} options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
            <button type="button" className={s.ghost} onClick={goToday}><CalendarDays size={14} aria-hidden="true" /><span className={s.hideNarrow}>Today</span></button>
          </div>
        )}

        <div className={s.body}>
          {view === 'timeline' && (
            <div ref={scroller} className={s.scroller} tabIndex={-1}>
              <motion.div className={s.inner} style={{ width: innerWidth, minHeight: HEAD + rows.length * ROW }}>
                <div className={s.headRow} style={{ height: HEAD }}>
                  <div className={s.corner}><span className={s.dim}>{visible.length} tasks</span></div>
                  <div className={s.head}>
                    <HeaderTicks range={range} dw={dw} zoom={zoom} todayIdx={todayIdx} />
                  </div>
                </div>
                <div className={s.labels} role="list" aria-label="Tasks">
                  <AnimatePresence initial={false} mode="popLayout">
                    {rows.map((r) => r.kind === 'lane' ? (
                      <motion.div key={r.id} role="listitem" layout="position" className={s.laneLabel} {...fade} transition={reduced ? { duration: 0 } : transitions.layout} style={{ height: ROW }}>
                        <button type="button" className={s.laneToggle} aria-expanded={!collapsed.includes(r.lane.key)} onClick={() => toggleLane(r.lane.key)}>
                          <ChevronRight size={12} aria-hidden="true" className={s.chev} data-open={!collapsed.includes(r.lane.key) ? '' : undefined} />
                          <span className={s.laneName}>{r.lane.name}</span><span className={s.dim}>{r.lane.tasks.length}</span>
                        </button>
                      </motion.div>
                    ) : (
                      <motion.div key={r.id} role="listitem" layout="position" className={s.taskLabel} data-selected={selected === r.id ? '' : undefined} data-flash={flash === r.id ? '' : undefined} {...fade} transition={reduced ? { duration: 0 } : transitions.layout} style={{ height: ROW }}>
                        <button type="button" className={s.taskButton} onClick={() => select(r.id)}>
                          <img className={s.taskAvatar} src={v2Avatar(r.task.assignee ?? 'Emma Collins')} alt="" />
                          <span className={s.taskName}>{r.task.name}</span>
                          {['conflict', 'behind'].includes(statusOf(r.task, eff, today)) && <AlertCircle size={12} className={s.risk} aria-label={statusLabel[statusOf(r.task, eff, today)]} />}
                          <span className={s.taskDate}>{formatDate(r.task.end)}</span>
                        </button>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
                {rows.length === 0 && <p className={s.empty}>No tasks match the filters.</p>}
                <div className={s.plot} data-plot="" style={{ top: HEAD }}>
                  <span id={`${uid}-keys`} className={s.srOnly}>Alt and arrow keys move the task by a day. Add Shift to change the end date.</span>
                  <TodayLine dw={dw} idx={todayIdx} />
                  <svg className={s.arrows} aria-hidden="true">
                    <defs><marker id={`${uid}-ah`} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L6 3L0 6z" fill="context-stroke" /></marker></defs>
                    {taskRows.flatMap((r) => (r.task.dependsOn ?? []).map((dep) => {
                      const from = effOf(dep)
                      const fromRow = rowIndex.get(dep)
                      const toRow = rowIndex.get(r.task.id)
                      if (!from || fromRow === undefined || toRow === undefined) return null
                      return <Arrow key={`${dep}-${r.task.id}`} dw={dw} x1={dayOf(from.end) + 1} y1={fromRow * ROW + ROW / 2} x2={dayOf(r.task.start)} y2={toRow * ROW + ROW / 2} conflict={from.end >= r.task.start} marker={`${uid}-ah`} />
                    }))}
                  </svg>
                  {rows.map((r) => r.kind === 'lane' ? (
                    <SummaryBar key={r.id} dw={dw} row={rowIndex.get(r.id) ?? 0} lane={r.lane} dayOf={dayOf} />
                  ) : (
                    <TaskBar
                      key={r.id}
                      keysId={`${uid}-keys`}
                      task={r.task}
                      row={rowIndex.get(r.id) ?? 0}
                      dw={dw}
                      dayOf={dayOf}
                      status={statusOf(r.task, eff, today)}
                      selected={selected === r.id}
                      flash={flash === r.id}
                      tabbable={selected ? selected === r.id : taskRows[0]?.id === r.id}
                      reduced={reduced}
                      onSelect={() => select(r.id)}
                      onPreview={setPreview}
                      onCommit={(start, end, kind) => { setPreview(null); setDates(r.id, start, end, kind) }}
                      onCancel={() => setPreview(null)}
                    />
                  ))}
                  {preview && rowIndex.get(preview.id) !== undefined && <Ghost dw={dw} row={rowIndex.get(preview.id) ?? 0} start={dayOf(preview.start)} end={dayOf(preview.end) + 1} label={`${formatDate(preview.start)} to ${formatDate(preview.end)}`} />}
                </div>
              </motion.div>
            </div>
          )}

          {view === 'list' && (
            <div className={s.listWrap}>
              <table className={s.table}>
                <caption className={s.srOnly}>Plan tasks</caption>
                <thead>
                  <tr>
                    {([['name', 'Task'], ['start', 'Start'], ['end', 'End'], ['progress', 'Progress']] as const).map(([k, label]) => (
                      <th key={k} scope="col" aria-sort={sort.key === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} data-col={k}>
                        <button type="button" className={s.sortButton} onClick={() => sortBy(k)}>{label}{sort.key === k ? (sort.dir === 1 ? ' \u2191' : ' \u2193') : ''}</button>
                      </th>
                    ))}
                    <th scope="col" data-col="owner">Owner</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedList.map((t) => (
                    <tr key={t.id} data-selected={selected === t.id ? '' : undefined} onClick={() => select(t.id)}>
                      <td><button type="button" className={s.sortButton} onClick={(e) => { e.stopPropagation(); select(t.id) }}>{t.name}</button><span className={s.dim}> {groupName(t)}</span></td>
                      <td data-col="start">{formatDate(t.start)}</td>
                      <td data-col="end">{formatDate(t.end)}</td>
                      <td data-col="progress">{Math.round((t.progress ?? 0) * 100)}%</td>
                      <td data-col="owner">{t.assignee}</td>
                      <td><StatusBadge status={statusOf(t, eff, today)} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {view === 'updates' && (
            <ul className={s.feed} aria-label="Updates">
              <AnimatePresence initial={false}>
                {feed.map((u) => (
                  <motion.li key={u.id} className={s.feedItem} layout="position" initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                    <img className={s.taskAvatar} src={v2Avatar(u.person)} alt="" />
                    <span className={s.grow}><strong>{u.person}</strong> {u.text}</span><span className={s.dim}>{u.at}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )}

          <AnimatePresence>
            {panel && (
              <motion.aside className={s.panel} aria-label="Task details" {...(reduced ? fade : sheet('right'))}>
                <div className={s.panelHead}>
                  <h4 className={s.panelTitle}>{selectedTask ? selectedTask.name : `${title} overview`}</h4>
                  <button type="button" className={s.iconButton} aria-label="Close details" onClick={() => setPanel(false)}><X size={16} aria-hidden="true" /></button>
                </div>
                {selectedTask ? (
                  <div className={s.fields}>
                    <label className={s.field}>Name<input value={selectedTask.name} onChange={(e) => patch(selectedTask.id, { name: e.target.value }, `Renamed to ${e.target.value}`)} /></label>
                    <label className={s.field}>Phase
                      <select value={selectedTask.group} onChange={(e) => patch(selectedTask.id, { group: e.target.value }, `Moved ${selectedTask.name} to ${groups.find((g) => g.id === e.target.value)?.name ?? ''}`)}>{groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
                    </label>
                    <label className={s.field}>Owner
                      <select value={selectedTask.assignee ?? ''} onChange={(e) => patch(selectedTask.id, { assignee: e.target.value }, `Assigned ${selectedTask.name} to ${e.target.value}`)}>{PEOPLE.map((p) => <option key={p}>{p}</option>)}</select>
                    </label>
                    <div className={s.fieldRow}>
                      <label className={s.field}>Start<input type="date" value={selectedTask.start} onChange={(e) => e.target.value && setDates(selectedTask.id, e.target.value, selectedTask.milestone || e.target.value > selectedTask.end ? e.target.value : selectedTask.end, 'move')} /></label>
                      {!selectedTask.milestone && <label className={s.field}>End<input type="date" min={selectedTask.start} value={selectedTask.end} onChange={(e) => e.target.value && setDates(selectedTask.id, selectedTask.start, e.target.value, 'resize')} /></label>}
                    </div>
                    <Slider label="Progress" value={Math.round((selectedTask.progress ?? 0) * 100)} onValueChange={(v) => {
                      if (!progressBefore.current) progressBefore.current = tasks
                      setTasks(tasks.map((t) => (t.id === selectedTask.id ? { ...t, progress: v / 100 } : t)))
                    }} onValueCommit={(v) => {
                      const before = progressBefore.current
                      progressBefore.current = null
                      if (before) setHistory((h) => [...h.slice(-29), before])
                      say(`${selectedTask.name} is ${v}% done`)
                      note('Emma Collins', `Set ${selectedTask.name} to ${v}% done`)
                    }} />
                    <StatusBadge status={statusOf(selectedTask, eff, today)} />
                    <button type="button" className={s.danger} onClick={() => removeTask(selectedTask.id)}>Delete task</button>
                  </div>
                ) : (
                  <dl className={s.overview}>
                    <div><dt>Tasks</dt><dd>{tasks.length}</dd></div>
                    <div><dt>Done</dt><dd>{doneShare}%</dd></div>
                    <div><dt>At risk</dt><dd>{savedCount('risk')}</dd></div>
                    <div><dt>Milestones</dt><dd>{milestones.length}</dd></div>
                  </dl>
                )}
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

        <footer className={s.footer}>
          <button type="button" className={s.primary} onClick={addTask}><Plus size={14} aria-hidden="true" />New task</button>
          <span className={s.hint} role="status" aria-live="polite">{status || 'Drag to reschedule or resize a task'}</span>
          <button type="button" className={s.ghost} onClick={undo} disabled={!history.length}><Undo2 size={14} aria-hidden="true" /><span className={s.hideNarrow}>Undo</span></button>
          <button type="button" className={s.ghost} onClick={reset}><RotateCcw size={14} aria-hidden="true" /><span className={s.hideNarrow}>Reset</span></button>
        </footer>
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: GanttStatus }) {
  return <span className={s.badge} data-status={status}>{statusLabel[status]}</span>
}

function HeaderTicks({ range, dw, zoom, todayIdx }: { range: { start: string; days: number }; dw: MotionValue<number>; zoom: GanttZoom; todayIdx: number }) {
  const step = zoom === 'day' ? 1 : zoom === 'week' ? 7 : 28
  const ticks: { idx: number; label: string }[] = []
  const monthsList: { idx: number; label: string }[] = []
  for (let i = 0; i < range.days; i++) {
    const iso = addDays(range.start, i)
    const date = new Date(toMs(iso))
    if (date.getUTCDate() === 1 || (i === 0 && new Date(toMs(addDays(range.start, 10))).getUTCDate() > 10)) monthsList.push({ idx: i, label: monthNames[date.getUTCMonth()] })
    if (i % step === 0) ticks.push({ idx: i, label: String(date.getUTCDate()) })
  }
  return (
    <>
      <div className={s.tierTop}>{monthsList.map((m) => <TickLabel key={m.idx} idx={m.idx} dw={dw} className={s.month}>{m.label}</TickLabel>)}</div>
      <AnimatePresence initial={false}>
        <motion.div key={zoom} className={s.tierBottom} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: duration.fast }}>
          {ticks.map((t) => (Math.abs(t.idx - todayIdx) < Math.max(1, step / 2) && zoom !== 'day' ? null : <TickLabel key={t.idx} idx={t.idx} dw={dw} className={s.tick}>{t.label}</TickLabel>))}
          <TickLabel idx={todayIdx + 0.5} dw={dw} className={s.todayPill} centre>Today</TickLabel>
        </motion.div>
      </AnimatePresence>
    </>
  )
}

function TickLabel({ idx, dw, className, children, centre }: { idx: number; dw: MotionValue<number>; className?: string; children: ReactNode; centre?: boolean }) {
  const x = useTransform(dw, (v) => idx * v)
  return <motion.span className={className} style={{ x, translateX: centre ? '-50%' : undefined }}>{children}</motion.span>
}

function TodayLine({ dw, idx }: { dw: MotionValue<number>; idx: number }) {
  const x = useTransform(dw, (v) => (idx + 0.5) * v)
  return <motion.div className={s.todayLine} style={{ x }} aria-hidden="true" />
}

function Arrow({ dw, x1, y1, x2, y2, conflict, marker }: { dw: MotionValue<number>; x1: number; y1: number; x2: number; y2: number; conflict: boolean; marker: string }) {
  const d = useTransform(dw, (v) => {
    const a = x1 * v
    const b = x2 * v
    const bend = a + 6
    if (b >= bend + 6) return `M${a} ${y1} H${bend} V${y2} H${b}`
    const mid = y2 > y1 ? y2 - ROW / 2 : y2 + ROW / 2
    return `M${a} ${y1} H${bend} V${mid} H${b - 8} V${y2} H${b}`
  })
  return <motion.path d={d} className={s.arrow} data-conflict={conflict ? '' : undefined} markerEnd={`url(#${marker})`} />
}

function Ghost({ dw, row, start, end, label }: { dw: MotionValue<number>; row: number; start: number; end: number; label: string }) {
  const x = useTransform(dw, (v) => start * v)
  const w = useTransform(dw, (v) => Math.max(end - start, 1) * v)
  return (
    <motion.div className={s.ghost2} style={{ x, width: w, top: row * ROW + 4 }} aria-hidden="true"><span className={s.ghostLabel}>{label}</span></motion.div>
  )
}

function SummaryBar({ dw, row, lane, dayOf }: { dw: MotionValue<number>; row: number; lane: Lane; dayOf: (iso: string) => number }) {
  const start = Math.min(...lane.tasks.map((t) => dayOf(t.start)))
  const end = Math.max(...lane.tasks.map((t) => dayOf(t.end) + 1))
  const x = useTransform(dw, (v) => start * v)
  const w = useTransform(dw, (v) => (end - start) * v)
  return (
    <motion.div className={s.summary} style={{ x, width: w, top: row * ROW + ROW / 2 - 3 }} aria-hidden="true">
      <motion.span className={s.summaryFill} initial={false} animate={{ scaleX: avg(lane.tasks) }} transition={transitions.spring} />
    </motion.div>
  )
}

interface BarProps {
  keysId: string
  task: GanttTask
  row: number
  dw: MotionValue<number>
  dayOf: (iso: string) => number
  status: GanttStatus
  selected: boolean
  flash: boolean
  tabbable: boolean
  reduced: boolean
  onSelect: () => void
  onPreview: (p: Preview) => void
  onCommit: (start: string, end: string, kind: 'move' | 'resize') => void
  onCancel: () => void
}

function TaskBar({ keysId, task, row, dw, dayOf, status, selected, flash, tabbable, reduced, onSelect, onPreview, onCommit, onCancel }: BarProps) {
  const ref = useRef<HTMLDivElement>(null)
  const s0 = dayOf(task.start)
  const len = task.milestone ? 1 : dayOf(task.end) - s0 + 1
  const x = useMotionValue(s0 * dw.get())
  const w = useMotionValue(len * dw.get())
  const drag = useRef<{ mode: 'move' | 'start' | 'end'; px: number; s: number; e: number; moved: boolean; ns: number; ne: number } | null>(null)
  const spring = reduced ? { duration: 0 } : transitions.gesture

  useMotionValueEvent(dw, 'change', (v) => {
    if (drag.current) return
    x.set(s0 * v)
    w.set(len * v)
  })
  useEffect(() => {
    if (drag.current) return undefined
    const a = animate(x, s0 * dw.get(), spring)
    const b = animate(w, len * dw.get(), spring)
    return () => { a.stop(); b.stop() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s0, len])

  const iso = (n: number) => addDays(task.start, n - s0)
  const down = (mode: 'move' | 'start' | 'end') => (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    e.stopPropagation()
    ref.current?.setPointerCapture(e.pointerId)
    drag.current = { mode, px: e.clientX, s: s0, e: s0 + len - 1, moved: false, ns: s0, ne: s0 + len - 1 }
  }
  const moveEvt = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    const v = dw.get()
    const dx = e.clientX - d.px
    if (!d.moved && Math.abs(dx) < 3) return
    d.moved = true
    const delta = Math.round(dx / v)
    let ns = d.s
    let ne = d.e
    if (d.mode === 'move') { ns = d.s + delta; ne = d.e + delta; x.set(d.s * v + dx) }
    else if (d.mode === 'start') { ns = Math.min(d.s + delta, d.e); x.set(Math.min(d.s * v + dx, d.e * v)); w.set((d.e + 1) * v - x.get()) }
    else { ne = Math.max(d.e + delta, d.s); w.set(Math.max(v, (d.e + 1 - d.s) * v + dx)) }
    if (ns !== d.ns || ne !== d.ne) { d.ns = ns; d.ne = ne; onPreview({ id: task.id, start: iso(ns), end: iso(ne) }) }
  }
  const up = () => {
    const d = drag.current
    drag.current = null
    if (!d) return
    if (!d.moved) { onSelect(); return }
    const v = dw.get()
    animate(x, d.ns * v, spring)
    animate(w, (task.milestone ? 1 : d.ne - d.ns + 1) * v, spring)
    if (d.ns === d.s && d.ne === d.e) onCancel()
    else onCommit(iso(d.ns), iso(task.milestone ? d.ns : d.ne), d.mode === 'move' ? 'move' : 'resize')
  }
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); return }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault()
      const n = e.key === 'ArrowLeft' ? -1 : 1
      if (e.shiftKey && !task.milestone) {
        const end = addDays(task.end, n)
        if (end >= task.start) onCommit(task.start, end, 'resize')
      } else onCommit(addDays(task.start, n), addDays(task.end, n), 'move')
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const bars = [...(ref.current?.closest('[data-plot]')?.querySelectorAll<HTMLElement>('[data-task-bar]') ?? [])]
      const at = bars.indexOf(ref.current as HTMLElement)
      const next = bars[at + (e.key === 'ArrowDown' ? 1 : -1)]
      next?.focus()
      next?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
    }
  }
  const percent = Math.round((task.progress ?? 0) * 100)
  const label = `${task.name}, ${formatDate(task.start)}${task.milestone ? '' : ` to ${formatDate(task.end)}`}, ${percent}% done${status === 'conflict' ? ', conflict with a dependency' : ''}`
  return (
    <motion.div
      ref={ref}
      role="button"
      tabIndex={tabbable ? 0 : -1}
      data-task-bar=""
      data-status={status}
      data-selected={selected ? '' : undefined}
      data-flash={flash ? '' : undefined}
      data-milestone={task.milestone ? '' : undefined}
      aria-roledescription={task.milestone ? 'Milestone' : 'Task bar'}
      aria-pressed={selected}
      aria-label={label}
      aria-describedby={keysId}
      className={s.bar}
      style={{ x, width: w }}
      initial={false}
      animate={{ y: row * ROW + 5 }}
      transition={reduced ? { duration: 0 } : transitions.layout}
      onPointerDown={down('move')}
      onPointerMove={moveEvt}
      onPointerUp={up}
      onPointerCancel={() => { drag.current = null; onCancel() }}
      onKeyDown={keys}
    >
      {task.milestone ? <span className={s.diamondBar} /> : (
        <>
          <span className={s.fill} style={{ transform: `scaleX(${task.progress ?? 0})` }} />
          <span className={s.percent} style={{ left: (task.progress ?? 0) >= 0.99 ? 0 : `${percent}%` }}>{percent}%</span>
          <span className={s.handle} data-side="start" onPointerDown={down('start')} />
          <span className={s.handle} data-side="end" onPointerDown={down('end')} />
        </>
      )}
    </motion.div>
  )
}

export default GanttTimeline

/** The roadmap screen with its sample plan. */
export function Roadmap() {
  return <GanttTimeline />
}
