'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Progress } from '../../components/feedback/progress/progress'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { DatePicker } from '../../components/inputs/date-picker/date-picker'
import { Input } from '../../components/inputs/input/input'
import { Select } from '../../components/inputs/select/select'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { stages, toDate, toDay, type BoardProject, type BoardTask, type Priority, type Stage } from './project-board-data'
import css from './project-board.module.css'

export type TaskDetailProps = {
  task: BoardTask
  project: BoardProject
  viewer: string
  onChange: (patch: Partial<BoardTask>, note?: string) => void
  onComment: (text: string) => void
}

/** Every field of a task, edited in place. Changes apply as they are made. */
export function TaskDetail({ task, project, viewer, onChange, onComment }: TaskDetailProps) {
  const [step, setStep] = useState('')
  const [comment, setComment] = useState('')
  const [title, setTitle] = useState(task.title)
  const done = task.subtasks.filter((s) => s.done).length

  // The title is saved when the field is left or Enter is pressed, so the log gets one entry per rename.
  const saveTitle = () => {
    const next = title.trim()
    if (next && next !== task.title) onChange({ title: next }, `renamed a task to ${next}`)
  }

  const addStep = (event: FormEvent) => {
    event.preventDefault()
    const title = step.trim()
    if (!title) return
    onChange({ subtasks: [...task.subtasks, { id: `${task.id}-s${task.subtasks.length}-${title}`, title, done: false }] })
    setStep('')
  }
  const addComment = (event?: FormEvent) => {
    event?.preventDefault()
    if (!comment.trim()) return
    onComment(comment.trim())
    setComment('')
  }

  return (
    <div className={css.detail}>
      <Input
        label="Title"
        value={title}
        error={title.trim() ? undefined : 'A task needs a title.'}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitle}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); saveTitle() }
          if (e.key === 'Escape' && title !== task.title) { e.preventDefault(); setTitle(task.title) }
        }}
      />
      <div className={css.fields}>
        <Select label="Stage" value={task.stage} onValueChange={(v) => onChange({ stage: v as Stage }, `moved ${task.title} to ${stages.find((s) => s.id === v)!.label}`)} options={stages.map((s) => ({ value: s.id, label: s.label }))} />
        <Select label="Assignee" value={task.assignee} onValueChange={(assignee) => onChange({ assignee }, `assigned ${task.title} to ${assignee}`)} options={project.members.map((m) => ({ value: m, label: m }))} />
        <Select label="Priority" value={task.priority} onValueChange={(v) => onChange({ priority: v as Priority })} options={['Low', 'Medium', 'High'].map((p) => ({ value: p, label: p }))} />
        <Select label="Milestone" value={task.milestoneId} onValueChange={(milestoneId) => onChange({ milestoneId })} options={project.milestones.map((m) => ({ value: m.id, label: m.name }))} />
        <div className={css.wide}>
          <DatePicker label="Due date" value={toDate(task.due)} onChange={(date) => date && onChange({ due: toDay(date) })} />
        </div>
      </div>

      <section aria-label="Subtasks">
        <h4 className={css.subhead}>Subtasks</h4>
        {task.subtasks.length > 0 && <Progress size="sm" value={done} max={task.subtasks.length} label={`${done} of ${task.subtasks.length} subtasks done`} />}
        <ul className={css.plain}>
          <AnimatePresence initial={false}>
            {task.subtasks.map((s) => (
              <motion.li key={s.id} className={css.clip} {...collapse}>
                <div className={css.subtask}>
                  <Checkbox label={s.title} checked={s.done} onCheckedChange={(checked) => onChange({ subtasks: task.subtasks.map((x) => (x.id === s.id ? { ...x, done: checked === true } : x)) })} />
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <form className={css.addStep} onSubmit={addStep}>
          <Input label="New subtask" value={step} onChange={(e) => setStep(e.target.value)} />
          <Button iconOnly type="submit" variant="secondary" aria-label="Add subtask" disabled={!step.trim()}><Plus size={iconSize.md} aria-hidden="true" /></Button>
        </form>
      </section>

      <section aria-label="Comments">
        <h4 className={css.subhead}>Comments <span className={css.tally}>{task.comments.length}</span></h4>
        <ul className={css.plain}>
          <AnimatePresence initial={false}>
            {task.comments.map((c) => (
              <motion.li key={c.id} className={css.clip} {...collapse}>
                <div className={css.comment}>
                  <Avatar name={c.author} size="sm" aria-hidden />
                  <div>
                    <p><span className={css.who}>{c.author}</span> <span className={css.when}>{c.when}</span></p>
                    <p>{c.text}</p>
                  </div>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <form className={css.composer} onSubmit={addComment}>
          <Textarea label={`Comment as ${viewer}`} rows={2} value={comment} onChange={(e) => setComment(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addComment() }} />
          <Button type="submit" size="sm" variant="soft" disabled={!comment.trim()}>Comment</Button>
        </form>
      </section>
    </div>
  )
}
