'use client'
import { Archive, Check, ChevronDown, FilePen, FilePlus2, GitBranch, GitMerge, GitPullRequest, Folder, LoaderCircle, RotateCw, Play, ShieldCheck, Square, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { collapse, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { InlineCounter } from '../../components/kit/kit'
import type { Provider } from './agent-approvals-marks'
import { ModelMark, type PickerMark } from './model-picker'
import { emptyDesk } from './task-queue-art'
import { useKeepFocus } from '../../components/ai/sim/sim'
import s from './task-queue.module.css'

export type AgentTaskStatus = 'queued' | 'setting-up' | 'running' | 'ready' | 'merged' | 'failed' | 'cancelled'
export type TaskFilter = 'all' | 'running' | 'review' | 'merged'

export interface AgentTaskFile {
  /** File path. The folder is muted and the file name emphasised. */
  path: string
  /** Lines added. */
  add: number
  /** Lines removed. */
  del: number
  /** True when the file is new. */
  created?: boolean
}

export interface AgentTaskStep {
  /** What the agent did. */
  text: string
  /** How long it took, in seconds. */
  seconds: number
}

export interface AgentTask {
  id: string
  title: string
  /** The repository the task runs in. */
  repo: string
  /** The branch it works on. */
  branch: string
  /** An id from `models`. */
  model: string
  status: AgentTaskStatus
  /** Seconds since the task started. */
  elapsed: number
  /** The live step while the agent works. */
  step?: string
  steps?: AgentTaskStep[]
  files?: AgentTaskFile[]
  /** Totals shown when `files` lists only some of the changes. */
  add?: number
  del?: number
  fileCount?: number
  checks?: boolean
  /** The pull request number once one has been opened. */
  pullRequest?: number
  error?: string
}

export interface AgentModel {
  id: string
  name: string
  provider: Provider
  /** The sign shown beside the model name. */
  mark?: PickerMark
}

export interface Repository {
  name: string
  branches: string[]
  defaultBranch: string
}

export interface StartRequest {
  prompt: string
  repo: string
  branch: string
  model: string
}

export const sampleModels: AgentModel[] = [
  { id: 'atlas-large', name: 'Atlas Large', provider: 'other', mark: 'burst' },
  { id: 'atlas-medium', name: 'Atlas Medium', provider: 'other', mark: 'burst' },
  { id: 'meridian-code', name: 'Meridian Code', provider: 'other', mark: 'knot' },
]

export const sampleRepositories: Repository[] = [
  { name: 'northwind/web', branches: ['main', 'release/4.12'], defaultBranch: 'main' },
  { name: 'northwind/api', branches: ['main', 'release/4.12'], defaultBranch: 'main' },
  { name: 'northwind/billing', branches: ['main', 'staging'], defaultBranch: 'main' },
]

/** Five sample tasks: three ready, one failed and one merged. */
export const sampleTasks: AgentTask[] = [
  {
    id: 'task-1', title: 'Stop the invoice export timing out', repo: 'northwind/web', branch: 'fix/export-timeout', model: 'atlas-large', status: 'ready', elapsed: 118, add: 31, del: 8, fileCount: 3, checks: true,
    steps: [{ text: 'Reproduced the timeout with 20,000 rows', seconds: 34 }, { text: 'Streamed the export in batches', seconds: 41 }, { text: 'Added a test for large exports', seconds: 29 }],
    files: [{ path: 'src/invoices/export.ts', add: 18, del: 6 }, { path: 'src/invoices/export.test.ts', add: 11, del: 0, created: true }, { path: 'src/config.ts', add: 2, del: 2 }],
  },
  { id: 'task-2', title: 'Record API key changes in the audit log', repo: 'northwind/api', branch: 'feat/key-audit', model: 'atlas-medium', status: 'ready', elapsed: 412, add: 96, del: 12, fileCount: 4, checks: true },
  { id: 'task-3', title: 'Upgrade the date library and fix time zones', repo: 'northwind/web', branch: 'chore/date-upgrade', model: 'meridian-code', status: 'ready', elapsed: 734, add: 204, del: 187, fileCount: 7, checks: true, pullRequest: 418 },
  { id: 'task-4', title: 'Backfill missing tax IDs on customers', repo: 'northwind/billing', branch: 'fix/tax-backfill', model: 'atlas-medium', status: 'failed', elapsed: 189, error: '2 of 93 tests failed in billing/customers' },
  { id: 'task-5', title: 'Remove the legacy coupon endpoint', repo: 'northwind/api', branch: 'chore/drop-coupons', model: 'atlas-large', status: 'merged', elapsed: 540, add: 14, del: 233, fileCount: 3, checks: true, pullRequest: 412 },
]

const script = ['Reading the repository', 'Finding the affected code', 'Making the change', 'Running the tests', 'Writing the summary']
const isActive = (t: AgentTask) => t.status === 'queued' || t.status === 'setting-up' || t.status === 'running'
const clock = (seconds: number) => {
  const m = Math.floor(seconds / 60)
  const r = seconds % 60
  return m ? (r ? `${m}m ${r}s` : `${m}m`) : `${r}s`
}
const statusLabel: Record<AgentTaskStatus, string> = { queued: 'Queued', 'setting-up': 'Setting up', running: 'Running', ready: 'Ready', merged: 'Merged', failed: 'Failed', cancelled: 'Stopped' }

function totals(t: AgentTask) {
  return {
    add: t.add ?? t.files?.reduce((a, f) => a + f.add, 0),
    del: t.del ?? t.files?.reduce((a, f) => a + f.del, 0),
    count: t.fileCount ?? t.files?.length,
  }
}

function StatusLabel({ status }: { status: AgentTaskStatus }) {
  const Icon = status === 'ready' ? Check : status === 'merged' ? GitMerge : status === 'failed' ? X : status === 'cancelled' ? Square : LoaderCircle
  return (
    <span className={s.status} data-status={status}>
      <Icon size={iconSize.sm} className={isActive({ status } as AgentTask) ? s.spin : undefined} aria-hidden="true" />
      {statusLabel[status]}
    </span>
  )
}

export interface TaskQueueProps {
  /** The tasks to start with, newest first. The block simulates their progress. */
  tasks?: AgentTask[]
  /** Repositories offered in the form. Picking one resets the branch to its default. */
  repositories?: Repository[]
  /** Models offered in the form. The first is the default. */
  models?: AgentModel[]
  /** Called when a task is queued. Reject to keep the text and show an error. */
  onStart?: (request: StartRequest) => void | Promise<void>
  /** Called to open a pull request for a ready task. Resolve with its number. Without it the preview simulates 419 onwards. */
  onCreatePullRequest?: (task: AgentTask) => { number: number } | Promise<{ number: number }>
  /** Called when an active task is cancelled. */
  onCancel?: (task: AgentTask) => void
  /** Called when a failed or cancelled task is retried. */
  onRetry?: (task: AgentTask) => void
  /** Called when a finished task is archived. */
  onArchive?: (task: AgentTask) => void
  /** The view shown first. */
  defaultFilter?: TaskFilter
  /** Class on the root element. */
  className?: string
}

/** A home for background coding agents: start a task on a repository, watch it move from queued to ready and open a pull request from the result. Simulated unless callbacks are given. */
export function TaskQueue({ tasks: initial = sampleTasks, repositories = sampleRepositories, models = sampleModels, onStart, onCreatePullRequest, onCancel, onRetry, onArchive, defaultFilter = 'all', className }: TaskQueueProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const list = useRef<HTMLUListElement>(null)
  const [tasks, setTasks] = useState<AgentTask[]>(initial)
  const [filter, setFilter] = useState<TaskFilter>(defaultFilter)
  const [open, setOpen] = useState<string | null>(null)
  const [prompt, setPrompt] = useState('')
  const [repoName, setRepoName] = useState(repositories[0]?.name ?? '')
  const repo = repositories.find((r) => r.name === repoName) ?? repositories[0]
  const [branch, setBranch] = useState(repo?.defaultBranch ?? 'main')
  const [model, setModel] = useState(models[0]?.id ?? '')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [fresh, setFresh] = useState<string | null>(null)
  const [creating, setCreating] = useState<string[]>([])
  const [undo, setUndo] = useState<{ task: AgentTask; index: number } | null>(null)
  const nextId = useRef(initial.length + 1)
  const nextPr = useRef(419)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])
  const undoTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(undoTimer.current), [])
  const grow = { ...collapse, transition: reduced ? transitions.instant : collapse.transition }

  useInterval(() => {
    setTasks((all) => all.map((t) => {
      if (!isActive(t)) return t
      const elapsed = t.elapsed + 1
      const done = t.steps?.length ?? 0
      if (t.status === 'running' && done >= script.length) {
        return { ...t, status: 'ready', elapsed, step: undefined, add: 20 + t.title.length, del: 4 + (t.title.length % 9), fileCount: 3, checks: true }
      }
      if (t.status === 'queued') return { ...t, status: 'setting-up', elapsed }
      if (t.status === 'setting-up') return { ...t, status: 'running', elapsed, step: script[0], steps: [] }
      const steps = [...(t.steps ?? []), { text: script[done], seconds: 2 + done }]
      return { ...t, elapsed, steps, step: script[steps.length] ?? 'Wrapping up' }
    }))
  }, tasks.some(isActive) ? 1000 : null)

  const inFilter = (t: AgentTask, f: TaskFilter) => (f === 'all' ? true : f === 'running' ? isActive(t) : f === 'review' ? t.status === 'ready' : t.status === 'merged')
  const filters: { id: TaskFilter; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'running', label: 'Running' }, { id: 'review', label: 'Review' }, { id: 'merged', label: 'Merged' }]
  const visible = tasks.filter((t) => inFilter(t, filter))
  const modelOf = (id: string) => models.find((m) => m.id === id)
  const picked = modelOf(model)

  const start = async () => {
    const text = prompt.trim()
    if (!text) return
    setError('')
    try {
      await onStart?.({ prompt: text, repo: repoName, branch, model })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The task could not be queued.')
      return
    }
    const id = `task-${nextId.current++}`
    setTasks((all) => [{ id, title: text, repo: repoName, branch, model, status: 'queued', elapsed: 0 }, ...all])
    setFresh(id)
    later(() => setFresh((f) => (f === id ? null : f)), 1400)
    setPrompt('')
    setFilter((f) => (f === 'all' || f === 'running' ? f : 'all'))
    setNote(`Queued: ${text}. The preview simulates this task.`)
  }

  const patch = (id: string, p: Partial<AgentTask>) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, ...p } : t)))
  const createPr = async (t: AgentTask) => {
    setCreating((c) => [...c, t.id])
    try {
      const result = onCreatePullRequest ? await onCreatePullRequest(t) : await new Promise<{ number: number }>((resolve) => later(() => resolve({ number: nextPr.current++ }), 900))
      patch(t.id, { pullRequest: result.number })
      setNote(`Pull request ${result.number} opened for ${t.title}. The preview simulates this.`)
    } catch {
      setNote(`Could not open a pull request for ${t.title}. Try again.`)
    } finally {
      setCreating((c) => c.filter((x) => x !== t.id))
    }
  }
  const cancel = (t: AgentTask) => { onCancel?.(t); patch(t.id, { status: 'cancelled', step: undefined }); setNote(`Stopped ${t.title}`) }
  // The simulation keeps its finished steps, so a stopped run can carry on. A live runner decides that itself.
  const canResume = (t: AgentTask) => !onCancel && !onRetry && t.status === 'cancelled' && !!t.steps?.length
  const resume = (t: AgentTask) => { patch(t.id, { status: 'running', step: script[t.steps?.length ?? 0] ?? 'Wrapping up' }); setNote(`Resumed ${t.title}`) }
  const retry = (t: AgentTask) => { onRetry?.(t); patch(t.id, { status: 'queued', elapsed: 0, error: undefined, steps: undefined, step: undefined }); setNote(`Retrying ${t.title}`) }
  const archive = (t: AgentTask) => {
    const index = tasks.findIndex((x) => x.id === t.id)
    onArchive?.(t)
    setTasks((all) => all.filter((x) => x.id !== t.id))
    setUndo({ task: t, index })
    setNote(`Archived ${t.title}`)
    window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => setUndo(null), 6000)
  }
  const restore = () => {
    if (!undo) return
    const { task, index } = undo
    setTasks((all) => [...all.slice(0, index), task, ...all.slice(index)])
    setUndo(null)
    setNote(`Restored ${task.title}`)
    // The undo line leaves, so focus follows the task that came back.
    requestAnimationFrame(() => [...(list.current?.querySelectorAll<HTMLElement>('button[aria-label]') ?? [])].find((b) => b.getAttribute('aria-label') === `Archive ${task.title}`)?.focus({ preventScroll: true }))
  }
  const moveRow = (e: KeyboardEvent<HTMLButtonElement>) => {
    const dir = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const rows = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button[data-row]') ?? [])
    rows[Math.min(rows.length - 1, Math.max(0, rows.indexOf(e.currentTarget) + dir))]?.focus()
  }

  const hold = useKeepFocus<HTMLElement>()
  return (
    <section ref={hold} className={cx(s.root, className)} data-house aria-label="Agent tasks">
      <header>
        <h3 className={s.heading}>Agent tasks</h3>
        <p className={s.sub}>Sample repositories. Runs are simulated.</p>
      </header>

      <form className={s.composer} onSubmit={(e) => { e.preventDefault(); e.currentTarget.querySelector('textarea')?.focus(); void start() }}>
        {/* reuse-ok: chromeless field inside the composer box; Textarea forces its own border and minimum height */}
        <textarea
          className={s.input}
          rows={2}
          aria-label="Describe a task"
          placeholder="Describe a task for an agent"
          value={prompt}
          onChange={(e) => { setPrompt(e.target.value); if (error) setError('') }}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void start() } }}
          aria-keyshortcuts="Control+Enter Meta+Enter"
        />
        <div className={s.tools}>
          <DropdownMenu label={repoName} title="Repository" icon={<Folder size={iconSize.md} />} items={repositories.map((r) => ({ label: r.name, checked: r.name === repoName, onSelect: () => { setRepoName(r.name); setBranch(r.defaultBranch) } }))} />
          <DropdownMenu label={branch} title="Branch" icon={<GitBranch size={iconSize.md} />} items={(repo?.branches ?? ['main']).map((b) => ({ label: b, checked: b === branch, onSelect: () => setBranch(b) }))} />
          <DropdownMenu label={picked?.name ?? model} title="Model" icon={<ModelMark mark={picked?.mark} size={iconSize.md} />} items={models.map((m) => ({ label: m.name, icon: <ModelMark mark={m.mark} size={iconSize.md} />, checked: m.id === model, onSelect: () => setModel(m.id) }))} />
          <Button type="submit" variant="primary" size="sm" className={s.start} disabled={!prompt.trim()}>Start task</Button>
        </div>
      </form>
      {error && <p className={s.error} role="alert">{error}</p>}

      <SegmentedControl label="Filter tasks" value={filter} onValueChange={(next) => setFilter(next as TaskFilter)} options={filters.map((f) => ({ value: f.id, label: f.label, accessory: <span className={s.count}><InlineCounter value={tasks.filter((t) => inFilter(t, f.id)).length} label="" /></span> }))} />

      <ul className={s.list} ref={list} aria-label="Tasks">
        <AnimatePresence initial={false}>
          {visible.map((t) => {
            const m = modelOf(t.model)
            const isOpen = open === t.id
            const stat = totals(t)
            const pending = creating.includes(t.id)
            const succeeded = t.status === 'ready' || t.status === 'merged'
            const total = Math.max(1, (stat.add ?? 0) + (stat.del ?? 0))
            return (
              <motion.li key={t.id} className={cx(s.item, fresh === t.id && s.fresh)} {...grow}>
                <div className={s.card}>
                  <div className={s.top}>
                    {/* reuse-ok: the task title stretches over its header and opens the details */}
                    <button type="button" data-row className={s.title} aria-expanded={isOpen} aria-controls={`${uid}-${t.id}`} onClick={() => setOpen(isOpen ? null : t.id)} onKeyDown={moveRow}>{t.title}</button>
                    <span className={s.time}>{clock(t.elapsed)}</span>
                    <ChevronDown size={iconSize.md} className={s.chevron} data-open={isOpen || undefined} aria-hidden="true" />
                  </div>
                  <p className={s.meta}>
                    <span className={s.metaItem}><Folder size={iconSize.sm} aria-hidden="true" />{t.repo}</span>
                    <span className={cx(s.metaItem, s.branch)}><GitBranch size={iconSize.sm} aria-hidden="true" /><span>{t.branch}</span></span>
                    {m && <span className={s.metaItem}><ModelMark mark={m.mark} size={iconSize.sm} />{m.name}</span>}
                  </p>
                  <div className={s.state}>
                    <StatusLabel status={t.status} />
                    {isActive(t) && <span className={s.live}><TextShimmer>{t.step ?? (t.status === 'queued' ? 'Waiting for a free agent' : 'Preparing the workspace')}</TextShimmer></span>}
                    {succeeded && stat.add !== undefined && stat.del !== undefined && (
                      <span className={s.stat} role="img" aria-label={`${stat.add} lines added, ${stat.del} removed, ${stat.count ?? 0} files changed${t.checks ? ', checks passed' : ''}`}>
                        <span className={s.add}>+{stat.add}</span>
                        <span className={s.del}>−{stat.del}</span>
                        <span className={s.bar}><span className={s.barAdd} style={{ flexGrow: stat.add / total }} /><span className={s.barDel} style={{ flexGrow: stat.del / total }} /></span>
                        <span>{stat.count} files</span>
                        {t.checks && <span className={s.checks}><ShieldCheck size={iconSize.sm} />Checks passed</span>}
                      </span>
                    )}
                    {t.status === 'failed' && <span className={s.fail}>{t.error}</span>}
                    <span className={s.actions}>
                      {t.status === 'ready' && !t.pullRequest && (
                        <Button type="button" variant="secondary" size="sm" loading={pending} onClick={() => void createPr(t)}><GitPullRequest size={iconSize.md} aria-hidden="true" />Create pull request</Button>
                      )}
                      {succeeded && t.pullRequest && <span className={s.pr}><GitPullRequest size={iconSize.md} aria-hidden="true" />PR #{t.pullRequest} {t.status === 'ready' ? 'open' : 'merged'}</span>}
                      {canResume(t) && <Button type="button" variant="secondary" size="sm" onClick={() => resume(t)}><Play size={iconSize.sm} aria-hidden="true" />Resume</Button>}
                      {(t.status === 'failed' || t.status === 'cancelled') && <Button type="button" variant={canResume(t) ? 'ghost' : 'secondary'} size="sm" onClick={() => retry(t)}><RotateCw size={iconSize.md} aria-hidden="true" />{canResume(t) ? 'Start over' : 'Retry'}</Button>}
                      {isActive(t) && <Button type="button" variant="secondary" size="sm" onClick={() => cancel(t)}><Square size={iconSize.xs} fill="currentColor" aria-hidden="true" />Stop</Button>}
                      {!isActive(t) && <Button type="button" variant="ghost" size="sm" iconOnly aria-label={`Archive ${t.title}`} onClick={() => archive(t)}><Archive size={iconSize.md} aria-hidden="true" /></Button>}
                    </span>
                  </div>
                  {(isActive(t) || canResume(t)) && (
                    // reuse-ok: a bare bar inside a task row; Progress draws a label and value the row already states
                    <span className={s.progress} data-status={t.status} role="progressbar" aria-label={`Progress of ${t.title}`} aria-valuemin={0} aria-valuemax={script.length} aria-valuenow={t.steps?.length ?? 0}>
                      <i style={{ transform: `scaleX(${(t.steps?.length ?? 0) / script.length})` }} />
                    </span>
                  )}
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div key="details" id={`${uid}-${t.id}`} className={s.reveal} {...grow}>
                      <div className={s.details}>
                        <div className={s.col}>
                          <h5 className={s.colTitle}>Steps</h5>
                          {t.steps?.length || t.step ? (
                            <ol className={s.steps}>
                              {t.steps?.map((st, i) => <li key={i} className={s.step}><Check size={iconSize.sm} className={s.ok} aria-hidden="true" /><span className={s.stepText}>{st.text}</span><span className={s.time}>{st.seconds}s</span></li>)}
                              {isActive(t) && t.step && <li className={s.step} aria-current="step"><LoaderCircle size={iconSize.sm} className={s.spin} aria-hidden="true" /><span className={s.stepText}>{t.step}</span></li>}
                            </ol>
                          ) : <p className={s.quiet}>{t.status === 'failed' ? t.error : 'No step log for this task.'}</p>}
                        </div>
                        <div className={s.col}>
                          <h5 className={s.colTitle}>Changed files</h5>
                          {t.files?.length ? (
                            <ul className={s.files}>
                              {t.files.map((f) => (
                                <li key={f.path} className={s.fileRow}>
                                  {f.created ? <FilePlus2 size={iconSize.sm} className={s.ok} aria-hidden="true" /> : <FilePen size={iconSize.sm} className={s.quietIcon} aria-hidden="true" />}
                                  <span className={s.path} title={f.path}><span className={s.dir}>{f.path.slice(0, f.path.lastIndexOf('/') + 1)}</span>{f.path.slice(f.path.lastIndexOf('/') + 1)}</span>
                                  <span className={s.fileStat}><span className={s.add}>+{f.add}</span> <span className={s.del}>−{f.del}</span></span>
                                </li>
                              ))}
                            </ul>
                          ) : <p className={s.quiet}>{stat.count ? `${stat.count} files. Open the pull request to read them.` : 'No files changed yet.'}</p>}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {!visible.length && (
        <div className={s.empty}>
          <span className={s.emptyArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: emptyDesk }} />
          <p className={s.quiet}>No tasks in this view.</p>
        </div>
      )}
      {undo && <p className={s.undo}>Archived “{undo.task.title}”.<Button type="button" variant="ghost" size="sm" onClick={restore}>Undo</Button></p>}
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
