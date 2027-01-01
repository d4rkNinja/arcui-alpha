'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, ChevronUp, RotateCcw, Sparkles, Square } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { cx } from '../../utilities/cx'
import { logbookMark, skeinMark } from './ai-insight-card-art'
import { Button } from '../../components/actions/button/button'
import { TextShimmer } from '../../components/typography/text-shimmer/text-shimmer'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { InsightChart } from './ai-insight-card-chart'
import styles from './ai-insight-card.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export interface InsightMetric {
  label: string
  period: string
  value: number
  previous: number
  comparisonLabel: string
  /** This period, one value per point. */
  series: number[]
  /** The comparison period, same length as `series`. */
  previousSeries: number[]
  /** Readout and axis labels, one per point. */
  points: string[]
  legend: { current: string; previous: string }
  /** Formats a value. Defaults to a plain whole number. */
  format?: (value: number) => string
  /** Flip delta colours for costs and waste. */
  lowerIsBetter?: boolean
}

export interface InsightDriver {
  id: string
  label: string
  /** Signed contribution to the change, in the metric's unit. */
  delta: number
  /** Index of the series point its numbered marker sits on. */
  point: number
}

export interface Insight {
  /** Text in reading order. A segment with `driver` lights up that driver (an index into `drivers`). */
  segments: { text: string; driver?: number }[]
  drivers: InsightDriver[]
}

export interface InsightFollowUp {
  id: string
  label: string
  /** Local answer for this question. */
  insight?: Insight
}

