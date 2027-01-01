'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, RotateCw, TriangleAlert, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { fade, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { seeded } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { LineChart, type LineChartDatum } from '../../components/charts/line-chart/line-chart'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Button } from '../../components/actions/button/button'
import s from './metric-explorer.module.css'

export type MetricKey = 'mrr' | 'accounts' | 'activation' | 'nrr'
export type MetricRange = '30' | '90' | '12'

export interface ExplorerMetric {
  /** Stable identity, also used by `defaultOpen`. */
  key: string
  /** Full name on the card and above the chart. */
  label: string
  /** One or two words for the switch above the chart. */
  short: string
  /** How values are written. */
  format: 'currency' | 'number' | 'percent' | 'milliseconds'
  /** Which direction is good news. Defaults to up. */
  better?: 'up' | 'down'
  /** One line that says how the figure is counted. */
  description: string
  /** Values oldest first for each range, with the same span of the period before. */
  series: Record<MetricRange, { current: number[]; previous: number[] }>
}

export interface MetricExplorerProps {
  /** Heading above the cards. */
  title?: string
  /** Quiet line under the heading: where the figures come from and how fresh they are. */
  updated?: string
  /** Metric whose chart is open at first, or null for the cards. */
  defaultOpen?: MetricKey | null
  /** Range shown in the chart. */
  defaultRange?: MetricRange
  /** The measures to show. The default is labelled sample data. */
  metrics?: ExplorerMetric[]
  /** Date of the last point in every series, as `YYYY-MM-DD`. */
  asOf?: string
  /** `loading` holds the layout with skeletons, `empty` says there is nothing yet, `error` offers a retry. */
  status?: 'ready' | 'loading' | 'empty' | 'error'
  /** Called by the retry button of the error state. */
  onRetry?: () => void
}

const RANGES: { value: MetricRange; label: string; points: number }[] = [
  { value: '30', label: '30 days', points: 30 },
  { value: '90', label: '90 days', points: 90 },
  { value: '12', label: '12 months', points: 12 },
]
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MINUS = '\u2212'
const DAY = 86_400_000

/** A repeatable walk from `from` to `to`, with the period before leading up to `from`. */
function walk(seed: number, n: number, from: number, to: number, noise: number) {
  const rand = seeded(seed)
  const amp = Math.abs(to) * noise
  let drift = 0
  const line = (a: number, b: number) => Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    drift = drift * 0.6 + (rand() - 0.5) * amp
    return a + (b - a) * (t * t * (3 - 2 * t) * 0.5 + t * 0.5) + drift
  })
  const current = line(from, to)
  current[0] = from
  current[n - 1] = to
  const previous = line(from - (to - from) * 0.8, from - (to - from) * 0.06)
  return { current, previous }
}

function sample(seed: number, latest: number, from30: number, from90: number, from12: number, noise: number): ExplorerMetric['series'] {
  return {
    '30': walk(seed, 30, from30, latest, noise),
    '90': walk(seed + 1, 90, from90, latest, noise),
    '12': walk(seed + 2, 12, from12, latest, noise * 1.6),
  }
}

const SAMPLE: ExplorerMetric[] = [
  { key: 'mrr', label: 'Recurring revenue', short: 'Revenue', format: 'currency', description: 'Monthly value of active subscriptions, before refunds and credits.', series: sample(11, 86420, 82180, 74900, 51300, 0.012) },
  { key: 'accounts', label: 'Active workspaces', short: 'Workspaces', format: 'number', description: 'Workspaces where at least one member signed in during the last 7 days.', series: sample(23, 1846, 1761, 1602, 1104, 0.014) },
  { key: 'activation', label: 'Trial conversion', short: 'Conversion', format: 'percent', description: 'Share of trials that became a paid plan within 14 days of signing up.', series: sample(37, 24.6, 22.9, 21.4, 17.8, 0.028) },
  { key: 'nrr', label: 'API response time', short: 'Latency', format: 'milliseconds', better: 'down', description: 'Median time to the first byte across all public endpoints.', series: sample(41, 184, 171, 196, 238, 0.024) },
]

const decimalsOf = (m: ExplorerMetric) => (m.format === 'percent' ? 1 : 0)
const affix = (m: ExplorerMetric) => ({ prefix: m.format === 'currency' ? '$' : '', suffix: m.format === 'percent' ? '%' : m.format === 'milliseconds' ? '\u00a0ms' : '' })
function fmt(m: ExplorerMetric, v: number) {
  const { prefix, suffix } = affix(m)
  return `${prefix}${v.toLocaleString('en-US', { minimumFractionDigits: decimalsOf(m), maximumFractionDigits: decimalsOf(m) })}${suffix}`
}
function tick(m: ExplorerMetric, v: number) {
  if (m.format === 'currency') return `$${Number((v / 1000).toFixed(1))}k`
  if (m.format === 'percent') return `${Number(v.toFixed(1))}%`
  return v.toLocaleString('en-US', { maximumFractionDigits: 0 })
}
/**
 * A round floor under the lowest value. The line chart starts its axis at zero, which flattens a measure that moves by a few percent,
 * so the values are plotted above this floor and every label adds it back.
 */
