'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { DatePicker } from '../../components/inputs/date-picker/date-picker'
import { Input } from '../../components/inputs/input/input'
import { Select } from '../../components/inputs/select/select'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { collapse } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { labelNames, priorities, statuses, type BoardIssue, type BoardPriority, type BoardStatus } from './kanban-board-data'
import s from './kanban-board.module.css'

const pad = (n: number) => String(n).padStart(2, '0')

/** Every field of one issue, saved as it changes. */
export function BoardIssueDetail({ issue, people, currentUser, onChange }: {
  issue: BoardIssue
  people: string[]
  currentUser: string
  onChange: (patch: Partial<BoardIssue>) => void
}) {
  const [subtask, setSubtask] = useState('')
  const [comment, setComment] = useState('')

  const addSubtask = (event: FormEvent) => {
    event.preventDefault()
    const title = subtask.trim()
    if (!title) return
    onChange({ subtasks: [...issue.subtasks, { id: `s${issue.subtasks.length}-${title}`, title, done: false }] })
    setSubtask('')
  }
  const post = (event: FormEvent) => {
    event.preventDefault()
    const text = comment.trim()
    if (!text) return
    onChange({ activity: [...issue.activity, { id: `c${issue.activity.length}`, who: currentUser, text, when: 'Just now', comment: true }] })
    setComment('')
  }
  const done = issue.subtasks.filter((t) => t.done).length

  return (
    <div className={s.detail}>
      <Input label="Title" value={issue.title} onChange={(e) => onChange({ title: e.target.value })} />

      <div className={s.fields}>
        <Select label="Status" value={issue.status} onValueChange={(v) => onChange({ status: v as BoardStatus })} options={statuses.map((c) => ({ value: c.id, label: c.name }))} />
        <Select label="Priority" value={issue.priority} onValueChange={(v) => onChange({ priority: v as BoardPriority })} options={priorities.map((p) => ({ value: p.id, label: p.name }))} />
        <Select label="Assignee" value={issue.assignee ?? 'none'} onValueChange={(v) => onChange({ assignee: v === 'none' ? undefined : v })}
          options={[{ value: 'none', label: 'Unassigned' }, ...people.map((name) => ({ value: name, label: name }))]} />
        <Select label="Estimate" value={String(issue.estimate ?? 0)} onValueChange={(v) => onChange({ estimate: Number(v) || undefined })}
          options={[0, 1, 2, 3, 5, 8].map((n) => ({ value: String(n), label: n ? `${n} ${n === 1 ? 'point' : 'points'}` : 'No estimate' }))} />
      </div>
      <DatePicker label="Due date" placeholder="No due date" value={issue.due ? new Date(`${issue.due}T00:00:00`) : undefined}
        onChange={(d) => onChange({ due: d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` : undefined })} />

      <div role="group" aria-labelledby="kanban-board-labels">
        <h4 className={s.sectionTitle} id="kanban-board-labels">Labels</h4>
        <div className={s.labels}>
          {labelNames.map((label) => {
            const on = issue.labels.includes(label)
            return (
              <Button key={label} size="sm" variant={on ? 'soft' : 'secondary'} aria-pressed={on} onClick={() => onChange({ labels: on ? issue.labels.filter((l) => l !== label) : [...issue.labels, label] })}>
                {on && <Check size={iconSize.sm} aria-hidden="true" />}{label}
              </Button>
            )
          })}
        </div>
      </div>

      <Textarea label="Description" placeholder="Add a description" autoResize rows={3} value={issue.description ?? ''} onChange={(e) => onChange({ description: e.target.value })} />

      <section aria-label="Sub-issues">
        <h4 className={s.sectionTitle}>Sub-issues{issue.subtasks.length > 0 && <span>{done} of {issue.subtasks.length} done</span>}</h4>
        <ul className={s.subtasks}>
          <AnimatePresence initial={false}>
            {issue.subtasks.map((task) => (
              <motion.li key={task.id} {...collapse}>
                <Checkbox label={task.title} checked={task.done} onCheckedChange={(v) => onChange({ subtasks: issue.subtasks.map((t) => (t.id === task.id ? { ...t, done: v === true } : t)) })} />
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <form className={s.inline} onSubmit={addSubtask}>
          <Input label="New sub-issue" value={subtask} onChange={(e) => setSubtask(e.target.value)} />
          <Button type="submit" size="sm" variant="secondary" disabled={!subtask.trim()}>Add</Button>
        </form>
      </section>

      <section aria-label="Activity">
        <h4 className={s.sectionTitle}>Activity</h4>
        <ol className={s.activity}>
          <AnimatePresence initial={false}>
            {issue.activity.map((entry) => (
              <motion.li key={entry.id} {...collapse}>
                <Avatar name={entry.who} src={v2Avatar(entry.who)} size="sm" />
                <p><strong>{entry.who}</strong> {entry.comment ? '' : entry.text} <span>{entry.when}</span></p>
                {entry.comment && <p className={s.comment}>{entry.text}</p>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
        <form className={s.commentForm} onSubmit={post}>
          <Textarea label="Comment" rows={2} autoResize value={comment} onChange={(e) => setComment(e.target.value)} />
          <Button type="submit" size="sm" variant="secondary" disabled={!comment.trim()}>Post comment</Button>
        </form>
      </section>
    </div>
  )
}
