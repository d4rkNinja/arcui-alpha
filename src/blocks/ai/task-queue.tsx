'use client'
import { AlertCircle, Archive, Check, Clock, FilePen, FilePlus2, LoaderCircle, RotateCw, Send, ShieldCheck, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Roll, Shimmer, type Provider } from './agent-approvals-marks'
import { pieceFor } from './agent-approvals-art'
import { boardMark, emptyDesk } from './task-queue-art'
import { Button } from '../../components/actions/button/button'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { Select } from '../../components/inputs/select/select'
import s from './task-queue.module.css'

export type AgentTaskStatus = 'queued' | 'setting-up' | 'running' | 'ready' | 'merged' | 'failed' | 'cancelled'
export type TaskFilter = 'all' | 'running' | 'review' | 'merged'

export interface AgentTaskFile {
  /** Record path. The folder is muted and the file name emphasised. */
  path: string
  /** Rows added. */
  add: number
  /** Rows removed. */
  del: number
  /** True when the file is new. */
  created?: boolean
}

export interface AgentTaskStep {
  /** What the assistant did. */
  text: string
  /** How long it took, in seconds. */
  seconds: number
}

export interface AgentTask {
  id: string
  title: string
  /** The tournament or list the job belongs to. */
  repo: string
  /** The section or list version inside it. */
  branch: string
  /** An id from `models`. */
  model: string
  status: AgentTaskStatus
  /** Seconds since the job started. */
  elapsed: number
  /** The live step while the assistant works. */
  step?: string
  steps?: AgentTaskStep[]
  files?: AgentTaskFile[]
  /** Totals shown when `files` lists only some of the changes. */
  add?: number
  del?: number
  fileCount?: number
  checks?: boolean
  /** The review ticket number once the job has been sent to an arbiter. */
  pullRequest?: number
  error?: string
}

export interface AgentModel {
  id: string
  name: string
  provider: Provider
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
  { id: 'tempo-3', name: 'Tempo 3', provider: 'other' },
  { id: 'castlewright-2', name: 'Castlewright 2', provider: 'other' },
  { id: 'fianchetto-mini', name: 'Fianchetto Mini', provider: 'other' },
  { id: 'zwischenzug-s', name: 'Zwischenzug S', provider: 'other' },
]

export const sampleRepositories: Repository[] = [
  { name: 'Harbour City Open', branches: ['Open section', 'Under 1800', 'Under 1200'], defaultBranch: 'Open section' },
  { name: 'Larch Valley Rapid', branches: ['Main event', 'Juniors'], defaultBranch: 'Main event' },
  { name: 'Federation ratings', branches: ['Monthly list', 'Draft list'], defaultBranch: 'Monthly list' },
]

const roundSixSteps: AgentTaskStep[] = [
  { text: 'Loaded 48 entries and the round 5 results', seconds: 3 },
  { text: 'Gave a half point bye to one player', seconds: 1 },
  { text: 'Sorted players into score groups', seconds: 5 },
  { text: 'Drew pairings in the top four score groups', seconds: 29 },
  { text: 'Checked colour balance and repeat pairings', seconds: 3 },
  { text: 'Compared the draw with the arbiter rules', seconds: 2 },
  { text: 'Wrote the pairing sheet', seconds: 1 },
]

const roundSixFiles: AgentTaskFile[] = [
  { path: 'rounds/06/u1800-pairings.csv', add: 9, del: 3 },
  { path: 'rounds/06/board-assignments.csv', add: 17, del: 0, created: true },
  { path: 'rounds/06/byes.csv', add: 5, del: 5 },
]

