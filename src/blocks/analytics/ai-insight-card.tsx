'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, ChevronUp, RotateCcw, Sparkles, Square } from 'lucide-react'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { transitions } from '../../design-system/motion/presets'
import { cx } from '../../utilities/cx'
import { logbookMark, skeinMark } from './ai-insight-card-art'
import { Button } from '../../components/actions/button/button'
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
}

const plain = (n: number) => String(n)
const signed = (n: number, format: (v: number) => string) => `${n < 0 ? '\u2212' : '+'}${format(Math.abs(n))}`

/** Skeins finished each day this week against the week before, from a dye room. */
export const sampleMetric: InsightMetric = {
  label: 'Skeins dyed',
  period: 'Jun 8 to 14',
  value: 412,
  previous: 468,
  comparisonLabel: 'against the week before',
  series: [62, 48, 61, 57, 66, 40, 78],
  previousSeries: [66, 74, 70, 72, 68, 58, 60],
  points: ['Mon, Jun 8', 'Tue, Jun 9', 'Wed, Jun 10', 'Thu, Jun 11', 'Fri, Jun 12', 'Sat, Jun 13', 'Sun, Jun 14'],
  legend: { current: 'Current week', previous: 'Week before' },
  format: plain,
}

export const sampleInsight: Insight = {
  segments: [
    { text: 'Madder vat 3 sat idle for two days after its heater failed.', driver: 0 },
    { text: ' A late weld delivery held back 26 skeins', driver: 1 },
    { text: ', while the Sunday open dye day added 8.', driver: 2 },
  ],
  drivers: [
    { id: 'vat3', label: 'Madder vat 3 heater failure', delta: -38, point: 1 },
    { id: 'weld', label: 'Late weld delivery', delta: -26, point: 3 },
    { id: 'open-day', label: 'Sunday open dye day', delta: 8, point: 6 },
  ],
}

export const sampleFollowUps: InsightFollowUp[] = [
  {
    id: 'month',
    label: 'Compare with last month',
    insight: {
      segments: [
        { text: 'Against last month, the spring colourway launch added 61 skeins', driver: 0 },
        { text: ', while the idle vat took back 38', driver: 1 },
        { text: ' and bulk orders grew by 12.', driver: 2 },
      ],
      drivers: [
        { id: 'launch', label: 'Spring colourway launch', delta: 61, point: 4 },
        { id: 'vat3', label: 'Madder vat 3 heater failure', delta: -38, point: 1 },
        { id: 'bulk', label: 'Bulk shop orders', delta: 12, point: 6 },
      ],
    },
  },
  {
    id: 'fibre',
    label: 'Break down by fibre',
    insight: {
      segments: [
        { text: 'Merino carries most of the drop at 31 skeins.', driver: 0 },
        { text: ' Bluefaced leicester fell by 17', driver: 1 },
        { text: ' and the silk blend slipped 8.', driver: 2 },
      ],
      drivers: [
        { id: 'merino', label: 'Merino base', delta: -31, point: 1 },
        { id: 'bfl', label: 'Bluefaced leicester base', delta: -17, point: 3 },
        { id: 'silk', label: 'Silk blend base', delta: -8, point: 5 },
      ],
    },
  },
]

const chunks = [4, 6, 3, 5, 7]

type Phase = 'closed' | 'thinking' | 'streaming' | 'done' | 'error'