/** Change from `from` to `to`: percent for amounts, points for rates. */
function change(m: ExplorerMetric, from: number, to: number) {
  const diff = m.format === 'percent' ? to - from : ((to - from) / (from || 1)) * 100
  const flat = Math.abs(diff) < 0.05
  const good = flat || (diff > 0) === ((m.better ?? 'up') === 'up')
  return { good, down: diff < 0, text: `${diff < 0 && !flat ? MINUS : '+'}${Math.abs(diff).toFixed(1)}${m.format === 'percent' ? ' pts' : '%'}` }
}

function dates(range: MetricRange, asOf: string, n: number) {
  const [y, m, d] = asOf.split('-').map(Number)
  const end = Date.UTC(y, m - 1, d)
  const stride = range === '30' ? 7 : range === '90' ? 21 : 2
  return Array.from({ length: n }, (_, i) => {
    const back = n - 1 - i
    const date = range === '12' ? new Date(Date.UTC(y, m - 1 - back, 1)) : new Date(end - back * DAY)
    const month = MONTHS[date.getUTCMonth()]
    const label = range === '12' ? `${month} ${date.getUTCFullYear()}` : `${month} ${date.getUTCDate()}`
    return { key: date.toISOString().slice(0, 10), label, axisLabel: back % stride === 0 ? (range === '12' ? month : label) : undefined }
  })
}

interface Box { top: number; left: number; width: number; height: number }

