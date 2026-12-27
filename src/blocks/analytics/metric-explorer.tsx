'use client'
import { LayoutGroup, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, seeded } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Swap } from '../../components/kit/kit'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { Button } from '../../components/actions/button/button'
import s from './metric-explorer.module.css'

export type MetricKey = 'mrr' | 'accounts' | 'activation' | 'nrr'
export type MetricRange = '30' | '90' | '12'

interface MetricDef {
  key: MetricKey
  label: string
  /** Latest value. */
  value: number
  /** Change over 30 days: percent for money and counts, points for rates. */
  change: number
  kind: 'rel' | 'pts'
  /** Noise as a share of the value. */
  noise: number
  note: string
}

// The keys keep their old names so other code can still pass them. Here they stand for takings, pints, sell-through and repeat buyers.
const METRICS: MetricDef[] = [
  { key: 'mrr', label: 'Daily takings', value: 4280, change: 4.2, kind: 'rel', noise: 0.022, note: 'Money taken at the counter, on the vans and through pre-orders each day, before refunds and vouchers.' },
  { key: 'accounts', label: 'Pints sold', value: 612, change: 6.8, kind: 'rel', noise: 0.03, note: 'Pints handed over to customers each day, from the counter, the vans and pre-order pickups.' },
  { key: 'activation', label: 'Sell-through', value: 71.4, change: 2.1, kind: 'pts', noise: 0.006, note: 'Share of each churned batch that sells before its best-before date.' },
  { key: 'nrr', label: 'Repeat buyers', value: 38.6, change: -1.4, kind: 'pts', noise: 0.008, note: 'Share of this period\'s customers who also bought in the period before.' },
]
const ORDER = METRICS.map((m) => m.key)
const POINTS: Record<MetricRange, number> = { '30': 30, '90': 90, '12': 12 }
const DRIFT: Record<MetricRange, number> = { '30': 1, '90': 2.4, '12': 6 }
const VS: Record<MetricRange, string> = { '30': 'against 30 days ago', '90': 'against 90 days ago', '12': 'against 12 months ago' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MINUS = '\u2212'
const H = 170
const MT = 10
const PH = 144

interface Series { cur: number[]; prev: number[]; start: number }

function build(def: MetricDef, range: MetricRange): Series {
  const n = POINTS[range]
  const drift = def.change * DRIFT[range]
  const start = def.kind === 'rel' ? def.value / (1 + drift / 100) : def.value - drift
  const rand = seeded(53 + ORDER.indexOf(def.key) * 29 + n)
  const amp = Math.abs(def.value) * def.noise * (range === '12' ? 1.5 : 1)
  const wave = (t: number) => t * t * (3 - 2 * t) * 0.6 + t * 0.4
  const cur = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    return start + (def.value - start) * wave(t) + (rand() - 0.5) * 2 * amp
  })
  cur[0] = start
  cur[n - 1] = def.value
  const pStart = start - (def.value - start) * 0.9
  const prev = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1)
    return pStart + (start - pStart) * (t * 0.85 + 0.15 * wave(t)) + (rand() - 0.5) * 2 * amp * 0.7
  })
  return { cur, prev, start }
}

const fmt = (def: MetricDef, v: number) => (def.key === 'mrr' ? `$${(v / 1000).toFixed(2)}k` : def.key === 'accounts' ? Math.round(v).toLocaleString('en-US') : `${v.toFixed(1)}%`)
const counter = (def: MetricDef, v: number) => (def.key === 'mrr' ? { value: v / 1000, decimals: 2, prefix: '$', suffix: 'k' } : def.key === 'accounts' ? { value: Math.round(v), decimals: 0, prefix: '', suffix: '' } : { value: v, decimals: 1, prefix: '', suffix: '%' })
function changeOf(def: MetricDef, ser: Series) {
  const end = ser.cur[ser.cur.length - 1]
  const diff = def.kind === 'rel' ? ((end - ser.start) / ser.start) * 100 : end - ser.start
  const neg = diff < 0
  return { neg, text: `${neg ? MINUS : '+'}${Math.abs(diff).toFixed(1)}${def.kind === 'rel' ? '%' : ' pts'}` }
}

function niceStep(raw: number) {
  const p = 10 ** Math.floor(Math.log10(raw))
  const f = raw / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p
}

