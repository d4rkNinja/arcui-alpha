'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Check, ChevronDown, CircleAlert, Copy, Database, LoaderCircle, Sparkles, Square } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import styles from './query-chart.module.css'

export type QueryChartView = 'bar' | 'line' | 'table'

export type QuerySeries = {
  /** Stable id. */
  id: string
  /** Legend label. */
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
  /** One entry per plan, region or metric. */
  series: QuerySeries[]
  /** Series add up: bars stack and totals are shown. */
  stacked?: boolean
  /** What follows each legend label. */
  legendValue?: 'sum' | 'last' | 'none'
  /** View to open on for this result. */
  chart?: QueryChartView
  /** Header of the table's first column. */
  categoryLabel?: string
  /** Formats values. */
  formatValue?: (value: number) => string
  /** One or two sentences that read the chart. */
  insight?: string
  /** Rows the query returned. */
  rowCount?: number
  /** Query time in milliseconds. */
  durationMs?: number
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
  /** Asks the starting question once the card is on screen. */
  autoRun?: boolean
  /** Keeps the SQL panel open after the query starts. */
  keepSqlOpen?: boolean
  /** Class on the card. */
  className?: string
}

const weeks = ['Aug 3', 'Aug 10', 'Aug 17', 'Aug 24', 'Aug 31', 'Sep 7', 'Sep 14', 'Sep 21', 'Sep 28', 'Oct 5', 'Oct 12', 'Oct 19']
const sampleResult: AskYourDataResult = {
  title: 'Weekly signups by plan',
  subtitle: 'Aug 3 to Oct 25 · 1,284 signups',
  categories: weeks,
  categoryLabel: 'Week',
  stacked: true,
  legendValue: 'sum',
  rowCount: 48,
  durationMs: 214,
  insight: 'Pro signups rose 67% since August.',
  series: [
    { id: 'free', label: 'Free', color: 'var(--series-1)', values: [58, 61, 55, 63, 45, 60, 64, 59, 62, 57, 61, 56] },
    { id: 'pro', label: 'Pro', color: 'var(--series-2)', values: [24, 26, 27, 29, 25, 31, 33, 34, 36, 35, 38, 40] },
    { id: 'team', label: 'Team', color: 'var(--series-3)', values: [9, 10, 11, 11, 12, 14, 14, 15, 16, 17, 18, 18] },
    { id: 'enterprise', label: 'Enterprise', color: 'var(--series-4)', values: [3, 2, 2, 2, 2, 3, 4, 3, 4, 4, 6, 5] },
  ],
}
const sampleSql = `-- Weekly signups by plan, full weeks since August
select
  date_trunc('week', u.created_at)::date as week,
  p.name as plan,
  count(*) as signups
from users u
join subscriptions s on s.user_id = u.id
join plans p on p.id = s.plan_id
where u.created_at >= date '2026-08-03'
  and u.created_at < date_trunc('week', now())
group by 1, 2
order by 1, 2;`
const sampleSuggestions = ['Weekly signups by plan', 'Monthly revenue by region', 'Top pages by visitors']
const matches = (q: string) => /sign|plan|user|week|subscri|trial|upgrade/i.test(q)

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

function niceTop(max: number) {
  const raw = Math.max(max, 1) / 3
  const mag = 10 ** Math.floor(Math.log10(raw))
  const norm = raw / mag
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag
  return { step, top: step * Math.ceil(max / step) }
}

