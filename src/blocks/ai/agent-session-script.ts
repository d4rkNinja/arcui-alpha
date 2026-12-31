import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

/** Types, sample script and the simulation hook behind the agent session card. */
export type StepMark = 'think' | 'read' | 'search' | 'edit' | 'terminal' | 'review' | 'npm' | 'typescript' | 'github'
export type StepStatus = 'running' | 'done' | 'waiting' | 'rejected'
export interface DiffLine { type: 'add' | 'del' | 'ctx'; old?: number; new?: number; text: string }
export interface ChangedFile { path: string; status: 'modified' | 'added'; lines: DiffLine[] }
export interface ProposedChange { id: string; summary: string; files: ChangedFile[]; outcome: string }
export interface RunStep {
  id: string
  mark: StepMark
  verb: string
  target?: string
  doneVerb: string
  doneTarget?: string
  status: StepStatus
  /** Time the step took, once finished. */
  durationMs?: number
  progress?: { value: number; total: number }
  io?: { input: string; output: string }
  /** An approval step carries the change to review. */
  change?: ProposedChange
  /** The note a person left when they sent a change back. */
  note?: string
}
export interface RunResult { summary: string; files: Array<{ path: string; additions: number; deletions: number }>; tests: string; checks: string[] }
export interface AgentRunState { status: 'working' | 'paused' | 'waiting' | 'done' | 'stopped'; elapsedMs: number; steps: RunStep[]; result?: RunResult }
export interface PullRequest { number: number; url: string }
export interface ScriptStep {
  id: string
  mark: StepMark
  verb: string
  target?: string
  doneVerb: string
  doneTarget?: string
  /** How long the step works, in milliseconds. */
  ms: number
  io?: { input: string; output: string }
  progressTotal?: number
  /** Makes this an approval step. */
  change?: ProposedChange
  /** Shown after the first rejection. */
  revised?: ProposedChange
}
export interface RunScript { steps: ScriptStep[]; result: RunResult }
export interface Decision { approved: boolean; note?: string }

const add = (n: number, text: string): DiffLine => ({ type: 'add', new: n, text })
const ctx = (o: number, n: number, text: string): DiffLine => ({ type: 'ctx', old: o, new: n, text })

const limitLines = (withHeader: boolean): DiffLine[] => [
  add(1, "import { redis } from '../lib/redis'"),
  add(2, ''),
  add(3, 'const LIMIT = 100'),
  add(4, ''),
  add(5, 'export async function rateLimit(key: string) {'),
  add(6, "  const used = await redis.incr(`rate:${key}`)"),
  add(7, "  if (used === 1) await redis.expire(`rate:${key}`, 60)"),
  add(8, withHeader ? '  return { allowed: used <= LIMIT, remaining: Math.max(0, LIMIT - used) }' : '  return { allowed: used <= LIMIT }'),
  add(9, '}'),
]
const routeLines = (withHeader: boolean): DiffLine[] => [
  ctx(11, 11, "import { apiKey } from '../auth/api-key'"),
  add(12, "import { rateLimit } from './rate-limit'"),
  ctx(12, 13, ''),
  ctx(13, 14, 'api.use(apiKey)'),
  add(15, 'api.use(async (req, res, next) => {'),
  add(16, '  const limit = await rateLimit(req.apiKey)'),
  ...(withHeader ? [add(17, "  res.set('RateLimit-Remaining', String(limit.remaining))")] : []),
  add(withHeader ? 18 : 17, "  if (!limit.allowed) return res.status(429).set('Retry-After', '60').end()"),
  add(withHeader ? 19 : 18, '  next()'),
  add(withHeader ? 20 : 19, '})'),
]
const change = (withHeader: boolean): ProposedChange => ({
  id: withHeader ? 'change-2' : 'change-1',
  summary: withHeader ? 'Limit each API key and report how many requests are left' : 'Limit each API key to 100 requests a minute',
  files: [
    { path: 'src/api/rate-limit.ts', status: 'added', lines: limitLines(withHeader) },
    { path: 'src/api/routes.ts', status: 'modified', lines: routeLines(withHeader) },
  ],
  outcome: 'changes to 2 files',
})