/** A figure that explains itself: paired daily columns, a streamed reason, and numbered markers that tie each driver to its day. Sample data. */
export function AiInsightCard({
  metric = sampleMetric,
  insight = sampleInsight,
  followUps = sampleFollowUps,
  explain,
  onExplain,
  thinkingLabel = 'Reading the batch log and vat records',
  source = { label: 'Dye room batch log, 86 entries' },
  model = { label: 'Tally model 2' },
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
  const hi = Math.max(...metric.series, ...metric.previousSeries, 1)
  const change = metric.previous ? ((metric.value - metric.previous) / metric.previous) * 100 : 0
  const tone = change < 0 !== Boolean(metric.lowerIsBetter) ? 'bad' : 'good'
  const maxAbs = Math.max(...current.drivers.map((d) => Math.abs(d.delta)), 1)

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
    setScrub(Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - box.left) / box.width) * n))))
  }
  const readout = scrub === null ? '' : `${metric.points[scrub]}: ${format(metric.series[scrub])} against ${format(metric.previousSeries[scrub])} ${metric.legend.previous.toLowerCase()}`

  const label = busy ? 'Stop' : open ? 'Hide' : 'Explain'

  return (
    <section data-house className={cx(styles.root, className)} aria-label={`${metric.label}, ${metric.period}`}>
      <header className={styles.head}>
        <p className={styles.title}>
          <span>{metric.label}</span> <span className={styles.period}>{metric.period}</span>
        </p>
        <button type="button" className={styles.main} aria-expanded={open} aria-controls={panelId} onClick={onMain}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span key={label} className={styles.mainLabel} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
              {busy ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : open ? <ChevronUp size={iconSize.sm} aria-hidden="true" /> : <Sparkles size={iconSize.sm} aria-hidden="true" />}
              {label}
            </motion.span>
          </AnimatePresence>
        </button>
      </header>

      <div className={styles.top}>
        <div className={styles.figure}>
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
          <div className={styles.plot} role="group" tabIndex={0} aria-label={`${metric.label} chart. Use the arrow keys to read each day.`} onKeyDown={move} onBlur={() => setScrub(null)} onPointerMove={pointer} onPointerDown={pointer} onPointerLeave={() => setScrub(null)}>
            <div className={styles.cols} aria-hidden="true" style={{ '--n': n } as CSSProperties}>
              {metric.series.map((v, i) => (
                <span key={i} className={styles.col} data-active={scrub === i || undefined} style={{ '--i': i } as CSSProperties}>
                  <span className={styles.barWas} style={{ height: `${(metric.previousSeries[i] / hi) * 100}%` }} />
                  <span className={styles.barNow} style={{ height: `${(v / hi) * 100}%` }} />
                </span>
              ))}
              {current.drivers.map((d, i) => {
                const show = open && phase !== 'error' && revealed(i)
                const top = Math.max(metric.series[d.point] ?? 0, metric.previousSeries[d.point] ?? 0)
                return (
                  <span key={`${d.id}-${i}`} className={styles.note} data-show={show || undefined} data-lit={lit === i || undefined} style={{ left: `${((d.point + 0.5) / n) * 100}%`, bottom: `${(top / hi) * 100}%` }}>
                    <span className={styles.badge}>{i + 1}</span>
                  </span>
                )
              })}
            </div>
          </div>
          <div className={styles.axis} aria-hidden="true">
            <span>{scrub === null ? metric.points[0] : readout}</span>
            <span>{scrub === null ? metric.points[n - 1] : ''}</span>
          </div>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div id={panelId} key="panel" role="region" aria-label="Explanation" aria-busy={busy} className={styles.panel} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
            <div className={styles.panelInner}>
              <div className={styles.answerCol}>
                {phase === 'error' ? (
                  <p className={styles.error} role="alert">
                    {error}{' '}
                    <Button type="button" variant="ghost" size="sm" className={styles.retry} onClick={() => void ask(followUps.find((f) => f.id === follow))}>
                      <RotateCcw size={iconSize.xs} aria-hidden="true" /> Retry
                    </Button>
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
                <div className={styles.follow} role="group" aria-label="Questions to ask next">
                  {followUps.map((f) => (
                    <button key={f.id} type="button" className={styles.fchip} aria-pressed={follow === f.id} disabled={phase === 'thinking' || phase === 'streaming'} onClick={() => void ask(f)}>
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <ol className={styles.drivers} aria-label="Drivers">
                {current.drivers.map((d, i) => {
                  const shown = phase !== 'error' && revealed(i) && phase !== 'thinking'
                  const bad = d.delta < 0 !== Boolean(metric.lowerIsBetter)
                  return (
                    <li key={`${d.id}-${i}`} className={styles.driver} data-show={shown || undefined} data-lit={lit === i || undefined} aria-hidden={!shown}>
                      <span className={styles.dNum}>{i + 1}</span>
                      <span className={styles.dLabel}>{d.label}</span>
                      <span className={styles.dDelta} data-tone={bad ? 'bad' : 'good'}>{d.delta >= 0 ? <ArrowUpRight size={iconSize.sm} aria-hidden="true" /> : <ArrowDownRight size={iconSize.sm} aria-hidden="true" />}{signed(d.delta, format)}</span>
                      <span className={styles.dTrack} aria-hidden="true">
                        <span className={styles.dFill} data-tone={bad ? 'bad' : 'good'} style={{ transform: `scaleX(${shown ? Math.abs(d.delta) / maxAbs : 0})` }} />
                      </span>
                    </li>
                  )
                })}
              </ol>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {(source || model) && (
        <footer className={styles.foot}>
          {source ? (
            <span className={styles.meta}>
              <span className={styles.metaIcon}>{source.icon ?? <span className={styles.art} aria-hidden="true" dangerouslySetInnerHTML={{ __html: logbookMark }} />}</span>
              {source.label}
            </span>
          ) : (
            <span />
          )}
          {model && (
            <span className={styles.meta}>
              <span className={styles.metaIcon}>{model.icon ?? <span className={styles.art} aria-hidden="true" dangerouslySetInnerHTML={{ __html: skeinMark }} />}</span>
              {model.label}
            </span>
          )}
        </footer>
      )}
      <p className={styles.sr} role="status" aria-live="polite">{announce}</p>
      <p className={styles.sr} role="status" aria-live="polite">{readout}</p>
    </section>
  )
}