function Chart({ result, view, reduced }: { result: AskYourDataResult; view: 'bar' | 'line'; reduced: boolean }) {
  const wrap = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(560)
  const [active, setActive] = useState<number | null>(null)
  const fmt = result.formatValue ?? ((n: number) => nf.format(n))
  const stacked = result.stacked !== false
  const H = 250
  const m = { l: 34, r: 6, t: 8, b: 26 }
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const n = result.categories.length
  const totals = result.categories.map((_, i) => result.series.reduce((s, x) => s + (x.values[i] ?? 0), 0))
  const max = view === 'bar' && stacked ? Math.max(...totals) : Math.max(...result.series.flatMap((s) => s.values))
  const { step, top } = niceTop(max)
  const innerW = w - m.l - m.r
  const innerH = H - m.t - m.b
  const band = innerW / n
  const y = (v: number) => m.t + innerH - (v / top) * innerH
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step)
  const every = Math.max(1, Math.ceil(46 / band))
  const move = (clientX: number) => {
    const r = wrap.current?.getBoundingClientRect()
    if (!r) return
    const idx = Math.floor((clientX - r.left - m.l) / band)
    setActive(idx >= 0 && idx < n ? idx : null)
  }
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); setActive((a) => (a === null ? 0 : Math.min(n - 1, a + 1))) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); setActive((a) => (a === null ? n - 1 : Math.max(0, a - 1))) }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0) }
    else if (e.key === 'End') { e.preventDefault(); setActive(n - 1) }
    else if (e.key === 'Escape') setActive(null)
  }
  const readout = active === null ? '' : `${result.categories[active]}: ${result.series.map((s) => `${s.label} ${fmt(s.values[active] ?? 0)}`).join(', ')}${stacked ? `, total ${fmt(totals[active])}` : ''}`
  const cx0 = (i: number) => m.l + band * (i + 0.5)
  const bw = Math.min(band * 0.62, 40)
  const flip = active !== null && cx0(active) > w * 0.6
  return (
    <div ref={wrap} className={styles.chart} tabIndex={0} role="group" aria-label={`${result.title} chart. Use arrow keys to read each ${result.categoryLabel?.toLowerCase() ?? 'category'}.`} onKeyDown={onKey} onPointerMove={(e) => move(e.clientX)} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} role="img" aria-hidden="true">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={m.l} x2={w - m.r} y1={y(t)} y2={y(t)} className={t === 0 ? styles.axis : styles.grid} />
            <text x={m.l - 8} y={y(t) + 4} textAnchor="end" className={styles.tick}>{fmt(t)}</text>
          </g>
        ))}
        {active !== null && <rect x={m.l + band * active} y={m.t} width={band} height={innerH} className={styles.hover} />}
        {view === 'bar'
          ? result.categories.map((_, i) => {
              let acc = 0
              return (
                <g key={i}>
                  {result.series.map((s, si) => {
                    const v = s.values[i] ?? 0
                    const per = stacked ? bw : bw / result.series.length
                    const x = stacked ? cx0(i) - bw / 2 : cx0(i) - bw / 2 + si * per
                    const y0 = stacked ? y(acc + v) : y(v)
                    const h = stacked ? y(acc) - y(acc + v) : y(0) - y(v)
                    acc += v
                    return (
                      <motion.rect key={s.id} x={x} y={y0} width={per} height={Math.max(0, h)} stroke="var(--surface)" strokeWidth={stacked ? 1 : 0} fill={s.color ?? `var(--series-${(si % 4) + 1})`} className={styles.bar} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ ...transitions.chart, delay: reduced ? 0 : Math.min(i * 0.015, 0.18) }} />
                    )
                  })}
                </g>
              )
            })
          : result.series.map((s, si) => {
              const d = s.values.map((v, i) => `${i ? 'L' : 'M'}${cx0(i).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
              return <motion.path key={s.id} d={d} fill="none" stroke={s.color ?? `var(--series-${(si % 4) + 1})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered * 1.6 }} />
            })}
        {result.categories.map((c, i) => (i % every === 0 ? <text key={c} x={cx0(i)} y={H - 6} textAnchor="middle" className={styles.tick}>{c}</text> : null))}
      </svg>
      {active !== null && (
        <div className={styles.tip} style={flip ? { right: w - cx0(active) + 12 } : { left: cx0(active) + 12 }}>
          <b>{result.categories[active]}</b>
          {result.series.map((s, si) => (
            <span key={s.id}><i style={{ background: s.color ?? `var(--series-${(si % 4) + 1})` }} />{s.label}<em>{fmt(s.values[active] ?? 0)}</em></span>
          ))}
          {stacked && <span className={styles.total}>Total<em>{fmt(totals[active])}</em></span>}
        </div>
      )}
      <span role="status" className={styles.sr}>{readout}</span>
    </div>
  )
}

