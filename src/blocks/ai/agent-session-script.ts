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
export interface AgentRunState { status: 'working' | 'waiting' | 'done' | 'stopped'; elapsedMs: number; steps: RunStep[]; result?: RunResult }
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
const del = (o: number, text: string): DiffLine => ({ type: 'del', old: o, text })

const capLines = (withSpare: boolean): DiffLine[] => [
  add(1, "import { loanBook } from '../lib/loan-book'"),
  add(2, ''),
  add(3, 'const MAX_OUT = 3'),
  add(4, ''),
  add(5, 'export async function canBorrow(borrower: string) {'),
  add(6, '  const out = await loanBook.countOpen(borrower)'),
  add(7, withSpare ? '  return { allowed: out < MAX_OUT, spare: Math.max(0, MAX_OUT - out) }' : '  return { allowed: out < MAX_OUT }'),
  add(8, '}'),
]
const deskLines = (withSpare: boolean): DiffLine[] => [
  ctx(11, 11, "import { signIn } from '../desk/sign-in'"),
  del(12, ''),
  add(12, "import { canBorrow } from '../loans/borrow-cap'"),
  ctx(13, 13, ''),
  ctx(14, 14, 'desk.use(signIn)'),
  add(15, 'desk.use(async (req, res, next) => {'),
  add(16, '  const check = await canBorrow(req.borrower)'),
  ...(withSpare ? [add(17, "  res.set('X-Puppets-Spare', String(check.spare))")] : []),
  add(withSpare ? 18 : 17, "  if (!check.allowed) return res.status(409).set('Retry-After', '86400').end()"),
  add(withSpare ? 19 : 18, '  next()'),
  add(withSpare ? 20 : 19, '})'),
]
const change = (withSpare: boolean): ProposedChange => ({
  id: withSpare ? 'change-2' : 'change-1',
  summary: withSpare ? 'Cap loans per borrower and say how many puppets are still free to take' : 'Cap loans at three puppets per borrower',
  files: [
    { path: 'loans/borrow-cap.ts', status: 'added', lines: capLines(withSpare) },
    { path: 'loans/desk.ts', status: 'modified', lines: deskLines(withSpare) },
  ],
  outcome: 'edits to 2 files',
})

/** The simulated run. The first six steps are done by 5 seconds, which is where the card starts. */
export const SAMPLE_SCRIPT: RunScript = {
  steps: [
    { id: 'plan', mark: 'think', verb: 'Working out', target: 'the plan', doneVerb: 'Worked out', doneTarget: 'the plan', ms: 600, io: { input: 'Keep one borrower from clearing the puppet wall', output: 'Find the loan desk, see how loans are counted, add a cap in front of new loans.' } },
    { id: 'routes', mark: 'read', verb: 'Opening', target: 'loans/desk.ts', doneVerb: 'Opened', doneTarget: 'loans/desk.ts', ms: 900, io: { input: 'read_file loans/desk.ts', output: '64 lines. Every loan request goes through one desk router behind sign in.' } },
    { id: 'search-mw', mark: 'search', verb: 'Looking for', target: 'an existing borrow cap', doneVerb: 'Looked for', doneTarget: 'an existing borrow cap', ms: 1000, io: { input: 'grep -ri "max.?out|cap" loans', output: 'No matches. Nothing limits a borrower today.' } },
    { id: 'pkg', mark: 'read', verb: 'Opening', target: 'workshop.config.json', doneVerb: 'Opened', doneTarget: 'workshop.config.json', ms: 700, io: { input: 'read_file workshop.config.json', output: 'The loan book store is already configured.' } },
    { id: 'redis', mark: 'read', verb: 'Opening', target: 'lib/loan-book.ts', doneVerb: 'Opened', doneTarget: 'lib/loan-book.ts', ms: 700, io: { input: 'read_file lib/loan-book.ts', output: 'Exports countOpen(borrower), which counts puppets not yet returned.' } },
    { id: 'search-key', mark: 'search', verb: 'Looking for', target: 'where the borrower is set', doneVerb: 'Looked for', doneTarget: 'where the borrower is set', ms: 1600, io: { input: 'grep -rn "req.borrower" loans desk', output: 'req.borrower is set in desk/sign-in.ts.' } },
    { id: 'auth', mark: 'read', verb: 'Opening', target: 'desk/sign-in.ts', doneVerb: 'Opened', doneTarget: 'desk/sign-in.ts', ms: 800, io: { input: 'read_file desk/sign-in.ts', output: 'Members sign in with a guild card, then the borrower id is attached to the request.' } },
    { id: 'write-limiter', mark: 'edit', verb: 'Writing', target: 'loans/borrow-cap.ts', doneVerb: 'Wrote', doneTarget: 'loans/borrow-cap.ts', ms: 1400, io: { input: 'create_file loans/borrow-cap.ts', output: 'Counts open loans and allows a new one while fewer than three are out.' } },
    { id: 'edit-routes', mark: 'edit', verb: 'Editing', target: 'loans/desk.ts', doneVerb: 'Edited', doneTarget: 'loans/desk.ts', ms: 900, io: { input: 'edit_file loans/desk.ts', output: 'Checked the cap after sign in, answering 409 with Retry-After.' } },
    { id: 'tests', mark: 'npm', verb: 'Running the loan checks', doneVerb: 'Ran the loan checks', doneTarget: '12 passed', ms: 2400, progressTotal: 12, io: { input: 'run-checks loans', output: 'Suites  3 passed (3)\n Checks  12 passed (12)' } },
    { id: 'review', mark: 'review', verb: 'Preparing', target: 'edits to 2 files', doneVerb: 'Approved', doneTarget: 'edits to 2 files', ms: 0, change: change(false), revised: change(true), io: { input: 'propose_change', output: 'Held until someone approves or returns it. Nothing is saved yet.' } },
  ],
  result: {
    summary: 'I added a borrow cap that counts each member\u2019s open loans and checks it after sign in on the loan desk. A member with three puppets out now gets a 409 with a Retry-After header, and all 12 checks pass.',
    files: [
      { path: 'loans/borrow-cap.ts', additions: 8, deletions: 0 },
      { path: 'loans/desk.ts', additions: 5, deletions: 1 },
    ],
    tests: '12 checks passed',
    checks: ['Type check passed', 'Lint passed'],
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
        items.push({ step: { id: `${id}-revise`, mark: 'think', verb: 'Revising', target: 'the change', doneVerb: 'Revised', doneTarget: 'the change', io: { input: d.note ?? 'Sent back', output: 'Adding the number of puppets still free as a response header.' } }, start: t, end: t + REVISE_MS, kind: 'normal' })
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
  const plan = useMemo(() => buildPlan(script, decisions), [script, decisions])
  const cap = plan.waitingAt ?? plan.total
  const active = started && running && clock < cap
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

  const state = useMemo(() => derive(plan, script, clock), [plan, script, clock])
  const start = useCallback(() => setStarted(true), [])
  const restart = useCallback(() => { setDecisions([]); setClock(0); setStarted(true) }, [])
  const approve = useCallback(() => setDecisions((d) => [...d, { approved: true }]), [])
  const reject = useCallback((note: string) => setDecisions((d) => [...d, { approved: false, note }]), [])
  return { state, started, start, restart, approve, reject }
}