/** Sample jobs for the pairing desk: three ready, one failed and one published. */
export const sampleTasks: AgentTask[] = [
  { id: 'task-1', title: 'Draw round 6 pairings for the under 1800 section', repo: 'Harbour City Open', branch: 'Under 1800', model: 'tempo-3', status: 'ready', elapsed: 118, steps: roundSixSteps, files: roundSixFiles, add: 31, del: 8, fileCount: 3, checks: true },
  { id: 'task-2', title: 'Recalculate ratings after the juniors rapid', repo: 'Larch Valley Rapid', branch: 'Juniors', model: 'castlewright-2', status: 'ready', elapsed: 412, add: 58, del: 12, fileCount: 4, checks: true },
  { id: 'task-3', title: 'Merge duplicate player records before the list closes', repo: 'Federation ratings', branch: 'Monthly list', model: 'fianchetto-mini', status: 'ready', elapsed: 734, add: 204, del: 87, fileCount: 7, checks: true, pullRequest: 538 },
  { id: 'task-4', title: 'Send withdrawal notices to waitlisted players', repo: 'Harbour City Open', branch: 'Under 1200', model: 'zwischenzug-s', status: 'failed', elapsed: 189, error: '4 of 93 notices bounced: invalid addresses' },
  { id: 'task-5', title: 'Retire the paper score sheet export', repo: 'Larch Valley Rapid', branch: 'Main event', model: 'tempo-3', status: 'merged', elapsed: 655, add: 14, del: 233, fileCount: 3, checks: true, pullRequest: 531 },
]

const script = ['Loaded the entry list', 'Read the previous round results', 'Drew the pairings', 'Checked colour balance', 'Compared the draw with the rules']
const isActive = (t: AgentTask) => t.status === 'queued' || t.status === 'setting-up' || t.status === 'running'
const isDone = (t: AgentTask) => !isActive(t)
const clock = (seconds: number) => {
  const m = Math.floor(seconds / 60)
  const r = seconds % 60
  return m ? (r ? `${m}m ${r}s` : `${m}m`) : `${r}s`
}
const spoken = (seconds: number) => {
  const m = Math.floor(seconds / 60)
  const r = seconds % 60
  return [m ? `${m} minute${m === 1 ? '' : 's'}` : '', r ? `${r} second${r === 1 ? '' : 's'}` : ''].filter(Boolean).join(' ')
}
const statusLabel: Record<AgentTaskStatus, string> = { queued: 'Waiting', 'setting-up': 'Preparing', running: 'Working', ready: 'Ready for review', merged: 'Published', failed: 'Failed', cancelled: 'Cancelled' }

function totals(t: AgentTask) {
  const files = t.files
  return {
    add: t.add ?? files?.reduce((a, f) => a + f.add, 0),
    del: t.del ?? files?.reduce((a, f) => a + f.del, 0),
    count: t.fileCount ?? files?.length,
  }
}

function fallbackSteps(t: AgentTask): AgentTaskStep[] {
  return script.map((text, i) => ({ text: i === 0 ? `Loaded the entry list for ${t.repo}` : text, seconds: 2 + i * 3 }))
}

function Art({ svg, className }: { svg: string; className?: string }) {
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}

function StatusChip({ status }: { status: AgentTaskStatus }) {
  const icon =
    status === 'ready' ? <Check aria-hidden="true" /> :
    status === 'failed' ? <X aria-hidden="true" /> :
    status === 'merged' ? <ShieldCheck aria-hidden="true" /> :
    status === 'cancelled' ? <X aria-hidden="true" /> :
    status === 'queued' ? <Clock aria-hidden="true" /> :
    <LoaderCircle className={s.spin} aria-hidden="true" />
  return <span className={s.status} data-status={status}>{icon}{statusLabel[status]}</span>
}

function DiffBar({ add, del }: { add: number; del: number }) {
  const total = Math.max(1, add + del)
  return (
    <span className={s.bar} aria-hidden="true">
      <span className={s.barAdd} style={{ flexGrow: add / total }} />
      <span className={s.barDel} style={{ flexGrow: del / total }} />
    </span>
  )
}

function PathLabel({ path }: { path: string }) {
  const at = path.lastIndexOf('/')
  return (
    <span className={s.path} title={path}>
      {at >= 0 && <span className={s.dir}>{path.slice(0, at + 1)}</span>}
      <span className={s.file}>{path.slice(at + 1)}</span>
    </span>
  )
}

