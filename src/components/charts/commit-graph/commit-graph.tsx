'use client'
import { AnimatePresence, motion } from 'motion/react'
import { GitBranch } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Swap } from '../../kit/kit'
import s from './commit-graph.module.css'
import { ChartFrame } from '../core/chart'

export type MergeStrategy = 'open' | 'merge' | 'rebase' | 'squash'

export interface GraphCommit {
  id: string
  hash: string
  message: string
  /** Longer note shown in the detail panel. */
  body?: string
  branch: string
  /** Parent commit ids. A second parent makes a merge commit. */
  parents?: string[]
  author: { name: string; avatar?: string }
  /** Display text such as "2 hours ago", so server and client agree. */
  date: string
  additions?: number
  deletions?: number
  files?: number
  /** Hash shown after a rebase. Generated from the old hash when left out. */
  rebasedHash?: string
}

export interface GraphBranch {
  name: string
  /** Any CSS color. Defaults to the chart series palette. */
  color?: string
}

export interface CommitGraphProps {
  /** Commits, newest first. */
  commits?: GraphCommit[]
  /** Branches in lane order. The first is the base branch the change request lands on. */
  branches?: GraphBranch[]
  /** The change request being previewed. Its branch's commits are joined, replayed or folded. */
  pullRequest?: { number: number; title: string; branch: string }
  /** Controlled strategy. Pair with onStrategyChange. */
  strategy?: MergeStrategy
  /** Starting strategy when uncontrolled. */
  defaultStrategy?: MergeStrategy
  /** Called when a strategy is picked. */
  onStrategyChange?: (strategy: MergeStrategy) => void
  /** Strategies offered in the switch, in order. Pass one to hide the switch. */
  strategies?: MergeStrategy[]
  /** Visible title. Defaults to the change request title. Pass an empty string to hide it. */
  title?: string
  /** Cycles the strategies until the first pick, hover or key press. Only when uncontrolled. */
  autoplay?: boolean
  /** Accessible name. Built from the title when left out. */
  label?: string
  /** Class on the root element. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
  /** Message when there is nothing to draw. */
  emptyLabel?: string
}

const odile = { name: 'Odile Marchetti' }
const tobias = { name: 'Tobias Wren' }
const ilse = { name: 'Ilse Vandermeer' }

const sampleCommits: GraphCommit[] = [
  { id: 'f3', hash: '3c8e1a7', rebasedHash: 'b40d921', message: 'Add escapement diagram caption', body: 'Explains how the anchor escapement releases one tooth at a time.', branch: 'labels/pendulum-room', parents: ['f2'], author: odile, date: '1 hour ago', additions: 58, deletions: 7, files: 3 },
  { id: 'f2', hash: 'a27f6d0', rebasedHash: '81e5c3f', message: 'Translate the tower clock plaque', branch: 'labels/pendulum-room', parents: ['f1'], author: odile, date: '3 hours ago', additions: 104, deletions: 6, files: 4 },
  { id: 'f1', hash: '5d90b2e', rebasedHash: '5d90b2e', message: 'Split the room guide by century', branch: 'labels/pendulum-room', parents: ['m2'], author: odile, date: 'Last evening', additions: 196, deletions: 41, files: 6 },
  { id: 'm3', hash: '1f4a8c6', message: 'Correct the winding schedule', branch: 'main', parents: ['mm'], author: tobias, date: 'Last evening', additions: 9, deletions: 9, files: 2 },
  { id: 'mm', hash: '9e03d57', message: 'Join the dial caption fixes', branch: 'main', parents: ['m2', 'r1'], author: tobias, date: '36 hours ago', additions: 0, deletions: 0, files: 0 },
  { id: 'r1', hash: '62b1f08', message: 'Fix swapped dial captions', branch: 'fix/dial-captions', parents: ['m2'], author: tobias, date: '40 hours ago', additions: 14, deletions: 14, files: 2 },
  { id: 'm2', hash: 'd8c45a1', message: 'Add the longcase gallery guide', branch: 'main', parents: ['m1'], author: ilse, date: '5 days ago', additions: 88, deletions: 10, files: 4 },
  { id: 'm1', hash: '07be3f9', message: 'Open the catalogue', branch: 'main', parents: [], author: ilse, date: '1 week ago', additions: 460, deletions: 0, files: 27 },
]
const sampleBranches: GraphBranch[] = [{ name: 'main' }, { name: 'labels/pendulum-room' }, { name: 'fix/dial-captions' }]
const samplePr = { number: 214, title: 'Rewrite the pendulum room labels', branch: 'labels/pendulum-room' }
const allStrategies: MergeStrategy[] = ['open', 'merge', 'rebase', 'squash']
const strategyLabel: Record<MergeStrategy, string> = { open: 'As it stands', merge: 'Join', rebase: 'Replay', squash: 'Fold' }
const strategyNote: Record<MergeStrategy, string> = {
  open: 'Lanes side by side',
  merge: 'One joining entry',
  rebase: 'Copies in a single lane',
  squash: 'Everything as one',
}

