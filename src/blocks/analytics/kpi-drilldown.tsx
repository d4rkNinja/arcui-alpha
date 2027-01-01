'use client'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowLeft, ArrowRight, ArrowUpRight, GitCompare, Maximize2 } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx, seeded } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import s from './kpi-drilldown.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export type KpiFormat = 'currency' | 'count' | 'percent'
export type KpiRange = '7' | '30' | '90'

export interface BreakdownRow {
  name: string
  /** Share of the figure, in percent. */
  share: number
  /** Change against the period before: percent for totals, points for rates. */
  change: number
  /** Multiplies the figure when the row is not an additive part of it. */
  factor?: number
}

export interface Kpi {
  id: string
  label: string
  format: KpiFormat
  /** Totals change in percent, rates change in points. */
  kind: 'total' | 'rate'
  /** Falling is good news, as with churn. */
  lowerIsBetter?: boolean
  /** Daily values, oldest first, ending on `end`. At least twice the longest range. */
  series: number[]
  /** Breakdown rows by dimension value. */
  breakdowns: Record<string, BreakdownRow[]>
  description: string
}

export interface KpiDrilldownProps {
  /** Figures to show: label, format, kind, daily series, breakdowns and a description. */
  kpis?: Kpi[]
  /** Ways to split a figure. Values match keys in each figure's breakdowns. */
  dimensions?: { value: string; label: string }[]
  /** ISO date of the last value in every series. */
  end?: string
  /** Range shown first, in days. */
  defaultRange?: KpiRange
  /** Controlled id of the open card, or null when the grid is showing. */
  selected?: string | null
  /** Called when a card opens or folds. */
  onSelectedChange?: (id: string | null) => void
  /** Heading. */
  title?: string
  /** Class on the root. */
  className?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const DAYS = 180
const POINTS = 60

/** Daily series that ends on `end`, with `prevEnd` thirty days earlier. The wobble repeats on a fixed cycle, so both anchors are exact. */
function build(seed: number, end: number, prevEnd: number, amp: number, floor = 0): number[] {
  const rnd = seeded(seed)
  const waves = [30, 15, 10, 6, 5].map((p) => ({ p, a: amp * (0.3 + rnd() * 0.5), ph: rnd() * Math.PI * 2 }))
  const slowPhase = rnd() * Math.PI * 2
  const raw = (i: number) => waves.reduce((sum, w) => sum + w.a * Math.sin((2 * Math.PI * i) / w.p + w.ph), 0) + amp * 0.9 * Math.sin((2 * Math.PI * i) / 90 + slowPhase)
  const at = (i: number) => raw(i) - raw(DAYS - 1)
  const slope = (end - prevEnd + at(DAYS - 31)) / 30
  return Array.from({ length: DAYS }, (_, i) => Math.max(floor, end - slope * (DAYS - 1 - i) + at(i)))
}

const baseRows: Record<string, { names: string[]; shares: number[]; changes: number[] }> = {
  plan: { names: ['Enterprise', 'Scale', 'Team', 'Starter'], shares: [41, 27, 22, 10], changes: [6.2, 8.4, 2.1, -1.4] },
  region: { names: ['North America', 'Europe', 'Asia Pacific', 'Latin America'], shares: [46, 31, 15, 8], changes: [3.8, 5.1, 2.4, -0.9] },
  channel: { names: ['Organic', 'Referral', 'Partners', 'Paid ads'], shares: [47, 25, 17, 11], changes: [1.6, 7.3, 4.2, -2.2] },
}
function breakdowns(scale: number, bias: number, factors?: number[]): Record<string, BreakdownRow[]> {
  const out: Record<string, BreakdownRow[]> = {}
  for (const [dim, b] of Object.entries(baseRows))
    out[dim] = b.names.map((name, i) => ({ name, share: b.shares[i], change: Math.round((b.changes[i] * scale + bias) * 10) / 10, factor: factors?.[i] }))
  return out
}

export const kpis: Kpi[] = [
  { id: 'revenue', label: 'Recurring revenue', format: 'currency', kind: 'total', series: build(11, 218400, 209100, 2100), breakdowns: breakdowns(1, 0), description: 'Monthly recurring revenue across all paid workspaces.' },
  { id: 'workspaces', label: 'Active workspaces', format: 'count', kind: 'total', series: build(23, 3186, 3094, 26), breakdowns: breakdowns(0.5, 0.3), description: 'Workspaces with at least one member active in the period.' },
  { id: 'activation', label: 'Activation rate', format: 'percent', kind: 'rate', series: build(37, 43.4, 41.9, 0.9), breakdowns: breakdowns(0.2, 0.2, [1.14, 1.05, 0.97, 0.82]), description: 'New workspaces that shipped a first project within a week.' },
  { id: 'churn', label: 'Churn rate', format: 'percent', kind: 'rate', lowerIsBetter: true, series: build(41, 2.1, 2.5, 0.15, 0.2), breakdowns: breakdowns(-0.08, -0.1, [0.5, 0.8, 1.1, 1.8]), description: 'Paid workspaces that cancelled, as a share of those at the start.' },
  { id: 'collected', label: 'Invoices collected', format: 'currency', kind: 'total', series: build(53, 196200, 191800, 2600), breakdowns: breakdowns(0.6, 0.2), description: 'Invoice value paid in the trailing thirty days.' },
  { id: 'support', label: 'Tickets solved in a day', format: 'percent', kind: 'rate', series: build(67, 81.2, 79.7, 1.4), breakdowns: breakdowns(0.1, -0.2, [1.1, 1, 0.92, 0.88]), description: 'Support tickets closed within one day of the first message.' },
]
export const breakdownDimensions = [
  { value: 'plan', label: 'Plan' },
  { value: 'region', label: 'Region' },
  { value: 'channel', label: 'Channel' },
]

interface Shown {
  value: number
  prefix: string
  suffix: string
  decimals: number
  text: string
}
function show(v: number, format: KpiFormat): Shown {
  if (format === 'percent') return { value: v, prefix: '', suffix: '%', decimals: 1, text: `${v.toFixed(1)}%` }
  if (format === 'count') return { value: Math.round(v), prefix: '', suffix: '', decimals: 0, text: Math.round(v).toLocaleString('en-US') }
  if (Math.abs(v) >= 1000) return { value: v / 1000, prefix: '$', suffix: 'k', decimals: 1, text: `$${(v / 1000).toFixed(1)}k` }
  return { value: v, prefix: '$', suffix: '', decimals: 1, text: `$${v.toFixed(1)}` }
}

interface Delta {
  text: string
  dir: 'up' | 'down' | 'flat'
  tone: 'good' | 'bad' | 'flat'
}
function delta(n: number, kind: 'total' | 'rate', lowerIsBetter?: boolean): Delta {
  const r = Math.round(n * 10) / 10
  const unit = kind === 'rate' ? ' pp' : '%'
  if (r === 0) return { text: `0.0${unit}`, dir: 'flat', tone: 'flat' }
  const up = r > 0
  return { text: `${up ? '+' : '−'}${Math.abs(r).toFixed(1)}${unit}`, dir: up ? 'up' : 'down', tone: up !== !!lowerIsBetter ? 'good' : 'bad' }
}
const change = (cur: number, prev: number, kind: 'total' | 'rate') => (kind === 'rate' ? cur - prev : prev ? ((cur - prev) / prev) * 100 : 0)

function resample(values: number[], count: number): number[] {
  if (values.length === 1) return Array(count).fill(values[0])
  return Array.from({ length: count }, (_, j) => {
    const pos = (j * (values.length - 1)) / (count - 1)
    const lo = Math.floor(pos)
    const hi = Math.min(values.length - 1, lo + 1)
    return values[lo] + (values[hi] - values[lo]) * (pos - lo)
  })
}
function line(values: number[], y: (v: number) => number): string {
  const pts = resample(values, POINTS)
  return pts.map((v, j) => `${j ? 'L' : 'M'}${((j / (POINTS - 1)) * 100).toFixed(2)} ${y(v).toFixed(2)}`).join(' ')
}
const area = (d: string, bottom: number) => `${d} L100 ${bottom} L0 ${bottom} Z`

const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

function Badge({ d }: { d: Delta }) {
  const Icon = d.dir === 'up' ? ArrowUpRight : d.dir === 'down' ? ArrowDownRight : ArrowRight
  return (
    <span className={cx(s.badge, d.tone === 'good' && s.good, d.tone === 'bad' && s.bad)}>
      <Icon size={iconSize.xs} aria-hidden />
      {d.text}
    </span>
  )
}

function Value({ v }: { v: Shown }) {
  return <InlineCounter value={v.value} prefix={v.prefix} suffix={v.suffix} decimals={v.decimals} />
}

interface View {
  kpi: Kpi
  cur: number[]
  prev: number[]
  value: number
  prevValue: number
  d: Delta
}

function Spark({ view }: { view: View }) {
  const reduced = useReducedMotion()
  const { min, max } = useMemo(() => ({ min: Math.min(...view.cur), max: Math.max(...view.cur) }), [view.cur])
  const span = max - min || 1
  const y = (v: number) => 30 - ((v - min) / span) * 26
  const d = line(view.cur, y)
  const t = reduced ? transitions.instant : transitions.spring
  return (
    <svg className={s.spark} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden>
      <motion.path className={s.sparkArea} initial={false} animate={{ d: area(d, 32) }} transition={t} />
      <motion.path className={s.sparkLine} initial={false} animate={{ d }} transition={t} />
    </svg>
  )
}

function Detail({
  view,
  n,
  compare,
  dimensions,
  endTime,
  onClose,
}: {
  view: View
  n: number
  compare: boolean
  dimensions: { value: string; label: string }[]
  endTime: number
  onClose: () => void
}) {
  const reduced = useReducedMotion()
  const [dim, setDim] = useState(dimensions[0]?.value ?? '')
  const [cursor, setCursor] = useState<number | null>(null)
  const plot = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLDivElement>(null)
  const { kpi, cur, prev } = view
  const all = compare ? [...cur, ...prev] : cur
  const min = Math.min(...all)
  const max = Math.max(...all)
  const span = max - min || 1
  const y = (v: number) => 6 + (1 - (v - min) / span) * 88
  const x = (i: number) => (i / Math.max(1, n - 1)) * 100
  const d = line(cur, y)
  const t = reduced ? transitions.instant : transitions.layout
  const labelAt = (i: number) => dateFormat.format(new Date(endTime - (n - 1 - i) * 86400000))
  const ticks = [max, (max + min) / 2, min]
  const fmt = (v: number) => show(v, kpi.format).text
  const rows = kpi.breakdowns[dim] ?? []
  const dimLabel = dimensions.find((o) => o.value === dim)?.label ?? ''
  const at = cursor === null ? null : Math.min(cursor, n - 1)

  useEffect(() => { back.current?.querySelector('button')?.focus({ preventScroll: true }) }, [])

  const move = (e: PointerEvent) => {
    const r = plot.current?.getBoundingClientRect()
    if (!r || !r.width) return
    setCursor(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))))
  }
  const keys = (e: KeyboardEvent) => {
    const from = at ?? n - 1
    if (e.key === 'ArrowLeft') setCursor(Math.max(0, from - 1))
    else if (e.key === 'ArrowRight') setCursor(Math.min(n - 1, from + 1))
    else if (e.key === 'Home') setCursor(0)
    else if (e.key === 'End') setCursor(n - 1)
    else return
    e.preventDefault()
  }
  const summary = `${kpi.label}, last ${n} days: from ${fmt(cur[0])} to ${fmt(cur[n - 1])}, low ${fmt(Math.min(...cur))}, high ${fmt(Math.max(...cur))}. Use the arrow keys to move along the line.`

  return (
    <div className={s.detailInner}>
      <div ref={back} className={s.detailTop}>
        <Button type="button" variant="secondary" size="sm" aria-label={`Back to all metrics from ${kpi.label}`} onClick={onClose}>
          <ArrowLeft size={iconSize.sm} aria-hidden />
          All metrics
        </Button>
      </div>
      <div>
        <h3 className={s.detailTitle}>{kpi.label}</h3>
        <div className={s.figure}>
          <span className={s.big}><Value v={show(view.value, kpi.format)} /></span>
          <Badge d={view.d} />
          <span className={s.muted}>from {fmt(view.prevValue)} in the {n} days before</span>
        </div>
        <p className={s.desc}>{kpi.description}</p>
      </div>

      <div>
        <div className={s.chart}>
          <div className={s.axis} aria-hidden>
            {ticks.map((v, i) => <span key={i} className={s.tick} style={{ top: `${y(v)}%` }}>{fmt(v)}</span>)}
          </div>
          <div ref={plot} className={s.plot} tabIndex={0} role="group" aria-label={summary} onPointerMove={move} onPointerDown={move} onPointerLeave={() => setCursor(null)} onKeyDown={keys} onBlur={() => setCursor(null)}>
            {ticks.map((v, i) => <span key={i} className={s.grid} style={{ top: `${y(v)}%` }} aria-hidden />)}
            <svg className={s.plotSvg} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <motion.path className={s.nowArea} initial={false} animate={{ d: area(d, 100) }} transition={t} />
              <motion.path className={s.prev} initial={false} animate={{ d: line(prev, y), opacity: compare ? 1 : 0 }} transition={t} />
              <motion.path className={s.now} initial={false} animate={{ d }} transition={t} />
            </svg>
            {at !== null && (
              <>
                <span className={s.cursorLine} style={{ left: `${x(at)}%` }} aria-hidden />
                <span className={s.cursorDot} style={{ left: `${x(at)}%`, top: `${y(cur[at])}%` }} aria-hidden />
                <span className={s.tip} data-flip={x(at) > 50 || undefined} style={{ left: `${x(at)}%` }} aria-hidden>
                  <span>{labelAt(at)}</span>
                  <strong>{fmt(cur[at])}</strong>
                  {compare && <span>{fmt(prev[at])} before</span>}
                </span>
              </>
            )}
          </div>
          <div className={s.xs} aria-hidden>
            <span>{labelAt(0)}</span>
            <span>{labelAt(Math.floor((n - 1) / 2))}</span>
            <span>{labelAt(n - 1)}</span>
          </div>
        </div>
        <span className={s.srOnly} role="status">
          {at !== null ? `${labelAt(at)}: ${fmt(cur[at])}${compare ? `, period before ${fmt(prev[at])}` : ''}` : ''}
        </span>
        <div className={s.legend}>
          <span className={s.key}><i className={s.keyNow} aria-hidden />Latest {n} days</span>
          <AnimatePresence initial={false}>
            {compare && (
              <motion.span key="prev" className={s.key} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                <i className={s.keyPrev} aria-hidden />The {n} days before
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className={s.breakdown}>
        <div className={s.bHead}>
          <h4 className={s.bTitle}>Breakdown</h4>
          <SegmentedControl label="Split by" value={dim} onValueChange={setDim} options={dimensions} />
        </div>
        {/* reuse-ok: compact breakdown inside the open card: drops the share column when narrow and crossfades on split change; SortableDataTable draws its own card and cannot hide columns. */}
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">{dimLabel}</th>
              <th scope="col" className={s.shareCol}>Share</th>
              <th scope="col" className={s.num}>Figure</th>
              <th scope="col" className={s.num}>Change</th>
            </tr>
          </thead>
          <AnimatePresence mode="wait" initial={false}>
            <motion.tbody key={dim} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={reduced ? transitions.instant : transitions.enter}>
              {rows.map((r, i) => {
                const dd = delta(r.change, kpi.kind, kpi.lowerIsBetter)
                const v = show(r.factor ? view.value * r.factor : (view.value * r.share) / 100, kpi.format)
                return (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    <td className={s.shareCol}>
                      <span className={s.share}>
                        <span className={s.bar} aria-hidden>
                          <motion.span className={s.barFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: r.share / 100 }} transition={reduced ? transitions.instant : { ...transitions.spring, delay: i * stagger.item }} />
                        </span>
                        <span className={s.pct}>{r.share}%</span>
                      </span>
                    </td>
                    <td className={s.num}>{v.text}</td>
                    <td className={cx(s.num, dd.tone === 'good' && s.goodText, dd.tone === 'bad' && s.badText)}>{dd.text}</td>
                  </tr>
                )
              })}
            </motion.tbody>
          </AnimatePresence>
        </table>
      </div>
    </div>
  )
}

