'use client'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, GitCompare, X } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { transitions } from '../../design-system/motion/presets'
import { stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx, seeded } from '../../utilities/cx'
import s from './kpi-drilldown.module.css'

export type KpiFormat = 'currency' | 'count' | 'percent'
export type KpiRange = '7' | '30' | '90'

export interface BreakdownRow {
  name: string
  /** Share of the metric, in percent. */
  share: number
  /** Change against the previous period: percent for totals, points for rates. */
  change: number
  /** Multiplies the metric value when the row is not an additive part of it. */
  factor?: number
}

export interface Kpi {
  id: string
  label: string
  format: KpiFormat
  /** Totals change in percent, rates change in points. */
  kind: 'total' | 'rate'
  /** Falling is good news, as with churn or latency. */
  lowerIsBetter?: boolean
  /** Daily values, oldest first, ending on `end`. At least twice the longest range. */
  series: number[]
  /** Breakdown rows by dimension value. */
  breakdowns: Record<string, BreakdownRow[]>
  description: string
}

export interface KpiDrilldownProps {
  /** Metrics: label, format, kind, daily series, breakdowns and a description. */
  kpis?: Kpi[]
  /** Breakdown dimensions. Values match keys in each metric's breakdowns. */
  dimensions?: { value: string; label: string }[]
  /** ISO date of the last value in every series. */
  end?: string
  /** Initial range in days. */
  defaultRange?: KpiRange
  /** Controlled open metric id, or null for the grid. */
  selected?: string | null
  /** Called when a metric opens or closes. */
  onSelectedChange?: (id: string | null) => void
  /** Heading. */
  title?: string
  /** Class on the root. */
  className?: string
}

const DAYS = 180
const POINTS = 60

/** Daily series that ends on `end`, with `prevEnd` thirty days earlier. Noise is periodic, so both anchors are exact. */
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
  plan: { names: ['Enterprise', 'Scale', 'Pro', 'Starter'], shares: [46, 31, 17, 6], changes: [7.1, 6.4, 4.2, -1.8] },
  region: { names: ['EMEA', 'North America', 'APAC', 'LATAM'], shares: [44, 33, 16, 7], changes: [4.2, 3.1, 5, -0.6] },
  channel: { names: ['Direct', 'Partners', 'Self serve', 'Marketplace'], shares: [38, 27, 24, 11], changes: [2.2, 4.6, 1.9, 3] },
}
function breakdowns(scale: number, bias: number, factors?: number[]): Record<string, BreakdownRow[]> {
  const out: Record<string, BreakdownRow[]> = {}
  for (const [dim, b] of Object.entries(baseRows))
    out[dim] = b.names.map((name, i) => ({ name, share: b.shares[i], change: Math.round((b.changes[i] * scale + bias) * 10) / 10, factor: factors?.[i] }))
  return out
}

export const kpis: Kpi[] = [
  { id: 'mrr', label: 'Monthly recurring revenue', format: 'currency', kind: 'total', series: build(11, 184260, 178300, 1700), breakdowns: breakdowns(1, 0), description: 'Recurring revenue from active subscriptions, before tax.' },
  { id: 'accounts', label: 'Active accounts', format: 'count', kind: 'total', series: build(23, 2418, 2370, 22), breakdowns: breakdowns(0.6, 0.4), description: 'Accounts with at least one signed in member in the period.' },
  { id: 'nrr', label: 'Net revenue retention', format: 'percent', kind: 'rate', series: build(37, 118.5, 117.4, 1.3), breakdowns: breakdowns(0.2, 0.3, [1.08, 1.02, 0.96, 0.84]), description: 'Revenue kept and expanded from accounts that were customers a year ago.' },
  { id: 'churn', label: 'Logo churn', format: 'percent', kind: 'rate', lowerIsBetter: true, series: build(41, 1.9, 2.1, 0.16, 0.4), breakdowns: breakdowns(-0.06, -0.1, [0.7, 0.9, 1.2, 1.9]), description: 'Share of accounts that cancelled during the period.' },
  { id: 'rpa', label: 'Revenue per account', format: 'currency', kind: 'total', series: build(53, 76.4, 75, 0.85), breakdowns: breakdowns(0.55, 0.2, [1.9, 1.15, 0.8, 0.45]), description: 'Monthly recurring revenue divided by active accounts.' },
  { id: 'conversion', label: 'Trial conversion', format: 'percent', kind: 'rate', series: build(67, 22.3, 22.3, 1.5), breakdowns: breakdowns(0.1, -0.2, [1.2, 1.05, 0.9, 0.7]), description: 'Trials that became paid accounts within 30 days.' },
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
  if (Math.abs(v) >= 1000) return { value: v / 1000, prefix: '€', suffix: 'k', decimals: 1, text: `€${(v / 1000).toFixed(1)}k` }
  return { value: v, prefix: '€', suffix: '', decimals: 1, text: `€${v.toFixed(1)}` }
}

