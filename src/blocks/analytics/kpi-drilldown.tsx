'use client'
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronDown, GitCompare, X } from 'lucide-react'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx, seeded } from '../../utilities/cx'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { Button } from '../../components/actions/button/button'
import s from './kpi-drilldown.module.css'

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
  /** Falling is good news, as with overdue items. */
  lowerIsBetter?: boolean
  /** Daily values, oldest first, ending on `end`. At least twice the longest range. */
  series: number[]
  /** Breakdown rows by dimension value. */
  breakdowns: Record<string, BreakdownRow[]>
  description: string
}

export interface KpiDrilldownProps {
  /** Figures for the lending library: label, format, kind, daily series, breakdowns and a description. */
  kpis?: Kpi[]
  /** Ways to split a figure. Values match keys in each figure's breakdowns. */
  dimensions?: { value: string; label: string }[]
  /** ISO date of the last value in every series. */
  end?: string
  /** Range shown first, in days. */
  defaultRange?: KpiRange
  /** Controlled id of the open row, or null when every row is folded. */
  selected?: string | null
  /** Called when a row opens or folds. */
  onSelectedChange?: (id: string | null) => void
  /** Heading. */
  title?: string
  /** Class on the root. */
  className?: string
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
  category: { names: ['Power tools', 'Garden', 'Hand tools', 'Ladders and lifts'], shares: [41, 27, 22, 10], changes: [6.2, 8.4, 2.1, -1.4] },
  branch: { names: ['Canal Row', 'Kiln Hill', 'Saltmarket', 'Harbour Steps'], shares: [36, 29, 22, 13], changes: [3.8, 5.1, 2.4, -0.9] },
  pickup: { names: ['Front desk', 'Locker wall', 'Delivery van', 'Courier'], shares: [47, 28, 17, 8], changes: [1.6, 7.3, 4.2, -2.2] },
}
function breakdowns(scale: number, bias: number, factors?: number[]): Record<string, BreakdownRow[]> {
  const out: Record<string, BreakdownRow[]> = {}
  for (const [dim, b] of Object.entries(baseRows))
    out[dim] = b.names.map((name, i) => ({ name, share: b.shares[i], change: Math.round((b.changes[i] * scale + bias) * 10) / 10, factor: factors?.[i] }))
  return out
}

export const kpis: Kpi[] = [
  { id: 'loans', label: 'Loans this month', format: 'count', kind: 'total', series: build(11, 2184, 2090, 38), breakdowns: breakdowns(1, 0), description: 'Tools checked out across every branch, counted once per loan.' },
  { id: 'members', label: 'Active members', format: 'count', kind: 'total', series: build(23, 1426, 1401, 9), breakdowns: breakdowns(0.5, 0.3), description: 'Members who borrowed or reserved at least one tool in the period.' },
  { id: 'ontime', label: 'Returned on time', format: 'percent', kind: 'rate', series: build(37, 93.4, 92.1, 0.7), breakdowns: breakdowns(0.2, 0.2, [1.04, 1, 0.97, 0.9]), description: 'Loans brought back by the agreed date, as a share of loans due.' },
  { id: 'overdue', label: 'Items overdue', format: 'percent', kind: 'rate', lowerIsBetter: true, series: build(41, 4.8, 5.3, 0.3, 0.5), breakdowns: breakdowns(-0.08, -0.1, [0.7, 0.9, 1.2, 1.9]), description: 'Share of tools out on loan that are past their return date.' },
  { id: 'deposits', label: 'Deposits held', format: 'currency', kind: 'total', series: build(53, 61400, 59800, 520), breakdowns: breakdowns(0.6, 0.2), description: 'Refundable deposits currently held for members, before any damage charges.' },
  { id: 'holds', label: 'Reservations filled in 3 days', format: 'percent', kind: 'rate', series: build(67, 81.2, 79.7, 1.4), breakdowns: breakdowns(0.1, -0.2, [1.1, 1, 0.92, 0.8]), description: 'Reservations where the member collected the tool within three days of asking.' },
]
export const breakdownDimensions = [
  { value: 'category', label: 'Tool type' },
  { value: 'branch', label: 'Branch' },
  { value: 'pickup', label: 'Pickup point' },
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
  if (Math.abs(v) >= 1000) return { value: v / 1000, prefix: '£', suffix: 'k', decimals: 1, text: `£${(v / 1000).toFixed(1)}k` }
  return { value: v, prefix: '£', suffix: '', decimals: 1, text: `£${v.toFixed(1)}` }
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
  const { kpi, cur, prev } = view
  const all = compare ? [...cur, ...prev] : cur
  const min = Math.min(...all)
  const max = Math.max(...all)
  const span = max - min || 1
  const y = (v: number) => 6 + (1 - (v - min) / span) * 88
  const d = line(cur, y)
  const dp = line(prev, y)
  const t = reduced ? transitions.instant : transitions.spring
  const labelAt = (i: number) => dateFormat.format(new Date(endTime - (n - 1 - i) * 86400000))
  const ticks = [max, (max + min) / 2, min]
  const fmt = (v: number) => show(v, kpi.format).text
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
  const reveal = (delay: number) =>
    ({ initial: reduced ? false : { opacity: 0 }, animate: { opacity: 1 }, transition: reduced ? transitions.instant : { ...transitions.enter, delay }, exit: { opacity: 0, transition: transitions.instant } }) as const
  const summary = `${kpi.label}, last ${n} days: from ${fmt(cur[0])} to ${fmt(cur[n - 1])}, low ${fmt(Math.min(...cur))}, high ${fmt(Math.max(...cur))}. Use the arrow keys to move along the line.`
  return (
    <div className={s.detailGrid}>
      <div className={s.detailMain}>
        <div className={s.detailTop}>
          <motion.p {...reveal(0.04)} className={s.desc}>
            {kpi.description} Compared with {vs.text} in the {n} days before.
          </motion.p>
          <Button type="button" variant="ghost" size="sm" iconOnly className={s.close} aria-label={`Fold ${kpi.label}`} onClick={onClose}>
            <X size={iconSize.md} aria-hidden />
          </Button>
        </div>
        <motion.div {...reveal(0.08)}>
          <div className={s.chart}>
            <div className={s.axis} aria-hidden>
              {ticks.map((v, i) => <span key={i} className={s.tick} style={{ top: `${y(v)}%` }}>{fmt(v)}</span>)}
            </div>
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
            <div className={s.xs} aria-hidden>
              <span>{labelAt(0)}</span>
              <span>{labelAt(Math.floor((n - 1) / 2))}</span>
              <span>{labelAt(n - 1)}</span>
            </div>
          </div>
          <p className={s.readout} role="status" aria-live="polite">
            {cursor !== null ? `${labelAt(cursor)}: ${fmt(cur[cursor])}${compare ? `, period before ${fmt(prev[cursor])}` : ''}` : ''}
          </p>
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
        </motion.div>
      </div>

      <motion.div {...reveal(0.12)} className={s.breakdown}>
        <h3 className={s.bTitle}>Split by</h3>
        <div className={s.dims} role="group" aria-label="Split by">
          <ElasticIndicator selector='[aria-pressed="true"]' className={s.dimBar} />
          {dimensions.map((x) => {
            const on = x.value === dim
            return (
              // reuse-ok: vertical split-by rows with a travelling bar; SegmentedControl is a horizontal track.
              <button key={x.value} type="button" className={cx(s.dim, on && s.dimOn)} aria-pressed={on} onClick={() => setDim(x.value)}>
                {x.label}
              </button>
            )
          })}
        </div>
        {/* reuse-ok: compact breakdown inside an open row: drops the share column when narrow and crossfades on split change; SortableDataTable draws its own card and cannot hide columns. */}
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
                const v = show(r.factor ? base * r.factor : (base * r.share) / 100, kpi.format)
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
      </motion.div>
    </div>
  )
}

