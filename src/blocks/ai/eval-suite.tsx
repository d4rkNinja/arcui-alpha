'use client'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useMotionValue } from 'motion/react'
import { AlertTriangle, Check, ChevronDown, Play, Square, X } from 'lucide-react'
import { useInterval } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { cx, seeded } from '../../utilities/cx'
import {
  sampleResults,
  sampleRuns,
  sampleSuite,
  wordDiff,
  type EvalCase,
  type EvalCaseResult,
  type EvalModel,
  type EvalRunRecord,
  type EvalSuiteData,
} from './eval-suite-data'
import styles from './eval-suite.module.css'

export type { EvalCase, EvalCaseResult, EvalModel, EvalOutcome, EvalRunRecord, EvalSuiteData } from './eval-suite-data'

export interface EvalRunContext {
  signal: AbortSignal
  started: (caseId: string) => void
}

export interface EvalSuiteProps {
  /** The suite: name, candidate and baseline versions, judge, rubric and cases. */
  suite?: EvalSuiteData
  /** Earlier runs, oldest first. The sparkline shows the last seven plus the current run. */
  runs?: EvalRunRecord[]
  /** Runs the suite. Yield each result as it is scored, or resolve them all at once. Simulated when omitted. */
  onRun?: (suite: EvalSuiteData, context: EvalRunContext) => AsyncIterable<EvalCaseResult> | Promise<EvalCaseResult[]>
  /** Called by Mark as expected and Open issue. Return an issue key for an issue. Simulated when omitted. */
  onTriage?: (caseId: string, action: 'expected' | 'issue') => void | string | Promise<void | string>
  /** The filter the case list opens with. */
  defaultFilter?: 'all' | 'failed' | 'regressions' | 'improved'
  /** Class on the root element. */
  className?: string
}

type Filter = 'all' | 'failed' | 'regressions' | 'improved'
type Status = 'idle' | 'running' | 'done' | 'stopped' | 'error'
type Cell = 'pending' | 'flight' | 'pass' | 'fail' | 'error' | 'regression'
interface Triage {
  kind: 'expected' | 'issue'
  key?: string
  busy?: boolean
  simulated?: boolean
}

const filters: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'failed', label: 'Failed' },
  { id: 'regressions', label: 'Regressions' },
  { id: 'improved', label: 'Improved' },
]
const PAGE = 6
const WORKERS = 8