export interface TaskQueueProps {
  /** The jobs to start with, newest first. The block simulates their progress. */
  tasks?: AgentTask[]
  /** Tournaments and lists offered in the form. Picking one resets the section to its default. */
  repositories?: Repository[]
  /** Pairing assistants offered in the form. The first is the default. */
  models?: AgentModel[]
  /** Called when a job is queued. Reject to keep the text and show an error. */
  onStart?: (request: StartRequest) => void | Promise<void>
  /** Called to send a ready job to an arbiter. Resolve with the ticket number. Without it the preview simulates ticket 539 onwards. */
  onCreatePullRequest?: (task: AgentTask) => { number: number } | Promise<{ number: number }>
  /** Called when an active job is cancelled. */
  onCancel?: (task: AgentTask) => void
  /** Called when a failed or cancelled job is retried. */
  onRetry?: (task: AgentTask) => void
  /** Called when a finished job is archived. */
  onArchive?: (task: AgentTask) => void
  /** The view shown first. */
  defaultFilter?: TaskFilter
  /** Class on the root element. */
  className?: string
}

/** The federation's pairing desk: a compact job list with an inspector beside it. Queue a job for a tournament section, watch it move from waiting to ready, then send it to an arbiter. Simulated unless callbacks are given. */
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
  const [branch, setBranch] = useState(repo?.defaultBranch ?? 'Main event')
  const [model, setModel] = useState(models[0]?.id ?? '')
  const [error, setError] = useState('')
  const [note, setNote] = useState('')
  const [fresh, setFresh] = useState<string | null>(null)
  const [creating, setCreating] = useState<string[]>([])
  const [undo, setUndo] = useState<{ task: AgentTask; index: number } | null>(null)
  const nextId = useRef(initial.length + 1)
  const nextPr = useRef(539)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])
  const undoTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(undoTimer.current), [])

  const anyActive = tasks.some(isActive)
  useInterval(() => {
    setTasks((all) => all.map((t) => {
      if (!isActive(t)) return t
      const elapsed = t.elapsed + 1
      const tick = t.steps ? t.steps.length : 0
      if (t.status === 'running' && tick >= script.length) {
        const n = 20 + t.title.length
        const d = 4 + (t.title.length % 9)
        return { ...t, status: 'ready', elapsed, step: undefined, steps: script.map((text, i) => ({ text, seconds: 2 + i })), add: n, del: d, fileCount: 3, checks: true }
      }
      if (t.status === 'queued') return { ...t, status: 'setting-up', elapsed }
      if (t.status === 'setting-up') return { ...t, status: 'running', elapsed, step: script[0], steps: [] }
      const steps = [...(t.steps ?? []), { text: script[tick], seconds: 2 + tick }]
      return { ...t, elapsed, steps, step: script[Math.min(steps.length, script.length - 1)] }
    }))
  }, anyActive ? 1000 : null)

  const counts = {
    all: tasks.length,
    running: tasks.filter(isActive).length,
    review: tasks.filter((t) => t.status === 'ready').length,
    merged: tasks.filter((t) => t.status === 'merged').length,
  }
  const visible = tasks.filter((t) => (filter === 'all' ? true : filter === 'running' ? isActive(t) : filter === 'review' ? t.status === 'ready' : t.status === 'merged'))
  const sel = visible.find((t) => t.id === open) ?? visible[0]
  const modelOf = (id: string) => models.find((m) => m.id === id)

  const start = async () => {
    const text = prompt.trim()
    if (!text) return
    setError('')
    try {
      await onStart?.({ prompt: text, repo: repoName, branch, model })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The job could not be queued.')
      return
    }
    const id = `task-${nextId.current++}`
    setTasks((all) => [{ id, title: text, repo: repoName, branch, model, status: 'queued', elapsed: 0 }, ...all])
    setFresh(id)
    setOpen(id)
    later(() => setFresh((f) => (f === id ? null : f)), 1400)
    setPrompt('')
    setFilter((f) => (f === 'merged' ? 'all' : f))
    setNote(`Queued: ${text}. The preview simulates this job.`)
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void start() }
  }

  const patch = (id: string, p: Partial<AgentTask>) => setTasks((all) => all.map((t) => (t.id === id ? { ...t, ...p } : t)))

  const createPr = async (t: AgentTask) => {
    setCreating((c) => [...c, t.id])
    try {
      const result = onCreatePullRequest ? await onCreatePullRequest(t) : await new Promise<{ number: number }>((resolve) => later(() => resolve({ number: nextPr.current++ }), 900))
      patch(t.id, { pullRequest: result.number })
      setNote(`Review ticket ${result.number} opened for ${t.title}. The preview simulates this.`)
    } catch {
      setNote(`Could not send ${t.title} for review. Try again.`)
    } finally {
      setCreating((c) => c.filter((x) => x !== t.id))
    }
  }

  const cancel = (t: AgentTask) => { onCancel?.(t); patch(t.id, { status: 'cancelled', step: undefined }); setNote(`Cancelled ${t.title}`) }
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
  }

  const filters: { id: TaskFilter; label: string }[] = [{ id: 'all', label: 'All jobs' }, { id: 'running', label: 'Active' }, { id: 'review', label: 'To review' }, { id: 'merged', label: 'Published' }]
  const moveFilter = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = filters.findIndex((f) => f.id === filter)
    const next = e.key === 'ArrowRight' || e.key === 'ArrowDown'
    const prev = e.key === 'ArrowLeft' || e.key === 'ArrowUp'
    const to = next ? (at + 1) % filters.length : prev ? (at + filters.length - 1) % filters.length : e.key === 'Home' ? 0 : e.key === 'End' ? filters.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    setFilter(filters[to].id)
    const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')
    buttons?.[to]?.focus()
  }
  const moveRow = (e: KeyboardEvent<HTMLButtonElement>) => {
    const dir = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const rows = Array.from(list.current?.querySelectorAll<HTMLButtonElement>('button[data-row]') ?? [])
    const at = rows.indexOf(e.currentTarget)
    rows[Math.min(rows.length - 1, Math.max(0, at + dir))]?.focus()
  }

  const inspector = (t: AgentTask) => {
    const m = modelOf(t.model)
    const stat = totals(t)
    const steps = t.steps ?? (isDone(t) && t.status !== 'failed' && t.status !== 'cancelled' ? fallbackSteps(t) : [])
    const files: AgentTaskFile[] = t.files ?? (stat.count ? Array.from({ length: Math.min(stat.count, 3) }, (_, i): AgentTaskFile => ({ path: ['rounds/', 'ratings/', 'notes/'][i] + ['pairings.csv', 'results.csv', 'arbiter-notes.md'][i], add: Math.round((stat.add ?? 0) / 3), del: Math.round((stat.del ?? 0) / 3) })) : [])
    const pending = creating.includes(t.id)
    const finished = isDone(t)
    const succeeded = finished && t.status !== 'failed' && t.status !== 'cancelled'
    return (
      <>
        <header className={s.inspHead}>
          <h4 className={s.inspTitle}>{t.title}</h4>
          <div className={s.inspMeta}>
            <StatusChip status={t.status} />
            <span className={s.time}><span className={s.srOnly}>{isActive(t) ? `Running for ${spoken(t.elapsed)}` : spoken(t.elapsed)}</span><span aria-hidden="true">{clock(t.elapsed)}</span></span>
            {m && <span className={s.metaItem}><Art svg={pieceFor(m.id)} className={s.glyph} />{m.name}</span>}
          </div>
          {t.status === 'failed' && <p className={s.fact}>{t.error}</p>}
          {t.status === 'cancelled' && <p className={s.fact}>Cancelled before it finished</p>}
          {isActive(t) && <p className={s.live}><Shimmer>{t.step ?? (t.status === 'queued' ? 'Waiting for a free assistant' : 'Preparing the entry list')}</Shimmer></p>}
          {stat.add !== undefined && stat.del !== undefined && succeeded && (
            <p className={s.stat} role="img" aria-label={`${stat.add} rows added, ${stat.del} removed, ${stat.count ?? 0} files changed${t.checks ? ', checks passed' : ''}`}>
              <span className={s.add} aria-hidden="true">+{stat.add}</span>
              <span className={s.del} aria-hidden="true">−{stat.del}</span>
              <DiffBar add={stat.add} del={stat.del} />
              <span className={s.fact} aria-hidden="true">{stat.count} files</span>
              {t.checks && <span className={s.checks} aria-hidden="true"><ShieldCheck />Rules passed</span>}
            </p>
          )}
        </header>

        <div className={s.actions}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={`${t.status}-${t.pullRequest ?? 0}-${pending}`} className={s.actionGroup} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
              {t.status === 'ready' && !t.pullRequest && (
                <Button type="button" variant="primary" size="sm" className={s.primary} disabled={pending} onClick={() => void createPr(t)}>
                  {pending ? <LoaderCircle className={s.spin} aria-hidden="true" /> : <Send aria-hidden="true" />}
                  {pending ? 'Sending' : 'Send for review'}
                </Button>
              )}
              {(t.status === 'ready' || t.status === 'merged') && t.pullRequest && (
                <span className={s.ticket}>Ticket {t.pullRequest}{t.status === 'ready' ? ' open' : ' closed'}</span>
              )}
              {(t.status === 'failed' || t.status === 'cancelled') && (
                <Button type="button" variant="secondary" size="sm" className={s.outline} onClick={() => retry(t)}><RotateCw aria-hidden="true" />Retry</Button>
              )}
              {isActive(t) && <Button type="button" variant="secondary" size="sm" className={s.outline} onClick={() => cancel(t)}><X aria-hidden="true" />Cancel</Button>}
            </motion.span>
          </AnimatePresence>
          {finished && <Button type="button" variant="secondary" size="sm" className={s.outline} aria-label={`Archive ${t.title}`} onClick={() => archive(t)}><Archive aria-hidden="true" />Archive</Button>}
        </div>

        <div className={s.col}>
          <h5 className={s.colTitle}>Steps taken</h5>
          {steps.length || t.step ? (
            <ol className={s.steps}>
              {steps.map((st, i) => (
                <li key={i} className={s.step}><Check className={s.stepIcon} aria-hidden="true" /><span className={s.stepText}><span className={s.srOnly}>Done: </span>{st.text}</span><span className={s.stepTime}>{st.seconds}s</span></li>
              ))}
              {isActive(t) && t.step && <li className={s.step} aria-current="step"><LoaderCircle className={cx(s.stepIcon, s.spin)} aria-hidden="true" /><span className={s.stepText}><Shimmer>{t.step}</Shimmer></span></li>}
            </ol>
          ) : <p className={s.fact}>{t.status === 'failed' ? (t.error ?? 'The job failed.') : 'No steps yet.'}</p>}
        </div>
        <div className={s.col}>
          <h5 className={s.colTitle}>Changed records {files.length ? <span className={s.fact}>{stat.count ?? files.length}</span> : null}</h5>
          {files.length ? (
            <ul className={s.files}>
              {files.map((f) => (
                <li key={f.path} className={s.fileRow}>
                  {f.created ? <FilePlus2 className={s.fileIcon} data-created="true" aria-hidden="true" /> : <FilePen className={s.fileIcon} aria-hidden="true" />}
                  <PathLabel path={f.path} />
                  <span className={s.fileStat}><span className={s.add}>+{f.add}</span> <span className={s.del}>−{f.del}</span></span>
                </li>
              ))}
            </ul>
          ) : <p className={s.fact}>No records changed yet.</p>}
        </div>
      </>
    )
  }

  return (
    <section className={cx(s.root, className)} data-house aria-label="Pairing desk jobs">
      <header className={s.head}>
        <h3 className={s.heading}>Pairing desk</h3>
        <div className={s.filters} role="radiogroup" aria-label="Filter jobs">
          <ElasticIndicator selector='[aria-checked="true"]' className={s.filterMark} />
          {filters.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} tabIndex={filter === f.id ? 0 : -1} className={s.filter} data-active={filter === f.id} onClick={() => setFilter(f.id)} onKeyDown={moveFilter}>
              <span className={s.filterLabel}>{f.label}</span>
              <span className={s.count}><Roll value={counts[f.id]} /></span>
            </button>
          ))}
        </div>
        <span className={s.headNote}>Sample jobs, simulated</span>
      </header>

      <div className={s.body}>
        <div className={s.main}>
          <ul className={s.list} ref={list} aria-label="Jobs">
            <GlideHighlight hover="[data-glide-row]" className={s.glide} />
            <AnimatePresence initial={false}>
              {visible.map((t) => {
                const m = modelOf(t.model)
                const picked = sel?.id === t.id
                return (
                  <motion.li key={t.id} className={cx(s.item, fresh === t.id && s.fresh)} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                    <button type="button" data-row data-glide-row="" className={s.pick} data-picked={picked} aria-current={picked ? 'true' : undefined} aria-controls={`${uid}-insp`} onClick={() => setOpen(t.id)} onKeyDown={moveRow}>
                      <span className={s.title}>{t.title}</span>
                      <span className={s.meta}>
                        <span className={s.metaItem}><Art svg={boardMark} className={s.glyph} /><span className={s.truncate}>{t.repo}</span></span>
                        <span className={s.metaItem}><span className={s.truncate}>{t.branch}</span></span>
                        {m && <span className={s.metaItem}>{m.name}</span>}
                      </span>
                      <span className={s.rowState}>
                        <StatusChip status={t.status} />
                        <span className={s.time}>{clock(t.elapsed)}</span>
                        {isActive(t) && <span className={s.live}><Shimmer>{t.step ?? (t.status === 'queued' ? 'Waiting for a free assistant' : 'Preparing the entry list')}</Shimmer></span>}
                        {t.status === 'failed' && <span className={s.fact}>{t.error}</span>}
                        {t.pullRequest && <span className={s.fact}>Ticket {t.pullRequest}</span>}
                      </span>
                    </button>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
          {!visible.length && (
            <div className={s.empty}>
              <Art svg={emptyDesk} className={s.emptyArt} />
              <p className={s.emptyText}><AlertCircle aria-hidden="true" />No jobs in this view.</p>
            </div>
          )}
          {undo && (
            <p className={s.undo}>Archived. <Button type="button" variant="ghost" size="xs" className={s.link} onClick={restore}>Undo</Button></p>
          )}
        </div>

        <aside id={`${uid}-insp`} className={s.inspector} aria-label="Job details">
          <AnimatePresence mode="wait" initial={false}>
            {sel ? (
              <motion.div key={sel.id} className={s.inspBody} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                {inspector(sel)}
              </motion.div>
            ) : (
              <motion.p key="none" className={s.fact} initial={false} animate={{ opacity: 1 }}>Pick a job to see its steps and changes.</motion.p>
            )}
          </AnimatePresence>
        </aside>
      </div>

      <form className={s.composer} onSubmit={(e) => { e.preventDefault(); void start() }}>
        <label className={s.composerLabel} htmlFor={`${uid}-prompt`}>New job</label>
        <textarea id={`${uid}-prompt`} className={s.prompt} placeholder="Describe the job, for example: draw round 7 for the juniors section" rows={2} value={prompt} onChange={(e) => { setPrompt(e.target.value); if (error) setError('') }} onKeyDown={onKey} />
        <div className={s.fields}>
          <div className={s.field}>
            <Select label="Tournament" value={repoName} onValueChange={(next) => { setRepoName(next); setBranch(repositories.find((r) => r.name === next)?.defaultBranch ?? 'Main event') }} options={repositories.map((r) => ({ value: r.name, label: r.name }))} />
          </div>
          <div className={s.field}>
            <Select label="Section" value={branch} onValueChange={setBranch} options={(repo?.branches ?? ['Main event']).map((b) => ({ value: b, label: b }))} />
          </div>
          <div className={s.field}>
            <Select label="Assistant" value={model} onValueChange={setModel} options={models.map((m) => ({ value: m.id, label: m.name }))} />
          </div>
          <div className={s.composerEnd}>
            <span className={s.hint} aria-hidden="true"><kbd>Control</kbd><kbd>Return</kbd></span>
            <Button variant="primary" size="sm" type="submit" className={s.start} disabled={!prompt.trim()}>Queue job</Button>
          </div>
        </div>
        {error && <p className={s.error} role="alert">{error}</p>}
      </form>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