const END = Date.UTC(2026, 8, 22)
function dateAt(range: MetricRange, i: number, long = false) {
  const n = POINTS[range]
  if (range === '12') {
    const d = new Date(Date.UTC(2026, 8 - (n - 1 - i), 1))
    return long ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}` : MONTHS[d.getUTCMonth()]
  }
  const d = new Date(END - (n - 1 - i) * 86400000)
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`
}

function Spark({ values, reduced }: { values: number[]; reduced: boolean }) {
  const lo = Math.min(...values)
  const hi = Math.max(...values)
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo || 1)) * 32
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${(i / (values.length - 1)) * 100} ${y(v)}`).join(' ')
  return (
    <div className={s.spark} aria-hidden="true">
      <svg className={s.sparkSvg} viewBox="0 0 100 40" preserveAspectRatio="none">
        <motion.path className={s.sparkLine} d={d} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? transitions.instant : { duration: duration.considered * 2, ease: easing.enter }} />
      </svg>
      <motion.span className={s.sparkDot} style={{ left: '100%', top: `${(y(values[values.length - 1]) / 40) * 100}%` }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : { duration: duration.standard, delay: duration.considered * 2 }} />
    </div>
  )
}

export interface MetricExplorerProps {
  /** Heading in the header band. */
  title?: string
  /** Last count label on the right of the header band. */
  updated?: string
  /** Metric whose chart is open at first, or null for the full width list. */
  defaultOpen?: MetricKey | null
  /** Range shown in the chart. */
  defaultRange?: MetricRange
}

/** A ledger of creamery measures that narrows to an index beside a scrubbable chart. Arrow keys switch measure and the range changes the period. All series are sample data. */
export function MetricExplorer({ title = 'Autumn menu numbers', updated = 'Counted at closing on Sep 22, 2026', defaultOpen = null, defaultRange = '30' }: MetricExplorerProps) {
  const uid = useId().replace(/:/g, '')
  const reduced = useReducedMotion()
  const [open, setOpen] = useState<MetricKey | null>(defaultOpen)
  const [origin, setOrigin] = useState<MetricKey>(defaultOpen ?? 'mrr')
  const [range, setRange] = useState<MetricRange>(defaultRange)
  const [scrub, setScrub] = useState<number | null>(null)
  const [width, setWidth] = useState(560)
  const [note, setNote] = useState('')
  const chartRef = useRef<HTMLDivElement>(null)
  const rowRefs = useRef<Partial<Record<MetricKey, HTMLButtonElement | null>>>({})
  const wasOpen = useRef(defaultOpen !== null)
  const panelId = `${uid}-panel`

  const def = METRICS.find((m) => m.key === open) ?? METRICS[0]
  const ser = build(def, range)
  const n = POINTS[range]

  // Measure the chart whenever the pane mounts.
  const hasPanel = open !== null
  useEffect(() => {
    const node = chartRef.current
    if (!node) return
    setWidth(Math.max(240, node.clientWidth))
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(Math.max(240, node.clientWidth)))
    ro.observe(node)
    return () => ro.disconnect()
  }, [hasPanel])

  // Return focus to the row that was open when the chart closes.
  useEffect(() => {
    if (open === null && wasOpen.current) rowRefs.current[origin]?.focus({ preventScroll: true })
    wasOpen.current = open !== null
  }, [open, origin])

  const openRow = (key: MetricKey) => {
    setOrigin(key)
    setScrub(null)
    setOpen(key)
    setNote(`${METRICS.find((m) => m.key === key)?.label} chart opened.`)
  }
  const close = () => {
    setScrub(null)
    setOpen(null)
    setNote('Chart closed.')
  }
  const onBodyKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || open === null) return
    e.preventDefault()
    e.stopPropagation()
    if (scrub !== null) setScrub(null)
    else close()
  }
  const onRowKey = (e: KeyboardEvent, i: number) => {
    const k = e.key
    const next = k === 'ArrowDown' ? Math.min(ORDER.length - 1, i + 1) : k === 'ArrowUp' ? Math.max(0, i - 1) : k === 'Home' ? 0 : k === 'End' ? ORDER.length - 1 : null
    if (next === null) return
    e.preventDefault()
    if (open !== null) {
      setOrigin(ORDER[next])
      setOpen(ORDER[next])
      setScrub(null)
      setNote(`${METRICS[next].label} selected.`)
    }
    rowRefs.current[ORDER[next]]?.focus()
  }

  // Chart geometry. The value axis sits on the right edge.
  const ml = 4
  const mr = width < 420 ? 48 : 56
  const pw = width - ml - mr
  const all = [...ser.cur, ...ser.prev]
  const dataLo = Math.min(...all)
  const dataHi = Math.max(...all)
  const step = niceStep((dataHi - dataLo || 1) / 4)
  const lo = Math.floor(dataLo / step) * step
  const hi = Math.ceil(dataHi / step) * step
  const ticks: number[] = []
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Number(t.toFixed(6)))
  const x = (i: number) => ml + (i / (n - 1)) * pw
  const y = (v: number) => MT + PH * (1 - (v - lo) / (hi - lo))
  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join(' ')
  const axis = (t: number) => (def.key === 'mrr' ? `$${(t / 1000).toFixed(1)}k` : def.key === 'accounts' ? Math.round(t).toLocaleString('en-US') : `${t.toFixed(step < 1 ? 1 : 0)}%`)
  const stride = range === '30' ? 7 : range === '90' ? (width < 420 ? 28 : 14) : width < 420 ? 4 : 2
  const tickIdx: number[] = []
  for (let i = range === '12' ? n - 1 : n - 2; i >= 0; i -= stride) tickIdx.push(i)

  const change = changeOf(def, ser)
  const at = scrub ?? n - 1
  const shown = ser.cur[at]
  const c = counter(def, shown)
  const rangeText = `${dateAt(range, 0, true)} to ${dateAt(range, n - 1, true)}`
  const spring = reduced ? transitions.instant : transitions.chart
  const press = reduced ? transitions.instant : transitions.press

  const idxFromPointer = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return clamp(Math.round(((e.clientX - rect.left) / rect.width) * (n - 1)), 0, n - 1)
  }
  const onPlotKey = (e: KeyboardEvent) => {
    const cur = scrub ?? n - 1
    const k = e.key
    const next = k === 'ArrowRight' || k === 'ArrowUp' ? cur + 1 : k === 'ArrowLeft' || k === 'ArrowDown' ? cur - 1 : k === 'Home' ? 0 : k === 'End' ? n - 1 : null
    if (next === null) return
    e.preventDefault()
    setScrub(clamp(next, 0, n - 1))
  }

  return (
    <div className={s.frame} data-house>
      <LayoutGroup id={uid}>
        <section className={s.root} aria-label={title}>
          <div className={s.head}>
            <h3 className={s.title}>{title}</h3>
            <span className={s.updated}>{updated}</span>
          </div>

          <div className={s.body} data-open={open !== null || undefined} onKeyDown={onBodyKey}>
            <ul className={s.ledger} aria-label="Measures">
              <GlideHighlight hover="[data-glide-row]" className={s.glide} />
              <ElasticIndicator selector='[data-active] > button' className={s.mark} />
              {METRICS.map((m, i) => {
                const sr = build(m, '30')
                const ch = changeOf(m, sr)
                const cc = counter(m, m.value)
                const active = open === m.key
                return (
                  <li key={m.key} className={s.item} data-active={active || undefined}>
                    {/* reuse-ok: the whole metric row is one disclosure hit area. */}
                    <button
                      ref={(node) => { rowRefs.current[m.key] = node }}
                      type="button"
                      data-glide-row="" className={s.row}
                      aria-expanded={active}
                      aria-controls={active ? panelId : undefined}
                      onClick={() => (active ? close() : openRow(m.key))}
                      onKeyDown={(e) => onRowKey(e, i)}
                    >
                      <span className={s.rowLabel}>{m.label}</span>
                      <span className={s.value}><InlineCounter value={cc.value} decimals={cc.decimals} prefix={cc.prefix} suffix={cc.suffix} /></span>
                      <span className={s.delta} data-neg={ch.neg || undefined}>
                        {ch.neg ? <ArrowDownRight size={iconSize.sm} aria-hidden="true" /> : <ArrowUpRight size={iconSize.sm} aria-hidden="true" />}
                        {ch.text}
                        <span className={s.deltaNote}>in 30 days</span>
                      </span>
                      {open === null && <Spark values={sr.cur} reduced={reduced} />}
                      {open === null && <span className={s.sr}>Open chart</span>}
                    </button>
                  </li>
                )
              })}
            </ul>

            {open !== null && (
              <motion.div id={panelId} className={s.pane} role="region" aria-label={`${def.label} chart`} initial={reduced ? false : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={spring}>
                <div className={s.paneHead}>
                  <div>
                    <span className={s.paneLabel}>{def.label}</span>
                    <div className={s.bigValue}><InlineCounter value={c.value} decimals={c.decimals} prefix={c.prefix} suffix={c.suffix} /></div>
                    <div className={s.delta} data-neg={scrub === null ? change.neg || undefined : undefined}>
                      {scrub === null ? (
                        <Swap id={`${change.text}${range}`}>
                          {change.neg ? <ArrowDownRight size={iconSize.sm} aria-hidden="true" /> : <ArrowUpRight size={iconSize.sm} aria-hidden="true" />} {change.text} <span className={s.deltaNote}>{VS[range]}</span>
                        </Swap>
                      ) : (
                        <span className={s.deltaNote}>{dateAt(range, scrub, true)}</span>
                      )}
                    </div>
                  </div>
                  <div className={s.paneTools}>
                    <SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v as MetricRange); setScrub(null) }} options={[{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }, { value: '12', label: '12 months' }]} />
                    <Button type="button" variant="ghost" size="sm" iconOnly className={s.close} aria-label="Close chart" aria-keyshortcuts="Escape" onClick={close}><X size={iconSize.md} aria-hidden="true" /></Button>
                  </div>
                </div>

                <div ref={chartRef} className={s.chart}>
                  <svg className={s.svg} role="img" aria-label={`${def.label} from ${rangeText}: ${fmt(def, ser.start)} to ${fmt(def, def.value)}, ${change.text} ${VS[range]}.`}>
                    {ticks.map((t) => (
                      <g key={t}>
                        <line className={s.grid} x1={ml} x2={width - mr} y1={y(t)} y2={y(t)} />
                        <text className={s.tick} x={width - mr + 8} y={y(t)} textAnchor="start" dominantBaseline="central">{axis(t)}</text>
                      </g>
                    ))}
                    {tickIdx.map((i) => <text key={`${range}-${i}`} className={s.tick} x={x(i)} y={H - 8} textAnchor="middle">{dateAt(range, i)}</text>)}
                    <motion.path key={`prev-${range}`} className={s.prev} initial={false} animate={{ d: path(ser.prev) }} transition={spring} />
                    <motion.path key={`cur-${range}`} className={s.line} initial={reduced ? false : { pathLength: 0, d: path(ser.cur) }} animate={{ pathLength: 1, d: path(ser.cur) }} transition={spring} />
                    <motion.circle className={s.endDot} r={3.5} initial={false} animate={{ cx: x(n - 1), cy: y(ser.cur[n - 1]) }} transition={spring} />
                    {scrub !== null && (
                      <g>
                        <line className={s.scrubLine} x1={x(scrub)} x2={x(scrub)} y1={MT} y2={MT + PH} />
                        <circle className={s.scrubPrev} cx={x(scrub)} cy={y(ser.prev[scrub])} r={3.5} />
                        <circle className={s.scrubDot} cx={x(scrub)} cy={y(ser.cur[scrub])} r={4.5} />
                      </g>
                    )}
                  </svg>
                  <div
                    className={s.plot}
                    style={{ left: ml, top: MT, width: pw, height: PH }}
                    role="slider"
                    tabIndex={0}
                    aria-label={`${def.label} by date`}
                    aria-valuemin={0}
                    aria-valuemax={n - 1}
                    aria-valuenow={at}
                    aria-valuetext={`${dateAt(range, at, true)}, ${fmt(def, ser.cur[at])}`}
                    onPointerMove={(e) => { if (e.pointerType !== 'touch' || e.buttons) setScrub(idxFromPointer(e)) }}
                    onPointerDown={(e) => setScrub(idxFromPointer(e))}
                    onPointerLeave={(e) => { if (e.pointerType === 'mouse') setScrub(null) }}
                    onKeyDown={onPlotKey}
                  />
                </div>

                <motion.dl className={s.readout} aria-hidden="true" animate={{ opacity: scrub === null ? 0.7 : 1 }} transition={press}>
                  <div><dt>{scrub === null ? 'Latest' : 'Selected'}</dt><dd>{dateAt(range, at, true)}</dd></div>
                  <div><dt><i className={s.swSolid} aria-hidden="true" />This period</dt><dd>{fmt(def, ser.cur[at])}</dd></div>
                  <div><dt><i className={s.swDash} aria-hidden="true" />Period before</dt><dd>{fmt(def, ser.prev[at])}</dd></div>
                </motion.dl>
                <p className={s.note}>{def.note} Use the left and right arrow keys on the chart to step through it.</p>
              </motion.div>
            )}
          </div>
          <span className={s.sr} role="status" aria-live="polite">{note}</span>
        </section>
      </LayoutGroup>
    </div>
  )
}