/** Metric cards that open into a scrubbable chart. The chart keeps its lines while you move between measures and ranges, so they morph. Escape returns to the cards. */
export function MetricExplorer({ title = 'Workspace health', updated = 'Sample data, last synced Sep 22, 2026', defaultOpen = null, defaultRange = '30', metrics = SAMPLE, asOf = '2026-09-22', status = 'ready', onRetry }: MetricExplorerProps) {
  const reduced = useReducedMotion()
  const [open, setOpen] = useState<string | null>(defaultOpen)
  const [range, setRange] = useState<MetricRange>(defaultRange)
  const [scrub, setScrub] = useState<number | null>(null)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const [from, setFrom] = useState<Box | null>(null)
  const inner = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const cards = useRef(new Map<string, HTMLElement>())
  const returnTo = useRef<string | null>(null)
  const focusPanel = useRef(false)

  const metric = metrics.find((m) => m.key === open) ?? null

  useLayoutEffect(() => {
    const node = inner.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => { if (node.offsetHeight) setHeight(node.offsetHeight) })
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  // Focus follows the swap: into the chart when a card opens, back to that card when it closes.
  useEffect(() => {
    if (open !== null && focusPanel.current) {
      focusPanel.current = false
      panel.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus({ preventScroll: true })
    } else if (open === null && returnTo.current) {
      cards.current.get(returnTo.current)?.querySelector('button')?.focus({ preventScroll: true })
      returnTo.current = null
    }
  }, [open])

  const boxOf = (key: string): Box | null => {
    const node = cards.current.get(key)
    return node ? { top: node.offsetTop, left: node.offsetLeft, width: node.offsetWidth, height: node.offsetHeight } : null
  }
  const openCard = (key: string) => {
    setFrom(boxOf(key))
    setScrub(null)
    focusPanel.current = true
    setOpen(key)
  }
  const close = () => {
    returnTo.current = open
    setScrub(null)
    setOpen(null)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented || open === null) return
    event.preventDefault()
    close()
  }

  const points = metric?.series[range]
  const data = useMemo<LineChartDatum[]>(() => {
    if (!points) return []
    return dates(range, asOf, points.current.length).map((d, i) => ({ ...d, values: { current: points.current[i], previous: points.previous[i] } }))
  }, [points, range, asOf])

  const lines = useMemo(() => [
    { key: 'current', label: 'This period', color: 'var(--accent)', area: false },
    { key: 'previous', label: 'Period before', color: 'var(--text-muted)', dashed: true, area: false },
  ], [])

  // Grows the panel out of the card that was pressed. The text never scales, only the clip moves.
  const stage = inner.current
  const clip = from && stage
    ? `inset(${from.top}px ${Math.max(0, stage.offsetWidth - from.left - from.width)}px ${Math.max(0, (panel.current?.offsetHeight || stage.offsetHeight) - from.top - from.height)}px ${from.left}px round var(--radius-surface))`
    : 'inset(0px 0px 0px 0px round var(--radius-surface))'
  const full = 'inset(0px 0px 0px 0px round var(--radius-surface))'

  const at = points ? Math.min(scrub ?? points.current.length - 1, points.current.length - 1) : 0
  const value = points?.current[at] ?? 0
  const delta = metric && points ? change(metric, scrub === null ? points.current[0] : points.previous[at], value) : null
  const rangeLabel = RANGES.find((r) => r.value === range)!.label

  return (
    <section ref={root} tabIndex={-1} className={s.root} aria-label={title} onKeyDown={onKeyDown}>
      <header className={s.head}>
        <h3 className={s.title}>{title}</h3>
        <p className={s.sub}>{updated}</p>
      </header>

      <motion.div className={s.stage} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.layout}>
        <div ref={inner} className={s.inner}>
          <AnimatePresence initial={false} mode="popLayout">
            {status === 'error' ? (
              <motion.div key="error" className={s.panel} {...fade} exit={{ opacity: 0, transition: transitions.instant }}>
                <EmptyState
                  title="Metrics did not load"
                  description="The figures could not be fetched. Nothing has changed in your workspace."
                  icon={<TriangleAlert size={iconSize.lg} aria-hidden="true" />}
                  action={onRetry && <Button onClick={() => { root.current?.focus({ preventScroll: true }); onRetry() }}><RotateCw size={iconSize.sm} aria-hidden="true" />Try again</Button>}
                />
              </motion.div>
            ) : status === 'empty' || metrics.length === 0 ? (
              <motion.div key="empty" className={s.panel} role="status" {...fade} exit={{ opacity: 0, transition: transitions.instant }}>
                <EmptyState title="No measures yet" description="Cards appear once a measure has its first day of data." />
              </motion.div>
            ) : metric && points && delta ? (
              <motion.div
                key="chart"
                ref={panel}
                className={s.panel}
                role="region"
                aria-label={`${metric.label} chart`}
                initial={reduced ? { opacity: 0 } : { clipPath: clip, opacity: 0.4 }}
                animate={{ clipPath: full, opacity: 1 }}
                exit={{ opacity: 0, transition: transitions.instant }}
                transition={reduced ? transitions.instant : transitions.layout}
              >
                <div className={s.tools}>
                  <SegmentedControl label="Metric" value={metric.key} onValueChange={(key) => { setScrub(null); setOpen(key) }} options={metrics.map((m) => ({ value: m.key, label: m.short }))} />
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Close chart" aria-keyshortcuts="Escape" onClick={close}><X size={iconSize.md} aria-hidden="true" /></Button>
                </div>

                <div className={s.summary}>
                  <div className={s.reading}>
                    <span className={s.label}>{metric.label}</span>
                    <span className={s.value}><InlineCounter value={Number(value.toFixed(decimalsOf(metric)))} decimals={decimalsOf(metric)} {...affix(metric)} /></span>
                    <span className={s.delta}>
                      <span className={s.change} data-bad={!delta.good || undefined}>
                        {delta.down ? <ArrowDownRight size={iconSize.sm} aria-hidden="true" /> : <ArrowUpRight size={iconSize.sm} aria-hidden="true" />}
                        {delta.text}
                      </span>
                      {scrub === null ? `over ${rangeLabel}` : `on ${data[at]?.label} against ${fmt(metric, points.previous[at])} before`}
                    </span>
                  </div>
                  <SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v as MetricRange); setScrub(null) }} options={RANGES} />
                </div>

                <LineChart
                  data={data}
                  series={lines}
                  label={metric.label}
                  categoryLabel="Date"
                  height={260}
                  curve="linear"
                  loading={status === 'loading'}
                  domain="data"
                  formatValue={(v) => fmt(metric, v)}
                  formatTick={(v) => tick(metric, v)}
                  onActiveChange={setScrub}
                />
                <p className={s.description}>{metric.description}</p>
              </motion.div>
            ) : (
              <motion.ul key="cards" className={s.grid} aria-label="Measures" aria-busy={status === 'loading' || undefined} {...fade} exit={{ opacity: 0, transition: transitions.instant }}>
                {metrics.map((m) => {
                  const month = m.series['30'].current
                  const last = month[month.length - 1]
                  const d = change(m, month[0], last)
                  return (
                    <li key={m.key} ref={(node) => { if (node) cards.current.set(m.key, node) }} className={s.card} data-loading={status === 'loading' || undefined}>
                      <Sparkline
                        size="lg"
                        label={m.label}
                        value={fmt(m, last)}
                        change={`${d.text} in 30 days`}
                        tone={d.good ? 'accent' : 'danger'}
                        data={month}
                        height={44}
                        interactive={false}
                        loading={status === 'loading'}
                      />
                      {status !== 'loading' && (
                        // reuse-ok: the whole card is one hit area that opens the chart.
                        <button type="button" className={s.cover} aria-label={`${m.label}, ${fmt(m, last)}, ${d.text} in 30 days. Open chart`} onClick={() => openCard(m.key)} />
                      )}
                    </li>
                  )
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </section>
  )
}
