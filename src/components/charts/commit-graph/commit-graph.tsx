'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { InlineCounter, Swap } from '../../kit/kit'
import s from './commit-graph.module.css'
import { ChartState } from '../core/chart'
import { ChartCard, ChartDemo, ChartHeadline } from '../radial-chart/radial-chart-card'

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

const priya = { name: 'Priya Nair' }
const sam = { name: 'Sam Okafor' }
const lena = { name: 'Lena Fischer' }

const sampleCommits: GraphCommit[] = [
  { id: 'f3', hash: '3c8e1a7', rebasedHash: 'b40d921', message: 'Show key scopes in settings', body: 'Lists each scope next to the key, with its last use.', branch: 'feat/key-scopes', parents: ['f2'], author: priya, date: '1h ago', additions: 162, deletions: 18, files: 5 },
  { id: 'f2', hash: 'a27f6d0', rebasedHash: '81e5c3f', message: 'Check scopes on every request', body: 'Rejects calls whose key lacks the scope for the route.', branch: 'feat/key-scopes', parents: ['f1'], author: priya, date: '3h ago', additions: 94, deletions: 31, files: 4 },
  { id: 'f1', hash: '5d90b2e', rebasedHash: '5d90b2e', message: 'Add scopes to API keys', body: 'New column, backfilled with full access for existing keys.', branch: 'feat/key-scopes', parents: ['m2'], author: priya, date: 'Yesterday', additions: 58, deletions: 4, files: 3 },
  { id: 'm3', hash: '1f4a8c6', message: 'Raise the upload limit', branch: 'main', parents: ['mm'], author: sam, date: 'Yesterday', additions: 9, deletions: 9, files: 2 },
  { id: 'mm', hash: '9e03d57', message: 'Merge the invoice tax fix', branch: 'main', parents: ['m2', 'r1'], author: sam, date: '2d ago', additions: 0, deletions: 0, files: 0 },
  { id: 'r1', hash: '62b1f08', message: 'Round tax per invoice line', branch: 'fix/tax', parents: ['m2'], author: sam, date: '2d ago', additions: 14, deletions: 11, files: 2 },
  { id: 'm2', hash: 'd8c45a1', message: 'Add audit log export', branch: 'main', parents: ['m1'], author: lena, date: '5d ago', additions: 188, deletions: 10, files: 6 },
  { id: 'm1', hash: '07be3f9', message: 'Set up the billing service', branch: 'main', parents: [], author: lena, date: '1w ago', additions: 460, deletions: 0, files: 27 },
]
const sampleBranches: GraphBranch[] = [{ name: 'main' }, { name: 'feat/key-scopes' }, { name: 'fix/tax' }]
const samplePr = { number: 214, title: 'Add scoped API keys', branch: 'feat/key-scopes' }
const allStrategies: MergeStrategy[] = ['open', 'merge', 'rebase', 'squash']
const strategyLabel: Record<MergeStrategy, string> = { open: 'Open', merge: 'Merge', rebase: 'Rebase', squash: 'Squash' }

/** Height of one entry row and width of one lane, in pixels. */
const ROW_H = 60
const LANE_W = 20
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

/**
 * A line from a newer entry down to its parent. It bends next to the parent where a branch leaves, and next to the
 * child where a branch is joined. The command layout never changes, so the path can tween between strategies.
 */
