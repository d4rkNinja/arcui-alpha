'use client'
import { AnimatePresence, motion } from 'motion/react'
import { GitBranch, GitMerge } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Swap } from '../../kit/kit'
import s from './commit-graph.module.css'

export type MergeStrategy = 'open' | 'merge' | 'rebase' | 'squash'

export interface GraphCommit {
  id: string
  hash: string
  message: string
  /** Longer text shown in the commit card. */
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
  /** Branches in lane order. The first is the base branch the pull request merges into. */
  branches?: GraphBranch[]
  /** The pull request being previewed. Its branch's commits are merged, rebased or squashed. */
  pullRequest?: { number: number; title: string; branch: string }
  /** Controlled strategy. Pair with onStrategyChange. */
  strategy?: MergeStrategy
  /** Starting strategy when uncontrolled. */
  defaultStrategy?: MergeStrategy
  /** Called when a strategy is picked. */
  onStrategyChange?: (strategy: MergeStrategy) => void
  /** Strategies offered in the control, in order. Pass one to hide the control. */
  strategies?: MergeStrategy[]
  /** Visible title. Defaults to the pull request title. Pass an empty string to hide it. */
  title?: string
  /** Cycles the strategies until the first pick, hover or key press. Only when uncontrolled. */
  autoplay?: boolean
  /** Accessible name. Built from the title when left out. */
  label?: string
  /** Class on the root element. */
  className?: string
}

const ada = { name: 'Jasmine Brooks' }
const sam = { name: 'Ryan Sullivan' }
const lee = { name: 'Ava Mitchell' }

const sampleCommits: GraphCommit[] = [
  { id: 'f3', hash: '7b1d0e4', rebasedHash: '2068772', message: 'Save cards', body: 'Offer to keep a card for the next order.', branch: 'feat/checkout', parents: ['f2'], author: ada, date: '1 hour ago', additions: 64, deletions: 9, files: 3 },
  { id: 'f2', hash: 'c93a5f1', rebasedHash: '4e2a008', message: 'Add Apple Pay button', branch: 'feat/checkout', parents: ['f1'], author: ada, date: '3 hours ago', additions: 112, deletions: 4, files: 5 },
  { id: 'f1', hash: '94c2bdf', rebasedHash: '94c2bdf', message: 'Split payment step', branch: 'feat/checkout', parents: ['m2'], author: ada, date: 'Yesterday', additions: 210, deletions: 38, files: 7 },
  { id: 'm3', hash: '4e81d07', message: 'Update SDK', branch: 'main', parents: ['mm'], author: sam, date: 'Yesterday', additions: 8, deletions: 8, files: 2 },
  { id: 'mm', hash: '2d9b6f4', message: 'Merge rounding fix', branch: 'main', parents: ['m2', 'r1'], author: sam, date: '2 days ago', additions: 0, deletions: 0, files: 0 },
  { id: 'r1', hash: 'a15e3c9', message: 'Round tax per line item', branch: 'fix/rounding', parents: ['m2'], author: sam, date: '2 days ago', additions: 18, deletions: 6, files: 2 },
  { id: 'm2', hash: 'e3c72a0', message: 'Add order summary', branch: 'main', parents: ['m1'], author: lee, date: '4 days ago', additions: 96, deletions: 11, files: 4 },
  { id: 'm1', hash: '0f5d9b3', message: 'Ship checkout v1', branch: 'main', parents: [], author: lee, date: '1 week ago', additions: 540, deletions: 0, files: 31 },
]
const sampleBranches: GraphBranch[] = [{ name: 'main' }, { name: 'feat/checkout' }, { name: 'fix/rounding' }]
const samplePr = { number: 482, title: 'Checkout redesign', branch: 'feat/checkout' }
const allStrategies: MergeStrategy[] = ['open', 'merge', 'rebase', 'squash']
const strategyLabel: Record<MergeStrategy, string> = { open: 'Before', merge: 'Merge', rebase: 'Rebase', squash: 'Squash' }

const ROW = 44
const X0 = 17
const LANE = 35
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
  tags: string[]
  merge: boolean
}
interface Edge { id: string; d: string; color: string; from: string; to: string }
interface Plan { rows: Row[]; lanes: number; edges: Edge[]; caption: string }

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

