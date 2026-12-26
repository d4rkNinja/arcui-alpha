'use client'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, ChevronUp, CreditCard, RotateCcw, Sparkles, Square } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { cx } from '../../utilities/cx'
import styles from './ai-insight-card.module.css'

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
  /** Tooltip and axis labels, one per point. */
  points: string[]
  legend: { current: string; previous: string }
  /** Formats a value; defaults to compact dollars. */
  format?: (value: number) => string
  /** Flip delta colors for costs and churn. */
  lowerIsBetter?: boolean
}

export interface InsightDriver {
  id: string
  label: string
  /** Signed contribution to the change, in the metric's unit. */
  delta: number
  /** Index of the series point its annotation marks. */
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
  /** The KPI: label, period, value, previous value, series and legend. */
  metric?: InsightMetric
  /** The local answer for Explain. */
  insight?: Insight
  /** Follow-up chips under the answer. */
  followUps?: InsightFollowUp[]
  /** Fetch a real answer. Resolve with the full insight; the card streams it in. Rejection shows Retry. */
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
}

const money = (n: number) => `$${(n / 1000).toFixed(1)}k`
const signed = (n: number, format: (v: number) => string) => `${n < 0 ? '\u2212' : '+'}${format(Math.abs(n))}`

export const sampleMetric: InsightMetric = {
  label: 'Net revenue',
  period: 'Oct 20 to 26',
  value: 482100,
  previous: 515100,
  comparisonLabel: 'vs last week',
  series: [74, 66, 72.5, 69.5, 71, 59.5, 69.5],
  previousSeries: [75, 80.5, 78, 76.5, 73, 66, 66.1],
  points: ['Mon, Oct 20', 'Tue, Oct 21', 'Wed, Oct 22', 'Thu, Oct 23', 'Fri, Oct 24', 'Sat, Oct 25', 'Sun, Oct 26'],
  legend: { current: 'This week', previous: 'Last week' },
  format: money,
}

export const sampleInsight: Insight = {
  segments: [
    { text: 'EMEA renewals fell from 41 to 23.', driver: 0 },
    { text: ' Failed payments cost $11.8k', driver: 1 },
    { text: ', while overages recovered $3.4k.', driver: 2 },
  ],
  drivers: [
    { id: 'emea', label: 'Annual renewals, EMEA', delta: -24600, point: 1 },
    { id: 'payments', label: 'Failed payments, NA', delta: -11800, point: 3 },
    { id: 'overages', label: 'Enterprise overages', delta: 3400, point: 6 },
  ],
}

export const sampleFollowUps: InsightFollowUp[] = [
  {
    id: 'quarter',
    label: 'Compare to last quarter',
    insight: {
      segments: [
        { text: 'Against last quarter, enterprise expansion added $41.2k', driver: 0 },
        { text: ', while EMEA renewals took back $24.6k', driver: 1 },
        { text: ' and self serve grew $18.0k.', driver: 2 },
      ],
      drivers: [
        { id: 'expansion', label: 'Enterprise expansion', delta: 41200, point: 4 },
        { id: 'emea', label: 'Annual renewals, EMEA', delta: -24600, point: 1 },
        { id: 'selfserve', label: 'Self serve growth', delta: 18000, point: 6 },
      ],
    },
  },
  {
    id: 'plan',
    label: 'Break down by plan',
    insight: {
      segments: [
        { text: 'Enterprise carries most of the drop at $21.4k.', driver: 0 },
        { text: ' Team plans fell $9.1k', driver: 1 },
        { text: ' and Starter slipped $2.5k.', driver: 2 },
      ],
      drivers: [
        { id: 'enterprise', label: 'Enterprise plan', delta: -21400, point: 1 },
        { id: 'team', label: 'Team plan', delta: -9100, point: 3 },
        { id: 'starter', label: 'Starter plan', delta: -2500, point: 5 },
      ],
    },
  },
]

const chunks = [4, 6, 3, 5, 7]
const W = 600
const H = 100

function curve(points: [number, number][]) {
  return points
    .map((p, i) => {
      if (i === 0) return `M${p[0].toFixed(1)} ${p[1].toFixed(1)}`
      const a = points[i - 1]
      const mid = (a[0] + p[0]) / 2
      return `C${mid.toFixed(1)} ${a[1].toFixed(1)} ${mid.toFixed(1)} ${p[1].toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`
    })
    .join(' ')
}