/** The simulated run. The first five steps are done by 4 seconds, which is where the card starts. */
export const SAMPLE_SCRIPT: RunScript = {
  steps: [
    { id: 'plan', mark: 'think', verb: 'Planning', target: 'the change', doneVerb: 'Planned', doneTarget: 'the change', ms: 600, io: { input: 'Add rate limiting to the public API', output: 'Find the router, see how API keys are read, add a limit before the handlers.' } },
    { id: 'routes', mark: 'read', verb: 'Reading', target: 'src/api/routes.ts', doneVerb: 'Read', doneTarget: 'src/api/routes.ts', ms: 900, io: { input: 'read_file src/api/routes.ts', output: '64 lines. Every public request goes through one router behind the API key check.' } },
    { id: 'search-mw', mark: 'search', verb: 'Searching for', target: 'rate limit middleware', doneVerb: 'Searched for', doneTarget: 'rate limit middleware', ms: 1000, io: { input: 'grep -ri "rate.?limit" src', output: 'No matches. Nothing limits a key today.' } },
    { id: 'pkg', mark: 'read', verb: 'Reading', target: 'package.json', doneVerb: 'Read', doneTarget: 'package.json', ms: 700, io: { input: 'read_file package.json', output: 'A Redis client is already installed.' } },
    { id: 'redis', mark: 'read', verb: 'Reading', target: 'src/lib/redis.ts', doneVerb: 'Read', doneTarget: 'src/lib/redis.ts', ms: 700, io: { input: 'read_file src/lib/redis.ts', output: 'Exports a connected client named redis.' } },
    { id: 'search-key', mark: 'search', verb: 'Searching for', target: 'the API key on requests', doneVerb: 'Searched for', doneTarget: 'the API key on requests', ms: 1600, io: { input: 'grep -rn "req.apiKey" src', output: 'req.apiKey is set in src/auth/api-key.ts.' } },
    { id: 'auth', mark: 'read', verb: 'Reading', target: 'src/auth/api-key.ts', doneVerb: 'Read', doneTarget: 'src/auth/api-key.ts', ms: 800, io: { input: 'read_file src/auth/api-key.ts', output: 'Keys are verified, then attached to the request.' } },
    { id: 'write-limiter', mark: 'edit', verb: 'Writing', target: 'src/api/rate-limit.ts', doneVerb: 'Wrote', doneTarget: 'src/api/rate-limit.ts', ms: 1400, io: { input: 'create_file src/api/rate-limit.ts', output: 'Counts requests per key in a 60 second window.' } },
    { id: 'edit-routes', mark: 'edit', verb: 'Editing', target: 'src/api/routes.ts', doneVerb: 'Edited', doneTarget: 'src/api/routes.ts', ms: 900, io: { input: 'edit_file src/api/routes.ts', output: 'Checks the limit after the key, answering 429 with Retry-After.' } },
    { id: 'tests', mark: 'npm', verb: 'Running tests', doneVerb: 'Ran tests,', doneTarget: '12 passed', ms: 2400, progressTotal: 12, io: { input: 'npm test -- api', output: 'Test files  3 passed (3)\n     Tests  12 passed (12)' } },
    { id: 'review', mark: 'review', verb: 'Preparing', target: 'changes to 2 files', doneVerb: 'Approved', doneTarget: 'changes to 2 files', ms: 0, change: change(false), revised: change(true), io: { input: 'propose_change', output: 'Held until someone approves or returns it. Nothing is saved yet.' } },
  ],
  result: {
    summary: 'Each API key can now make 100 requests a minute. Extra requests get a 429 with a Retry-After header, and all 12 tests pass.',
    files: [
      { path: 'src/api/rate-limit.ts', additions: 9, deletions: 0 },
      { path: 'src/api/routes.ts', additions: 6, deletions: 0 },
    ],
    tests: '12 tests passed',
    checks: ['Types passed', 'Lint passed'],
  },
}

const WRITE_MS = 700
const REVISE_MS = 1300
interface PlanItem { step: Omit<RunStep, 'status'>; start: number; end: number; kind: 'normal' | 'waiting' | 'approval' | 'rejected'; total?: number }
interface Plan { items: PlanItem[]; total: number; waitingAt: number | null; stopped: boolean }

const baseOf = (s: ScriptStep, id: string, c?: ProposedChange): Omit<RunStep, 'status'> => ({ id, mark: s.mark, verb: s.verb, target: s.target, doneVerb: s.doneVerb, doneTarget: s.doneTarget, io: s.io, change: c })