const pct = (n: number) => `${n.toFixed(1)}%`
const money = (n: number) => `$${n.toFixed(2)}`
const points = (n: number) => `${n >= 0 ? '+' : '\u2212'}${Math.abs(n).toFixed(1)}`
const clock = (n: number) => {
  const s = Math.round(n)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
}
const omit = <T,>(record: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
const isStream = (value: unknown): value is AsyncIterable<EvalCaseResult> => typeof value === 'object' && value !== null && Symbol.asyncIterator in value

/** Generic glyphs for the two built in brands. They are not the vendors' logos. */
function ModelMark({ model }: { model: EvalModel }) {
  if (model.mark) return <span className={styles.mark}>{model.mark}</span>
  if (model.brand === 'openai')
    return (
      <svg className={styles.mark} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
        <path d="M8 1.8 13.4 4.9v6.2L8 14.2 2.6 11.1V4.9z" />
        <path d="M8 5.2 10.6 6.7v2.6L8 10.8 5.4 9.3V6.7z" />
      </svg>
    )
  return (
    <svg className={cx(styles.mark, styles.claude)} width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <path d="M8 1.5v13M1.5 8h13M3.4 3.4l9.2 9.2M12.6 3.4l-9.2 9.2" />
    </svg>
  )
}

/** Counts to its value on a critically damped spring and writes text through a motion value, so React never re-renders per frame. */
function Count({ value, format, reduced }: { value: number; format: (n: number) => string; reduced: boolean }) {
  const mv = useMotionValue(value)
  const node = useRef<HTMLSpanElement>(null)
  const [first] = useState(() => format(value))
  useEffect(() => {
    const write = (v: number) => {
      if (node.current) node.current.textContent = format(v)
    }
    const off = mv.on('change', write)
    if (reduced || value === 0) {
      mv.set(value)
      write(value)
      return off
    }
    const run = animate(mv, value, transitions.number)
    return () => {
      run.stop()
      off()
    }
  }, [value, reduced, format, mv])
  return (
    <>
      <span ref={node} aria-hidden="true" className={styles.num}>
        {first}
      </span>
      <span className={styles.sr}>{format(value)}</span>
    </>
  )
}

function kindOf(testCase: EvalCase, result?: EvalCaseResult): 'regression' | 'improved' | 'fail' | 'pass' | 'pending' {
  if (!result) return 'pending'
  const was = testCase.baseline === 'pass'
  const now = result.outcome === 'pass'
  if (was && !now) return 'regression'
  if (!was && now) return 'improved'
  return now ? 'pass' : 'fail'
}

function Outcome({ value }: { value: string }) {
  return <span className={styles.sr}>{value}</span>
}

function Glyph({ state }: { state: Cell }) {
  if (state === 'pass') return <Check size={11} strokeWidth={2.4} aria-hidden="true" />
  if (state === 'fail' || state === 'regression') return <X size={11} strokeWidth={2.6} aria-hidden="true" />
  if (state === 'error') return <span aria-hidden="true" className={styles.bang}>!</span>
  return null
}

function Diff({ a, b }: { a: string; b: string }) {
  const diff = useMemo(() => wordDiff(a, b), [a, b])
  const render = (words: { text: string; kept: boolean }[] | undefined, text: string, mark: string) =>
    words ? words.map((w, i) => (w.kept ? <span key={i}>{w.text} </span> : <mark key={i} className={mark}>{w.text} </mark>)) : text
  return (
    <div className={styles.outputs}>
      <div className={styles.output}>
        <span className={styles.outLabel}>Baseline</span>
        <p>{render(diff?.removed, a, styles.removed)}</p>
      </div>
      <div className={styles.output}>
        <span className={styles.outLabel}>New</span>
        <p>{render(diff?.added, b, styles.added)}</p>
      </div>
    </div>
  )
}

function Drill({
  testCase,
  result,
  suite,
  triage,
  onTriage,
  id,
  baseVersion,
  reduced,
}: {
  testCase: EvalCase
  result: EvalCaseResult
  suite: EvalSuiteData
  triage?: Triage
  onTriage: (action: 'expected' | 'issue' | 'undo') => void
  id: string
  baseVersion: string
  reduced: boolean
}) {
  const focusFirst = useRef(false)
  const focusOnMount = useCallback((el: HTMLButtonElement | null) => el?.focus(), [])
  return (
    <motion.div
      id={id}
      role="region"
      aria-label={`${testCase.title}, details`}
      className={styles.drill}
      initial={reduced ? false : { height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
      transition={reduced ? { duration: 0 } : transitions.spring}
    >
      <div className={styles.drillInner}>
        {testCase.input && (
          <dl className={styles.facts}>
            <div>
              <dt>Input</dt>
              <dd>{testCase.input}</dd>
            </div>
            {testCase.expected && (
              <div>
                <dt>Expected</dt>
                <dd>{testCase.expected}</dd>
              </div>
            )}
          </dl>
        )}
        {result.output && testCase.baselineOutput && <Diff a={testCase.baselineOutput} b={result.output} />}
        {result.error && (
          <p className={styles.errorNote}>
            <AlertTriangle size={14} aria-hidden="true" /> {result.error}
          </p>
        )}
        {result.scores && (
          <ul className={styles.rubric} aria-label="Judge rubric">
            {suite.rubric.map((name, i) => {
              const now = result.scores?.[i] ?? 0
              const was = testCase.baselineScores?.[i]
              const change = was === undefined ? 0 : now - was
              return (
                <li key={name}>
                  <span className={styles.rName}>{name}</span>
                  <span className={styles.rScore}>{now}/5</span>
                  <span className={styles.rChange} data-sign={Math.sign(change)}>
                    {change === 0 ? '0' : change > 0 ? `+${change}` : `\u2212${Math.abs(change)}`}
                  </span>
                  <span className={styles.rBar} aria-hidden="true">
                    <span className={styles.barFill} style={{ transform: `scaleX(${now / 5})` }} />
                    {was !== undefined && <span className={styles.ghost} style={{ left: `${(was / 5) * 100}%` }} />}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
        {result.rationale && (
          <p className={styles.rationale}>
            <span className={styles.outLabel}>Judge</span> {result.rationale}
          </p>
        )}
        <div className={styles.triage}>
          {!triage || triage.busy ? (
            <>
              <button type="button" className={styles.ghostBtn} disabled={triage?.busy} onClick={() => onTriage('expected')} ref={(el) => { if (el && focusFirst.current) { focusFirst.current = false; el.focus() } }}>
                Mark as expected
              </button>
              <button type="button" className={styles.ghostBtn} disabled={triage?.busy} onClick={() => onTriage('issue')}>
                Open issue
              </button>
            </>
          ) : (
            <p className={styles.done}>
              <Check size={14} aria-hidden="true" />
              <span>
                {triage.kind === 'expected' ? `Marked as expected against ${baseVersion}` : `Issue ${triage.key ?? ''} opened`}
                {triage.simulated ? ' (simulated, nothing was sent)' : ''}
              </span>
              <button
                type="button"
                className={styles.undo}
                ref={focusOnMount}
                onClick={() => {
                  focusFirst.current = true
                  onTriage('undo')
                }}
              >
                Undo
              </button>
            </p>
          )}
        </div>
      </div>
    </motion.div>
  )
}

function History({ runs, current, baseline, version, reduced }: { runs: EvalRunRecord[]; current: number | null; baseline: EvalRunRecord | undefined; version: string; reduced: boolean }) {
  const shown = runs.slice(-7)
  const slots = 8
  const W = 220
  const H = 52
  const x = (i: number) => 6 + (i * (W - 12)) / (slots - 1)
  const y = (s: number) => H - 6 - ((Math.min(90, Math.max(75, s)) - 75) / 15) * (H - 14)
  const all: { label: string; score: number; date?: string }[] = [...shown, ...(current === null ? [] : [{ label: version, score: current, date: 'now' }])]
  const [sel, setSel] = useState<number | null>(null)
  const last = all.length - 1
  const at = sel === null ? last : Math.min(sel, last)
  const run = all[at]
  const step = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? Math.min(last, at + 1) : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? last : e.key === 'Escape' ? null : undefined
    if (to === undefined) return
    e.preventDefault()
    setSel(to)
  }
  const line = shown.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r.score).toFixed(1)}`).join(' ')
  const end = shown.length - 1
  if (!run) return null
  const text = `${run.label} ${at === shown.length - 1 && baseline ? 'baseline' : 'score'} ${pct(run.score)}${run.date ? `, ${run.date}` : ''}`
  return (
    <div className={styles.history}>
      <p className={styles.histHead}>
        <span>Last 8 runs</span>
        <span className={styles.histRead}>
          {run.label} {at === shown.length - 1 ? 'baseline' : 'score'} · {pct(run.score)}
          {run.date ? ` · ${run.date}` : ''}
        </span>
      </p>
      <div className={styles.spark} role="slider" tabIndex={0} aria-label="Run history" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={text} onKeyDown={step} onBlur={() => setSel(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
          <line x1={x(slots - 1)} x2={x(slots - 1)} y1="2" y2={H - 2} className={styles.guide} />
          <path d={line} className={styles.sline} />
          {current !== null && shown.length > 0 && (
            <motion.path
              d={`M${x(end).toFixed(1)} ${y(shown[end].score).toFixed(1)} L${x(slots - 1).toFixed(1)} ${y(current).toFixed(1)}`}
              className={styles.sline}
              initial={reduced ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={reduced ? { duration: 0 } : transitions.page}
            />
          )}
          {shown.map((r, i) => (
            <circle key={r.id} cx={x(i)} cy={y(r.score)} r={i === end ? 5 : 3} className={cx(styles.dot, i === end && styles.ring, i === at && styles.picked)} onClick={() => setSel(i)} />
          ))}
          {current !== null && (
            <motion.circle cx={x(slots - 1)} cy={y(current)} r={4} className={cx(styles.dot, styles.now, at === last && styles.picked)} initial={reduced ? false : { opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={reduced ? { duration: 0 } : { ...transitions.spring, delay: 0.2 }} style={{ transformOrigin: `${x(slots - 1)}px ${y(current)}px` }} />
          )}
        </svg>
        <div className={styles.sparkLabels} aria-hidden="true">
          <span>{shown[0]?.label}</span>
          <span>{version}</span>
        </div>
      </div>
    </div>
  )
}

/** Run a candidate against its baseline: results stream in case by case, regressions and fixes are called out with the cases behind them. */
export function EvalSuite({ suite = sampleSuite, runs = sampleRuns, onRun, onTriage, defaultFilter = 'regressions', className }: EvalSuiteProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [status, setStatus] = useState<Status>('idle')
  const [results, setResults] = useState<Record<string, EvalCaseResult>>({})
  const [arrival, setArrival] = useState<string[]>([])
  const [flight, setFlight] = useState<string[]>([])
  const [cursor, setCursor] = useState(0)
  const [filter, setFilter] = useState<Filter>(defaultFilter)
  const [limit, setLimit] = useState(PAGE)
  const [open, setOpen] = useState<string | null>(null)
  const [triage, setTriage] = useState<Record<string, Triage>>({})
  const [announce, setAnnounce] = useState('')
  const abort = useRef<AbortController | null>(null)
  const simulated = !onRun
  const total = suite.cases.length
  const categories = suite.categories ?? Array.from(new Set(suite.cases.map((c) => c.category)))
  const order = useMemo(() => {
    const ids = suite.cases.map((c) => c.id)
    const random = seeded(7)
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1))
      ;[ids[i], ids[j]] = [ids[j], ids[i]]
    }
    return ids
  }, [suite])
  const byId = useMemo(() => new Map(suite.cases.map((c) => [c.id, c])), [suite])

  const accept = useCallback((r: EvalCaseResult) => {
    setResults((prev) => (prev[r.caseId] ? prev : { ...prev, [r.caseId]: r }))
    setArrival((prev) => (prev.includes(r.caseId) ? prev : [...prev, r.caseId]))
    setFlight((prev) => prev.filter((id) => id !== r.caseId))
  }, [])

  const stats = useMemo(() => {
    const perCat = categories.map((name) => {
      const list = suite.cases.filter((c) => c.category === name)
      const scored = list.filter((c) => results[c.id])
      const pass = scored.filter((c) => results[c.id].outcome === 'pass').length
      const fail = scored.filter((c) => results[c.id].outcome === 'fail').length
      const error = scored.filter((c) => results[c.id].outcome === 'error').length
      const base = list.filter((c) => c.baseline === 'pass').length
      return { name, list, pass, fail, error, base, scored: scored.length }
    })
    const scored = arrival.length
    const pass = perCat.reduce((n, c) => n + c.pass, 0)
    const base = perCat.reduce((n, c) => n + c.base, 0)
    const regressions = arrival.filter((id) => kindOf(byId.get(id) as EvalCase, results[id]) === 'regression').length
    const fixed = arrival.filter((id) => kindOf(byId.get(id) as EvalCase, results[id]) === 'improved').length
    const spent = arrival.reduce((n, id) => n + (results[id].costUsd ?? 0), 0)
    return { perCat, scored, pass, base, regressions, fixed, spent }
  }, [categories, suite, results, arrival, byId])

  const score = total ? (stats.pass / total) * 100 : 0
  const baseScore = total ? (stats.base / total) * 100 : 0
  const fraction = total ? stats.scored / total : 0
  const cost = stats.spent > 0 ? stats.spent : fraction * suite.estimate.costUsd
  const baseRun = runs[runs.length - 1]
  const started = status !== 'idle'
  const finished = status === 'done' || status === 'stopped'

  const finish = useCallback(() => {
    setStatus('done')
    setFlight([])
  }, [])

  useEffect(() => {
    if (status !== 'done') return
    const delta = score - baseScore
    setAnnounce(`Run finished. Score ${pct(score)}, ${points(delta)} points against ${suite.baseline.version}. ${stats.regressions} regressions, ${stats.fixed} improvements.${simulated ? ' This run was simulated.' : ''}`)
  }, [status, score, baseScore, stats.regressions, stats.fixed, suite.baseline.version, simulated])

  const simResult = (id: string): EvalCaseResult => sampleResults[id] ?? { caseId: id, outcome: byId.get(id)?.baseline ?? 'pass', costUsd: 0.02 }
  useInterval(
    () => {
      const next = order.slice(cursor, cursor + 3)
      next.forEach((id) => accept(simResult(id)))
      const c = cursor + next.length
      setCursor(c)
      setFlight(order.slice(c, c + WORKERS))
      if (c >= order.length) finish()
    },
    status === 'running' && simulated ? 90 : null,
  )

  useEffect(() => () => abort.current?.abort(), [])

  const reset = () => {
    setResults({})
    setArrival([])
    setCursor(0)
    setOpen(null)
    setLimit(PAGE)
    setTriage({})
  }

  const start = async () => {
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    reset()
    setStatus('running')
    setAnnounce(simulated ? 'Run started. This run is simulated on sample data.' : 'Run started.')
    if (simulated) {
      setFlight(order.slice(0, WORKERS))
      return
    }
    try {
      const out = onRun(suite, { signal: ctl.signal, started: (id) => setFlight((f) => (f.includes(id) ? f : [...f, id])) })
      if (isStream(out)) {
        for await (const r of out) {
          if (ctl.signal.aborted) break
          accept(r)
        }
      } else for (const r of await out) accept(r)
      if (!ctl.signal.aborted) finish()
    } catch {
      if (!ctl.signal.aborted) {
        setStatus('error')
        setFlight([])
        setAnnounce('The run failed. Try again.')
      }
    }
  }
  const stop = () => {
    abort.current?.abort()
    setStatus('stopped')
    setFlight([])
    setAnnounce(`Run stopped after ${stats.scored} of ${total} cases.`)
  }

  const cellOf = (c: EvalCase): Cell => {
    const r = results[c.id]
    if (!r) return flight.includes(c.id) ? 'flight' : 'pending'
    if (r.outcome === 'error') return 'error'
    if (r.outcome === 'pass') return 'pass'
    return c.baseline === 'pass' ? 'regression' : 'fail'
  }

  const rows = useMemo(
    () =>
      arrival
        .map((id) => ({ c: byId.get(id) as EvalCase, r: results[id] }))
        .filter(({ c, r }) => {
          const k = kindOf(c, r)
          return filter === 'all' || (filter === 'failed' && r.outcome !== 'pass') || (filter === 'regressions' && k === 'regression') || (filter === 'improved' && k === 'improved')
        }),
    [arrival, byId, results, filter],
  )
  const countFor = (f: Filter) => (f === 'all' ? total : arrival.filter((id) => { const c = byId.get(id) as EvalCase; const r = results[id]; const k = kindOf(c, r); return f === 'failed' ? r.outcome !== 'pass' : f === 'regressions' ? k === 'regression' : k === 'improved' }).length)

  const pick = (f: Filter) => {
    setFilter(f)
    setLimit(PAGE)
    setOpen(null)
  }
  const filterKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = filters.findIndex((f) => f.id === filter)
    const to = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? (i + 1) % filters.length : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? (i + filters.length - 1) % filters.length : e.key === 'Home' ? 0 : e.key === 'End' ? filters.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    pick(filters[to].id)
    e.currentTarget.querySelectorAll<HTMLButtonElement>('button')[to]?.focus()
  }

  const triageCase = async (id: string, action: 'expected' | 'issue' | 'undo') => {
    if (action === 'undo') {
      setTriage((t) => omit(t, id))
      setAnnounce('Triage undone.')
      return
    }
    setTriage((t) => ({ ...t, [id]: { kind: action, busy: true } }))
    try {
      const out = onTriage ? await onTriage(id, action) : undefined
      const key = action === 'issue' ? (typeof out === 'string' ? out : 'SUP-2481') : undefined
      setTriage((t) => ({ ...t, [id]: { kind: action, key, simulated: !onTriage } }))
      setAnnounce(action === 'issue' ? `Issue ${key} opened${onTriage ? '' : ', simulated'}.` : `Marked as expected${onTriage ? '' : ', simulated'}.`)
    } catch {
      setTriage((t) => omit(t, id))
      setAnnounce('Triage failed. The buttons are back.')
    }
  }

  const busy = status === 'running'
  const runLabel = busy ? 'Stop' : finished || status === 'error' ? 'Run again' : 'Run'
  const delta = score - baseScore
  const verdict = finished ? (delta >= 0 ? 'good' : 'bad') : undefined
  const visible = rows.slice(0, limit)
  const emptyText = !started
    ? `Run the suite to compare every case with ${suite.baseline.version}.`
    : status === 'error'
      ? 'The run failed before every case was scored.'
      : busy && rows.length === 0
        ? 'Waiting for results.'
        : filter === 'all'
          ? 'No results yet.'
          : `No ${filter === 'failed' ? 'failed cases' : filter} in this run.`

  return (
    <section className={cx(styles.root, className)} aria-label={`${suite.name} evaluation`}>
      <div className={styles.card}>
        <header className={styles.head}>
          <div className={styles.titles}>
            <h3 className={styles.title}>{suite.name}</h3>
            <p className={styles.sub}>
              {suite.candidate.version} against {suite.baseline.version} <span aria-hidden="true">·</span> {total} test cases
            </p>
          </div>
          <button type="button" className={styles.run} onClick={busy ? stop : start} data-busy={busy || undefined}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={runLabel} className={styles.runLabel} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.instant}>
                {busy ? <Square size={12} fill="currentColor" aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                {runLabel}
              </motion.span>
            </AnimatePresence>
          </button>
          <div className={styles.chips}>
            <span className={styles.chip}>
              <ModelMark model={suite.candidate.model} />
              {suite.candidate.model.name} <span className={styles.ver}>{suite.candidate.version}</span>
            </span>
            <span className={styles.plain}>against</span>
            <span className={styles.chip}>
              <ModelMark model={suite.baseline.model} />
              {suite.baseline.model.name} <span className={styles.ver}>{suite.baseline.version}</span>
            </span>
            <span className={styles.dotSep} aria-hidden="true" />
            <span className={styles.plain}>Judge</span>
            <span className={styles.chip}>
              <ModelMark model={suite.judge} />
              {suite.judge.name}
            </span>
          </div>
        </header>

        <div className={styles.summary}>
          <div className={styles.scoreCol}>
            <span className={styles.label}>Score</span>
            {started && stats.scored > 0 ? (
              <p className={styles.score}>
                <Count value={score} format={pct} reduced={reduced} />
                <motion.span className={styles.delta} data-tone={verdict} initial={false} animate={{ opacity: finished ? 1 : 0, y: finished || reduced ? 0 : 3 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                  {points(delta)} pts
                </motion.span>
              </p>
            ) : (
              <p className={styles.notRun}>Not run yet</p>
            )}
            <p className={styles.baseLine}>
              <span className={styles.tick} aria-hidden="true" /> {suite.baseline.version} scored {pct(baseScore)}
            </p>
          </div>
          <History runs={runs} current={finished ? score : null} baseline={baseRun} version={suite.candidate.version} reduced={reduced} />
          <div className={styles.costCol}>
            <div>
              <span className={styles.label}>Cost</span>
              <p className={styles.val}>{started && stats.scored > 0 ? <Count value={cost} format={money} reduced={reduced} /> : `About ${money(suite.estimate.costUsd)}`}</p>
            </div>
            <div>
              <span className={styles.label}>Time</span>
              <p className={styles.val}>{started && stats.scored > 0 ? <Count value={fraction * suite.estimate.seconds} format={clock} reduced={reduced} /> : `About ${Math.max(1, Math.round(suite.estimate.seconds / 60))} min`}</p>
            </div>
          </div>
        </div>

        <div className={styles.grid}>
          {stats.perCat.map((cat) => {
            const total24 = cat.list.length
            const now = total24 ? (cat.pass / total24) * 100 : 0
            const was = total24 ? (cat.base / total24) * 100 : 0
            const label = `${cat.name}: ${cat.pass} passed, ${cat.fail} failed, ${cat.error} errors, ${total24 - cat.scored} not yet scored. ${started && cat.scored ? `${Math.round(now)} percent, ${points(now - was)} points against the baseline.` : ''}`
            return (
              <div key={cat.name} className={styles.cat}>
                <span className={styles.catName}>{cat.name}</span>
                <span className={styles.cells} role="img" aria-label={label} style={{ '--cols': Math.min(24, total24) } as CSSProperties}>
                  {cat.list.map((c) => {
                    const s = cellOf(c)
                    return (
                      <span key={c.id} className={styles.cell} data-state={s}>
                        <Glyph state={s} />
                      </span>
                    )
                  })}
                </span>
                <span className={styles.catBar}>
                  <span className={styles.track} aria-hidden="true">
                    <span className={styles.barFill} data-tone={finished ? (now >= was ? 'good' : 'bad') : undefined} style={{ transform: `scaleX(${started ? now / 100 : 0})` }} />
                    <span className={styles.ghost} style={{ left: `${was}%` }} />
                  </span>
                  <span className={styles.catPct}>
                    {started && cat.scored ? <Count value={now} format={pct} reduced={reduced} /> : <span aria-hidden="true">{'\u2013'}</span>}
                    {finished && (
                      <motion.span className={styles.catDelta} data-tone={now >= was ? 'good' : 'bad'} initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                        {points(now - was)}
                      </motion.span>
                    )}
                  </span>
                </span>
              </div>
            )
          })}
          <ul className={styles.legend} aria-label="Legend">
            <li><span className={styles.cell} data-state="pass" data-small><Check size={10} strokeWidth={2.6} aria-hidden="true" /></span> Pass</li>
            <li><span className={styles.cell} data-state="fail" data-small><X size={10} strokeWidth={2.8} aria-hidden="true" /></span> Fail</li>
            <li><span className={styles.cell} data-state="error" data-small><span className={styles.bang}>!</span></span> Error</li>
            <li><span className={styles.cell} data-state="regression" data-small><X size={10} strokeWidth={2.8} aria-hidden="true" /></span> Regression</li>
            <li><span className={styles.tick} aria-hidden="true" /> {suite.baseline.version}</li>
          </ul>
        </div>

        <div className={styles.listArea}>
          <div className={styles.filter} role="radiogroup" aria-label="Show cases" onKeyDown={filterKey}>
            {filters.map((f) => {
              const on = filter === f.id
              return (
                <button key={f.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={styles.fbtn} onClick={() => pick(f.id)}>
                  {on && <motion.span layoutId={`${uid}-pill`} className={styles.pill} transition={reduced ? { duration: 0 } : transitions.layout} />}
                  <span className={styles.fText}>
                    {f.label}
                    {(f.id === 'all' || started) && <span className={styles.count}> {countFor(f.id)}</span>}
                  </span>
                </button>
              )
            })}
          </div>

          {visible.length === 0 ? (
            <p className={styles.empty} role="status">
              {emptyText}
            </p>
          ) : (
            <ul className={styles.cases} aria-label="Cases">
              {visible.map(({ c, r }) => {
                const k = kindOf(c, r)
                const can = Boolean(c.input) || Boolean(r.error)
                const isOpen = open === c.id
                const drillId = `${uid}-${c.id}`
                const tag = k === 'regression' ? 'Regression' : k === 'improved' ? 'Improved' : r.outcome === 'error' ? 'Error' : r.outcome === 'fail' ? 'Failed' : 'Pass'
                const t = triage[c.id]
                return (
                  <motion.li key={c.id} className={styles.caseItem} initial={reduced ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? { duration: 0 } : transitions.spring}>
                    {can ? (
                      <button type="button" className={styles.caseRow} aria-expanded={isOpen} aria-controls={isOpen ? drillId : undefined} onClick={() => setOpen(isOpen ? null : c.id)}>
                        <CaseBody title={c.title} category={c.category} tag={tag} kind={k} baseline={c.baseline} now={r.outcome} triaged={t && !t.busy ? (t.kind === 'issue' ? t.key : 'Expected') : undefined} chevron />
                      </button>
                    ) : (
                      <div className={styles.caseRow} data-static>
                        <CaseBody title={c.title} category={c.category} tag={tag} kind={k} baseline={c.baseline} now={r.outcome} />
                      </div>
                    )}
                    <AnimatePresence initial={false}>
                      {isOpen && can && (
                        <Drill testCase={c} result={r} suite={suite} triage={t} id={drillId} baseVersion={suite.baseline.version} reduced={reduced} onTriage={(a) => void triageCase(c.id, a)} />
                      )}
                    </AnimatePresence>
                  </motion.li>
                )
              })}
            </ul>
          )}
          {rows.length > limit && (
            <button type="button" className={styles.more} onClick={() => setLimit(limit + PAGE)}>
              Show more <span className={styles.count}>{rows.length - limit}</span>
            </button>
          )}
          {status === 'error' && (
            <p className={styles.errorRow}>
              <AlertTriangle size={14} aria-hidden="true" /> The run failed.
              <button type="button" className={styles.undo} onClick={() => void start()}>Try again</button>
            </p>
          )}
        </div>
      </div>
      <p className={styles.sr} role="status" aria-live="polite">
        {announce}
      </p>
    </section>
  )
}

function CaseBody({ title, category, tag, kind, baseline, now, triaged, chevron }: { title: string; category: string; tag: string; kind: string; baseline: string; now: string; triaged?: string; chevron?: boolean }): ReactNode {
  return (
    <>
      <span className={styles.caseTitle}>
        {title}
        <Outcome value={`. Baseline ${baseline}, now ${now}.`} />
      </span>
      <span className={styles.caseCat}>{category}</span>
      {triaged && <span className={styles.triaged}>{triaged}</span>}
      <span className={styles.tag} data-kind={kind}>
        {kind === 'regression' || kind === 'fail' ? <X size={11} strokeWidth={2.6} aria-hidden="true" /> : kind === 'improved' || kind === 'pass' ? <Check size={11} strokeWidth={2.6} aria-hidden="true" /> : null}
        <span className={styles.tagText}>{tag}</span>
      </span>
      {chevron && <ChevronDown size={14} className={styles.chev} aria-hidden="true" />}
    </>
  )
}

export default EvalSuite
