'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AlertCircle, Archive, Check, ChevronDown, Clock, GitBranch, GitMerge, GitPullRequest, LoaderCircle, RotateCw, ShieldCheck, X, FilePen, FilePlus2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { BrandMark, ProviderMark, Roll, Shimmer, type Provider } from './agent-approvals-marks'
import s from './task-queue.module.css'

export type AgentTaskStatus = 'queued' | 'setting-up' | 'running' | 'ready' | 'merged' | 'failed' | 'cancelled'
export type TaskFilter = 'all' | 'running' | 'review' | 'merged'

export interface AgentTaskFile {
  /** Repository path. The directory is muted and the file name emphasised. */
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
  repo: string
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
  { id: 'opus-5-5', name: 'Opus 5.5', provider: 'anthropic' },
  { id: 'sonnet-5-5', name: 'Sonnet 5.5', provider: 'anthropic' },
  { id: 'gpt-6-1-sol', name: 'GPT-6.1 Sol', provider: 'openai' },
  { id: 'gemini-4-argon', name: 'Gemini 4 Argon', provider: 'google' },
]

export const sampleRepositories: Repository[] = [
  { name: 'arc-ui/web', branches: ['main', 'develop'], defaultBranch: 'main' },
  { name: 'arc-ui/api', branches: ['main', 'staging'], defaultBranch: 'main' },
  { name: 'arc-ui/billing', branches: ['main'], defaultBranch: 'main' },
]

const flakySteps: AgentTaskStep[] = [
  { text: 'Cloned arc-ui/web at main', seconds: 4 },
  { text: 'Installed dependencies with pnpm', seconds: 38 },
  { text: 'Searched for waitForPayment', seconds: 2 },
  { text: 'Read src/checkout/payment.ts', seconds: 6 },
  { text: 'Read src/checkout/payment.test.ts', seconds: 1 },
  { text: 'Replaced the fixed timeout with a polled assertion', seconds: 2 },
  { text: 'Ran the checkout tests 20 times, all passed', seconds: 1 },
  { text: 'Ran pnpm lint and typecheck', seconds: 2 },
]

const flakyFiles: AgentTaskFile[] = [
  { path: 'src/checkout/payment.test.ts', add: 14, del: 9 },
  { path: 'src/test/wait-for.ts', add: 19, del: 0, created: true },
  { path: 'vitest.config.ts', add: 1, del: 1 },
]

/** Sample tasks that render the reference state: three ready, one failed and one merged. */
export const sampleTasks: AgentTask[] = [
  { id: 'task-1', title: 'Fix the flaky checkout test in CI', repo: 'arc-ui/web', branch: 'fix/flaky-checkout-test', model: 'opus-5-5', status: 'ready', elapsed: 117, steps: flakySteps, files: flakyFiles, add: 34, del: 10, fileCount: 3, checks: true },
  { id: 'task-2', title: 'Add rate limiting to the public API', repo: 'arc-ui/api', branch: 'feat/api-rate-limit', model: 'sonnet-5-5', status: 'ready', elapsed: 400, add: 125, del: 18, fileCount: 7, checks: true },
  { id: 'task-3', title: 'Upgrade zod to v4 and fix the schema types', repo: 'arc-ui/web', branch: 'chore/zod-v4', model: 'gpt-6-1-sol', status: 'ready', elapsed: 860, add: 218, del: 222, fileCount: 8, checks: true, pullRequest: 479 },
  { id: 'task-4', title: 'Retry failed webhook deliveries with backoff', repo: 'arc-ui/billing', branch: 'feat/webhook-backoff', model: 'gemini-4-argon', status: 'failed', elapsed: 410, error: '2 of 148 tests failed in packages/webhooks' },
  { id: 'task-5', title: 'Remove the deprecated invoices v1 endpoint', repo: 'arc-ui/api', branch: 'chore/remove-invoices-v1', model: 'opus-5-5', status: 'merged', elapsed: 540, add: 12, del: 627, fileCount: 5, checks: true, pullRequest: 476 },
]

const script = ['Cloned the repository', 'Installed dependencies', 'Read the relevant files', 'Edited the code', 'Ran the tests']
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
const statusLabel: Record<AgentTaskStatus, string> = { queued: 'Queued', 'setting-up': 'Setting up', running: 'Running', ready: 'Ready', merged: 'Merged', failed: 'Failed', cancelled: 'Cancelled' }

function totals(t: AgentTask) {
  const files = t.files
  return {
    add: t.add ?? files?.reduce((a, f) => a + f.add, 0),
    del: t.del ?? files?.reduce((a, f) => a + f.del, 0),
    count: t.fileCount ?? files?.length,
  }
}

