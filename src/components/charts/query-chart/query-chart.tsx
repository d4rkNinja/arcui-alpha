'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, CircleAlert, Code, Copy, LoaderCircle, Square } from 'lucide-react'
import { useId, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { iconSize, duration, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import styles from './query-chart.module.css'
import { Button } from '../../actions/button/button'
import { ChartState } from '../core/chart'
import { ChartCard, ChartDemo, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'

export type QueryChartView = 'bar' | 'line' | 'table'

export type QuerySeries = {
  /** Stable id. */
  id: string
  /** Panel label. */
  label: string
  /** One value per category. */
  values: number[]
  /** CSS color, defaults to --series-1 through --series-4. */
  color?: string
}

export type AskYourDataResult = {
  /** Chart title. */
  title: string
  /** Quiet line under the title. */
  subtitle?: string
  /** X axis labels in order. */
  categories: string[]
  /** One entry per line, berth class or metric. Each gets its own small panel. */
  series: QuerySeries[]
  /** Series add up: the table gains a total column. */
  stacked?: boolean
  /** What each panel shows beside its label when nothing is picked. */
  legendValue?: 'sum' | 'last' | 'none'
  /** View to open on for this result. */
  chart?: QueryChartView
  /** Header of the table's first column. */
  categoryLabel?: string
  /** Formats values. */
  formatValue?: (value: number) => string
  /** One or two sentences that read the chart. They lead the answer. */
  insight?: string
  /** Rows the query returned. */
  rowCount?: number
  /** Query time in milliseconds. */
  durationMs?: number
  /** Total of every series in the period before. Shows the change beside the headline. */
  previousTotal?: number
}

export type QueryChartProps = {
  /** Starting question when uncontrolled. */
  defaultQuestion?: string
  /** Controlled question text. */
  question?: string
  /** Called as the person types or picks a suggestion. */
  onQuestionChange?: (question: string) => void
  /** Placeholder for the empty field. */
  placeholder?: string
  /** The database the question runs against. */
  source?: { name: string; dialect?: string }
  /** Questions offered in the empty state. Pass an empty list to hide them. */
  suggestions?: string[]
  /** Writes SQL. Return the whole string or an async iterable of chunks. Simulated when omitted. */
  generateSql?: (question: string, context: { signal: AbortSignal }) => Promise<string | AsyncIterable<string>> | string | AsyncIterable<string>
  /** Runs the SQL read only and returns a chart ready result. Simulated when omitted. */
  runQuery?: (sql: string, context: { signal: AbortSignal; question: string; onProgress: (scanned: number, total?: number) => void }) => Promise<AskYourDataResult>
  /** Called once a result is charted. */
  onResult?: (result: AskYourDataResult, details: { question: string; sql: string }) => void
  /** Called when writing or running fails. */
  onError?: (error: unknown, details: { question: string; stage: 'sql' | 'query' }) => void
  /** Controlled view. */
  chart?: QueryChartView
  /** View for results that do not set result.chart. */
  defaultChart?: QueryChartView
  /** Called when the person switches the view. */
  onChartChange?: (chart: QueryChartView) => void
  /** Asks the starting question once the panel is on screen. */
  autoRun?: boolean
  /** Keeps the query text open after the query starts. */
  keepSqlOpen?: boolean
  /** The card title. */
  title?: string
  /** Class on the card. */
  className?: string
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
}

const days = ['Dec 1', 'Dec 2', 'Dec 3', 'Dec 4', 'Dec 5', 'Dec 6', 'Dec 7', 'Dec 8', 'Dec 9', 'Dec 10', 'Dec 11', 'Dec 12', 'Dec 13', 'Dec 14']
const dollars = (n: number) => `$${n.toLocaleString('en-US')}`
const sampleResult: AskYourDataResult = {
  title: 'Revenue by plan',
  subtitle: 'Paid invoices, 1 to 14 December',
  categories: days,
  categoryLabel: 'Day',
  stacked: true,
  legendValue: 'sum',
  formatValue: dollars,
  rowCount: 42,
  durationMs: 187,
  previousTotal: 40850,
  insight: 'Business brought in the most, and all three plans peaked on 8 December.',
  series: [
    { id: 'business', label: 'Business', color: 'var(--series-1)', values: [1480, 1620, 1390, 1550, 1710, 640, 590, 2440, 1980, 1760, 1690, 1830, 720, 660] },
    { id: 'team', label: 'Team', color: 'var(--series-2)', values: [1120, 1090, 1240, 1180, 1310, 480, 420, 1790, 1430, 1350, 1290, 1400, 530, 470] },
    { id: 'pro', label: 'Pro', color: 'var(--series-3)', values: [640, 690, 610, 720, 700, 310, 280, 980, 810, 760, 740, 790, 340, 300] },
  ],
}
const sampleSql = `-- Revenue by plan, 1 to 14 December
select
  date_trunc('day', i.paid_at)::date as day,
  p.name as plan,
  sum(i.amount_cents) / 100 as revenue
from invoices i
join plans p on p.id = i.plan_id
where i.paid_at >= date '2025-12-01'
  and i.paid_at < date '2025-12-15'
group by 1, 2
order by 1, 2;`
const sampleSuggestions = ['Revenue by plan each day', 'Refunds by plan', 'New subscriptions by week']
const matches = (q: string) => /revenue|plan|invoice|refund|payment|subscription|customer|signup|seat|churn|day|week|month/i.test(q)

const keywords = new Set(['select', 'from', 'join', 'on', 'where', 'group', 'order', 'by', 'and', 'or', 'as', 'date', 'left', 'inner', 'having', 'limit', 'distinct', 'desc', 'asc', 'with', 'not', 'null', 'in'])
type Tok = { text: string; kind: 'kw' | 'fn' | 'num' | 'str' | 'com' | 'plain'; i: number }
function tokenize(sql: string): Tok[][] {
  let i = 0
  return sql.split('\n').map((line) => {
    const parts = line.match(/--.*$|'[^']*'|\s+|[A-Za-z_][A-Za-z0-9_]*|\d+|./g) ?? []
    return parts.map((text, k): Tok => {
      let kind: Tok['kind'] = 'plain'
      if (text.startsWith('--')) kind = 'com'
      else if (text.startsWith("'")) kind = 'str'
      else if (/^\d+$/.test(text)) kind = 'num'
      else if (/^[A-Za-z_]/.test(text)) kind = keywords.has(text.toLowerCase()) ? 'kw' : parts[k + 1] === '(' ? 'fn' : 'plain'
      return { text, kind, i: i++ }
    })
  })
}

const nf = new Intl.NumberFormat('en-US')
const BIG = 1e9

const PW = 240
const PH = 80
const PAD_X = 6
const PAD_T = 8
const PAD_B = 4

/** Small multiples: one panel per series, each on its own scale, all sharing the picked category. */
function Panels({ result, view, reduced }: { result: AskYourDataResult; view: 'bar' | 'line'; reduced: boolean }) {
  const [active, setActive] = useState<number | null>(null)
  const fmt = result.formatValue ?? ((n: number) => nf.format(n))
  const n = result.categories.length
  const band = (PW - PAD_X * 2) / Math.max(n, 1)
  const innerH = PH - PAD_T - PAD_B
  const mode = result.legendValue ?? 'sum'
  const cx0 = (i: number) => PAD_X + band * (i + 0.5)
  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    if (!r.width) return
    const idx = Math.floor(((clientX - r.left) / r.width * PW - PAD_X) / band)
    setActive(idx >= 0 && idx < n ? idx : null)
  }
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); setActive((a) => (a === null ? 0 : Math.min(n - 1, a + 1))) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setActive((a) => (a === null ? n - 1 : Math.max(0, a - 1))) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(n - 1) }
    else if (e.key === 'Escape') setActive(null)
  }
  const readout = active === null ? '' : `${result.categories[active]}: ${result.series.map((s) => `${s.label} ${fmt(s.values[active] ?? 0)}`).join(', ')}`
  return (
    <div className={styles.panels} tabIndex={0} role="group" aria-label={`${result.title} panels. Use arrow keys to read each ${result.categoryLabel?.toLowerCase() ?? 'category'}.`} onKeyDown={onKey} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}>
      {result.series.map((s, si) => {
        const color = s.color ?? `var(--series-${(si % 4) + 1})`
        const top = Math.max(...s.values, 1)
        const y = (v: number) => PAD_T + innerH * (1 - v / top)
        const peak = s.values.indexOf(Math.max(...s.values))
        const sum = s.values.reduce((a, b) => a + b, 0)
        const last = s.values[s.values.length - 1] ?? 0
        const shownValue = active !== null ? s.values[active] ?? 0 : mode === 'sum' ? sum : mode === 'last' ? last : top
        const caption = active !== null ? result.categories[active] : mode === 'sum' ? 'total' : mode === 'last' ? 'latest' : 'peak'
        const line = s.values.map((v, i) => `${i ? 'L' : 'M'}${cx0(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
        const area = `${line} L${cx0(n - 1).toFixed(1)} ${y(0).toFixed(1)} L${cx0(0).toFixed(1)} ${y(0).toFixed(1)} Z`
        return (
          <div key={s.id} className={styles.panel}>
            <div className={styles.phead}>
              <span className={styles.pname}><i style={{ background: color }} />{s.label}</span>
              <span className={styles.pval}><b>{fmt(shownValue)}</b><em>{caption}</em></span>
            </div>
            <svg className={styles.psvg} viewBox={`0 0 ${PW} ${PH}`} preserveAspectRatio="none" aria-hidden="true" onPointerMove={(e) => pick(e.clientX, e.currentTarget)}>
              <line x1={PAD_X} x2={PW - PAD_X} y1={y(0)} y2={y(0)} className={styles.axis} />
              {active !== null && <rect x={PAD_X + band * active} y={PAD_T} width={band} height={innerH} className={styles.hover} />}
              {view === 'bar'
                ? s.values.map((v, i) => (
                    <motion.rect key={i} x={cx0(i) - band * 0.3} y={y(v)} width={band * 0.6} height={Math.max(0, y(0) - y(v))} fill={color} opacity={active === null || active === i ? 1 : 0.45} className={styles.bar} style={{ originY: 1 }} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ ...transitions.chart, delay: reduced ? 0 : Math.min(i * stagger.word / 2, duration.spring) }} />
                  ))
                : (
                  <>
                    <motion.path d={area} style={{ fill: `color-mix(in oklab, ${color} 14%, transparent)` }} stroke="none" initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.page} />
                    <motion.path d={line} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={transitions.page} />
                  </>
                )}
              {view === 'line' && <line x1={cx0(active ?? peak)} x2={cx0(active ?? peak)} y1={y(s.values[active ?? peak] ?? 0)} y2={y(s.values[active ?? peak] ?? 0) + 0.01} stroke={color} strokeWidth="7" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
            </svg>
            <div className={styles.pfoot}>
              <span>{result.categories[0]}</span>
              <span>{result.categories[n - 1]}</span>
            </div>
          </div>
        )
      })}
      <span role="status" className={styles.sr}>{readout}</span>
    </div>
  )
}

type StepState = 'pending' | 'active' | 'done' | 'error'

/** A question box for a database. The answer leads with a total and one sentence, then a small chart per series as lines, columns or a table. The streaming, highlighted SQL opens above the answer. Simulated with sample data unless `generateSql` and `runQuery` are passed. */
export function QueryChart({
  defaultQuestion = 'Revenue by plan each day',
  question: controlled,
  onQuestionChange,
  placeholder = 'Ask about billing',
  source = { name: 'billing_prod', dialect: 'SQL' },
  suggestions = sampleSuggestions,
  generateSql,
  runQuery,
  onResult,
  onError,
  chart: controlledChart,
  defaultChart = 'line',
  onChartChange,
  autoRun = false,
  keepSqlOpen = false,
  title = 'Ask your data',
  className, loading = false,
}: QueryChartProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const simulated = !generateSql && !runQuery
  const root = useRef<HTMLDivElement>(null)
  const sqlId = useId()
  const [qState, setQState] = useState(defaultQuestion)
  const q = controlled ?? qState
  const [stage, setStage] = useState<'idle' | 'writing' | 'running' | 'done' | 'error'>(simulated ? 'done' : 'idle')
  const [failedAt, setFailedAt] = useState<'sql' | 'query'>('sql')
  const [sql, setSql] = useState(simulated ? sampleSql : '')
  const [sqlDone, setSqlDone] = useState(simulated)
  const [revealed, setRevealed] = useState(simulated ? BIG : 0)
  const [insightAt, setInsightAt] = useState(simulated ? BIG : 0)
  const [result, setResult] = useState<AskYourDataResult | null>(simulated ? sampleResult : null)
  const [rows, setRows] = useState(simulated ? sampleResult.rowCount ?? 0 : 0)
  const [total, setTotal] = useState<number | undefined>(simulated ? sampleResult.rowCount : undefined)
  const [open, setOpen] = useState(false)
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState('')
  const [innerChart, setInnerChart] = useState<QueryChartView | null>(null)
  const [copied, setCopied] = useState(false)
  const [message, setMessage] = useState('')
  const ctl = useRef<AbortController | null>(null)
  const begun = useRef(false)
  const finishing = useRef(false)
  const asked = useRef('')

  const view = controlledChart ?? innerChart ?? result?.chart ?? defaultChart
  const lines = useMemo(() => tokenize(sql), [sql])
  const tokenCount = lines.reduce((n, l) => n + l.length, 0)
  const shown = reduced ? BIG : revealed
  const insight = result?.insight ?? ''
  const insightWords = useMemo(() => insight.split(/(\s+)/).filter(Boolean), [insight])
  const insightShown = reduced ? BIG : insightAt
  const busy = stage === 'writing' || stage === 'running'

  const setQuestion = (v: string) => {
    if (controlled === undefined) setQState(v)
    onQuestionChange?.(v)
  }

  const fail = (e: unknown, at: 'sql' | 'query', text: string) => {
    setStage('error')
    setFailedAt(at)
    setError(text)
    setMessage(`Could not answer: ${text}`)
    onError?.(e, { question: asked.current, stage: at })
  }

  const finish = (r: AskYourDataResult) => {
    setResult(r)
    setRows(r.rowCount ?? rows)
    setInsightAt(0)
    setStage('done')
    setInnerChart(null)
    setMessage(`${r.title}${r.rowCount ? `, ${r.rowCount} rows` : ''}. ${r.insight ?? ''}${simulated ? ' Simulated with sample data, nothing was queried.' : ''}`)
    onResult?.(r, { question: asked.current, sql })
  }

  const ask = (text = q) => {
    const question = text.trim()
    if (!question) return
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    asked.current = question
    begun.current = false
    finishing.current = false
    setStage('writing')
    setResult(null)
    setError('')
    setSql('')
    setSqlDone(false)
    setRevealed(0)
    setRows(0)
    setTotal(undefined)
    setOpen(true)
    setTouched(false)
    setMessage('Writing SQL.')
    void (async () => {
      try {
        if (generateSql) {
          const out = await generateSql(question, { signal: c.signal })
          if (typeof out === 'string') setSql(out)
          else {
            let acc = ''
            for await (const chunk of out) {
              if (c.signal.aborted) return
              acc += chunk
              setSql(acc)
            }
          }
          if (!c.signal.aborted) setSqlDone(true)
        } else if (!matches(question)) {
          throw new Error(`No table in ${source.name} fits that question.`)
        } else {
          setSql(sampleSql)
          setSqlDone(true)
        }
      } catch (e) {
        if (!c.signal.aborted) fail(e, 'sql', e instanceof Error ? e.message : 'Could not write SQL.')
      }
    })()
  }

  const stop = () => {
    ctl.current?.abort()
    setStage(result ? 'done' : 'idle')
    setMessage('Stopped.')
  }

  const beginRun = () => {
    if (begun.current) return
    begun.current = true
    setStage('running')
    if (!keepSqlOpen && !touched) setOpen(false)
    setMessage('Running the query.')
    const c = ctl.current
    if (runQuery && c) {
      runQuery(sql, { signal: c.signal, question: asked.current, onProgress: (n, t) => { setRows(n); if (t !== undefined) setTotal(t) } }).then(
        (r) => { if (!c.signal.aborted) finish(r) },
        (e: unknown) => { if (!c.signal.aborted) fail(e, 'query', e instanceof Error ? e.message : 'The query failed.') },
      )
    } else setTotal(sampleResult.rowCount)
  }

  useInterval(() => {
    if (stage === 'writing') {
      if (sqlDone && shown >= tokenCount) beginRun()
      else setRevealed((r) => r + 8)
    } else if (stage === 'running' && !runQuery) {
      const t = sampleResult.rowCount ?? 0
      if (rows >= t) {
        if (!finishing.current) {
          finishing.current = true
          later(() => finish(sampleResult), 120)
        }
      } else setRows((r) => Math.min(t, r + 3))
    } else if (stage === 'done' && insightAt < insightWords.length) setInsightAt((n) => n + 8)
  }, stage === 'writing' || (stage === 'running' && !runQuery) || (stage === 'done' && insightAt < insightWords.length && !reduced) ? 34 : null)

  useEffect(() => {
    if (reduced && stage === 'writing' && sqlDone) beginRun()
    if (reduced && stage === 'running' && !runQuery) finish(sampleResult)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, stage, sqlDone])

  useEffect(() => () => ctl.current?.abort(), [])

  useEffect(() => {
    if (!autoRun) return
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); ask() } }, { threshold: 0.35 })
    io.observe(el)
    return () => io.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRun])

  const copy = () => {
    try {
      void navigator.clipboard?.writeText(sql).catch(() => undefined)
    } catch {
      /* clipboard refused */
    }
    setCopied(true)
    later(() => setCopied(false), 1600)
  }
  const toggle = () => { setOpen(!open); setTouched(true) }
  const setView = (v: QueryChartView) => { setInnerChart(v); onChartChange?.(v) }
  const order: QueryChartView[] = ['line', 'bar', 'table']
  const viewLabel: Record<QueryChartView, string> = { line: 'Lines', bar: 'Columns', table: 'Grid' }
  const onSeg = (e: ReactKeyboardEvent) => {
    const i = order.indexOf(view)
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: 2, ArrowUp: 2 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = (i + step) % 3
    setView(order[next])
    // Focus follows the choice, as in any radio group; otherwise it stays on a button that left the tab order.
    e.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus()
  }

  const fmt = result?.formatValue ?? ((n: number) => nf.format(n))
  const taken = result?.durationMs ? (result.durationMs >= 1000 ? `${(result.durationMs / 1000).toFixed(1)}s` : `${result.durationMs}ms`) : ''
  const rowText = stage === 'running' ? `${nf.format(rows)}${total ? ` of ${nf.format(total)}` : ''} rows` : stage === 'done' ? `${nf.format(rows)} rows${taken ? ` in ${taken}` : ''}` : ''
  const stepIcon = (s: StepState): ReactNode => (s === 'done' ? <Check size={iconSize.sm} className={styles.ok} aria-hidden="true" /> : s === 'error' ? <CircleAlert size={iconSize.sm} className={styles.bad} aria-hidden="true" /> : s === 'active' ? <LoaderCircle size={iconSize.sm} className={styles.spin} aria-hidden="true" /> : <span className={styles.dot} />)
  const swap = reduced ? { initial: false as const } : { initial: { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: transitions.instant }
  const sum = result ? result.series.reduce((a, s) => a + s.values.reduce((x, y) => x + y, 0), 0) : 0
  const summary = stage === 'done' ? `${source.dialect ? `${source.dialect} query` : 'Query'} returned ${rowText}` : stage === 'writing' ? 'Writing the query' : stage === 'running' ? `Running the query${rows ? `, ${rowText}` : ''}` : failedAt === 'sql' ? 'No query was written' : 'The query did not finish'
  const mark: StepState = stage === 'done' ? 'done' : stage === 'error' ? 'error' : 'active'

  const panelOpen = open && stage !== 'idle' && !(stage === 'error' && !sql)

  return (
    <div ref={root} className={styles.shell}>
      <ChartCard className={className} title={title} detail={`Read only on ${source.name}`}>
        {loading ? <div data-pending=""><ChartState state="loading" height={360} shape="line" /></div> : (
          <>
            <form className={styles.ask} onSubmit={(e) => { e.preventDefault(); if (busy) stop(); else ask() }}>
              <input className={styles.input} value={q} placeholder={placeholder} aria-label="Question" onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && busy) stop() }} />
              <Button type="submit" variant="primary">
                {busy ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : null}
                {busy ? 'Stop' : 'Ask'}
              </Button>
            </form>

            {stage !== 'idle' && (
              <div className={styles.query}>
                <div className={styles.queryBar}>
                  <span className={styles.summary} data-state={mark}>{stepIcon(mark)}<span>{summary}</span></span>
                  {!(stage === 'error' && !sql) && <Button size="sm" variant="ghost" aria-expanded={panelOpen} aria-controls={sqlId} onClick={toggle}>
                    <Code size={iconSize.sm} aria-hidden="true" />
                    {panelOpen ? 'Hide query' : 'Show query'}
                  </Button>}
                </div>
                <AnimatePresence initial={false}>
                  {panelOpen && (
                    <motion.div key="log" id={sqlId} className={styles.log} role="region" aria-label="Query log" {...collapse}>
                      <div className={styles.sheet}>
                        <pre className={styles.code} tabIndex={0} aria-label="Query text">
                          <code>
                            {lines.map((line, li) => (
                              <span key={li} className={styles.line}>
                                <span className={styles.ln} aria-hidden="true">{li + 1}</span>
                                <span>
                                  {line.map((t) => (
                                    <span key={t.i} className={cx(styles.tok, styles[t.kind], t.i >= shown && styles.hide)} aria-hidden={t.i >= shown || undefined}>{t.text}</span>
                                  ))}
                                </span>
                              </span>
                            ))}
                          </code>
                        </pre>
                        <span className={styles.copy}><Button size="sm" variant="ghost" iconOnly onClick={copy} aria-label={copied ? 'Copied query' : 'Copy query'} disabled={!sql}>{copied ? <Check size={iconSize.sm} aria-hidden="true" /> : <Copy size={iconSize.sm} aria-hidden="true" />}</Button></span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            <div className={styles.stage} aria-busy={busy}>
              <AnimatePresence mode="wait" initial={false}>
                {stage === 'done' && result ? (
                  <motion.div key={`${result.title}-${asked.current}`} className={styles.result} {...swap}>
                    <div className={styles.answer}>
                      <h4 className={styles.rtitle}>{result.title}{result.subtitle && <span>{result.subtitle}</span>}</h4>
                      <ChartHeadline
                        figure={<span>{fmt(sum)}</span>}
                        change={percentChange(sum, result.previousTotal)}
                        caption={insight && insightWords.map((w, i) => <span key={i} className={cx(styles.tok, i >= insightShown && styles.hide)}>{w}</span>)}
                      />
                    </div>
                    <div className={styles.seg} role="radiogroup" aria-label="Chart view" onKeyDown={onSeg}>
                      <ElasticIndicator selector='[aria-checked="true"]' className={styles.pill} />
                      {order.map((v) => (
                        <button key={v} type="button" role="radio" aria-checked={view === v} tabIndex={view === v ? 0 : -1} className={styles.segBtn} onClick={() => setView(v)}>{viewLabel[v]}</button>
                      ))}
                    </div>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div key={view} className={styles.view} {...swap}>
                        {view === 'table' ? (
                          <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={`${result.title} table`}>
                            <table className={styles.table}>
                              <thead>
                                <tr><th scope="col">{result.categoryLabel ?? 'Category'}</th>{result.series.map((s) => <th scope="col" key={s.id} className={styles.r}>{s.label}</th>)}{result.stacked === true && <th scope="col" className={styles.r}>Total</th>}</tr>
                              </thead>
                              <tbody>
                                {result.categories.map((c, i) => (
                                  <tr key={c}><th scope="row">{c}</th>{result.series.map((s) => <td key={s.id} className={styles.r}>{fmt(s.values[i] ?? 0)}</td>)}{result.stacked === true && <td className={styles.r}>{fmt(result.series.reduce((a, s) => a + (s.values[i] ?? 0), 0))}</td>}</tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <Panels result={result} view={view} reduced={reduced} />
                        )}
                      </motion.div>
                    </AnimatePresence>
                  </motion.div>
                ) : stage === 'writing' || stage === 'running' ? (
                  <motion.div key="busy" {...swap}>
                    <ChartState state="loading" height={240} shape="line" />
                  </motion.div>
                ) : stage === 'error' ? (
                  <motion.div key="error" className={styles.empty} {...swap}>
                    <p className={styles.errMsg}><CircleAlert size={iconSize.md} aria-hidden="true" />{error}</p>
                    <div className={styles.chips}>
                      <Button size="sm" variant="secondary" onClick={() => ask()}>Try again</Button>
                      {suggestions.map((s) => <Button key={s} size="sm" variant="ghost" onClick={() => { setQuestion(s); ask(s) }}>{s}</Button>)}
                    </div>
                  </motion.div>
                ) : (
                  <motion.div key="idle" className={styles.empty} {...swap}>
                    <p className={styles.hint}>Ask about {source.name} and the answer is charted here.</p>
                    {suggestions.length > 0 && (
                      <div className={styles.chips}>
                        {suggestions.map((s) => <Button key={s} size="sm" variant="secondary" onClick={() => { setQuestion(s); ask(s) }}>{s}</Button>)}
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </>
        )}
        <span role="status" className={styles.sr}>{message}</span>
      </ChartCard>
    </div>
  )
}

/** The question card with its loading and empty states one click away. */
export function QueryChartDemo() {
  return (
    <ChartDemo label="Query chart" note="Simulated with sample data. Nothing is queried.">
      {({ loading, empty }) => <QueryChart key={String(empty)} loading={loading} defaultQuestion={empty ? '' : undefined} {...(empty ? { generateSql: async () => '', runQuery: async () => sampleResult } : {})} />}
    </ChartDemo>
  )
}
