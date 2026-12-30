'use client'
// The library Kanban holds its own cards and has no open handler, priority or lanes, so this screen draws its own columns.
import { AnimatePresence, LayoutGroup, motion, useMotionValue, useSpring, useTransform, useVelocity, animate } from 'motion/react'
import { CalendarDays, Circle, CircleCheck, CircleDashed, CircleDot, CircleEllipsis, ListChecks, MessageSquare, OctagonAlert, Plus, SignalHigh, SignalLow, SignalMedium, TriangleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { InlineCounter } from '../../components/kit/kit'
import { dragging, transitions } from '../../design-system/motion/presets'
import { iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { priorityName, statusName, statuses, type BoardIssue, type BoardPriority, type BoardStatus } from './kanban-board-data'
import s from './kanban-board.module.css'

export const statusIcons = { backlog: CircleDashed, todo: Circle, progress: CircleDot, review: CircleEllipsis, done: CircleCheck }
export const priorityIcons: Record<BoardPriority, typeof SignalLow> = { urgent: OctagonAlert, high: SignalHigh, medium: SignalMedium, low: SignalLow }

/** Month and day of an ISO day, the same on server and client. */
export const shortDay = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export type BoardSpot = {
  status: BoardStatus
  /** Set only in swimlanes. An empty string is the unassigned lane. */
  lane?: string
  /** The card to land in front of. Null is the end of the column. */
  before: string | null
}

function CardFace({ issue, today }: { issue: BoardIssue; today: string }) {
  const Priority = priorityIcons[issue.priority]
  const late = issue.due !== undefined && issue.status !== 'done' && issue.due < today
  const done = issue.subtasks.filter((t) => t.done).length
  const comments = issue.activity.filter((e) => e.comment).length
  return (
    <>
      <span className={s.cardTop}>
        <span className={s.cardKey}>{issue.id}</span>
        {issue.assignee && <Avatar name={issue.assignee} src={v2Avatar(issue.assignee)} size="sm" />}
      </span>
      <span className={s.cardTitle}>{issue.title}</span>
      <span className={s.cardMeta}>
        <span className={s.fact} data-priority={issue.priority}><Priority size={iconSize.sm} aria-hidden="true" />{priorityName(issue.priority)}</span>
        {issue.labels.map((label) => <span key={label} className={s.chip}>{label}</span>)}
        {issue.due && <span className={s.fact} data-late={late || undefined}><CalendarDays size={iconSize.sm} aria-hidden="true" />{shortDay(issue.due)}{late && ', late'}</span>}
        {issue.subtasks.length > 0 && <span className={s.fact}><ListChecks size={iconSize.sm} aria-hidden="true" />{done}/{issue.subtasks.length}</span>}
        {comments > 0 && <span className={s.fact}><MessageSquare size={iconSize.sm} aria-hidden="true" />{comments}</span>}
      </span>
    </>
  )
}

type Held = { id: string; width: number; height: number }

export function BoardColumns({ issues, all, lanes, today, openId, onOpen, onMove, onAdd, composing, onCompose }: {
  /** The issues to show, already filtered, in board order. */
  issues: BoardIssue[]
  /** Every issue in scope, for column limits that filters must not hide. */
  all: BoardIssue[]
  /** Assignee names for swimlanes. Left out shows one row of columns. */
  lanes?: string[]
  today: string
  openId: string | null
  onOpen: (id: string) => void
  onMove: (id: string, spot: BoardSpot) => void
  onAdd: (status: BoardStatus, title: string, lane?: string) => void
  /** The column, and lane, with an open composer. */
  composing: { status: BoardStatus; lane?: string } | null
  onCompose: (next: { status: BoardStatus; lane?: string } | null) => void
}) {
  const reduced = useReducedMotion()
  const [held, setHeld] = useState<Held | null>(null)
  const [spot, setSpot] = useState<BoardSpot | null>(null)
  const [draft, setDraft] = useState('')
  const board = useRef<HTMLDivElement>(null)
  const stop = useRef<(() => void) | null>(null)
  const swallowClick = useRef(false)
  const keyboard = useRef<string | null>(null)
  const x = useMotionValue(0)
  const y = useMotionValue(0)
  const tilt = useSpring(useTransform(useVelocity(x), [-1600, 1600], [-3, 3]), spring.gentle)

  useEffect(() => () => stop.current?.(), [])

  // A card that changes column remounts, so keyboard moves put focus back on it.
  useEffect(() => {
    const id = keyboard.current
    if (!id) return
    keyboard.current = null
    board.current?.querySelector<HTMLElement>(`[data-card="${id}"]`)?.focus()
  }, [issues])

  const cellOf = (issue: BoardIssue) => ({ status: issue.status, lane: lanes ? issue.assignee ?? '' : undefined })
  const inCell = (status: BoardStatus, lane?: string) => issues.filter((i) => i.status === status && (lane === undefined || (i.assignee ?? '') === lane))

  const spotAt = (id: string, px: number, py: number): BoardSpot | null => {
    const cells = [...(board.current?.querySelectorAll<HTMLElement>('[data-cell]') ?? [])]
    const cell = cells.find((node) => {
      const r = node.getBoundingClientRect()
      return px >= r.left && px <= r.right && (!lanes || (py >= r.top && py <= r.bottom))
    })
    if (!cell) return null
    const next = [...cell.querySelectorAll<HTMLElement>('[data-card]')]
      .filter((node) => node.dataset.card !== id)
      .find((node) => { const r = node.getBoundingClientRect(); return py < r.top + r.height / 2 })
    return { status: cell.dataset.cell as BoardStatus, lane: lanes ? cell.dataset.lane : undefined, before: next?.dataset.card ?? null }
  }

  const press = (event: ReactPointerEvent<HTMLButtonElement>, issue: BoardIssue) => {
    if (event.button !== 0 || stop.current) return
    swallowClick.current = false
    const node = event.currentTarget
    const rect = node.getBoundingClientRect()
    const from = { x: event.clientX, y: event.clientY }
    const touch = event.pointerType === 'touch'
    const point = { ...from }
    let live = false
    let target: BoardSpot | null = null
    let frame = 0
    let timer = 0

    const track = () => {
      x.set(point.x - (from.x - rect.left))
      y.set(point.y - (from.y - rect.top))
      const next = spotAt(issue.id, point.x, point.y)
      if (next?.status !== target?.status || next?.lane !== target?.lane || next?.before !== target?.before) {
        target = next
        setSpot(next)
      }
    }
    // Scrolls the board when the card is held near one of its edges.
    const roll = () => {
      const area = board.current
      if (area) {
        const r = area.getBoundingClientRect()
        const edge = Math.min(72, r.width / 5)
        const speed = 12
        const dx = point.x > r.right - edge ? speed : point.x < r.left + edge ? -speed : 0
        const dy = point.y > r.bottom - edge ? speed : point.y < r.top + edge ? -speed : 0
        if (dx || dy) {
          area.scrollBy(dx, dy)
          track()
        }
      }
      frame = requestAnimationFrame(roll)
    }
    const begin = () => {
      live = true
      swallowClick.current = true
      x.jump(rect.left)
      y.jump(rect.top)
      setHeld({ id: issue.id, width: rect.width, height: rect.height })
      track()
      frame = requestAnimationFrame(roll)
    }
    const move = (e: globalThis.PointerEvent) => {
      point.x = e.clientX
      point.y = e.clientY
      if (live) return track()
      const far = Math.hypot(point.x - from.x, point.y - from.y)
      // A finger that moves before the hold is scrolling.
      if (touch) { if (far > 8) end() } else if (far > 5) begin()
    }
    const holdStill = (e: TouchEvent) => { if (live) e.preventDefault() }
    const end = () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', escape, true)
      window.removeEventListener('touchmove', holdStill)
      stop.current = null
    }
    const clear = () => { setHeld(null); setSpot(null) }
    const cancel = () => { end(); clear() }
    const up = () => {
      const landing = live ? target : null
      end()
      if (!live) return
      if (!landing) return clear()
      const slot = board.current?.querySelector('[data-slot]')?.getBoundingClientRect()
      const commit = () => { onMove(issue.id, landing); clear() }
      if (reduced || !slot) return commit()
      void Promise.all([animate(x, slot.left, transitions.layout), animate(y, slot.top, transitions.layout)]).then(commit)
    }
    const escape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !live) return
      e.preventDefault()
      e.stopPropagation()
      cancel()
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', escape, true)
    window.addEventListener('touchmove', holdStill, { passive: false })
    if (touch) timer = window.setTimeout(begin, 250)
    stop.current = end
  }

  const keys = (event: KeyboardEvent<HTMLButtonElement>, issue: BoardIssue) => {
    const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
    const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
    if (!dx && !dy) return
    event.preventDefault()
    const at = cellOf(issue)
    const column = statuses.findIndex((c) => c.id === issue.status)
    const cell = inCell(at.status, at.lane)
    const row = cell.findIndex((i) => i.id === issue.id)
    if (!event.altKey) {
      // Arrows walk the cards.
      let next: BoardIssue | undefined = dy ? cell[row + dy] : undefined
      for (let c = column + dx; dx && !next && c >= 0 && c < statuses.length; c += dx) {
        const there = inCell(statuses[c]!.id, at.lane)
        next = there[Math.min(row, there.length - 1)]
      }
      if (next) board.current?.querySelector<HTMLElement>(`[data-card="${next.id}"]`)?.focus()
      return
    }
    keyboard.current = issue.id
    if (dx) {
      const to = statuses[column + dx]
      if (to) onMove(issue.id, { status: to.id, lane: at.lane, before: null })
      return
    }
    const to = row + dy
    if (to >= 0 && to < cell.length) return onMove(issue.id, { ...at, before: dy < 0 ? cell[to]!.id : cell[to + 1]?.id ?? null })
    // Past the end of a swimlane cell the card changes lane.
    const lane = lanes?.[lanes.indexOf(at.lane ?? '') + dy]
    if (lane !== undefined) onMove(issue.id, { status: at.status, lane, before: null })
  }

  const submit = (event: FormEvent, status: BoardStatus, lane?: string) => {
    event.preventDefault()
    const title = draft.trim()
    if (!title) return onCompose(null)
    onAdd(status, title, lane)
    setDraft('')
  }

  const move = reduced ? { duration: 0 } : transitions.layout
  const heldIssue = held && issues.find((i) => i.id === held.id)

  const cell = (status: BoardStatus, lane?: string) => {
    const list = inCell(status, lane).filter((i) => i.id !== held?.id)
    const incoming = held !== null && spot?.status === status && spot.lane === lane
    const composer = composing?.status === status && composing.lane === lane
    const name = lane === undefined ? statusName(status) : `${statusName(status)}, ${lane || 'Unassigned'}`
    const slot = <motion.li key="slot" data-slot="" layout={!reduced} transition={move} className={s.slot} style={{ height: held?.height }} aria-hidden="true" />
    return (
      <div key={`cell-${status}`} className={s.cell} data-cell={status} data-lane={lane} data-over={incoming || undefined}>
        <ul className={s.cards} aria-label={name}>
          {list.flatMap((issue) => [
            incoming && spot.before === issue.id ? slot : null,
            <motion.li key={issue.id} layoutId={reduced ? undefined : `issue-${issue.id}`} layout={reduced ? false : 'position'} transition={move}> {/* reuse-ok: The issue card moves between lanes and retains its own layout identity. motion-ok: the card itself flies between columns and lanes, it is not a selection pill */}
              {/* reuse-ok: the whole card is one drag handle and open target with a multi-line layout */}
              <button
                type="button"
                className={s.card}
                data-card={issue.id}
                data-open={openId === issue.id || undefined}
                aria-roledescription="draggable issue"
                aria-describedby="kanban-board-keys"
                onPointerDown={(e) => press(e, issue)}
                onContextMenu={(e) => { if (stop.current) e.preventDefault() }}
                onClick={(e) => { if (swallowClick.current && e.detail !== 0) return; onOpen(issue.id) }}
                onKeyDown={(e) => keys(e, issue)}
              >
                <CardFace issue={issue} today={today} />
              </button>
            </motion.li>,
          ])}
          {incoming && spot.before === null && slot}
        </ul>
        {!list.length && !incoming && !composer && <p className={s.none}>No issues</p>}
        <AnimatePresence initial={false}>
          {composer && (
            <motion.form className={s.composer} onSubmit={(e) => submit(e, status, lane)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.exit}>
              {/* reuse-ok: a card-shaped title field with no visible label, named by aria-label */}
              <input
                className={s.draft}
                autoFocus
                aria-label={`New issue in ${name}`}
                placeholder="Issue title"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setDraft(''); onCompose(null) } }}
                onBlur={() => { if (!draft.trim()) onCompose(null) }}
              />
              <span className={s.draftHint}>Enter adds, Escape cancels</span>
            </motion.form>
          )}
        </AnimatePresence>
      </div>
    )
  }

  const head = (status: (typeof statuses)[number]) => {
    const Icon = statusIcons[status.id]
    const count = issues.filter((i) => i.status === status.id).length
    const total = all.filter((i) => i.status === status.id).length
    const over = status.limit !== undefined && total > status.limit
    return (
      <header key={`head-${status.id}`} className={s.columnHead}>
        <Icon size={iconSize.md} className={s.statusIcon} data-status={status.id} aria-hidden="true" />
        <h3 className={s.columnName}>{status.name}</h3>
        <span className={s.count} data-over={over || undefined}>
          {over && <TriangleAlert size={iconSize.sm} aria-hidden="true" />}
          <InlineCounter value={count} />
          {status.limit !== undefined && <span>{` / ${status.limit}`}<span className={s.srOnly}>{over ? ', over the limit' : ' limit'}</span></span>}
        </span>
        <Button size="sm" variant="ghost" iconOnly aria-label={`Add issue to ${status.name}`} onClick={() => onCompose({ status: status.id, lane: lanes?.[0] })}><Plus size={iconSize.md} aria-hidden="true" /></Button>
      </header>
    )
  }

  return (
    <LayoutGroup>
      <div ref={board} className={s.board} data-lanes={lanes ? '' : undefined} data-dragging={held ? '' : undefined}>
        <span id="kanban-board-keys" className={s.srOnly}>Enter opens the issue. Arrow keys move between cards. Alt and an arrow key moves this card.</span>
        {lanes ? (
          <>
            <div className={s.heads}>{statuses.map(head)}</div>
            {lanes.map((lane) => (
              <section key={lane} className={s.lane} aria-label={lane || 'Unassigned'}>
                <h4 className={s.laneName}>
                  {lane && <Avatar name={lane} src={v2Avatar(lane)} size="sm" />}
                  {lane || 'Unassigned'}
                  <span className={s.laneCount}>{issues.filter((i) => (i.assignee ?? '') === lane).length}</span>
                </h4>
                <div className={s.row}>{statuses.map((c) => cell(c.id, lane))}</div>
              </section>
            ))}
          </>
        ) : (
          <div className={s.columns}>
            {statuses.map((c) => (
              <section key={c.id} className={s.column} aria-label={c.name}>
                {head(c)}
                {cell(c.id)}
              </section>
            ))}
          </div>
        )}
      </div>
      {heldIssue && held && createPortal(
        <motion.div className={s.ghost} style={{ x, y, width: held.width, rotate: reduced ? 0 : tilt }} aria-hidden="true">
          <motion.div className={s.card} data-lifted="" animate={reduced ? undefined : dragging}>
            <CardFace issue={heldIssue} today={today} />
          </motion.div>
        </motion.div>,
        document.body,
      )}
    </LayoutGroup>
  )
}