/** Lays the script out on a clock that only counts time the agent worked, given the decisions made so far. */
function buildPlan(script: RunScript, decisions: Decision[]): Plan {
  const items: PlanItem[] = []
  let t = 0
  let di = 0
  let waitingAt: number | null = null
  let stopped = false
  outer: for (const s of script.steps) {
    if (!s.change) {
      items.push({ step: baseOf(s, s.id), start: t, end: t + s.ms, kind: 'normal', total: s.progressTotal })
      t += s.ms
      continue
    }
    let current = s.change
    let revisions = 0
    for (;;) {
      const d = decisions[di]
      const id = revisions ? `${s.id}-${revisions}` : s.id
      if (!d) {
        items.push({ step: baseOf(s, id, current), start: t, end: t, kind: 'waiting' })
        waitingAt = t
        break outer
      }
      di++
      if (d.approved) {
        items.push({ step: baseOf(s, id, current), start: t, end: t + WRITE_MS, kind: 'approval' })
        t += WRITE_MS
        break
      }
      items.push({ step: { ...baseOf(s, id, current), note: d.note }, start: t, end: t, kind: 'rejected' })
      if (s.revised && revisions === 0) {
        revisions++
        current = s.revised
        items.push({ step: { id: `${id}-revise`, mark: 'think', verb: 'Revising', target: 'the change', doneVerb: 'Revised', doneTarget: 'the change', io: { input: d.note ?? 'Sent back', output: 'Adding the remaining request count as a response header.' } }, start: t, end: t + REVISE_MS, kind: 'normal' })
        t += REVISE_MS
        continue
      }
      stopped = true
      break outer
    }
  }
  return { items, total: t, waitingAt, stopped }
}

function derive(plan: Plan, script: RunScript, clock: number): AgentRunState {
  const steps: RunStep[] = []
  for (const it of plan.items) {
    if (it.start > clock) break
    const status: StepStatus = it.kind === 'waiting' ? 'waiting' : it.kind === 'rejected' ? 'rejected' : clock >= it.end ? 'done' : 'running'
    const span = Math.max(1, it.end - it.start)
    steps.push({
      ...it.step,
      status,
      durationMs: status === 'done' && it.kind === 'normal' ? it.end - it.start : undefined,
      progress: it.total ? { value: status === 'done' ? it.total : Math.round((it.total * (clock - it.start)) / span), total: it.total } : undefined,
    })
  }
  const cap = plan.waitingAt ?? plan.total
  const status: AgentRunState['status'] = plan.stopped && clock >= plan.total ? 'stopped' : plan.waitingAt !== null && clock >= plan.waitingAt ? 'waiting' : clock >= cap ? 'done' : 'working'
  return { status, elapsedMs: Math.min(clock, cap), steps, result: status === 'done' ? script.result : undefined }
}

export interface SimulatedRunOptions {
  /** Whether the clock may tick, for example only while the card is in view. */
  running?: boolean
  /** Begin the run as soon as the hook mounts. */
  autoPlay?: boolean
  /** Start this far into the run, so the first render already shows work in progress. */
  startAtMs?: number
}

/** Plays a script on one animation frame clock. The clock stops while a change waits for a decision. */
export function useSimulatedRun(script: RunScript, { running = true, autoPlay = true, startAtMs = 0 }: SimulatedRunOptions = {}) {
  const [clock, setClock] = useState(autoPlay ? startAtMs : 0)
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [started, setStarted] = useState(autoPlay)
  const [paused, setPaused] = useState(false)
  const plan = useMemo(() => buildPlan(script, decisions), [script, decisions])
  const cap = plan.waitingAt ?? plan.total
  const active = started && running && !paused && clock < cap
  const capRef = useRef(cap)
  useEffect(() => { capRef.current = cap }, [cap])

  useEffect(() => {
    if (!active) return
    let raf = 0
    let last = performance.now()
    let sinceCommit = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      sinceCommit += now - last
      last = now
      if (sinceCommit < 40) return
      const step = Math.min(sinceCommit, 100)
      sinceCommit = 0
      setClock((c) => Math.min(capRef.current, c + step))
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active])

  const state = useMemo(() => {
    const at = derive(plan, script, clock)
    return paused && at.status === 'working' ? { ...at, status: 'paused' as const } : at
  }, [plan, script, clock, paused])
  const start = useCallback(() => setStarted(true), [])
  const restart = useCallback(() => { setDecisions([]); setClock(0); setPaused(false); setStarted(true) }, [])
  const pause = useCallback(() => setPaused(true), [])
  const resume = useCallback(() => setPaused(false), [])
  const approve = useCallback(() => setDecisions((d) => [...d, { approved: true }]), [])
  const reject = useCallback((note: string) => setDecisions((d) => [...d, { approved: false, note }]), [])
  return { state, started, start, restart, pause, resume, approve, reject }
}
