'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowRight } from 'lucide-react'
import type { KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Progress } from '../../components/feedback/progress/progress'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { swap } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { dateLabel, type BoardActivity, type BoardProject, type BoardTask } from './project-board-data'
import { TaskRow } from './project-board-tasks'
import css from './project-board.module.css'

export function ActivityList({ items, empty = 'Nothing has changed yet.' }: { items: BoardActivity[]; empty?: string }) {
  if (!items.length) return <p className={css.quiet}>{empty}</p>
  return (
    <ul className={css.activity}>
      {items.map((a) => (
        <motion.li key={a.id} layout="position">
          <Avatar name={a.who} size="sm" aria-hidden />
          <p><span className={css.who}>{a.who}</span> {a.text} <span className={css.when}>{a.time}</span></p>
        </motion.li>
      ))}
    </ul>
  )
}

export type OverviewProps = {
  project: BoardProject
  tasks: BoardTask[]
  activity: BoardActivity[]
  milestone: string
  onMilestone: (id: string) => void
  selected: string | null
  onOpen: (id: string) => void
  onToggle: (task: BoardTask) => void
  onShowTasks: () => void
  onShowActivity: () => void
}

export function Overview({ project, tasks, activity, milestone, onMilestone, selected, onOpen, onToggle, onShowTasks, onShowActivity }: OverviewProps) {
  const done = tasks.filter((t) => t.stage === 'done').length
  const open = tasks.length - done
  const soon = tasks.filter((t) => t.stage !== 'done' && t.due <= 7).length
  const late = tasks.filter((t) => t.stage !== 'done' && t.due < 0).length
  const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0
  const current = project.milestones.find((m) => m.id === milestone) ?? project.milestones[0]
  const shown = tasks.filter((t) => t.milestoneId === current.id).sort((a, b) => Number(a.stage === 'done') - Number(b.stage === 'done'))
  const load = project.members.map((name) => ({ name, open: tasks.filter((t) => t.assignee === name && t.stage !== 'done').length }))
  const busiest = Math.max(1, ...load.map((l) => l.open))

  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const all = project.milestones
    const at = (all.findIndex((m) => m.id === current.id) + step + all.length) % all.length
    onMilestone(all[at].id)
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[at]?.focus()
  }

  return (
    <div className={css.overview}>
      <div className={css.stats}>
        <div>
          <p className={css.term}>Progress</p>
          <p className={css.value}><AnimatedCounter value={percent} suffix="%" /></p>
          <Progress size="sm" value={percent} label={`${done} of ${tasks.length} tasks done`} />
        </div>
        <div><p className={css.term}>Open tasks</p><p className={css.value}><AnimatedCounter value={open} /></p><p className={css.quiet}>of {tasks.length} in total</p></div>
        <div><p className={css.term}>Due in 7 days</p><p className={css.value}><AnimatedCounter value={soon} /></p><p className={css.quiet} data-late={late > 0 || undefined}>{late ? `${late} overdue` : 'None overdue'}</p></div>
        <div><p className={css.term}>Launch</p><p className={css.value}>{dateLabel(project.launch)}</p><p className={css.quiet}>in {project.launch} days</p></div>
      </div>

      <div className={css.columns}>
        <div className={css.primary}>
          <div className={css.track} role="radiogroup" aria-label="Milestone" onKeyDown={onKey}>
            <ElasticIndicator selector='[aria-checked="true"]' className={css.trackMark} />
            {project.milestones.map((m) => {
              const inside = tasks.filter((t) => t.milestoneId === m.id)
              const closed = inside.filter((t) => t.stage === 'done').length
              const checked = m.id === current.id
              return (
                // reuse-ok: a milestone is a radio with a name, date and its own progress line
                <button key={m.id} type="button" role="radio" aria-checked={checked} tabIndex={checked ? 0 : -1} className={css.milestone} onClick={() => onMilestone(m.id)}>
                  <span className={css.bar} aria-hidden="true"><span style={{ scale: `${inside.length ? closed / inside.length : 0} 1` }} /></span>
                  <span className={css.who}>{m.name}</span>
                  <span className={css.when}>{dateLabel(m.due)}, {closed} of {inside.length}</span>
                </button>
              )
            })}
          </div>

          <section aria-label={`${current.name} tasks`}>
            <div className={css.sectionHead}>
              <h3 className={css.subhead}>
                <AnimatePresence mode="popLayout" initial={false}><motion.span key={current.id} {...swap(1)}>{current.name}</motion.span></AnimatePresence>
                <span className={css.tally}>{shown.length} {shown.length === 1 ? 'task' : 'tasks'}</span>
              </h3>
              <Button variant="ghost" size="sm" onClick={onShowTasks}>All tasks <ArrowRight size={iconSize.sm} aria-hidden="true" /></Button>
            </div>
            {shown.length === 0 ? (
              <EmptyState size="compact" title="No tasks yet" description="Add a task to start this milestone." />
            ) : (
              <ul className={css.list}>
                <GlideHighlight hover="[data-row]" className={css.glide} />
                {shown.map((t) => <li key={t.id} className={css.item}><TaskRow task={t} selected={selected === t.id} onOpen={onOpen} onToggle={onToggle} /></li>)}
              </ul>
            )}
          </section>
        </div>

        <div className={css.secondary}>
          <section aria-label="Open work by person">
            <h3 className={css.subhead}>Team <span className={css.tally}>open tasks</span></h3>
            <ul className={css.team}>
              {load.map((l) => (
                <li key={l.name}>
                  <Avatar name={l.name} size="sm" aria-hidden />
                  <span className={css.teamName}>{l.name}</span>
                  <span className={css.load} aria-hidden="true"><span style={{ scale: `${l.open / busiest} 1` }} /></span>
                  <span className={css.teamCount}>{l.open}</span>
                </li>
              ))}
            </ul>
          </section>
          <section aria-label="Recent activity">
            <div className={css.sectionHead}>
              <h3 className={css.subhead}>Recent</h3>
              <Button variant="ghost" size="sm" onClick={onShowActivity}>All activity <ArrowRight size={iconSize.sm} aria-hidden="true" /></Button>
            </div>
            <ActivityList items={activity.slice(0, 4)} />
          </section>
        </div>
      </div>
    </div>
  )
}