function edgePath(xc: number, yc: number, xp: number, yp: number, kind: 'first' | 'merge') {
  const dy = yp - yc
  const r = Math.min(dy, ROW)
  if (xc === xp) return `M${xc} ${yc} L${xc} ${yc} C${xc} ${yc}, ${xp} ${yp}, ${xp} ${yp} L${xp} ${yp}`
  if (kind === 'first') {
    const a = yp - r
    return `M${xc} ${yc} L${xc} ${a} C${xc} ${a + r / 2}, ${xp} ${yp - r / 2}, ${xp} ${yp} L${xp} ${yp}`
  }
  const e = yc + r
  return `M${xc} ${yc} L${xc} ${yc} C${xc} ${yc + r / 2}, ${xp} ${e - r / 2}, ${xp} ${e} L${xp} ${yp}`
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
    additions: c.additions ?? 0, deletions: c.deletions ?? 0, files: c.files ?? 0, tags: [], merge: (c.parents?.length ?? 0) > 1, ...over,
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
    if (lifted[0]) lifted[0].tags = [base, pr.branch]
    caption = `${n} commits replayed on top of ${base} with new hashes. History stays in one line.`
  } else if (strategy === 'squash') {
    const squashed: Row = {
      id: 'squash', hash: fakeHash(`squash${pr.number}`), message: `${pr.title} (#${pr.number})`, body: `${n} commits folded into one.`, branch: base, lane: 0, color: colorOf(base),
      parents: baseTip ? [baseTip.id] : [], author: prTip?.author ?? ada, date: 'Just now', additions, deletions, files, tags: [base], merge: false,
    }
    rows = [squashed, ...rest.map((c) => toRow(c))]
    caption = `${n} commits folded into one on ${base}. History stays in one line.`
  } else if (strategy === 'merge') {
    const merged: Row = {
      id: 'merge', hash: fakeHash(`merge${pr.number}`), message: `Merge pull request #${pr.number}`, body: pr.title, branch: base, lane: 0, color: colorOf(base),
      parents: [baseTip?.id, prTip?.id].filter((v): v is string => Boolean(v)), author: prTip?.author ?? ada, date: 'Just now', additions, deletions, files, tags: [base], merge: true,
    }
    rows = [merged, ...commits.map((c) => toRow(c))]
    const head = rows.find((r) => r.branch === pr.branch)
    if (head) head.tags = [pr.branch]
    caption = `A merge commit joins both lines. All ${n} commits keep their hashes.`
  } else {
    rows = commits.map((c) => toRow(c))
    const headBase = rows.find((r) => r.branch === base)
    const headPr = rows.find((r) => r.branch === pr.branch)
    if (headBase) headBase.tags = [base]
    if (headPr) headPr.tags = [...headPr.tags, pr.branch]
    caption = `${pr.branch} is ${n} commits ahead of ${base}. Pick a strategy to preview how it lands.`
  }

  // Lanes: the base branch is lane 0; every other branch still in use gets the next lane in branch order.
  const joined = strategy === 'rebase' || strategy === 'squash'
  const laneBranch = (r: Row) => (joined && (prIds.has(r.id) || r.branch === pr.branch) ? base : r.branch)
  const used = branches.map((b) => b.name).filter((name) => name === base || rows.some((r) => laneBranch(r) === name))
  rows.forEach((r) => { r.lane = Math.max(0, used.indexOf(laneBranch(r))) })
  const lanes = Math.max(1, ...rows.map((r) => r.lane + 1))

  const index = new Map(rows.map((r, i) => [r.id, i]))
  const pos = (r: Row) => ({ x: X0 + r.lane * LANE, y: (index.get(r.id) ?? 0) * ROW + ROW / 2 })
  const edges: Edge[] = []
  rows.forEach((child) => {
    child.parents.forEach((pid, k) => {
      const parent = rows[index.get(pid) ?? -1]
      if (!parent) return
      const a = pos(child)
      const b = pos(parent)
      edges.push({ id: `${child.id}>${parent.id}`, d: edgePath(a.x, a.y, b.x, b.y, k === 0 ? 'first' : 'merge'), color: k === 0 ? child.color : parent.color, from: child.id, to: parent.id })
    })
  })
  return { rows, lanes, edges, caption }
}