/** Ask a question in plain language: PostgreSQL streams into a collapsible, highlighted panel, the query runs with a rolling row count, and the answer builds as stacked bars, lines or a table with a one line insight. Simulated with sample data unless `generateSql` and `runQuery` are passed. */
export function QueryChart({
  defaultQuestion = 'Weekly signups by plan',
  question: controlled,
  onQuestionChange,
  placeholder = 'Ask a question about your data',
  source = { name: 'analytics', dialect: 'PostgreSQL' },
  suggestions = sampleSuggestions,
  generateSql,
  runQuery,
  onResult,
  onError,
  chart: controlledChart,
  defaultChart = 'bar',
  onChartChange,
  autoRun = false,
  keepSqlOpen = false,
  className,
}: QueryChartProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const simulated = !generateSql && !runQuery
  const root = useRef<HTMLElement>(null)
  const sqlId = useId()
  const [qState, setQState] = useState(defaultQuestion)
  const q = controlled ?? qState
  const [stage, setStage] = useState<'idle' | 'writing' | 'running' | 'done' | 'error'>(simulated ? 'done' : 'idle')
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
    setError(text)
    setMessage(`Couldn't answer: ${text}`)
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
          throw new Error(`No table in ${source.name} matches that question.`)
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
    void navigator.clipboard?.writeText(sql).catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1600)
  }
  const toggle = () => { setOpen(!open); setTouched(true) }
  const setView = (v: QueryChartView) => { setInnerChart(v); onChartChange?.(v) }
  const order: QueryChartView[] = ['bar', 'line', 'table']
  const onSeg = (e: ReactKeyboardEvent) => {
    const i = order.indexOf(view)
    if (e.key === 'ArrowRight') { e.preventDefault(); setView(order[(i + 1) % 3]) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); setView(order[(i + 2) % 3]) }
  }

  const fmt = result?.formatValue ?? ((n: number) => nf.format(n))
  const meta = [source.dialect, stage === 'idle' || stage === 'error' ? null : stage === 'writing' ? null : `${nf.format(rows)}${stage === 'running' && total ? ` of ${nf.format(total)}` : ''} rows`, stage === 'done' && result?.durationMs ? (result.durationMs >= 1000 ? `${(result.durationMs / 1000).toFixed(1)}s` : `${result.durationMs}ms`) : null].filter(Boolean).join(' · ')
  const statusIcon: ReactNode = stage === 'done' ? <Check size={16} className={styles.ok} aria-hidden="true" /> : stage === 'error' ? <CircleAlert size={16} className={styles.bad} aria-hidden="true" /> : busy ? <LoaderCircle size={16} className={styles.spin} aria-hidden="true" /> : null
  const statusLabel = stage === 'writing' ? 'Writing SQL' : stage === 'running' ? 'Running query' : stage === 'error' ? 'Failed' : stage === 'done' ? 'Done' : ''
  const swap = reduced ? { initial: false as const } : { initial: { opacity: 0, y: 2 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0 }, transition: { duration: duration.fast } }

  return (
    <section ref={root} className={cx(styles.root, className)} aria-label="Ask your data">
      <form className={styles.ask} onSubmit={(e) => { e.preventDefault(); if (busy) stop(); else ask() }}>
        <span className={styles.source}><Database size={15} aria-hidden="true" /><span className={styles.sourceName}>{source.name}</span></span>
        <input className={styles.input} value={q} placeholder={placeholder} aria-label="Question" onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && busy) stop() }} />
        <button type="submit" className={styles.submit} aria-label={busy ? 'Stop' : 'Ask'}>
          {busy ? <Square size={12} fill="currentColor" aria-hidden="true" /> : <ArrowUp size={16} aria-hidden="true" />}
        </button>
      </form>

      {stage !== 'idle' && (
        <div className={styles.sqlRow}>
          <button type="button" className={styles.sqlToggle} aria-expanded={open} aria-controls={sqlId} onClick={toggle}>
            <Database size={16} className={styles.pg} aria-hidden="true" />
            <span className={styles.sqlTitle}>Generated SQL</span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={meta} className={styles.meta} {...swap}>{meta}</motion.span>
            </AnimatePresence>
          </button>
          <span className={styles.status}>{statusIcon}<span className={busy || stage === 'error' ? styles.statusText : styles.sr}>{statusLabel}</span></span>
          <button type="button" className={styles.icon} onClick={copy} aria-label={copied ? 'Copied SQL' : 'Copy SQL'} disabled={!sql}>{copied ? <Check size={15} /> : <Copy size={15} />}</button>
          <button type="button" className={styles.icon} tabIndex={-1} aria-hidden="true" onClick={toggle}><ChevronDown size={16} className={cx(styles.chev, open && styles.chevOpen)} /></button>
        </div>
      )}
      <AnimatePresence initial={false}>
        {open && stage !== 'idle' && (
          <motion.div id={sqlId} className={styles.clip} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
            <pre className={styles.code} tabIndex={0} aria-label="Generated SQL">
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
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.stage} aria-busy={busy}>
        <AnimatePresence mode="wait" initial={false}>
          {stage === 'done' && result ? (
            <motion.div key={`${result.title}-${asked.current}`} className={styles.result} {...swap}>
              <div className={styles.rhead}>
                <div className={styles.rtitle}>
                  <h3>{result.title}</h3>
                  {result.subtitle && <p>{result.subtitle}</p>}
                </div>
                <div className={styles.seg} role="radiogroup" aria-label="Chart view" onKeyDown={onSeg}>
                  {order.map((v) => (
                    <button key={v} type="button" role="radio" aria-checked={view === v} tabIndex={view === v ? 0 : -1} className={cx(styles.segBtn, view === v && styles.segOn)} onClick={() => setView(v)}>{v === 'bar' ? 'Bar' : v === 'line' ? 'Line' : 'Table'}</button>
                  ))}
                </div>
              </div>
              <ul className={styles.legend}>
                {result.series.map((s, si) => {
                  const mode = result.legendValue ?? (result.stacked !== false ? 'sum' : 'none')
                  const val = mode === 'sum' ? s.values.reduce((a, b) => a + b, 0) : mode === 'last' ? s.values[s.values.length - 1] : null
                  return (
                    <li key={s.id}><i style={{ background: s.color ?? `var(--series-${(si % 4) + 1})` }} />{s.label}{val !== null && <b>{fmt(val)}</b>}</li>
                  )
                })}
              </ul>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={view} className={styles.view} {...swap}>
                  {view === 'table' ? (
                    <div className={styles.tableWrap} tabIndex={0} role="region" aria-label={`${result.title} table`}>
                      <table className={styles.table}>
                        <thead>
                          <tr><th scope="col">{result.categoryLabel ?? 'Category'}</th>{result.series.map((s) => <th scope="col" key={s.id} className={styles.r}>{s.label}</th>)}{result.stacked !== false && <th scope="col" className={styles.r}>Total</th>}</tr>
                        </thead>
                        <tbody>
                          {result.categories.map((c, i) => (
                            <tr key={c}><th scope="row">{c}</th>{result.series.map((s) => <td key={s.id} className={styles.r}>{fmt(s.values[i] ?? 0)}</td>)}{result.stacked !== false && <td className={styles.r}>{fmt(result.series.reduce((a, s) => a + (s.values[i] ?? 0), 0))}</td>}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <Chart result={result} view={view} reduced={reduced} />
                  )}
                </motion.div>
              </AnimatePresence>
              {insight && (
                <p className={styles.insight}>
                  <Sparkles size={14} className={styles.sparkle} aria-hidden="true" />
                  <span>
                    {insightWords.map((w, i) => <span key={i} className={cx(styles.tok, i >= insightShown && styles.hide)}>{w}</span>)}
                  </span>
                </p>
              )}
            </motion.div>
          ) : stage === 'writing' || stage === 'running' ? (
            <motion.div key="busy" className={styles.skeleton} {...swap}>
              <span className={cx(styles.skelBar, !reduced && styles.breathe)} />
              <span className={styles.skelText}>{stage === 'writing' ? 'Writing SQL' : 'Running query'}</span>
            </motion.div>
          ) : stage === 'error' ? (
            <motion.div key="error" className={styles.empty} {...swap}>
              <p className={styles.errMsg}><CircleAlert size={15} aria-hidden="true" />{error}</p>
              <div className={styles.chips}>
                <button type="button" className={styles.chip} onClick={() => ask()}>Try again</button>
                {suggestions.map((s) => <button key={s} type="button" className={styles.chip} onClick={() => { setQuestion(s); ask(s) }}>{s}</button>)}
              </div>
            </motion.div>
          ) : (
            <motion.div key="idle" className={styles.empty} {...swap}>
              <p className={styles.hint}>Ask a question about {source.name} and the answer is charted here.</p>
              {suggestions.length > 0 && (
                <div className={styles.chips}>
                  {suggestions.map((s) => <button key={s} type="button" className={styles.chip} onClick={() => { setQuestion(s); ask(s) }}>{s}</button>)}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <span role="status" className={styles.sr}>{message}</span>
    </section>
  )
}