/** Width of one time column and height of one lane, in pixels. */
const COL = 56
const LANE_H = 56
const palette = ['var(--series-1)', 'var(--series-2)', 'var(--series-4)', 'var(--series-3)']

interface Row {
  id: string
  hash: string
  message: string
  body?: string
  branch: string
  lane: number
  color: string
  parents: string[]
  author: { name: string; avatar?: string }
  date: string
  additions: number
  deletions: number
  files: number
  merge: boolean
}
interface Edge { id: string; d: string; color: string; from: string; to: string }
interface Plan { rows: Row[]; lanes: string[]; edges: Edge[]; caption: string }

function branchColor(branches: GraphBranch[], name: string) {
  const index = branches.findIndex((b) => b.name === name)
  return branches[index]?.color ?? palette[Math.max(0, index) % palette.length]
}

function fakeHash(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619) >>> 0
  const g = Math.imul(h, 2654435761) >>> 0
  return `${h.toString(16).padStart(8, '0')}${g.toString(16).padStart(8, '0')}`.slice(0, 7)
}

/** A curve from a newer entry on the right back to its parent on the left. Same command layout every time so it can tween. */
function edgePath(xc: number, yc: number, xp: number, yp: number) {
  const k = (xc - xp) / 2
  return `M${xc} ${yc} C${xc - k} ${yc}, ${xp + k} ${yp}, ${xp} ${yp}`
}