const order: MergeStrategy[] = ['open', 'rebase', 'merge', 'squash']

/** A pull request previewed as merge, rebase or squash on a git commit graph. */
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
  className,
}: CommitGraphProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [inner, setInner] = useState<MergeStrategy>(defaultStrategy)
  const [touched, setTouched] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [active, setActive] = useState<string | null>(null)
  const [moved, setMoved] = useState<string[]>([])
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = false
  }, [])
  const strategy = controlled ?? inner
  const heading = title ?? pullRequest.title
  const current = plan(commits, branches, pullRequest, strategy)
  const { rows, lanes, edges } = current
  const laneCount = Math.max(2, lanes)
  const indent = X0 + (laneCount - 1) * LANE + 23
  const tween = reduced ? { duration: 0 } : transitions.layout
  const activeRow = rows.find((r) => r.id === active)
  const activeIndex = activeRow ? rows.indexOf(activeRow) : -1

  const choose = (next: MergeStrategy, byUser: boolean) => {
    if (next === strategy) return
    const before = new Map(plan(commits, branches, pullRequest, strategy).rows.map((r, i) => [r.id, i]))
    setMoved(plan(commits, branches, pullRequest, next).rows.filter((r, i) => before.has(r.id) && before.get(r.id) !== i).map((r) => r.id))
    if (byUser) {
      setTouched(true)
      setAnnounce(plan(commits, branches, pullRequest, next).caption)
    }
    if (controlled === undefined) setInner(next)
    onStrategyChange?.(next)
  }

  useInterval(() => choose(order[(order.indexOf(strategy) + 1) % order.length], false), autoplay && !touched && !active && !reduced && controlled === undefined ? 3200 : null)

  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = rows.length - 1
    const at = activeIndex
    const target = event.key === 'ArrowDown' ? Math.min(last, at + 1) : event.key === 'ArrowUp' ? (at < 0 ? last : Math.max(0, at - 1)) : event.key === 'Home' ? 0 : event.key === 'End' ? last : null
    setTouched(true)
    if (event.key === 'Escape') { setActive(null); return }
    if (target === null) return
    event.preventDefault()
    setActive(rows[target].id)
  }

  const hasCard = activeRow && activeIndex >= 0
  const cardBelow = activeIndex < rows.length - 2
  const first = mounted.current

  return (
    <section className={cx(s.root, className)} aria-label={label ?? `${heading || 'Branch history'} ${strategyLabel[strategy]}`} data-strategy={strategy}>
      <header className={s.head}>
        {heading && (
          <h3 className={s.title}>
            <GitBranch className={s.titleIcon} aria-hidden="true" />
            <span className={s.titleText}>{heading}</span>
            <span className={s.number}>#{pullRequest.number}</span>
          </h3>
        )}
        {strategies.length > 1 && (
          <SegmentedControl label="Merge strategy" value={strategy} onValueChange={(v) => choose(v as MergeStrategy, true)} options={strategies.map((v) => ({ value: v, label: strategyLabel[v] }))} />
        )}
      </header>

      <div className={s.card}>
        <motion.div className={s.stage} initial={false} animate={{ height: rows.length * ROW }} transition={tween}>
          <svg className={s.svg} width={X0 + laneCount * LANE} height={rows.length * ROW} aria-hidden="true" data-dim={Boolean(activeRow)}>
            <AnimatePresence initial>
              {edges.map((edge) => {
                const dim = activeRow && rows.find((r) => r.id === edge.from)?.branch !== activeRow.branch && rows.find((r) => r.id === edge.to)?.branch !== activeRow.branch
                return (
                  <motion.path
                    key={edge.id}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    initial={reduced ? false : { pathLength: 0, opacity: 0, d: edge.d }}
                    animate={{ pathLength: 1, opacity: dim ? 0.25 : 1, d: edge.d }}
                    exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: { duration: duration.exit, ease: easing.exit } }}
                    transition={reduced ? { duration: 0 } : { d: transitions.layout, pathLength: { duration: duration.considered * 1.5, ease: easing.enter, delay: first ? rows.length * stagger.item * 0.5 : duration.standard }, opacity: { duration: duration.standard } }}
                  />
                )
              })}
            </AnimatePresence>
            <AnimatePresence initial>
              {rows.map((r, i) => {
                const dim = activeRow && r.branch !== activeRow.branch
                return (
                  <motion.circle
                    key={r.id}
                    r="5.5"
                    fill={r.merge ? 'var(--surface)' : r.color}
                    stroke={r.color}
                    strokeWidth="2"
                    initial={reduced ? false : { cx: X0 + r.lane * LANE, cy: i * ROW + ROW / 2, opacity: 0 }}
                    animate={{ cx: X0 + r.lane * LANE, cy: i * ROW + ROW / 2, opacity: dim ? 0.3 : 1 }}
                    exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}
                    transition={reduced ? { duration: 0 } : { cx: transitions.layout, cy: transitions.layout, opacity: { duration: duration.standard, delay: first ? i * stagger.item : 0 } }}
                  />
                )
              })}
            </AnimatePresence>
          </svg>

          <ul
            className={s.list}
            role="listbox"
            tabIndex={0}
            aria-label={`Commits, newest first. ${strategyLabel[strategy]} view.`}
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
                return (
                  <motion.li
                    key={r.id}
                    id={`${uid}-${r.id}`}
                    role="option"
                    aria-selected={active === r.id}
                    className={s.row}
                    data-active={active === r.id || undefined}
                    initial={reduced ? false : { opacity: 0, y: i * ROW + 6 }}
                    animate={{ opacity: dim ? 0.4 : 1, y: i * ROW, scale: lift ? [1, 1.012, 1] : 1 }}
                    exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}
                    transition={reduced ? { duration: 0 } : { y: transitions.layout, scale: { duration: duration.considered * 1.5, ease: easing.standard }, opacity: { duration: duration.standard, delay: first ? i * stagger.item : 0 } }}
                    onPointerEnter={() => setActive(r.id)}
                    onClick={() => setActive(r.id)}
                  >
                    <motion.span className={s.spacer} initial={false} animate={{ width: indent }} transition={tween} aria-hidden="true" />
                    <span className={s.message}>
                      {r.merge && <GitMerge className={s.mergeIcon} aria-hidden="true" />}
                      <span className={s.messageText}>{r.message}</span>
                    </span>{' '}
                    <span className={s.tags}>
                      {r.tags.map((tag) => (
                        <motion.span
                          key={tag}
                          className={s.tag}
                          style={{ '--tag': branchColor(branches, tag) } as CSSProperties}
                          initial={reduced ? false : { opacity: 0 }}
                          animate={{ opacity: 1 }}
                          transition={{ duration: reduced ? 0 : duration.standard }}
                        >
                          {tag}{' '}
                        </motion.span>
                      ))}
                    </span>
                    <img className={s.avatar} src={r.author.avatar ?? v2Avatar(r.author.name)} alt="" />
                    <span className={s.hash}>
                      {/* Keyed without an exit so the old hash never stays in the DOM beside the new one. */}
                      <motion.span key={r.hash} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: reduced ? 0 : duration.standard }}>
                        {r.hash}
                      </motion.span>
                    </span>{' '}
                    <span className={s.date}>{r.date}</span>
                    <span className={s.srOnly}>, {r.author.name}, {stats}{r.merge ? ', merge commit' : ''}</span>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>

          <AnimatePresence>
            {hasCard && (
              <motion.div
                key={activeRow.id}
                className={s.hover}
                aria-hidden="true"
                style={{ top: cardBelow ? activeIndex * ROW + ROW - 2 : activeIndex * ROW - 8, transform: cardBelow ? undefined : 'translateY(-100%)' }}
                initial={reduced ? false : { opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }}
                transition={reduced ? { duration: 0 } : transitions.press}
              >
                <span className={s.hoverMessage}>{activeRow.message}</span>
                {activeRow.body && <span className={s.hoverBody}>{activeRow.body}</span>}
                <span className={s.hoverMeta}>{activeRow.author.name} committed {activeRow.date}</span>
                <span className={s.hoverStats}>
                  <span className={s.plus}>+{activeRow.additions}</span> <span className={s.minus}>{'\u2212'}{activeRow.deletions}</span> in {activeRow.files} files
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </div>

      <p className={s.caption}><Swap id={current.caption}>{current.caption}</Swap></p>
      <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
    </section>
  )
}

export default CommitGraph