function edgePath(xc: number, yc: number, xp: number, yp: number, joining: boolean) {
  const span = Math.min(ROW_H, yp - yc)
  const a = joining ? yc : yp - span
  const b = a + span
  const mid = a + span / 2
  return `M${xc} ${yc} L${xc} ${a} C${xc} ${mid}, ${xp} ${mid}, ${xp} ${b} L${xp} ${yp}`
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
    caption = `${n} commits are replayed on top of ${base} with new hashes, leaving one straight line.`
  } else if (strategy === 'squash') {
    const squashed: Row = {
      id: 'squash', hash: fakeHash(`squash${pr.number}`), message: `${pr.title} (#${pr.number})`, body: `${n} commits squashed into one.`, branch: base, lane: 0, color: colorOf(base),
      parents: baseTip ? [baseTip.id] : [], author: prTip?.author ?? priya, date: 'Just now', additions, deletions, files, merge: false,
    }
    rows = [squashed, ...rest.map((c) => toRow(c))]
    caption = `${n} commits become one new commit at the tip of ${base}.`
  } else if (strategy === 'merge') {
    const merged: Row = {
      id: 'merge', hash: fakeHash(`merge${pr.number}`), message: `Merge pull request #${pr.number}`, body: pr.title, branch: base, lane: 0, color: colorOf(base),
      parents: [baseTip?.id, prTip?.id].filter((v): v is string => Boolean(v)), author: prTip?.author ?? priya, date: 'Just now', additions, deletions, files, merge: true,
    }
    rows = [merged, ...commits.map((c) => toRow(c))]
    caption = `A merge commit on ${base} joins both lines. All ${n} commits stay as written.`
  } else {
    rows = commits.map((c) => toRow(c))
    caption = `${pr.branch} is ${n} commits ahead of ${base}. Pick a strategy to preview it.`
  }

  // Lanes: the base branch is the top lane; every other branch still in use gets the next lane in branch order.
  const joined = strategy === 'rebase' || strategy === 'squash'
  const laneBranch = (r: Row) => (joined && (prIds.has(r.id) || r.branch === pr.branch) ? base : r.branch)
  const lanes = branches.map((b) => b.name).filter((name) => name === base || rows.some((r) => laneBranch(r) === name))
  rows.forEach((r) => { r.lane = Math.max(0, lanes.indexOf(laneBranch(r))) })

  // Newest first, top to bottom.
  const index = new Map(rows.map((r, i) => [r.id, i]))
  const pos = (r: Row) => ({ x: r.lane * LANE_W + LANE_W / 2, y: (index.get(r.id) ?? 0) * ROW_H + ROW_H / 2 })
  const edges: Edge[] = []
  rows.forEach((child) => {
    child.parents.forEach((pid, k) => {
      const parent = rows[index.get(pid) ?? -1]
      if (!parent) return
      const a = pos(child)
      const b = pos(parent)
      edges.push({ id: `${child.id}>${parent.id}`, d: edgePath(a.x, a.y, b.x, b.y, k > 0), color: k === 0 ? child.color : parent.color, from: child.id, to: parent.id })
    })
  })
  return { rows, lanes, edges, caption }
}
const order: MergeStrategy[] = ['open', 'rebase', 'merge', 'squash']