type Phase = 'closed' | 'thinking' | 'streaming' | 'done' | 'error'

/** A KPI that explains itself: a streamed reason, ranked drivers and numbered chart annotations. Sample data. */
export function AiInsightCard({
  metric = sampleMetric,
  insight = sampleInsight,
  followUps = sampleFollowUps,
  explain,
  onExplain,
  thinkingLabel = 'Reading invoices and renewals',
  source = { label: 'Stripe billing, 1,284 invoices' },
  model = { label: 'Claude Sonnet 5.5' },
  className,
}: AiInsightCardProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const format = metric.format ?? money
  const [phase, setPhase] = useState<Phase>('done')
  const [current, setCurrent] = useState<Insight>(insight)
  const [follow, setFollow] = useState<string | null>(null)
  const [read, setRead] = useState(Number.POSITIVE_INFINITY)
  const [error, setError] = useState('')
  const [scrub, setScrub] = useState<number | null>(null)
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

  const n = metric.series.length
  const all = [...metric.series, ...metric.previousSeries]
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const px = (i: number) => (n > 1 ? (i / (n - 1)) * W : W / 2)
  const py = (v: number) => H - 8 - ((v - lo) / (hi - lo || 1)) * (H - 16)
  const now = metric.series.map((v, i) => [px(i), py(v)] as [number, number])
  const was = metric.previousSeries.map((v, i) => [px(i), py(v)] as [number, number])
  const change = metric.previous ? ((metric.value - metric.previous) / metric.previous) * 100 : 0
  const tone = change < 0 !== Boolean(metric.lowerIsBetter) ? 'bad' : 'good'
  const maxAbs = Math.max(...current.drivers.map((d) => Math.abs(d.delta)), 1)
  const dotAt = (i: number) => py(metric.series[i]) / H

  const move = (e: KeyboardEvent) => {
    const at = scrub ?? n - 1
    const to = e.key === 'ArrowRight' ? Math.min(n - 1, at + 1) : e.key === 'ArrowLeft' ? Math.max(0, at - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : e.key === 'Escape' ? null : undefined
    if (to === undefined) return
    e.preventDefault()
    setScrub(to)
  }
  const pointer = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' && e.buttons === 0) return
    const box = e.currentTarget.getBoundingClientRect()
    setScrub(Math.round(Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)) * (n - 1)))
  }
  const readout = scrub === null ? '' : `${metric.points[scrub]}: ${format(metric.series[scrub])} against ${format(metric.previousSeries[scrub])} ${metric.legend.previous.toLowerCase()}`

  const label = busy ? 'Stop' : open ? 'Hide' : 'Explain'

  return (
    <section className={cx(styles.root, className)} aria-label={`${metric.label}, ${metric.period}`}>
      <div className={styles.card}>
        <header className={styles.head}>
          <p className={styles.title}>
            <span>{metric.label}</span> <span className={styles.period}>{metric.period}</span>
          </p>
          <button type="button" className={styles.main} aria-expanded={open} aria-controls={panelId} onClick={onMain}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={label} className={styles.mainLabel} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.instant}>
                {busy ? <Square size={11} fill="currentColor" aria-hidden="true" /> : open ? <ChevronUp size={14} aria-hidden="true" /> : <Sparkles size={14} aria-hidden="true" />}
                {label}
              </motion.span>
            </AnimatePresence>
          </button>
        </header>

        <div className={styles.valueRow}>
          <span className={styles.value}>{format(metric.value)}</span>
          <span className={styles.chip} data-tone={tone}>
            {change < 0 ? '\u2212' : '+'}
            {Math.abs(change).toFixed(1)}%
          </span>
          <span className={styles.vs}>{metric.comparisonLabel}</span>
          <span className={styles.legend} aria-hidden="true">
            <span><i className={styles.swNow} /> {metric.legend.current}</span>
            <span><i className={styles.swWas} /> {metric.legend.previous}</span>
          </span>
        </div>

        <div className={styles.plotWrap}>
          <div className={styles.plot} role="group" tabIndex={0} aria-label={`${metric.label} chart. Use the arrow keys to read each point.`} onKeyDown={move} onBlur={() => setScrub(null)} onPointerMove={pointer} onPointerDown={pointer} onPointerLeave={() => setScrub(null)}>
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path d={curve(was)} className={styles.was} vectorEffect="non-scaling-stroke" />
              <path d={curve(now)} className={styles.now} vectorEffect="non-scaling-stroke" />
            </svg>
            {scrub !== null && <span className={styles.cursor} style={{ left: `${(px(scrub) / W) * 100}%`, '--y': dotAt(scrub) } as CSSProperties} aria-hidden="true" />}
            {current.drivers.map((d, i) => {
              const show = open && phase !== 'error' && revealed(i)
              const up = d.delta >= 0
              return (
                <span key={`${d.id}-${i}`} className={styles.note} data-show={show || undefined} data-lit={lit === i || undefined} aria-hidden="true" style={{ left: `${(px(d.point) / W) * 100}%`, '--y': dotAt(d.point) } as CSSProperties}>
                  <span className={styles.badge}>{up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}</span>
                  <span className={styles.guide} />
                  <span className={styles.pt} />
                </span>
              )
            })}
          </div>
          <div className={styles.axis} aria-hidden="true">
            <span>{metric.points[0]}</span>
            <span>{metric.points[n - 1]}</span>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {open && (
            <motion.div id={panelId} key="panel" role="region" aria-label="Explanation" aria-busy={busy} className={styles.panel} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
              <div className={styles.panelInner}>
                {phase === 'error' ? (
                  <p className={styles.error} role="alert">
                    {error}{' '}
                    <button type="button" className={styles.retry} onClick={() => void ask(followUps.find((f) => f.id === follow))}>
                      <RotateCcw size={12} aria-hidden="true" /> Retry
                    </button>
                  </p>
                ) : (
                  <div className={styles.answerBox}>
                    <p className={styles.answer} aria-hidden={phase === 'thinking'}>
                      {words.map((w, i) => (
                        <span key={i} className={styles.w} data-read={i < readN || undefined} data-fresh={(phase === 'streaming' && i >= readN - 7) || undefined} data-driver={w.driver !== undefined || undefined} data-lit={(w.driver !== undefined && w.driver === lit) || undefined}>
                          {w.text}
                        </span>
                      ))}
                    </p>
                    {phase === 'thinking' && <span className={styles.thinking} aria-hidden="true">{thinkingLabel}</span>}
                  </div>
                )}
                <ul className={styles.drivers} aria-label="Drivers">
                  {current.drivers.map((d, i) => {
                    const shown = phase !== 'error' && revealed(i) && phase !== 'thinking'
                    const bad = d.delta < 0 !== Boolean(metric.lowerIsBetter)
                    return (
                      <li key={`${d.id}-${i}`} className={styles.driver} data-show={shown || undefined} data-lit={lit === i || undefined} aria-hidden={!shown}>
                        <span className={styles.dIcon}>{d.delta >= 0 ? <ArrowUpRight size={13} aria-hidden="true" /> : <ArrowDownRight size={13} aria-hidden="true" />}</span>
                        <span className={styles.dLabel}>{d.label}</span>
                        <span className={styles.dTrack} aria-hidden="true">
                          <span className={styles.dFill} style={{ transform: `scaleX(${shown ? Math.abs(d.delta) / maxAbs : 0})` }} />
                        </span>
                        <span className={styles.dDelta} data-tone={bad ? 'bad' : 'good'}>{signed(d.delta, format)}</span>
                      </li>
                    )
                  })}
                </ul>
                <div className={styles.follow} role="group" aria-label="Follow-up questions">
                  {followUps.map((f) => (
                    <button key={f.id} type="button" className={styles.fchip} aria-pressed={follow === f.id} disabled={phase === 'thinking' || phase === 'streaming'} onClick={() => void ask(f)}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {(source || model) && (
          <footer className={styles.foot}>
            {source ? (
              <span className={styles.meta}>
                <span className={styles.metaIcon}>{source.icon ?? <CreditCard size={14} aria-hidden="true" />}</span>
                {source.label}
              </span>
            ) : (
              <span />
            )}
            {model && (
              <span className={styles.meta}>
                <span className={cx(styles.metaIcon, styles.claude)}>{model.icon ?? <Sparkles size={13} aria-hidden="true" />}</span>
                {model.label}
              </span>
            )}
          </footer>
        )}
      </div>
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
      <p className={styles.sr} role="status" aria-live="polite">{readout}</p>
    </section>
  )
}
