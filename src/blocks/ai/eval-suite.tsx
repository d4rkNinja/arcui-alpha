'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { AnimatePresence, animate, motion, useMotionValue } from 'motion/react'
import { AlertTriangle, Check, ChevronDown, Play, RotateCcw, Square, X } from 'lucide-react'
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
import { ProviderMark } from './agent-approvals-marks'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { GlideHighlight } from '../../design-system/motion/indicator'
import styles from './eval-suite.module.css'

export type { EvalCase, EvalCaseResult, EvalModel, EvalOutcome, EvalRunRecord, EvalSuiteData } from './eval-suite-data'

export interface EvalRunContext {
  signal: AbortSignal
  started: (caseId: string) => void
}

export interface EvalSuiteProps {
  /** The suite: name, candidate and baseline versions, judge, rubric and cases. */
  suite?: EvalSuiteData
  /** Past runs, oldest first. The trend shows the last seven plus the current run. */
  runs?: EvalRunRecord[]
  /** Runs the suite. Yield each result as it is scored, or resolve them all at once. Simulated when omitted. */
  onRun?: (suite: EvalSuiteData, context: EvalRunContext) => AsyncIterable<EvalCaseResult> | Promise<EvalCaseResult[]>
  /** Called by Accept this change and Open a ticket. Return a ticket key for a ticket. Simulated when omitted. */
  onTriage?: (caseId: string, action: 'expected' | 'issue') => void | string | Promise<void | string>
  /** The filter the case list opens with. */
  defaultFilter?: 'all' | 'failed' | 'regressions' | 'improved'
  /** Class on the root element. */
  className?: string
}

type Filter = 'all' | 'failed' | 'regressions' | 'improved'
type Status = 'idle' | 'running' | 'done' | 'stopped' | 'error'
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
  { id: 'improved', label: 'Fixed' },
]
const PAGE = 6
const WORKERS = 8

/** The outcome segments, in the order they fill a category's bar. */
const bandKinds = ['held', 'gained', 'lost', 'still', 'error'] as const
type BandKind = (typeof bandKinds)[number]
const bandLabel: Record<BandKind, string> = { held: 'passed', gained: 'fixed', lost: 'regressed', still: 'still failing', error: 'errored' }

const pct = (n: number) => `${n.toFixed(1)}%`
const money = (n: number) => `$${n.toFixed(2)}`
const points = (n: number) => `${n >= 0 ? '+' : '\u2212'}${Math.abs(n).toFixed(1)}`
const clock = (n: number) => {
  const s = Math.round(n)
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
}
const omit = <T,>(record: Record<string, T>, key: string): Record<string, T> => Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
const isStream = (value: unknown): value is AsyncIterable<EvalCaseResult> => typeof value === 'object' && value !== null && Symbol.asyncIterator in value