/** A change request previewed as a merge, rebase or squash on a commit history: lanes on the left, newest commit first, and rows that travel to their new place when the strategy changes. */
export function CommitGraph({
  commits = sampleCommits,
  branches = sampleBranches,
  pullRequest = samplePr,
  strategy: controlled,
  defaultStrategy = 'open',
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
  const [hover, setHover] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const [cursor, setCursor] = useState<string | null>(null)
  const list = useRef<HTMLUListElement>(null)
  const strategy = controlled ?? inner
  const heading = title ?? pullRequest.title
  const current = plan(commits, branches, pullRequest, strategy)
  const { rows, edges, lanes } = current
  const empty = commits.length === 0
  const tween = reduced ? transitions.instant : transitions.layout
  const activeId = hover ?? cursor ?? picked
  const activeRow = rows.find((r) => r.id === activeId)
  const branchOf = (id: string) => rows.find((r) => r.id === id)?.branch
  const railWidth = Math.max(1, lanes.length) * LANE_W
  const height = rows.length * ROW_H
  const tips = new Map<string, string>()
  rows.forEach((r) => { if (!tips.has(r.branch)) tips.set(r.branch, r.id) })
  const change = commits.filter((c) => c.branch === pullRequest.branch)
  const added = activeRow ? activeRow.additions : change.reduce((n, c) => n + (c.additions ?? 0), 0)
  const removed = activeRow ? activeRow.deletions : change.reduce((n, c) => n + (c.deletions ?? 0), 0)

  const choose = (next: MergeStrategy, byUser: boolean) => {
    if (next === strategy) return
    if (byUser) {
      setTouched(true)
      setAnnounce(plan(commits, branches, pullRequest, next).caption)
    }
    if (controlled === undefined) setInner(next)
    onStrategyChange?.(next)
  }

  useInterval(() => choose(order[(order.indexOf(strategy) + 1) % order.length], false), autoplay && !touched && !activeId && !reduced && controlled === undefined ? 3200 : null)

  const onKey = (event: KeyboardEvent<HTMLUListElement>) => {
    const last = rows.length - 1
    const at = rows.findIndex((r) => r.id === cursor)
    setTouched(true)
    if (event.key === 'Escape') { setCursor(null); setPicked(null); return }
    if ((event.key === 'Enter' || event.key === ' ') && at >= 0) { event.preventDefault(); setPicked((p) => (p === rows[at].id ? null : rows[at].id)); return }
    const target = event.key === 'ArrowDown' ? Math.min(last, at + 1) : event.key === 'ArrowUp' ? Math.max(0, at - 1) : event.key === 'Home' ? 0 : event.key === 'End' ? last : null
    if (target === null) return
    event.preventDefault()
    setHover(null)
    setCursor(rows[target].id)
    list.current?.querySelector<HTMLElement>(`[data-id="${rows[target].id}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }

  const vars = { '--row-h': `${ROW_H}px`, '--rail': `${railWidth}px` } as CSSProperties

  return (
    <ChartCard
      className={className}
      title={heading || <span className={s.srOnly}>Branch history</span>}
      detail={heading ? `#${pullRequest.number}, ${pullRequest.branch} into ${branches[0]?.name ?? 'main'}` : undefined}
      actions={strategies.length > 1 ? (
        <SegmentedControl label="How the branch lands" value={strategy} onValueChange={(v) => choose(v as MergeStrategy, true)} options={strategies.map((v) => ({ value: v, label: strategyLabel[v] }))} />
      ) : undefined}
    >
      <div className={s.graph} role="group" aria-label={label ?? `${heading || 'Branch history'}, ${strategyLabel[strategy]}`} data-strategy={strategy} style={vars}>
        <div className={s.summary}>
          <ChartHeadline
            loading={loading}
            empty={empty}
            figure={<span className={s.totals}><InlineCounter value={added} prefix="+" /><span className={s.removed}><InlineCounter value={removed} prefix={'\u2212'} /></span></span>}
            unit="lines"
            caption={activeRow ? `${activeRow.body ?? activeRow.message} ${activeRow.files} ${activeRow.files === 1 ? 'file' : 'files'}.` : (
              // One sentence leaves before the next arrives, so two are never printed over each other.
              <AnimatePresence mode="wait" initial={false}>
                <motion.span key={current.caption} className={s.caption} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={transitions.instant}>{current.caption}</motion.span>
              </AnimatePresence>
            )}
          />
        </div>

        {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={height || ROW_H * 6} shape="rows" message={emptyLabel} /> : (
          <motion.div className={s.board} initial={false} animate={{ height }} transition={tween}>
            <svg className={s.svg} width={railWidth} height={height} aria-hidden="true">
              <AnimatePresence initial={false}>
                {edges.map((edge) => (
                  <motion.path
                    key={edge.id}
                    fill="none"
                    stroke={edge.color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    initial={reduced ? false : { opacity: 0, d: edge.d }}
                    animate={{ opacity: activeRow && branchOf(edge.from) !== activeRow.branch && branchOf(edge.to) !== activeRow.branch ? 0.25 : 1, d: edge.d }}
                    exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }}
                    transition={tween}
                  />
                ))}
              </AnimatePresence>
            </svg>

            <ul
              ref={list}
              className={s.list}
              role="listbox"
              tabIndex={0}
              aria-label={`Commits, newest first. ${strategyLabel[strategy]} view.`}
              aria-activedescendant={cursor && rows.some((r) => r.id === cursor) ? `${uid}-${cursor}` : undefined}
              onKeyDown={onKey}
              onFocus={(e) => { if (!cursor && e.currentTarget.matches(':focus-visible') && rows[0]) setCursor(rows[0].id) }}
              onBlur={() => setCursor(null)}
              onPointerLeave={() => setHover(null)}
            >
              <AnimatePresence initial={false}>
                {rows.map((r, i) => (
                  <motion.li
                    key={r.id}
                    id={`${uid}-${r.id}`}
                    data-id={r.id}
                    role="option"
                    aria-selected={picked === r.id}
                    className={s.row}
                    data-merge={r.merge || undefined}
                    data-cursor={cursor === r.id || undefined}
                    style={{ '--tag': r.color } as CSSProperties}
                    initial={reduced ? false : { opacity: 0, y: i * ROW_H }}
                    animate={{ opacity: activeRow && r.branch !== activeRow.branch ? 0.56 : 1, y: i * ROW_H }}
                    exit={{ opacity: 0, transition: transitions.instant }}
                    // A new row waits for the one leaving its slot, so their text never prints together.
                    transition={reduced ? tween : { ...tween, opacity: { ...transitions.instant, delay: duration.instant } }}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(r.id) }}
                    onClick={() => setPicked((p) => (p === r.id ? null : r.id))}
                  >
                    <motion.span className={s.dot} aria-hidden="true" initial={false} animate={{ x: r.lane * LANE_W + LANE_W / 2 }} transition={tween} />
                    <span className={s.text}>
                      <span className={s.message}>{r.message}</span>
                      <span className={s.meta}>
                        {tips.get(r.branch) === r.id && <span className={s.tag}>{r.branch}</span>}
                        <span className={s.who}>{r.author.name}, {r.date}</span>
                      </span>
                    </span>
                    <span className={s.hash}><Swap id={r.hash}>{r.hash}</Swap></span>
                    <span className={s.srOnly}>, +{r.additions} {'\u2212'}{r.deletions}, {r.files} files, on {lanes[r.lane]}{r.merge ? ', merge commit' : ''}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </motion.div>
        )}
        <span className={s.srOnly} role="status" aria-live="polite">{announce}</span>
      </div>
    </ChartCard>
  )
}

export default CommitGraph

/** The card with its loading and empty states one click away. */
export function CommitGraphDemo() {
  return (
    <ChartDemo label="Commit graph" note="Sample repository">
      {({ loading, empty }) => <CommitGraph loading={loading} commits={empty ? [] : undefined} />}
    </ChartDemo>
  )
}