function plan(commits: GraphCommit[], branches: GraphBranch[], pr: { number: number; title: string; branch: string }, strategy: MergeStrategy): Plan {
  const base = branches[0]?.name ?? 'main'
  const colorOf = (name: string) => branchColor(branches, name)
  const prCommits = commits.filter((c) => c.branch === pr.branch)
  const rest = commits.filter((c) => c.branch !== pr.branch)
  const baseTip = rest.find((c) => c.branch === base)
  const prTip = prCommits[0]
  const prIds = new Set(prCommits.map((c) => c.id))
  const additions = prCommits.reduce((n, c) => n + (c.additions ?? 0), 0)
  const deletions = prCommits.reduce((n, c) => n + (c.deletions ?? 0), 0)
  const files = prCommits.reduce((n, c) => n + (c.files ?? 0), 0)

  const toRow = (c: GraphCommit, over: Partial<Row> = {}): Row => ({
    id: c.id, hash: c.hash, message: c.message, body: c.body, branch: c.branch, lane: 0, color: colorOf(c.branch), parents: c.parents ?? [], author: c.author, date: c.date,
    additions: c.additions ?? 0, deletions: c.deletions ?? 0, files: c.files ?? 0, merge: (c.parents?.length ?? 0) > 1, ...over,
  })

  let rows: Row[]
  let caption: string
  const n = prCommits.length
  if (strategy === 'rebase') {
    const lifted = prCommits.map((c, i) => {
      const next = prCommits[i + 1]
      return toRow(c, { hash: c.rebasedHash ?? fakeHash(c.hash), parents: next ? [next.id] : baseTip ? [baseTip.id] : [] })
    })
    rows = [...lifted, ...rest.map((c) => toRow(c))]
    caption = `${n} entries are copied onto the tip of ${base} with fresh hashes, so ${pr.branch} folds into one lane.`
  } else if (strategy === 'squash') {
    const squashed: Row = {
      id: 'squash', hash: fakeHash(`squash${pr.number}`), message: `${pr.title} (#${pr.number})`, body: `${n} entries folded into one.`, branch: base, lane: 0, color: colorOf(base),
      parents: baseTip ? [baseTip.id] : [], author: prTip?.author ?? odile, date: 'Just now', additions, deletions, files, merge: false,
    }
    rows = [squashed, ...rest.map((c) => toRow(c))]
    caption = `${n} entries collapse into one new entry at the tip of ${base}.`
  } else if (strategy === 'merge') {
    const merged: Row = {
      id: 'merge', hash: fakeHash(`merge${pr.number}`), message: `Join change #${pr.number}`, body: pr.title, branch: base, lane: 0, color: colorOf(base),
      parents: [baseTip?.id, prTip?.id].filter((v): v is string => Boolean(v)), author: prTip?.author ?? odile, date: 'Just now', additions, deletions, files, merge: true,
    }
    rows = [merged, ...commits.map((c) => toRow(c))]
    caption = `A new join entry on ${base} points at both lanes. The ${n} original entries stay as written.`
  } else {
    rows = commits.map((c) => toRow(c))
    caption = `${pr.branch} sits ${n} entries ahead of ${base}. Choose how it lands to preview the result.`
  }

  // Lanes: the base branch is the top lane; every other branch still in use gets the next lane in branch order.
  const joined = strategy === 'rebase' || strategy === 'squash'
  const laneBranch = (r: Row) => (joined && (prIds.has(r.id) || r.branch === pr.branch) ? base : r.branch)
  const lanes = branches.map((b) => b.name).filter((name) => name === base || rows.some((r) => laneBranch(r) === name))
  rows.forEach((r) => { r.lane = Math.max(0, lanes.indexOf(laneBranch(r))) })

  // Time runs left to right, so the newest entry is the last column.
  const index = new Map(rows.map((r, i) => [r.id, i]))
  const pos = (r: Row) => ({ x: (rows.length - 1 - (index.get(r.id) ?? 0)) * COL + COL / 2, y: r.lane * LANE_H + LANE_H / 2 })
  const edges: Edge[] = []
  rows.forEach((child) => {
    child.parents.forEach((pid, k) => {
      const parent = rows[index.get(pid) ?? -1]
      if (!parent) return
      const a = pos(child)
      const b = pos(parent)
      edges.push({ id: `${child.id}>${parent.id}`, d: edgePath(a.x, a.y, b.x, b.y), color: k === 0 ? child.color : parent.color, from: child.id, to: parent.id })
    })
  })
  return { rows, lanes, edges, caption }
}

const order: MergeStrategy[] = ['open', 'rebase', 'merge', 'squash']