/** A ledger of library figures. Each row unfolds in place into a line chart with a period comparison and a breakdown, then folds back. */
export function KpiDrilldown({
  kpis: items = kpis,
  dimensions = breakdownDimensions,
  end = '2026-09-17',
  defaultRange = '30',
  selected,
  onSelectedChange,
  title = 'Library health',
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
  const heads = useRef(new Map<string, HTMLButtonElement>())
  const fold = (id: string) => {
    setOpen(null)
    requestAnimationFrame(() => heads.current.get(id)?.focus())
  }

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

  return (
    <section data-house="" className={cx(s.root, className)} aria-label={title}>
      <header className={s.head}>
        <h2 className={s.title}>{title}</h2>
        <div className={s.controls}>
          <Button type="button" variant="secondary" size="sm" className={cx(s.compare, compare && s.compareOn)} aria-pressed={compare} aria-label="Versus prior period" onClick={() => setCompare(!compare)}>
            <GitCompare size={iconSize.md} aria-hidden />
            <span className={s.compareLabel}>Versus prior</span>
          </Button>
          <SegmentedControl label="Range" value={range} onValueChange={setRange} options={[{ value: '7', label: 'Past week' }, { value: '30', label: 'Past month' }, { value: '90', label: 'Past quarter' }]} />
        </div>
      </header>

      <ul className={s.list}>
        <GlideHighlight hover="[data-glide-row]" className={s.glide} />
        {views.map((v) => {
          const id = v.kpi.id
          const isOpen = open === id
          const text = show(v.value, v.kpi.format)
          return (
            <li key={id} className={cx(s.row, isOpen && s.rowOpen)}>
              {/* reuse-ok: the whole KPI row is one disclosure hit area. */}
              <button
                ref={(node) => {
                  if (node) heads.current.set(id, node)
                  else heads.current.delete(id)
                }}
                type="button"
                data-glide-row="" className={s.rowHead}
                aria-expanded={isOpen}
                aria-controls={`${uid}-${id}`}
                onClick={() => (isOpen ? fold(id) : setOpen(id))}
              >
                <span className={s.label}>{v.kpi.label}</span>
                <Spark view={v} />
                <span className={s.value}><Value v={text} /></span>
                <Badge d={v.d} />
                <motion.span className={s.chev} initial={false} animate={{ rotate: isOpen ? 180 : 0 }} transition={reduced ? transitions.instant : transitions.spring} aria-hidden>
                  <ChevronDown size={iconSize.md} />
                </motion.span>
                <span className={s.srOnly}> against the {n} days before. {isOpen ? 'Fold' : 'Unfold'} details</span>
              </button>
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    key="detail"
                    id={`${uid}-${id}`}
                    className={s.detail}
                    role="region"
                    aria-label={`${v.kpi.label} detail`}
                    initial={reduced ? false : { height: 0, opacity: 0 }}
                    animate={{ height: 'auto', opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={reduced ? transitions.instant : transitions.collapse}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.stopPropagation()
                        fold(id)
                      }
                    }}
                  >
                    <div className={s.detailInner}>
                      <Detail view={v} n={n} compare={compare} dimensions={dimensions} endTime={endTime} onClose={() => fold(id)} />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export default KpiDrilldown