export interface AiInsightCardProps {
  /** The figure: label, period, value, previous value, series and legend. */
  metric?: InsightMetric
  /** The local answer for Explain. */
  insight?: Insight
  /** Questions listed under the answer. */
  followUps?: InsightFollowUp[]
  /** Fetch a real answer. Resolve with the full insight and the card writes it out. A rejection shows Retry. */
  explain?: (request: { metric: InsightMetric; followUp?: InsightFollowUp; signal: AbortSignal }) => Promise<Insight>
  /** Called when Explain is pressed (no argument) or a follow-up is picked. */
  onExplain?: (followUp?: InsightFollowUp) => void
  /** Shimmering status line while the answer is prepared. */
  thinkingLabel?: string
  /** Data source in the footer. Pass null to hide it. */
  source?: { label: string; icon?: ReactNode } | null
  /** Model in the footer. Pass null to hide it. */
  model?: { label: string; icon?: ReactNode } | null
  /** Class on the card root. */
  className?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const plain = (n: number) => n.toLocaleString('en-US')
const thousands = (n: number) => `$${(n / 1000).toFixed(1)}k`
const signed = (n: number, format: (v: number) => string) => `${n < 0 ? '\u2212' : '+'}${format(Math.abs(n))}`

/** Sample net revenue for one week against the week before. */
export const sampleMetric: InsightMetric = {
  label: 'Net revenue',
  period: 'Oct 19 to 25',
  value: 384200,
  previous: 409800,
  comparisonLabel: 'vs last week',
  series: [58200, 54100, 57900, 55600, 49800, 46300, 62300],
  previousSeries: [61500, 63800, 62100, 60400, 58900, 48200, 54900],
  points: ['Mon, Oct 19', 'Tue, Oct 20', 'Wed, Oct 21', 'Thu, Oct 22', 'Fri, Oct 23', 'Sat, Oct 24', 'Sun, Oct 25'],
  legend: { current: 'This week', previous: 'Last week' },
  format: thousands,
}

export const sampleInsight: Insight = {
  segments: [
    { text: 'Fewer annual renewals closed in Europe.', driver: 0 },
    { text: ' Failed card payments held back $9.1k', driver: 1 },
    { text: ', while usage overages recovered $3.3k.', driver: 2 },
  ],
  drivers: [
    { id: 'renewals', label: 'Annual renewals, Europe', delta: -19800, point: 1 },
    { id: 'payments', label: 'Failed card payments', delta: -9100, point: 4 },
    { id: 'overages', label: 'Usage overages', delta: 3300, point: 6 },
  ],
}

export const sampleFollowUps: InsightFollowUp[] = [
  {
    id: 'plan',
    label: 'Break down by plan',
    insight: {
      segments: [
        { text: 'Enterprise accounts for most of the drop.', driver: 0 },
        { text: ' Team plans fell by $10.6k', driver: 1 },
        { text: ', and Starter added $2.4k.', driver: 2 },
      ],
      drivers: [
        { id: 'enterprise', label: 'Enterprise', delta: -17400, point: 1 },
        { id: 'team', label: 'Team', delta: -10600, point: 4 },
        { id: 'starter', label: 'Starter', delta: 2400, point: 6 },
      ],
    },
  },
  {
    id: 'accounts',
    label: 'Which accounts moved most?',
    insight: {
      segments: [
        { text: 'Harbor Logistics moved its renewal to November.', driver: 0 },
        { text: ' Meridian Health dropped 40 seats', driver: 1 },
        { text: ', and Quartz Media upgraded mid week.', driver: 2 },
      ],
      drivers: [
        { id: 'harbor', label: 'Harbor Logistics', delta: -11200, point: 1 },
        { id: 'meridian', label: 'Meridian Health', delta: -8600, point: 3 },
        { id: 'quartz', label: 'Quartz Media', delta: 4100, point: 2 },
      ],
    },
  },
]

const chunks = [4, 6, 3, 5, 7]

type Phase = 'closed' | 'thinking' | 'streaming' | 'done' | 'error'

/** A figure that explains itself: this period against the last, a written reason that streams in, ranked drivers and numbered markers on the days they show. Sample data. */
export function AiInsightCard({ status = 'ready', onRetry,
  metric = sampleMetric,
  insight = sampleInsight,
  followUps = sampleFollowUps,
  explain,
  onExplain,
  thinkingLabel = 'Reading invoices and payment records',
  source = { label: 'Sample billing data, 1,284 invoices' },
  model,
  className,
}: AiInsightCardProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const format = metric.format ?? plain
  const [phase, setPhase] = useState<Phase>('done')
  const [current, setCurrent] = useState<Insight>(insight)
  const [follow, setFollow] = useState<string | null>(null)
  const [read, setRead] = useState(Number.POSITIVE_INFINITY)
  const [error, setError] = useState('')
  const [held, setHeld] = useState<number | null>(null)
  const [announce, setAnnounce] = useState('')
  const ctl = useRef<AbortController | null>(null)
  const tick = useRef(0)
  const panelId = `${uid}-answer`

  useEffect(() => () => ctl.current?.abort(), [])

  const words = useMemo(() => current.segments.flatMap((s, seg) => (s.text.match(/\s*\S+\s*/g) ?? []).map((text) => ({ text, seg, driver: s.driver }))), [current])
  const starts = useMemo(() => current.segments.map((_, seg) => words.findIndex((w) => w.seg === seg)), [current, words])
  const total = words.length
  const readN = Math.min(read, total)
  const lit = phase === 'streaming' && readN > 0 ? words[readN - 1].driver : undefined
  const revealed = (driver: number) => {
    const seg = current.segments.findIndex((s) => s.driver === driver)
    return seg < 0 || (starts[seg] >= 0 && readN > starts[seg])
  }

  useInterval(() => {
    const step = chunks[tick.current % chunks.length]
    tick.current += 1
    setRead((r) => Math.min(total, r + step))
  }, phase === 'streaming' ? 34 : null)

  useEffect(() => {
    if (phase === 'streaming' && read >= total) {
      setPhase('done')
      setAnnounce(`Answer ready. ${current.segments.map((s) => s.text).join('')}`)
    }
  }, [phase, read, total, current])

  const ask = async (fu?: InsightFollowUp) => {
    ctl.current?.abort()
    const c = new AbortController()
    ctl.current = c
    onExplain?.(fu)
    tick.current = 0
    setFollow(fu?.id ?? null)
    setError('')
    setRead(0)
    setPhase('thinking')
    setAnnounce(explain ? 'Reading your data.' : 'Reading your data. This answer is simulated from sample data.')
    try {
      let next = fu?.insight ?? insight
      if (explain) next = await explain({ metric, followUp: fu, signal: c.signal })
      else await new Promise<void>((resolve) => later(resolve, reduced ? 250 : 700))
      if (c.signal.aborted) return
      setCurrent(next)
      setRead(reduced ? Number.POSITIVE_INFINITY : 0)
      setPhase(reduced ? 'done' : 'streaming')
      if (reduced) setAnnounce(`Answer ready. ${next.segments.map((s) => s.text).join('')}`)
    } catch (e) {
      if (c.signal.aborted) return
      setError(e instanceof Error ? e.message : 'The analysis service did not respond.')
      setPhase('error')
      setAnnounce('The analysis failed.')
    }
  }
  const stop = () => {
    ctl.current?.abort()
    setRead(readN)
    setPhase('done')
    setAnnounce('Stopped.')
  }
  const hide = () => {
    ctl.current?.abort()
    setPhase('closed')
    setFollow(null)
    setAnnounce('Explanation hidden.')
  }
  const busy = phase === 'thinking' || phase === 'streaming'
  const open = phase !== 'closed'
  const onMain = () => (busy ? stop() : open ? hide() : void ask())

  const change = metric.previous ? ((metric.value - metric.previous) / metric.previous) * 100 : 0
  const tone = change < 0 !== Boolean(metric.lowerIsBetter) ? 'bad' : 'good'
  const maxAbs = Math.max(...current.drivers.map((d) => Math.abs(d.delta)), 1)
  const engine = model === undefined ? (explain ? null : { label: 'Simulated answer' }) : model
  const markers = current.drivers.map((d, i) => ({ key: `${i}`, point: d.point, show: open && phase !== 'error' && phase !== 'thinking' && revealed(i), lit: lit === i || held === d.point }))

  const label = busy ? 'Stop' : open ? 'Hide' : 'Explain'

  return (
    <section data-house="" className={cx(styles.root, className)} aria-label={`${metric.label}, ${metric.period}`}>
      <header className={styles.head}>
        <p className={styles.title}>
          <span>{metric.label}</span> <span className={styles.period}>{metric.period}</span>
        </p>
        <Button type="button" variant={open ? 'secondary' : 'primary'} size="sm" aria-expanded={open} aria-controls={panelId} onClick={onMain} disabled={status !== 'ready' || metric.series.length === 0}>
          {busy ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : open ? <ChevronUp size={iconSize.sm} aria-hidden="true" /> : <Sparkles size={iconSize.sm} aria-hidden="true" />}
          {label}
        </Button>
      </header>

      <BlockState status={status} onRetry={onRetry} blank={metric.series.length === 0} subject="this metric" emptyTitle="No data for this period" emptyDescription="An explanation is available once there are figures to compare.">
      <div className={styles.figure}>
        <span className={styles.value}>{format(metric.value)}</span>
        <span className={styles.chip} data-tone={tone}>
          {change < 0 ? '\u2212' : '+'}
          {Math.abs(change).toFixed(1)}%
        </span>
        <span className={styles.vs}>{metric.comparisonLabel}</span>
        <span className={styles.legend} aria-hidden="true">
          <span><i className={styles.swNow} />{metric.legend.current}</span>
          <span><i className={styles.swWas} />{metric.legend.previous}</span>
        </span>
      </div>

      <InsightChart series={metric.series} previousSeries={metric.previousSeries} points={metric.points} legend={metric.legend} label={metric.label} format={format} markers={markers} held={held} />

      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={panelId} key="panel" role="region" aria-label="Explanation" aria-busy={busy} className={styles.panel} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <div className={styles.panelInner}>
              {phase === 'error' ? (
                <div className={styles.error} role="alert">
                  <p>{error}</p>
                  <Button type="button" variant="secondary" size="sm" onClick={() => void ask(followUps.find((f) => f.id === follow))}>
                    <RotateCcw size={iconSize.sm} aria-hidden="true" /> Retry
                  </Button>
                </div>
              ) : (
                <>
                  <div className={styles.answerBox}>
                    <p className={styles.answer} aria-hidden={phase === 'thinking'}>
                      {words.map((w, i) => (
                        <span key={i} className={styles.w} data-read={i < readN || undefined} data-driver={w.driver !== undefined || undefined} data-lit={(w.driver !== undefined && (w.driver === lit || current.drivers[w.driver]?.point === held)) || undefined}>
                          {w.text}
                        </span>
                      ))}
                    </p>
                    {phase === 'thinking' && <TextShimmer className={styles.thinking}>{thinkingLabel}</TextShimmer>}
                  </div>
                  <ol className={styles.drivers} aria-label="Drivers">
                    <GlideHighlight hover="li[data-show]" className={styles.glide} />
                    {current.drivers.map((d, i) => {
                      const shown = revealed(i) && phase !== 'thinking'
                      const bad = d.delta < 0 !== Boolean(metric.lowerIsBetter)
                      return (
                        <li key={`${d.id}-${i}`} className={styles.driver} data-show={shown || undefined} aria-hidden={!shown}>
                          {/* reuse-ok: a full width data row that marks its day on the chart. */}
                          <button type="button" className={styles.driverRow} data-lit={lit === i || undefined} disabled={!shown} aria-pressed={held === d.point} onClick={() => setHeld(held === d.point ? null : d.point)}>
                            <span className={styles.dNum}>{i + 1}</span>
                            <span className={styles.dLabel}>{d.label}</span>
                            <span className={styles.dTrack} aria-hidden="true">
                              <span className={styles.dFill} style={{ transform: `scaleX(${shown ? Math.abs(d.delta) / maxAbs : 0})` }} />
                            </span>
                            <span className={styles.chip} data-tone={bad ? 'bad' : 'good'}>
                              {d.delta >= 0 ? <ArrowUpRight size={iconSize.sm} aria-hidden="true" /> : <ArrowDownRight size={iconSize.sm} aria-hidden="true" />}
                              {signed(d.delta, format)}
                            </span>
                          </button>
                        </li>
                      )
                    })}
                  </ol>
                </>
              )}
              {followUps.length > 0 && (
                <div className={styles.follow} role="group" aria-label="Questions to ask next">
                  {followUps.map((f) => (
                    <Button key={f.id} type="button" variant={follow === f.id ? 'soft' : 'secondary'} size="sm" aria-pressed={follow === f.id} disabled={busy} onClick={() => { setHeld(null); void ask(f) }}>
                      {f.label}
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {(source || engine) && (
        <footer className={styles.foot}>
          {source ? (
            <span className={styles.meta}>
              <span className={styles.metaIcon}>{source.icon ?? <span className={styles.art} aria-hidden="true" dangerouslySetInnerHTML={{ __html: logbookMark }} />}</span>
              {source.label}
            </span>
          ) : (
            <span />
          )}
          {engine && (
            <span className={styles.meta}>
              <span className={styles.metaIcon}>{engine.icon ?? <span className={styles.art} aria-hidden="true" dangerouslySetInnerHTML={{ __html: skeinMark }} />}</span>
              {engine.label}
            </span>
          )}
        </footer>
      )}
      </BlockState>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}