/** A change request previewed as a join, replay or fold on a lane board: one horizontal lane per branch, time running left to right, and a readout panel for the entry you point at. */
export function CommitGraph({
  commits = sampleCommits,
  branches = sampleBranches,
  pullRequest = samplePr,
  strategy: controlled,
  defaultStrategy = 'rebase',
  onStrategyChange,
  strategies = allStrategies,
  title,
  autoplay = false,
  label,
  className, loading = false, emptyLabel = 'No commits yet',
}: CommitGraphProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [inner, setInner] = useState<MergeStrategy>(defaultStrategy)
  const [touched, setTouched] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [active, setActive] = useState<string | null>(null)
  const [moved, setMoved] = useState<string[]>([])
  const list = useRef<HTMLUListElement>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = false
  }, [])
  const strategy = controlled ?? inner
  const heading = title ?? pullRequest.title
  const current = plan(commits, branches, pullRequest, strategy)
  const { rows, edges, lanes } = current
  const tween = reduced ? transitions.instant : transitions.layout
  const activeRow = rows.find((r) => r.id === active)
  const activeIndex = activeRow ? rows.indexOf(activeRow) : -1
  const width = rows.length * COL
  const height = lanes.length * LANE_H
  const xOf = (i: number) => (rows.length - 1 - i) * COL
  const yOf = (lane: number) => lane * LANE_H

  const choose = (next: MergeStrategy, byUser: boolean) => {
    if (next === strategy) return
    const before = new Map(plan(commits, branches, pullRequest, strategy).rows.map((r, i) => [r.id, i]))
    const after = plan(commits, branches, pullRequest, next)
    setMoved(after.rows.filter((r, i) => before.has(r.id) && before.get(r.id) !== i).map((r) => r.id))
    if (byUser) {
      setTouched(true)
      setAnnounce(after.caption)
    }
    if (controlled === undefined) setInner(next)
    onStrategyChange?.(next)
  }

  useInterval(() => choose(order[(order.indexOf(strategy) + 1) % order.length], false), autoplay && !touched && !active && !reduced && controlled === undefined ? 3200 : null)

  useEffect(() => {
    if (!active) return
    const el = list.current?.querySelector<HTMLElement>(`[data-id="${active}"]`)
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [active])

  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = rows.length - 1
    const at = activeIndex
    const older = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
    const newer = event.key === 'ArrowRight' || event.key === 'ArrowDown'
    const target = older ? (at < 0 ? 0 : Math.min(last, at + 1)) : newer ? (at < 0 ? 0 : Math.max(0, at - 1)) : event.key === 'Home' ? last : event.key === 'End' ? 0 : null
    setTouched(true)
    if (event.key === 'Escape') { setActive(null); return }
    if (target === null) return
    event.preventDefault()
    setActive(rows[target].id)
  }

  const onSwitchKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End']
    if (!keys.includes(event.key)) return
    event.preventDefault()
    const at = Math.max(0, strategies.indexOf(strategy))
    const last = strategies.length - 1
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? last : event.key === 'ArrowDown' || event.key === 'ArrowRight' ? (at + 1) % strategies.length : (at - 1 + strategies.length) % strategies.length
    choose(strategies[to], true)
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus()
  }

  const first = mounted.current
  const vars = { '--lane-h': `${LANE_H}px` } as CSSProperties

  return (
    <ChartFrame loading={loading} shape="rows" empty={commits.length === 0} message={emptyLabel}><section data-house className={cx(s.root, className)} aria-label={label ?? `${heading || 'Branch history'}, ${strategyLabel[strategy]}`} data-strategy={strategy} style={vars}>
      {heading && (
        <header className={s.head}>
          <h3 className={s.title}>
            <GitBranch className={s.titleIcon} aria-hidden="true" />
            <span className={s.titleText}>{heading}</span>
          </h3>
          <span className={s.number}>#{pullRequest.number}</span>
        </header>
      )}

      {strategies.length > 1 && (
        <div className={s.switch} role="radiogroup" aria-label="How the branch lands" onKeyDown={onSwitchKey}>
          {strategies.map((v) => {
            const on = v === strategy
            return (
              <button key={v} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={s.option} data-on={on || undefined} onClick={() => choose(v, true)}>
                {on && <motion.span layoutId={`${uid}-mark`} className={s.mark} transition={tween} aria-hidden="true" />}
                <span className={s.optionLabel}>{strategyLabel[v]}</span>
                <span className={s.optionNote}>{strategyNote[v]}</span>
              </button>
            )
          })}
        </div>
      )}

      <p className={s.lede}><Swap id={current.caption}>{current.caption}</Swap></p>

      <div className={s.board}>
        <motion.ul className={s.names} aria-hidden="true" initial={false} animate={{ height }} transition={tween}>
          {lanes.map((name) => (
            <li key={name} className={s.laneName} data-dim={activeRow && activeRow.branch !== name ? true : undefined} style={{ '--tag': branchColor(branches, name) } as CSSProperties}>
              <span className={s.swatch} />
              <span className={s.laneText}>{name}</span>
            </li>
          ))}
        </motion.ul>

        <div className={s.scroller}>
          <motion.div className={s.stage} initial={false} animate={{ width, height }} transition={tween}>
            <svg className={s.svg} width={width} height={height} aria-hidden="true">
              <AnimatePresence initial>
                {edges.map((edge) => {
                  const dim = activeRow && rows.find((r) => r.id === edge.from)?.branch !== activeRow.branch && rows.find((r) => r.id === edge.to)?.branch !== activeRow.branch
                  return (
                    <motion.path
                      key={edge.id}
                      fill="none"
                      stroke={edge.color}
                      strokeWidth="3"
                      strokeLinecap="round"
                      initial={reduced ? false : { pathLength: 0, opacity: 0, d: edge.d }}
                      animate={{ pathLength: 1, opacity: dim ? 0.25 : 1, d: edge.d }}
                      exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}
                      transition={reduced ? transitions.instant : { d: transitions.layout, pathLength: { duration: duration.considered * 1.5, ease: easing.enter, delay: first ? rows.length * stagger.item * 0.5 : duration.standard }, opacity: { duration: duration.standard } }}
                    />
                  )
                })}
              </AnimatePresence>
            </svg>

            <ul
              ref={list}
              className={s.list}
              role="listbox"
              tabIndex={0}
              aria-orientation="horizontal"
              aria-label={`Entries, oldest on the left. ${strategyLabel[strategy]} view.`}
              aria-activedescendant={activeRow ? `${uid}-${activeRow.id}` : undefined}
              onKeyDown={onKey}
              onFocus={(e) => { if (!active && e.currentTarget.matches(':focus-visible') && rows[0]) setActive(rows[0].id) }}
              onBlur={() => setActive(null)}
              onPointerLeave={(e) => { if (e.pointerType === 'mouse') setActive(null) }}
            >
              <AnimatePresence initial>
                {rows.map((r, i) => {
                  const dim = activeRow && r.branch !== activeRow.branch
                  const lift = moved.includes(r.id) && !reduced
                  const stats = `+${r.additions} \u2212${r.deletions}, ${r.files} files`
                  const x = xOf(i)
                  const y = yOf(r.lane)
                  return (
                    <motion.li
                      key={r.id}
                      id={`${uid}-${r.id}`}
                      data-id={r.id}
                      role="option"
                      aria-selected={active === r.id}
                      className={s.node}
                      data-merge={r.merge || undefined}
                      data-active={active === r.id || undefined}
                      style={{ '--tag': r.color } as CSSProperties}
                      initial={reduced ? false : { opacity: 0, x, y: y + 8 }}
                      animate={{ opacity: dim ? 0.4 : 1, x, y, scale: lift ? [1, 1.15, 1] : 1 }}
                      exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}
                      transition={reduced ? transitions.instant : { x: transitions.layout, y: transitions.layout, scale: { duration: duration.considered * 1.5, ease: easing.standard }, opacity: { duration: duration.standard, delay: first ? i * stagger.item : 0 } }}
                      onPointerEnter={() => setActive(r.id)}
                      onClick={() => setActive(r.id)}
                    >
                      <span className={s.dot} aria-hidden="true" />
                      <span className={s.srOnly}>{r.message}, {r.author.name}, {r.date}, {stats}, on {lanes[r.lane]}{r.merge ? ', joining entry' : ''}</span>
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </motion.div>
        </div>
      </div>

      <div className={s.detail} aria-hidden="true">
        <AnimatePresence mode="wait" initial={false}>
          {activeRow ? (
            <motion.div
              key={activeRow.id}
              className={s.detailBody}
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}
              transition={reduced ? transitions.instant : transitions.enter}
            >
              <span className={s.detailMessage}>{activeRow.message}</span>
              {activeRow.body && <span className={s.detailText}>{activeRow.body}</span>}
              <span className={s.detailMeta}>
                <span>{activeRow.author.name}, {activeRow.date}</span>
                <span className={s.detailHash}>{activeRow.hash}</span>
                <span className={s.detailStats}>
                  <span className={s.plus}>+{activeRow.additions}</span> <span className={s.minus}>{'\u2212'}{activeRow.deletions}</span> in {activeRow.files} files
                </span>
              </span>
            </motion.div>
          ) : (
            <motion.span key="none" className={s.detailEmpty} initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}>
              Point at a node, or focus the board and use the arrow keys, to read an entry.
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section></ChartFrame>
  )
}

export default CommitGraph