interface Delta {
  text: string
  dir: 'up' | 'down' | 'flat'
  tone: 'good' | 'bad' | 'flat'
}
function delta(n: number, kind: 'total' | 'rate', lowerIsBetter?: boolean): Delta {
  const r = Math.round(n * 10) / 10
  const unit = kind === 'rate' ? ' pts' : '%'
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
      <Icon size={12} aria-hidden />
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
  const t = reduced ? { duration: 0 } : transitions.spring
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
  closeRef,
}: {
  view: View
  n: number
  compare: boolean
  dimensions: { value: string; label: string }[]
  endTime: number
  onClose: () => void
  closeRef: RefObject<HTMLButtonElement | null>
}) {
  const reduced = useReducedMotion()
  const [dim, setDim] = useState(dimensions[0]?.value ?? '')
  const [cursor, setCursor] = useState<number | null>(null)
  const plot = useRef<HTMLDivElement>(null)
  const { kpi, cur, prev } = view
  const all = compare ? [...cur, ...prev] : cur
  const min = Math.min(...all)
  const max = Math.max(...all)
  const span = max - min || 1
  const y = (v: number) => 6 + (1 - (v - min) / span) * 88
  const d = line(cur, y)
  const dp = line(prev, y)
  const t = reduced ? { duration: 0 } : transitions.spring
  const labelAt = (i: number) => dateFormat.format(new Date(endTime - (n - 1 - i) * 86400000))
  const ticks = [max, (max + min) / 2, min]
  const fmt = (v: number) => show(v, kpi.format).text
  const current = show(view.value, kpi.format)
  const vs = show(view.prevValue, kpi.format)
  const rows = kpi.breakdowns[dim] ?? []
  const dimLabel = dimensions.find((x) => x.value === dim)?.label ?? ''
  const base = view.value
  const move = (e: PointerEvent) => {
    const r = plot.current?.getBoundingClientRect()
    if (!r || !r.width) return
    setCursor(Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1)))))
  }
  const keys = (e: KeyboardEvent) => {
    const at = cursor ?? n - 1
    if (e.key === 'ArrowLeft') setCursor(Math.max(0, at - 1))
    else if (e.key === 'ArrowRight') setCursor(Math.min(n - 1, at + 1))
    else if (e.key === 'Home') setCursor(0)
    else if (e.key === 'End') setCursor(n - 1)
    else return
    e.preventDefault()
  }
  const reveal = (delay: number) => ({ initial: reduced ? false : { opacity: 0 }, animate: { opacity: 1 }, transition: reduced ? { duration: 0 } : { ...transitions.enter, delay }, exit: { opacity: 0, transition: { duration: 0 } } }) as const
  const summary = `${kpi.label}, last ${n} days: from ${fmt(cur[0])} to ${fmt(cur[n - 1])}, low ${fmt(Math.min(...cur))}, high ${fmt(Math.max(...cur))}. Use the arrow keys to move the cursor.`
  return (
    <>
      <div className={s.detailHead}>
        <div>
          <motion.span layoutId={`label-${kpi.id}`} layout="position" className={s.label}>{kpi.label}</motion.span>
          <div className={s.valueRow}>
            <motion.span layoutId={`value-${kpi.id}`} layout="position" className={s.value}><Value v={current} /></motion.span>
            <Badge d={view.d} />
            <motion.span {...reveal(0.05)} className={s.vs}>vs {vs.text} the {n} days before</motion.span>
          </div>
        </div>
        <button ref={closeRef} type="button" className={s.close} aria-label={`Close ${kpi.label}`} onClick={onClose}>
          <X size={18} aria-hidden />
        </button>
      </div>
      <motion.p {...reveal(0.06)} className={s.desc}>{kpi.description}</motion.p>

      <motion.div {...reveal(0.08)}>
        <div className={s.chart}>
          <div
            ref={plot}
            className={s.plot}
            tabIndex={0}
            role="group"
            aria-label={summary}
            onPointerMove={move}
            onPointerLeave={() => setCursor(null)}
            onKeyDown={keys}
            onBlur={() => setCursor(null)}
          >
            {[0, 1, 2].map((i) => <span key={i} className={s.grid} style={{ top: `${y(ticks[i])}%` }} aria-hidden />)}
            <svg className={s.plotSvg} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
              <motion.path className={s.area} initial={false} animate={{ d: area(d, 100) }} transition={t} />
              <motion.path className={s.prev} initial={false} animate={{ d: dp, opacity: compare ? 1 : 0 }} transition={t} />
              <motion.path className={s.now} initial={false} animate={{ d }} transition={t} />
            </svg>
            {cursor !== null && (
              <>
                <span className={s.cursorLine} style={{ left: `${(cursor / Math.max(1, n - 1)) * 100}%` }} aria-hidden />
                <span className={s.cursorDot} style={{ left: `${(cursor / Math.max(1, n - 1)) * 100}%`, top: `${y(cur[cursor])}%` }} aria-hidden />
              </>
            )}
          </div>
          <div className={s.axis} aria-hidden>
            {ticks.map((v, i) => <span key={i} className={s.tick} style={{ top: `${y(v)}%` }}>{fmt(v)}</span>)}
          </div>
          <div className={s.xs} aria-hidden>
            <span>{labelAt(0)}</span>
            <span>{labelAt(Math.floor((n - 1) / 2))}</span>
            <span>{labelAt(n - 1)}</span>
          </div>
        </div>
        <p className={s.readout} role="status" aria-live="polite">
          {cursor !== null ? `${labelAt(cursor)}: ${fmt(cur[cursor])}${compare ? `, previous period ${fmt(prev[cursor])}` : ''}` : ''}
        </p>
        <div className={s.legend}>
          <span className={s.key}><i className={s.keyNow} aria-hidden />Last {n} days</span>
          <AnimatePresence initial={false}>
            {compare && (
              <motion.span key="prev" className={s.key} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.enter}>
                <i className={s.keyPrev} aria-hidden />Previous {n} days
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </motion.div>

      <motion.div {...reveal(0.12)} className={s.breakdown}>
        <div className={s.bHead}>
          <h3 className={s.bTitle}>Breakdown</h3>
          <SegmentedControl label="Breakdown by" value={dim} onValueChange={setDim} options={dimensions} />
        </div>
        <table className={s.table}>
          <thead>
            <tr>
              <th scope="col">{dimLabel}</th>
              <th scope="col" className={s.shareCol}>Share</th>
              <th scope="col" className={s.num}>Value</th>
              <th scope="col" className={s.num}>Change</th>
            </tr>
          </thead>
          <AnimatePresence mode="wait" initial={false}>
            <motion.tbody key={dim} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={reduced ? { duration: 0 } : transitions.enter}>
              {rows.map((r, i) => {
                const dd = delta(r.change, kpi.kind, kpi.lowerIsBetter)
                const v = show(r.factor ? base * r.factor : (base * r.share) / 100, kpi.format)
                return (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    <td className={s.shareCol}>
                      <span className={s.share}>
                        <span className={s.bar} aria-hidden>
                          <motion.span className={s.barFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: r.share / 100 }} transition={reduced ? { duration: 0 } : { ...transitions.spring, delay: i * stagger.item }} />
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
      </motion.div>
    </>
  )
}

/** KPI cards that expand into a detail chart with period comparison and a breakdown table, then fold back. */
export function KpiDrilldown({
  kpis: items = kpis,
  dimensions = breakdownDimensions,
  end = '2026-09-24',
  defaultRange = '30',
  selected,
  onSelectedChange,
  title = 'Overview',
  className,
}: KpiDrilldownProps) {
  const uid = useId()
  const reduced = useReducedMotion()
  const [range, setRange] = useState<string>(defaultRange)
  const [compare, setCompare] = useState(true)
  const [inner, setInner] = useState<string | null>(null)
  const open = selected !== undefined ? selected : inner
  const setOpen = (id: string | null) => {
    if (selected === undefined) setInner(id)
    onSelectedChange?.(id)
  }
  const n = Number(range)
  const endTime = useMemo(() => Date.parse(`${end}T00:00:00Z`), [end])
  const closeRef = useRef<HTMLButtonElement>(null)
  const tiles = useRef(new Map<string, HTMLButtonElement>())
  const last = useRef<string | null>(null)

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
  const openView = views.find((v) => v.kpi.id === open)

  useEffect(() => {
    if (open) {
      last.current = open
      const id = requestAnimationFrame(() => closeRef.current?.focus())
      return () => cancelAnimationFrame(id)
    }
    if (last.current) {
      const id = requestAnimationFrame(() => tiles.current.get(last.current ?? '')?.focus())
      return () => cancelAnimationFrame(id)
    }
    return undefined
  }, [open])

  const morph = reduced ? { duration: 0 } : transitions.layout
  return (
    <section className={cx(s.card, className)} aria-label={title}>
      <header className={s.header}>
        <h2 className={s.title}>{title}</h2>
        <div className={s.controls}>
          <button type="button" className={cx(s.compare, compare && s.compareOn)} aria-pressed={compare} aria-label="Compare with the previous period" onClick={() => setCompare(!compare)}>
            <GitCompare size={16} aria-hidden />
            <span className={s.compareLabel}>Compare</span>
          </button>
          <SegmentedControl label="Range" value={range} onValueChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />
        </div>
      </header>

      <LayoutGroup id={uid}>
        <div className={s.stage}>
          <div className={s.grid3} aria-hidden={openView ? true : undefined} inert={openView ? true : undefined}>
            {views.map((v) => {
              const text = show(v.value, v.kpi.format)
              const id = v.kpi.id
              if (open === id)
                return <div key={id} className={cx(s.tile, s.ghost)} aria-hidden />
              return (
                <motion.button
                  key={id}
                  ref={(node) => {
                    if (node) tiles.current.set(id, node)
                    else tiles.current.delete(id)
                  }}
                  layoutId={`tile-${id}`}
                  transition={morph}
                  type="button"
                  className={cx(s.tile, s.live)}
                  onClick={() => setOpen(id)}
                >
                  <motion.span layoutId={`label-${id}`} layout="position" className={s.label}>{v.kpi.label}</motion.span>{' '}
                  <span className={s.valueRow}>
                    <motion.span layoutId={`value-${id}`} layout="position" className={s.value}><Value v={text} /></motion.span>{' '}
                    <Badge d={v.d} />
                  </span>
                  <span className={s.srOnly}> against the previous {n} days. Open details</span>
                  <Spark view={v} />
                </motion.button>
              )
            })}
          </div>
          <AnimatePresence>
            {openView && (
              <motion.section
                key={openView.kpi.id}
                layoutId={`tile-${openView.kpi.id}`}
                transition={morph}
                className={s.detail}
                role="region"
                aria-label={`${openView.kpi.label} detail`}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation()
                    setOpen(null)
                  }
                }}
              >
                <Detail view={openView} n={n} compare={compare} dimensions={dimensions} endTime={endTime} onClose={() => setOpen(null)} closeRef={closeRef} />
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      </LayoutGroup>
    </section>
  )
}

export default KpiDrilldown