/**
 * Where a card sits inside the stage, as clip insets, so the detail grows out of it and folds back into it. The corner
 * radius is read in pixels because a custom property cannot be interpolated.
 */
function clips(stage: HTMLElement | null, card: HTMLElement | undefined): { from: string; full: string } {
  if (!stage || !card) return REST
  const a = stage.getBoundingClientRect()
  const b = card.getBoundingClientRect()
  const r = getComputedStyle(card).borderTopLeftRadius
  return {
    from: `inset(${b.top - a.top}px ${a.right - b.right}px ${Math.max(0, a.bottom - b.bottom)}px ${b.left - a.left}px round ${r})`,
    full: `inset(0px 0px 0px 0px round ${r})`,
  }
}
const REST = { from: 'inset(0px 0px 0px 0px round 0px)', full: 'inset(0px 0px 0px 0px round 0px)' }

/** Metric cards that grow into a full detail chart with a period comparison and a breakdown table, then fold back into the same card. Sample data. */
export function KpiDrilldown({ status = 'ready', onRetry,
  kpis: input = kpis,
  dimensions = breakdownDimensions,
  end = '2026-09-17',
  defaultRange = '30',
  selected,
  onSelectedChange,
  title = 'Business overview',
  className,
}: KpiDrilldownProps) {
  const blank = input.length === 0
  const items = blank ? kpis : input
  const uid = useId()
  const reduced = useReducedMotion()
  const [range, setRange] = useState<string>(defaultRange)
  const [compare, setCompare] = useState(true)
  const [inner, setInner] = useState<string | null>(null)
  const [clip, setClip] = useState(REST)
  const [height, setHeight] = useState<number | 'auto'>('auto')
  const open = selected !== undefined ? selected : inner
  const stage = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLUListElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const cards = useRef(new Map<string, HTMLButtonElement>())
  const last = useRef<string | null>(null)
  const setOpen = (id: string | null) => {
    if (id) setClip(clips(stage.current, cards.current.get(id)))
    if (selected === undefined) setInner(id)
    onSelectedChange?.(id)
  }
  const fold = () => {
    if (open) setClip(clips(stage.current, cards.current.get(open)))
    setOpen(null)
  }
  // Focus returns to the card the detail came from, once the grid is usable again.
  useEffect(() => {
    if (!open && last.current) cards.current.get(last.current)?.focus({ preventScroll: true })
    last.current = open
  }, [open])

  // The stage takes the height of whichever face is showing.
  useLayoutEffect(() => {
    const node = open ? panel.current : grid.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const measure = () => setHeight(node.offsetHeight)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(node)
    return () => watch.disconnect()
  }, [open])

  const n = Number(range)
  const endTime = useMemo(() => Date.parse(`${end}T00:00:00Z`), [end])
  const views = useMemo<View[]>(
    () =>
      items.map((kpi) => {
        const len = kpi.series.length
        const cur = kpi.series.slice(len - n)
        const prev = kpi.series.slice(len - 2 * n, len - n)
        const value = cur[cur.length - 1]
        const prevValue = prev[prev.length - 1] ?? value
        return { kpi, cur, prev: prev.length === n ? prev : cur, value, prevValue, d: delta(change(value, prevValue, kpi.kind), kpi.kind, kpi.lowerIsBetter) }
      }),
    [items, n],
  )
  const view = views.find((v) => v.kpi.id === open)

  return (
    <section data-house="" className={cx(s.root, className)} aria-labelledby={`${uid}-t`}>
      <header className={s.head}>
        <div className={s.intro}>
          <h2 id={`${uid}-t`} className={s.title}>{title}</h2>
          <p className={s.muted}>Sample data through {dateFormat.format(new Date(endTime))}</p>
        </div>
        <div className={s.controls}>
          <Button type="button" variant={compare ? 'soft' : 'secondary'} size="sm" aria-pressed={compare} aria-label="Compare with the period before" onClick={() => setCompare(!compare)}>
            <GitCompare size={iconSize.md} aria-hidden />
            <span className={s.compareLabel}>Compare</span>
          </Button>
          <SegmentedControl label="Range" value={range} onValueChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
        </div>
      </header>

      <BlockState status={status} onRetry={onRetry} blank={blank} subject="business figures" emptyTitle="No measures yet" emptyDescription="Cards appear once a measure has at least one day of data.">
      <motion.div ref={stage} className={s.stage} initial={false} animate={{ height }} transition={reduced ? transitions.instant : transitions.layout}>
        <ul ref={grid} className={s.list} data-away={view ? true : undefined} inert={view ? true : undefined}>
          {views.map((v) => (
            <li key={v.kpi.id}>
              {/* reuse-ok: the whole metric card is one button that grows into the detail. */}
              <button
                ref={(node) => {
                  if (node) cards.current.set(v.kpi.id, node)
                  else cards.current.delete(v.kpi.id)
                }}
                type="button"
                className={s.card}
                onClick={() => setOpen(v.kpi.id)}
              >
                <span className={s.label}>{v.kpi.label}</span>
                <Maximize2 className={s.expand} size={iconSize.sm} aria-hidden />
                <span className={s.figure}>
                  <span className={s.value}><Value v={show(v.value, v.kpi.format)} /></span>
                  <Badge d={v.d} />
                </span>
                <Spark view={v} />
                <span className={s.srOnly}> against the {n} days before. Open details</span>
              </button>
            </li>
          ))}
        </ul>
        <AnimatePresence initial={false}>
          {view && (
            <motion.div
              key={view.kpi.id}
              ref={panel}
              className={s.detail}
              role="region"
              aria-label={`${view.kpi.label} detail`}
              initial={reduced ? { opacity: 0 } : { clipPath: clip.from, opacity: 0.4 }}
              animate={{ clipPath: clip.full, opacity: 1 }}
              exit={reduced ? { opacity: 0, transition: transitions.instant } : { clipPath: clip.from, opacity: 0, transition: transitions.collapse }}
              transition={reduced ? transitions.instant : transitions.layout}
              onKeyDown={(e) => {
                if (e.key !== 'Escape') return
                e.stopPropagation()
                fold()
              }}
            >
              <Detail view={view} n={n} compare={compare} dimensions={dimensions} endTime={endTime} onClose={fold} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
      </BlockState>
    </section>
  )
}

export default KpiDrilldown