function fallbackSteps(t: AgentTask): AgentTaskStep[] {
  return script.map((text, i) => ({ text: i === 0 ? `Cloned ${t.repo} at main` : text, seconds: 2 + i * 3 }))
}

function Reveal({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} className={s.reveal} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

type ChipProps = { label: string; icon: ReactNode; value: string; options: { value: string; label: string; icon?: ReactNode }[]; onChange: (value: string) => void }

/** A rounded chip that opens a radio menu. */
function Chip({ label, icon, value, options, onChange }: ChipProps) {
  const current = options.find((o) => o.value === value)
  return (
    <Menu.Root>
      <Menu.Trigger className={s.chip} aria-label={`${label}: ${current?.label ?? value}`}>
        {icon}
        <span className={s.chipText}>{current?.label ?? value}</span>
        <ChevronDown className={s.chev} aria-hidden="true" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className={s.menu} align="start" sideOffset={6}>
          <Menu.RadioGroup value={value} onValueChange={onChange}>
            {options.map((o) => (
              <Menu.RadioItem key={o.value} value={o.value} className={s.menuItem}>
                {o.icon}
                <span className={s.menuText}>{o.label}</span>
                <Menu.ItemIndicator className={s.menuCheck}><Check aria-hidden="true" /></Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  )
}

function StatusChip({ status }: { status: AgentTaskStatus }) {
  const icon =
    status === 'ready' ? <Check aria-hidden="true" /> :
    status === 'failed' ? <X aria-hidden="true" /> :
    status === 'merged' ? <GitMerge aria-hidden="true" /> :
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
  /** The tasks to start with, newest first. The block simulates their progress. */
  tasks?: AgentTask[]
  /** Repositories offered in the composer. Picking one resets the branch to its default. */
  repositories?: Repository[]
  /** Models offered in the composer. The first is the default. */
  models?: AgentModel[]
  /** Called when a task starts. Reject to keep the prompt and show an error. */
  onStart?: (request: StartRequest) => void | Promise<void>
  /** Called to open a pull request. Resolve with its number. Without it the preview simulates PR #482 onwards. */
  onCreatePullRequest?: (task: AgentTask) => { number: number } | Promise<{ number: number }>
  /** Called when a running task is cancelled. */
  onCancel?: (task: AgentTask) => void
  /** Called when a failed or cancelled task is retried. */
  onRetry?: (task: AgentTask) => void
  /** Called when a finished task is archived. */
  onArchive?: (task: AgentTask) => void
  /** The filter shown first. */
  defaultFilter?: TaskFilter
  /** Class on the root element. */
  className?: string
}

/** Background coding tasks: start one on a repository and branch, watch it move from queued to ready, open a pull request. Simulated unless callbacks are given. */
export function TaskQueue({ tasks: initial = sampleTasks, repositories = sampleRepositories, models = sampleModels, onStart, onCreatePullRequest, onCancel, onRetry, onArchive, defaultFilter = 'all', className }: TaskQueueProps) {
  const reduced = useReducedMotion()
  const uid = useId()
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
  const nextPr = useRef(482)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => timers.current.forEach((id) => window.clearTimeout(id)), [])
  const undoTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(undoTimer.current), [])

  const anyActive = tasks.some(isActive)
  useInterval(() => {
    setTasks((list) => list.map((t) => {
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
  const modelOf = (id: string) => models.find((m) => m.id === id)

  const start = async () => {
    const text = prompt.trim()
    if (!text) return
    setError('')
    try {
      await onStart?.({ prompt: text, repo: repoName, branch, model })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The task could not be started.')
      return
    }
    const id = `task-${nextId.current++}`
    const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)
    setTasks((list) => [{ id, title: text, repo: repoName, branch: `feat/${slug || 'task'}`, model, status: 'queued', elapsed: 0 }, ...list])
    setFresh(id)
    later(() => setFresh((f) => (f === id ? null : f)), 1400)
    setPrompt('')
    setFilter((f) => (f === 'merged' ? 'all' : f))
    setNote(`Started: ${text}. The preview simulates this run.`)
  }

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void start() }
  }

  const patch = (id: string, p: Partial<AgentTask>) => setTasks((list) => list.map((t) => (t.id === id ? { ...t, ...p } : t)))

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

  const cancel = (t: AgentTask) => { onCancel?.(t); patch(t.id, { status: 'cancelled', step: undefined }); setNote(`Cancelled ${t.title}`) }
  const retry = (t: AgentTask) => { onRetry?.(t); patch(t.id, { status: 'queued', elapsed: 0, error: undefined, steps: undefined, step: undefined }); setNote(`Retrying ${t.title}`) }
  const archive = (t: AgentTask) => {
    const index = tasks.findIndex((x) => x.id === t.id)
    onArchive?.(t)
    setTasks((list) => list.filter((x) => x.id !== t.id))
    setUndo({ task: t, index })
    setNote(`Archived ${t.title}`)
    window.clearTimeout(undoTimer.current)
    undoTimer.current = window.setTimeout(() => setUndo(null), 6000)
  }
  const restore = () => {
    if (!undo) return
    const { task, index } = undo
    setTasks((list) => [...list.slice(0, index), task, ...list.slice(index)])
    setUndo(null)
    setNote(`Restored ${task.title}`)
  }

  const filters: { id: TaskFilter; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'running', label: 'Running' }, { id: 'review', label: 'Review' }, { id: 'merged', label: 'Merged' }]
  const moveFilter = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = filters.findIndex((f) => f.id === filter)
    const to = e.key === 'ArrowRight' ? (at + 1) % filters.length : e.key === 'ArrowLeft' ? (at + filters.length - 1) % filters.length : e.key === 'Home' ? 0 : e.key === 'End' ? filters.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    setFilter(filters[to].id)
    const buttons = e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('button')
    buttons?.[to]?.focus()
  }

  return (
    <section className={cx(s.root, className)} aria-label="Agent tasks">
      <form className={s.composer} onSubmit={(e) => { e.preventDefault(); void start() }}>
        <textarea className={s.prompt} aria-label="Describe a task" placeholder="Describe a task" rows={1} value={prompt} onChange={(e) => { setPrompt(e.target.value); if (error) setError('') }} onKeyDown={onKey} />
        <div className={s.composerRow}>
          <div className={s.chips}>
            <Chip label="Repository" icon={<BrandMark brand="github" size="md" />} value={repoName} options={repositories.map((r) => ({ value: r.name, label: r.name }))} onChange={(v) => { setRepoName(v); setBranch(repositories.find((r) => r.name === v)?.defaultBranch ?? 'main') }} />
            <Chip label="Branch" icon={<GitBranch className={s.chipIcon} aria-hidden="true" />} value={branch} options={(repo?.branches ?? ['main']).map((b) => ({ value: b, label: b }))} onChange={setBranch} />
            <Chip label="Model" icon={<ProviderMark provider={modelOf(model)?.provider ?? 'other'} />} value={model} options={models.map((m) => ({ value: m.id, label: m.name, icon: <ProviderMark provider={m.provider} /> }))} onChange={setModel} />
          </div>
          <div className={s.composerEnd}>
            <span className={s.hint} aria-hidden="true"><kbd>Ctrl</kbd><kbd>Enter</kbd></span>
            <button type="submit" className={s.start} disabled={!prompt.trim()}>Start</button>
          </div>
        </div>
        {error && <p className={s.error} role="alert">{error}</p>}
      </form>

      <div className={s.tabs} role="radiogroup" aria-label="Filter tasks">
        {filters.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} tabIndex={filter === f.id ? 0 : -1} className={s.tab} data-active={filter === f.id} onClick={() => setFilter(f.id)} onKeyDown={moveFilter}>
            {filter === f.id && <motion.span layoutId={`${uid}-tab`} className={s.tabBg} transition={reduced ? transitions.instant : transitions.morph} />}
            <span className={s.tabLabel}>{f.label}</span>
            <span className={s.count}><Roll value={counts[f.id]} /></span>
          </button>
        ))}
      </div>

      <ul className={s.list}>
        <AnimatePresence initial={false}>
          {visible.map((t) => {
            const m = modelOf(t.model)
            const stat = totals(t)
            const isOpen = open === t.id
            const detailId = `${uid}-${t.id}`
            const steps = t.steps ?? (isDone(t) && t.status !== 'failed' && t.status !== 'cancelled' ? fallbackSteps(t) : [])
            const files: AgentTaskFile[] = t.files ?? (stat.count ? Array.from({ length: Math.min(stat.count, 3) }, (_, i): AgentTaskFile => ({ path: ['src/', 'src/lib/', 'tests/'][i] + ['index.ts', 'helpers.ts', 'index.test.ts'][i], add: Math.round((stat.add ?? 0) / 3), del: Math.round((stat.del ?? 0) / 3) })) : [])
            const pending = creating.includes(t.id)
            const finished = isDone(t)
            return (
              <motion.li key={t.id} className={cx(s.item, fresh === t.id && s.fresh)} data-open={isOpen} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                <div className={s.card}>
                  <button type="button" className={s.titleRow} aria-expanded={isOpen} aria-controls={detailId} onClick={() => setOpen(isOpen ? null : t.id)}>
                    <span className={s.title}>{t.title}</span>
                    <span className={s.time} aria-label={isActive(t) ? `Running for ${spoken(t.elapsed)}` : spoken(t.elapsed)}>
                      <span aria-hidden="true">{clock(t.elapsed)}</span>
                      <ChevronDown className={s.timeChev} data-open={isOpen} aria-hidden="true" />
                    </span>
                  </button>
                  <div className={s.meta}>
                    <span className={s.metaItem}><BrandMark brand="github" size="sm" />{t.repo}</span>
                    <span className={cx(s.metaItem, s.branch)}><GitBranch className={s.metaIcon} aria-hidden="true" /><span className={s.truncate}>{t.branch}</span></span>
                    {m && <span className={s.metaItem}><ProviderMark provider={m.provider} size="sm" />{m.name}</span>}
                  </div>
                  <div className={s.state}>
                    <StatusChip status={t.status} />
                    {isActive(t) && <span className={s.live}><Shimmer>{t.step ?? (t.status === 'queued' ? 'Waiting for a runner' : 'Setting up the environment')}</Shimmer></span>}
                    {t.status === 'failed' && <span className={s.fact}>{t.error}</span>}
                    {t.status === 'cancelled' && <span className={s.fact}>Cancelled before it finished</span>}
                    {stat.add !== undefined && stat.del !== undefined && finished && t.status !== 'failed' && t.status !== 'cancelled' && (
                      <>
                        <span className={s.stat} role="img" aria-label={`${stat.add} lines added, ${stat.del} removed, ${stat.count ?? 0} files changed`}>
                          <span className={s.add} aria-hidden="true">+{stat.add}</span>
                          <span className={s.del} aria-hidden="true">−{stat.del}</span>
                          <DiffBar add={stat.add} del={stat.del} />
                          <span className={s.fact} aria-hidden="true">{stat.count} files</span>
                        </span>
                        {t.checks && <span className={s.checks}><ShieldCheck aria-hidden="true" />Checks passed</span>}
                      </>
                    )}
                    <div className={s.actions}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.span key={`${t.status}-${t.pullRequest ?? 0}-${pending}`} className={s.actionGroup} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                          {t.status === 'ready' && !t.pullRequest && (
                            <button type="button" className={s.primary} disabled={pending} onClick={() => void createPr(t)}>
                              {pending ? <LoaderCircle className={s.spin} aria-hidden="true" /> : <GitPullRequest aria-hidden="true" />}
                              {pending ? 'Creating' : 'Create pull request'}
                            </button>
                          )}
                          {(t.status === 'ready' || t.status === 'merged') && t.pullRequest && (
                            <span className={s.pr}><BrandMark brand="github" size="md" />PR #{t.pullRequest}{t.status === 'ready' ? ' open' : ''}</span>
                          )}
                          {(t.status === 'failed' || t.status === 'cancelled') && (
                            <button type="button" className={s.outline} onClick={() => retry(t)}><RotateCw aria-hidden="true" />Retry</button>
                          )}
                          {isActive(t) && <button type="button" className={s.outline} onClick={() => cancel(t)}><X aria-hidden="true" />Cancel</button>}
                        </motion.span>
                      </AnimatePresence>
                      {finished && <button type="button" className={s.icon} aria-label={`Archive ${t.title}`} onClick={() => archive(t)}><Archive aria-hidden="true" /></button>}
                    </div>
                  </div>
                  <Reveal open={isOpen} id={detailId}>
                    <div className={s.details}>
                      <div className={s.col}>
                        <h4 className={s.colTitle}>Steps</h4>
                        {steps.length || t.step ? (
                          <ol className={s.steps}>
                            {steps.map((st, i) => (
                              <li key={i} className={s.step}><Check className={s.stepIcon} aria-hidden="true" /><span className={s.stepText}><span className={s.srOnly}>Done: </span>{st.text}</span><span className={s.stepTime}>{st.seconds}s</span></li>
                            ))}
                            {isActive(t) && t.step && <li className={s.step} aria-current="step"><LoaderCircle className={cx(s.stepIcon, s.spin)} aria-hidden="true" /><span className={s.stepText}><Shimmer>{t.step}</Shimmer></span></li>}
                          </ol>
                        ) : <p className={s.fact}>{t.status === 'failed' ? (t.error ?? 'The run failed.') : 'No steps yet.'}</p>}
                      </div>
                      <div className={s.col}>
                        <h4 className={s.colTitle}>Changed files <span className={s.fact}>{files.length ? stat.count ?? files.length : ''}</span></h4>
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
                        ) : <p className={s.fact}>No files changed yet.</p>}
                      </div>
                    </div>
                  </Reveal>
                </div>
              </motion.li>
            )
          })}
        </AnimatePresence>
      </ul>
      {!visible.length && <p className={s.empty}><AlertCircle aria-hidden="true" />No tasks in this view.</p>}
      {undo && (
        <p className={s.undo}>Archived. <button type="button" className={s.link} onClick={restore}>Undo</button></p>
      )}
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
