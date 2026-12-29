'use client'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import { Check, ChevronDown, Circle, CircleDashed, CircleDot, GripVertical } from 'lucide-react'
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { dragging, enter, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { dateLabel, stages, stageLabel, type BoardTask, type Stage } from './project-board-data'
import css from './project-board.module.css'

const glyphs = { planned: Circle, progress: CircleDashed, review: CircleDot, done: Check }

export function StageGlyph({ stage }: { stage: Stage }) {
  const Glyph = glyphs[stage]
  return <span className={css.glyph} data-stage={stage} aria-hidden="true"><Glyph size={iconSize.md} /></span>
}

export type TaskRowProps = {
  task: BoardTask
  selected: boolean
  onOpen: (id: string) => void
  onToggle: (task: BoardTask) => void
  /** A drag grip, when the list can be reordered. */
  grip?: ReactNode
}

/** One task: a complete toggle, the title that opens it, then due date and owner. */
export function TaskRow({ task, selected, onOpen, onToggle, grip }: TaskRowProps) {
  const done = task.stage === 'done'
  const late = !done && task.due < 0
  const steps = task.subtasks.length
  return (
    <div className={css.row} data-row="" data-selected={selected || undefined}>
      {grip}
      <Button iconOnly variant="ghost" size="sm" className={css.check} aria-pressed={done} aria-label={`${done ? 'Reopen' : 'Complete'} ${task.title}`} onClick={() => onToggle(task)}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={task.stage} {...enter}><StageGlyph stage={task.stage} /></motion.span>
        </AnimatePresence>
      </Button>
      {/* reuse-ok: the task title area is one wide hit target holding title and metadata */}
      <button type="button" className={css.open} data-task={task.id} aria-expanded={selected} onClick={() => onOpen(task.id)}>
        <span className={css.title} data-done={done || undefined}>{task.title}</span>
        <span className={css.meta}>
          {task.priority === 'High' && !done && <Badge size="sm" tone="warning" pill>High</Badge>}
          {steps > 0 && <span className={css.steps}>{task.subtasks.filter((s) => s.done).length}/{steps} steps</span>}
          <span className={css.due} data-late={late || undefined}>{dateLabel(task.due)}{late && <span className={css.srOnly}> overdue</span>}</span>
          <Avatar name={task.assignee} size="sm" />
        </span>
      </button>
    </div>
  )
}

const header = (stage: Stage) => `stage:${stage}`
const isHeader = (key: string) => key.startsWith('stage:')

export type TaskListProps = {
  /** The tasks that pass the filters, in board order. */
  tasks: BoardTask[]
  selected: string | null
  onOpen: (id: string) => void
  onToggle: (task: BoardTask) => void
  /** The new order of the shown tasks and, when one crossed a heading, its new stage. */
  onArrange: (order: string[], moved: string, stage: Stage) => void
  /** Called once a drag or key move has settled. */
  onSettle: (id: string) => void
}

function Item({ value, task, onDragEnd, onKeyDown, ...row }: TaskRowProps & { value: string; onDragEnd: () => void; onKeyDown: (event: KeyboardEvent) => void }) {
  const controls = useDragControls()
  return (
    <Reorder.Item value={value} as="li" className={css.item} dragListener={false} dragControls={controls} onDragEnd={onDragEnd} whileDrag={dragging} transition={transitions.layout} onKeyDown={onKeyDown}>
      <TaskRow
        task={task}
        {...row}
        grip={<span className={css.grip} aria-hidden="true" onPointerDown={(e) => { e.preventDefault(); controls.start(e) }}><GripVertical size={iconSize.sm} /></span>}
      />
    </Reorder.Item>
  )
}

/** Tasks grouped by stage in one list, so a row dragged past a heading changes stage. */
export function TaskList({ tasks, selected, onOpen, onToggle, onArrange, onSettle }: TaskListProps) {
  const [showDone, setShowDone] = useState(false)
  const dragged = useRef<string | null>(null)
  const byId = new Map(tasks.map((t) => [t.id, t]))
  const keys = stages.flatMap((s) => [header(s.id), ...tasks.filter((t) => t.stage === s.id && (s.id !== 'done' || showDone)).map((t) => t.id)])

  const arrange = (next: string[], moved: string) => {
    let stage: Stage = stages[0].id
    for (const key of next) {
      if (isHeader(key)) stage = key.slice('stage:'.length) as Stage
      if (key === moved) break
    }
    onArrange(next.filter((k) => !isHeader(k)), moved, stage)
  }

  // Motion reports the whole new order; the dragged row is the one whose removal makes both orders agree.
  const reorder = (next: string[]) => {
    const moved = next.find((key) => !isHeader(key) && next.filter((k) => k !== key).join() === keys.filter((k) => k !== key).join())
    if (!moved) return
    dragged.current = moved
    arrange(next, moved)
  }

  const step = (id: string, direction: -1 | 1) => {
    const at = keys.indexOf(id)
    let to = at + direction
    // Above the first heading there is nowhere to go.
    if (to < 1 || to >= keys.length) return
    const next = keys.filter((k) => k !== id)
    next.splice(to, 0, id)
    arrange(next, id)
    onSettle(id)
  }

  const keyDown = (task: BoardTask) => (event: KeyboardEvent) => {
    const down = event.key === 'ArrowDown'
    if (down || event.key === 'ArrowUp') {
      event.preventDefault()
      if (event.altKey) {
        step(task.id, down ? 1 : -1)
        const list = event.currentTarget.closest('ul')
        requestAnimationFrame(() => list?.querySelector<HTMLElement>(`[data-task="${task.id}"]`)?.focus())
        return
      }
      const all = [...(event.currentTarget.closest('ul')?.querySelectorAll<HTMLElement>('[data-task]') ?? [])]
      all[all.findIndex((el) => el.dataset.task === task.id) + (down ? 1 : -1)]?.focus()
    } else if (event.key.toLowerCase() === 'x' && !event.metaKey && !event.ctrlKey) {
      event.preventDefault()
      onToggle(task)
    }
  }

  return (
    <Reorder.Group axis="y" as="ul" values={keys} onReorder={reorder} className={css.list} aria-label="Tasks by stage">
      <GlideHighlight hover="[data-row]" className={css.glide} />
      {keys.map((key) => {
        if (isHeader(key)) {
          const stage = key.slice('stage:'.length) as Stage
          const count = tasks.filter((t) => t.stage === stage).length
          return (
            <Reorder.Item key={key} value={key} as="li" dragListener={false} transition={transitions.layout} className={css.stageHead}>
              <StageGlyph stage={stage} />
              <h3>{stageLabel(stage)}</h3>
              <span>{count}</span>
              {stage === 'done' && count > 0 && (
                <Button variant="ghost" size="sm" aria-expanded={showDone} onClick={() => setShowDone((v) => !v)}>
                  {showDone ? 'Hide' : 'Show'} <ChevronDown size={iconSize.sm} className={css.caret} aria-hidden="true" />
                </Button>
              )}
              {count === 0 && <span className={css.hint}>Drop a task here</span>}
            </Reorder.Item>
          )
        }
        const task = byId.get(key)!
        return (
          <Item
            key={key}
            value={key}
            task={task}
            selected={selected === key}
            onOpen={onOpen}
            onToggle={onToggle}
            onKeyDown={keyDown(task)}
            onDragEnd={() => { if (dragged.current) onSettle(dragged.current); dragged.current = null }}
          />
        )
      })}
    </Reorder.Group>
  )
}