/** The mark beside a model name: a caller's own SVG, or a simple provider glyph. */
function ModelMark({ model }: { model: EvalModel }) {
  if (model.mark) return <span className={styles.mark}>{model.mark}</span>
  return <ProviderMark provider={model.brand === 'claude' ? 'anthropic' : model.brand === 'openai' ? 'openai' : 'other'} size="sm" />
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
        <span className={styles.outLabel}>This version</span>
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
      transition={reduced ? transitions.instant : transitions.spring}
    >
      <div className={styles.drillInner}>
        {testCase.input && (
          <dl className={styles.facts}>
            <div>
              <dt>Customer asked</dt>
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
            <AlertTriangle size={iconSize.sm} aria-hidden="true" /> {result.error}
          </p>
        )}
        {result.scores && (
          <ul className={styles.rubric} aria-label="Judge scores">
            {suite.rubric.map((name, i) => {
              const now = result.scores?.[i] ?? 0
              const was = testCase.baselineScores?.[i]
              const change = was === undefined ? 0 : now - was
              return (
                <li key={name}>
                  <span>{name}</span>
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
              <Button type="button" variant="secondary" size="sm" disabled={triage?.busy} onClick={() => onTriage('expected')} ref={(el) => { if (el && focusFirst.current) { focusFirst.current = false; el.focus() } }}>
                Accept this change
              </Button>
              <Button type="button" variant="secondary" size="sm" disabled={triage?.busy} onClick={() => onTriage('issue')}>
                Open a ticket
              </Button>
            </>
          ) : (
            <p className={styles.done}>
              <Check size={iconSize.sm} aria-hidden="true" />
              <span>
                {triage.kind === 'expected' ? `Accepted against ${baseVersion}` : `Ticket ${triage.key ?? ''} opened`}
                {triage.simulated ? ' (simulated, nothing was sent)' : ''}
              </span>
              <Button type="button" variant="ghost" size="sm"
                ref={focusOnMount}
                onClick={() => {
                  focusFirst.current = true
                  onTriage('undo')
                }}
              >
                Undo
              </Button>
            </p>
          )}
        </div>
      </div>
    </motion.div>
  )
}

/** Earlier scores as a small line. Hover a point, or focus the chart and use the arrow keys. */
function History({ runs, current, baseline, version, reduced }: { runs: EvalRunRecord[]; current: number | null; baseline: EvalRunRecord | undefined; version: string; reduced: boolean }) {
  const shown = runs.slice(-7)
  const all: { id: string; label: string; score: number; date?: string }[] = [...shown, ...(current === null ? [] : [{ id: 'now', label: version, score: current, date: 'now' }])]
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
  if (!run) return null
  const low = Math.min(...all.map((r) => r.score)) - 4
  const high = Math.max(...all.map((r) => r.score)) + 4
  const slots = shown.length + 1
  const x = (i: number) => ((i + 0.5) / slots) * 100
  const y = (score: number) => 100 - ((score - low) / (high - low)) * 100
  const isBase = at === shown.length - 1 && Boolean(baseline)
  const text = `${run.label} ${isBase ? 'baseline' : 'result'} ${pct(run.score)}${run.date ? `, ${run.date}` : ''}`
  return (
    <div className={styles.history}>
      <p className={styles.histHead}>
        <span className={styles.label}>Past runs</span>
        <span className={styles.histRead}>{run.label}{isBase ? ' baseline' : ''} · {pct(run.score)}{run.date ? ` · ${run.date}` : ''}</span>
      </p>
      <div className={styles.chart} role="slider" tabIndex={0} aria-label="Past runs" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={text} onKeyDown={step} onBlur={() => setSel(null)} onPointerLeave={() => setSel(null)}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <motion.polyline points={all.map((r, i) => `${x(i)},${y(r.score)}`).join(' ')} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : transitions.page} />
        </svg>
        {all.map((r, i) => (
          <span key={r.id} className={styles.hit} style={{ left: `${x(i)}%`, width: `${100 / slots}%` }} onPointerEnter={() => setSel(i)} aria-hidden="true">
            <i className={styles.dot} style={{ top: `${y(r.score)}%` }} data-picked={i === at || undefined} />
          </span>
        ))}
      </div>
    </div>
  )
}

/** Run a candidate against its baseline: results arrive case by case, and regressions and fixes are listed with the cases behind them. */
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
  const [category, setCategory] = useState<string | null>(null)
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
      const held = scored.filter((c) => c.baseline === 'pass' && results[c.id].outcome === 'pass').length
      const gained = scored.filter((c) => c.baseline !== 'pass' && results[c.id].outcome === 'pass').length
      const lost = scored.filter((c) => c.baseline === 'pass' && results[c.id].outcome === 'fail').length
      const still = scored.filter((c) => c.baseline !== 'pass' && results[c.id].outcome === 'fail').length
      const live = list.filter((c) => flight.includes(c.id)).length
      return { name, list, pass, fail, error, base, scored: scored.length, held, gained, lost, still, live }
    })
    const scored = arrival.length
    const pass = perCat.reduce((n, c) => n + c.pass, 0)
    const base = perCat.reduce((n, c) => n + c.base, 0)
    const regressions = arrival.filter((id) => kindOf(byId.get(id) as EvalCase, results[id]) === 'regression').length
    const fixed = arrival.filter((id) => kindOf(byId.get(id) as EvalCase, results[id]) === 'improved').length
    const spent = arrival.reduce((n, id) => n + (results[id].costUsd ?? 0), 0)
    return { perCat, scored, pass, base, regressions, fixed, spent }
  }, [categories, suite, results, arrival, byId, flight])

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
    setAnnounce(`Run finished. ${pct(score)} passed, ${points(delta)} points against ${suite.baseline.version}. ${stats.regressions} regressed, ${stats.fixed} fixed.${simulated ? ' This run was simulated.' : ''}`)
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
    setCategory(null)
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

  const rows = useMemo(
    () =>
      arrival
        .map((id) => ({ c: byId.get(id) as EvalCase, r: results[id] }))
        .filter(({ c, r }) => {
          const k = kindOf(c, r)
          return (category === null || c.category === category) && (filter === 'all' || (filter === 'failed' && r.outcome !== 'pass') || (filter === 'regressions' && k === 'regression') || (filter === 'improved' && k === 'improved'))
        }),
    [arrival, byId, results, filter, category],
  )
  const countFor = (f: Filter) => (f === 'all' ? total : arrival.filter((id) => { const c = byId.get(id) as EvalCase; const r = results[id]; const k = kindOf(c, r); return f === 'failed' ? r.outcome !== 'pass' : f === 'regressions' ? k === 'regression' : k === 'improved' }).length)

  const pick = (f: Filter) => {
    setFilter(f)
    setLimit(PAGE)
    setOpen(null)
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
      const key = action === 'issue' ? (typeof out === 'string' ? out : 'SUP-214') : undefined
      setTriage((t) => ({ ...t, [id]: { kind: action, key, simulated: !onTriage } }))
      setAnnounce(action === 'issue' ? `Ticket ${key} opened${onTriage ? '' : ', simulated'}.` : `Change accepted${onTriage ? '' : ', simulated'}.`)
    } catch {
      setTriage((t) => omit(t, id))
      setAnnounce('Triage failed. The buttons are back.')
    }
  }

  const busy = status === 'running'
  // A stopped sample run keeps its cursor, so it can carry on instead of paying for the same cases twice.
  const resumable = simulated && status === 'stopped' && stats.scored < total
  const resume = () => {
    setStatus('running')
    setFlight(order.slice(cursor, cursor + WORKERS))
    setAnnounce(`Run resumed with ${total - stats.scored} cases left.`)
  }
  const runLabel = busy ? 'Stop' : resumable ? 'Resume' : finished || status === 'error' ? 'Run again' : 'Run suite'
  const delta = score - baseScore
  const verdict = finished ? (delta >= 0 ? 'good' : 'bad') : undefined
  const visible = rows.slice(0, limit)
  const emptyText = !started
    ? `Run the suite to compare all ${total} cases with ${suite.baseline.version}.`
    : status === 'error'
      ? 'The run stopped before every case was scored.'
      : busy && rows.length === 0
        ? 'Scoring has begun. Cases appear here as they land.'
        : filter === 'all'
          ? 'No cases scored here yet.'
          : `Nothing ${filter === 'failed' ? 'failed' : filter === 'regressions' ? 'regressed' : 'was fixed'}${category ? ` in ${category}` : ''} in this run.`

  return (
    <section data-house className={cx(styles.root, className)} aria-label={`${suite.name} evaluation`}>
      <header className={styles.head}>
        <div className={styles.titles}>
          <h3 className={styles.title}>{suite.name}</h3>
          <p className={styles.sub}>{total} cases, {suite.candidate.version} against {suite.baseline.version}</p>
        </div>
        <span className={styles.run}>
          {resumable && <Button type="button" variant="ghost" onClick={start}>Start over</Button>}
          <Button type="button" variant={finished && !resumable ? 'secondary' : 'primary'} onClick={busy ? stop : resumable ? resume : start}>
            {busy ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : finished && !resumable ? <RotateCcw size={iconSize.sm} aria-hidden="true" /> : <Play size={iconSize.sm} aria-hidden="true" />}
            {runLabel}
          </Button>
        </span>
        <ul className={styles.models} aria-label="Models">
          <li><ModelMark model={suite.candidate.model} />{suite.candidate.model.name}<span className={styles.ver}>{suite.candidate.version}</span></li>
          <li><ModelMark model={suite.baseline.model} />{suite.baseline.model.name}<span className={styles.ver}>{suite.baseline.version}</span></li>
          <li><ModelMark model={suite.judge} />{suite.judge.name}<span className={styles.ver}>judge</span></li>
        </ul>
      </header>

      <div className={styles.summary}>
        <div>
          <span className={styles.label}>Pass rate</span>
          <p className={styles.score}>
            {started && stats.scored > 0 ? <Count value={score} format={pct} reduced={reduced} /> : <span className={styles.notRun}>Not run yet</span>}
            <AnimatePresence>
              {finished && (
                <motion.span className={styles.delta} data-tone={verdict} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
                  {points(delta)} points
                </motion.span>
              )}
            </AnimatePresence>
          </p>
          <span className={styles.meta}>{suite.baseline.version} scored {pct(baseScore)}</span>
        </div>
        <dl className={styles.costs}>
          <div>
            <dt className={styles.label}>Cost</dt>
            <dd>{started && stats.scored > 0 ? <Count value={cost} format={money} reduced={reduced} /> : `About ${money(suite.estimate.costUsd)}`}</dd>
          </div>
          <div>
            <dt className={styles.label}>Time</dt>
            <dd>{started && stats.scored > 0 ? <Count value={fraction * suite.estimate.seconds} format={clock} reduced={reduced} /> : `About ${Math.max(1, Math.round(suite.estimate.seconds / 60))} min`}</dd>
          </div>
        </dl>
      </div>

      <History runs={runs} current={finished ? score : null} baseline={baseRun} version={suite.candidate.version} reduced={reduced} />

      <div className={styles.lanes}>
        <ul className={styles.cats}>
          <GlideHighlight hover="[data-glide-row]" className={styles.glide} />
          {stats.perCat.map((cat) => {
            const size = cat.list.length
            const now = size ? (cat.pass / size) * 100 : 0
            const counts: Record<BandKind, number> = { held: cat.held, gained: cat.gained, lost: cat.lost, still: cat.still, error: cat.error }
            const caption = bandKinds.filter((k) => counts[k] > 0).map((k) => `${counts[k]} ${bandLabel[k]}`).join(', ')
            const on = category === cat.name
            return (
              <li key={cat.name}>
                {/* reuse-ok: the whole category row is one toggle that filters the case list */}
                <button type="button" data-glide-row="" className={styles.cat} disabled={!started} aria-pressed={started ? on : undefined} aria-label={started ? `${cat.name} ${cat.scored ? `${Math.round(now)}%` : '\u2013'}, ${caption || 'not scored yet'}, ${size} cases. Show only these.` : `${cat.name} ${cat.base}/${size} passed by ${suite.baseline.version}`} onClick={() => { setCategory(on ? null : cat.name); setLimit(PAGE); setOpen(null) }}>
                  <span className={styles.catName}>{cat.name}</span>{' '}
                  <span className={styles.band} aria-hidden="true">
                    {/* The baseline share stays underneath, so the new result reads against it. */}
                    <span className={styles.base} style={{ transform: `scaleX(${size ? cat.base / size : 0})` }} />
                    {bandKinds.map((k) => <span key={k} className={styles.seg} data-kind={k} style={{ width: `${size ? (counts[k] / size) * 100 : 0}%` }} />)}
                  </span>
                  <span className={styles.catPct}>{started && cat.scored ? `${Math.round(now)}%` : `${cat.base}/${size}`}</span>
                </button>
              </li>
            )
          })}
        </ul>
        {started ? (
          <ul className={styles.legend} aria-label="Bar colours">
            {bandKinds.map((k) => <li key={k}><span className={styles.swatch} data-kind={k} aria-hidden="true" />{bandLabel[k]}</li>)}
          </ul>
        ) : <p className={styles.meta}>Bars show what {suite.baseline.version} passed. {emptyText}</p>}
      </div>

      <AnimatePresence initial={false}>
      {started && (
      <motion.div key="cases" className={styles.listArea} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
        <SegmentedControl
          label="Show cases"
          className={styles.filter}
          value={filter}
          onValueChange={(next) => pick(next as Filter)}
          options={filters.map((f) => ({ value: f.id, label: f.label, accessory: started ? <span className={styles.count}>{countFor(f.id)}</span> : undefined }))}
        />
        {category && (
          <Button type="button" variant="soft" size="sm" className={styles.chip} aria-label={`Clear category ${category}`} onClick={() => setCategory(null)}>
            {category}<X size={iconSize.xs} aria-hidden="true" />
          </Button>
        )}
        {visible.length === 0 ? (
          <p className={styles.empty} role="status">{emptyText}</p>
        ) : (
          <ul className={styles.cases} aria-label="Cases">
            {visible.map(({ c, r }) => {
              const k = kindOf(c, r)
              const can = Boolean(c.input) || Boolean(r.error)
              const isOpen = open === c.id
              const drillId = `${uid}-${c.id}`
              const tag = k === 'regression' ? 'Regressed' : k === 'improved' ? 'Fixed' : r.outcome === 'error' ? 'Error' : r.outcome === 'fail' ? 'Failed' : 'Passed'
              const t = triage[c.id]
              return (
                <motion.li key={c.id} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                  {can ? (
                    // reuse-ok: the whole case row is one disclosure hit area
                    <button type="button" className={styles.caseRow} aria-expanded={isOpen} aria-controls={isOpen ? drillId : undefined} onClick={() => setOpen(isOpen ? null : c.id)}>
                      <CaseBody title={c.title} category={c.category} tag={tag} kind={k} baseline={c.baseline} now={r.outcome} triaged={t && !t.busy ? (t.kind === 'issue' ? t.key : 'Accepted') : undefined} chevron />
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
          <Button type="button" variant="ghost" size="sm" className={styles.more} onClick={() => setLimit(limit + PAGE)}>
            Show more <span className={styles.count}>{rows.length - limit}</span>
          </Button>
        )}
        {status === 'error' && (
          <p className={styles.errorRow}>
            <AlertTriangle size={iconSize.sm} aria-hidden="true" /> The run stopped early.
            <Button type="button" variant="ghost" size="sm" onClick={() => void start()}>Try again</Button>
          </p>
        )}
      </motion.div>
      )}
      </AnimatePresence>
      {simulated && <p className={styles.meta}>Sample data. Runs are simulated.</p>}
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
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
        {kind === 'regression' || kind === 'fail' ? <X size={iconSize.xs} strokeWidth={2.6} aria-hidden="true" /> : kind === 'improved' || kind === 'pass' ? <Check size={iconSize.xs} strokeWidth={2.6} aria-hidden="true" /> : null}
        <span>{tag}</span>
      </span>
      {chevron && <ChevronDown size={iconSize.sm} className={styles.chev} aria-hidden="true" />}
    </>
  )
}

export default EvalSuite
