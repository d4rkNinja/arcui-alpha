'use client'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp, seeded } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Swap } from '../../components/kit/kit'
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

const METRICS: MetricDef[] = [
  { key: 'mrr', label: 'MRR', value: 1283000, change: 1.2, kind: 'rel', noise: 0.0028, note: 'Monthly recurring revenue from active subscriptions, before refunds and credits.' },
  { key: 'accounts', label: 'Accounts', value: 2318, change: 3.3, kind: 'rel', noise: 0.004, note: 'Accounts with at least one active subscription at the end of each day.' },
  { key: 'activation', label: 'Activation', value: 41.8, change: 1.6, kind: 'pts', noise: 0.006, note: 'Share of new accounts that finished setup within seven days of signing up.' },
  { key: 'nrr', label: 'NRR', value: 112.4, change: -1.1, kind: 'pts', noise: 0.003, note: 'Recurring revenue today from the customers you had a year ago, including expansion and churn.' },
]
const ORDER = METRICS.map((m) => m.key)
const POINTS: Record<MetricRange, number> = { '30': 30, '90': 90, '12': 12 }
const DRIFT: Record<MetricRange, number> = { '30': 1, '90': 2.4, '12': 6 }
const VS: Record<MetricRange, string> = { '30': 'vs 30 days ago', '90': 'vs 90 days ago', '12': 'vs 12 months ago' }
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
  const rand = seeded(97 + ORDER.indexOf(def.key) * 31 + n)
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

const fmt = (def: MetricDef, v: number) => (def.key === 'mrr' ? `$${(v / 1e6).toFixed(2)}M` : def.key === 'accounts' ? Math.round(v).toLocaleString('en-US') : `${v.toFixed(1)}%`)
const counter = (def: MetricDef, v: number) => (def.key === 'mrr' ? { value: v / 1e6, decimals: 2, prefix: '$', suffix: 'M' } : def.key === 'accounts' ? { value: Math.round(v), decimals: 0, prefix: '', suffix: '' } : { value: v, decimals: 1, prefix: '', suffix: '%' })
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
        <motion.path className={s.sparkLine} d={d} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.considered * 2, ease: easing.enter }} />
      </svg>
      <motion.span className={s.sparkDot} style={{ left: '100%', top: `${(y(values[values.length - 1]) / 40) * 100}%` }} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.standard, delay: duration.considered * 2 }} />
    </div>
  )
}

export interface MetricExplorerProps {
  /** Heading above the cards. */
  title?: string
  /** Last refresh label on the right. */
  updated?: string
  /** Metric whose chart is open at first, or null for the card grid. */
  defaultOpen?: MetricKey | null
  /** Range shown in the chart. */
  defaultRange?: MetricRange
}

/** KPI cards that open into a scrubbable chart. Tabs switch the metric and the range changes the period. All series are sample data. */
export function MetricExplorer({ title = 'Growth metrics', updated = 'Updated Sep 22, 2026', defaultOpen = null, defaultRange = '30' }: MetricExplorerProps) {
  const uid = useId().replace(/:/g, '')
  const reduced = useReducedMotion()
  const [open, setOpen] = useState<MetricKey | null>(defaultOpen)
  const [origin, setOrigin] = useState<MetricKey>(defaultOpen ?? 'mrr')
  const [range, setRange] = useState<MetricRange>(defaultRange)
  const [scrub, setScrub] = useState<number | null>(null)
  const [width, setWidth] = useState(560)
  const [note, setNote] = useState('')
  const chartRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const cardRefs = useRef<Partial<Record<MetricKey, HTMLButtonElement | null>>>({})
  const wasOpen = useRef(defaultOpen !== null)

  const def = METRICS.find((m) => m.key === open) ?? METRICS[0]
  const ser = build(def, range)
  const n = POINTS[range]

  // Measure the chart whenever the panel mounts.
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

  // Move focus into the panel on open and back to the card on close.
  useEffect(() => {
    if (open !== null && !wasOpen.current) panelRef.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus({ preventScroll: true })
    if (open === null && wasOpen.current) cardRefs.current[origin]?.focus({ preventScroll: true })
    wasOpen.current = open !== null
  }, [open, origin])

  const openCard = (key: MetricKey) => {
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
  const pick = (key: MetricKey) => {
    setOpen(key)
    setScrub(null)
    setNote(`${METRICS.find((m) => m.key === key)?.label} selected.`)
  }
  const onPanelKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    if (scrub !== null) setScrub(null)
    else close()
  }
  const onTabKey = (e: KeyboardEvent, i: number) => {
    const k = e.key
    const next = k === 'ArrowRight' ? (i + 1) % ORDER.length : k === 'ArrowLeft' ? (i + ORDER.length - 1) % ORDER.length : k === 'Home' ? 0 : k === 'End' ? ORDER.length - 1 : null
    if (next === null) return
    e.preventDefault()
    pick(ORDER[next])
    requestAnimationFrame(() => panelRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus())
  }

  // Chart geometry.
  const ml = width < 420 ? 44 : 46
  const mr = 4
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
  const axis = (t: number) => (def.key === 'mrr' ? `$${(t / 1e6).toFixed(2)}M` : def.key === 'accounts' ? Math.round(t).toLocaleString('en-US') : `${t.toFixed(step < 1 ? 1 : 0)}%`)
  const stride = range === '30' ? 7 : range === '90' ? (width < 420 ? 28 : 14) : width < 420 ? 4 : 2
  const tickIdx: number[] = []
  for (let i = range === '12' ? n - 1 : n - 2; i >= 0; i -= stride) tickIdx.push(i)

  const change = changeOf(def, ser)
  const shown = scrub === null ? ser.cur[n - 1] : ser.cur[scrub]
  const c = counter(def, shown)
  const rangeText = `${dateAt(range, 0, true)} – ${dateAt(range, n - 1, true)}`
  const spring = reduced ? { duration: 0 } : transitions.chart
  const press = reduced ? { duration: 0 } : transitions.press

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
    <div className={s.frame}>
      <LayoutGroup id={uid}>
        <section className={s.root} aria-label={title}>
          <div className={s.head}>
            <h3 className={s.title}>{title}</h3>
            <span className={s.updated}>{updated}</span>
          </div>

          {open === null ? (
            <div className={s.cards}>
              {METRICS.map((m) => {
                const sr = build(m, '30')
                const ch = changeOf(m, sr)
                const cc = counter(m, m.value)
                return (
                  <motion.button
                    key={m.key}
                    ref={(node) => { cardRefs.current[m.key] = node }}
                    type="button"
                    className={s.card}
                    layoutId={reduced ? undefined : `${uid}-card-${m.key}`}
                    transition={spring}
                    onClick={() => openCard(m.key)}
                  >
                    <span className={s.cardLabel}>{m.label === 'NRR' ? 'Net revenue retention' : m.label === 'Accounts' ? 'Active accounts' : m.label === 'Activation' ? 'Activation rate' : m.label}</span>
                    <span className={s.value}><InlineCounter value={cc.value} decimals={cc.decimals} prefix={cc.prefix} suffix={cc.suffix} /></span>
                    <span className={s.delta} data-neg={ch.neg || undefined}>
                      {ch.neg ? <ArrowDownRight size={14} aria-hidden="true" /> : <ArrowUpRight size={14} aria-hidden="true" />}
                      {ch.text}
                      <span className={s.deltaNote}>30 days</span>
                    </span>
                    <Spark values={sr.cur} reduced={reduced} />
                    <span className={s.sr}>Open chart</span>
                  </motion.button>
                )
              })}
            </div>
          ) : (
            <motion.div ref={panelRef} className={s.panel} layoutId={reduced ? undefined : `${uid}-card-${origin}`} transition={spring} onKeyDown={onPanelKey}>
              <motion.div initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.standard, delay: duration.fast, ease: easing.enter }} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                <div className={s.tabRow}>
                  <div className={s.tabs} role="tablist" aria-label="Metric">
                    {METRICS.map((m, i) => (
                      <button key={m.key} type="button" role="tab" id={`${uid}-tab-${m.key}`} className={s.tab} aria-selected={open === m.key} aria-controls={`${uid}-panel`} tabIndex={open === m.key ? 0 : -1} onClick={() => pick(m.key)} onKeyDown={(e) => onTabKey(e, i)}>
                        {open === m.key && <motion.span layoutId={`${uid}-tabpill`} className={s.tabPill} transition={press} aria-hidden="true" />}
                        <span>{m.label}</span>
                        <span className={s.tabValue}>{fmt(m, m.value)}</span>
                      </button>
                    ))}
                  </div>
                  <button type="button" className={s.close} aria-label="Close chart" aria-keyshortcuts="Escape" onClick={close}><X size={16} aria-hidden="true" /></button>
                </div>

                <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${open}`} style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                  <div className={s.info}>
                    <div>
                      <span className={s.cardLabel}>{def.label}</span>
                      <div className={s.bigValue}><InlineCounter value={c.value} decimals={c.decimals} prefix={c.prefix} suffix={c.suffix} /></div>
                      <div className={s.delta} data-neg={scrub === null ? change.neg || undefined : undefined}>
                        {scrub === null ? (
                          <Swap id={`${change.text}${range}`}>
                            {change.neg ? <ArrowDownRight size={14} aria-hidden="true" /> : <ArrowUpRight size={14} aria-hidden="true" />} {change.text} <span className={s.deltaNote}>{VS[range]}</span>
                          </Swap>
                        ) : (
                          <span className={s.deltaNote}>{dateAt(range, scrub, true)}</span>
                        )}
                      </div>
                    </div>
                    <SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v as MetricRange); setScrub(null) }} options={[{ value: '30', label: '30D' }, { value: '90', label: '90D' }, { value: '12', label: '12M' }]} />
                  </div>

                  <div className={s.legendRow}>
                    <div className={s.legend}>
                      <span><i className={s.swSolid} aria-hidden="true" />This period</span>
                      <span><i className={s.swDash} aria-hidden="true" />Previous period</span>
                    </div>
                    <span>{rangeText}</span>
                  </div>

                  <div ref={chartRef} className={s.chart}>
                    <svg className={s.svg} role="img" aria-label={`${def.label} over ${rangeText}: ${fmt(def, ser.start)} to ${fmt(def, def.value)}, ${change.text} ${VS[range]}.`}>
                      {ticks.map((t) => (
                        <g key={t}>
                          <line className={s.grid} x1={ml} x2={width - mr} y1={y(t)} y2={y(t)} />
                          <text className={s.tick} x={ml - 8} y={y(t)} textAnchor="end" dominantBaseline="central">{axis(t)}</text>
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
                      aria-valuenow={scrub ?? n - 1}
                      aria-valuetext={`${dateAt(range, scrub ?? n - 1, true)}, ${fmt(def, ser.cur[scrub ?? n - 1])}`}
                      onPointerMove={(e) => { if (e.pointerType !== 'touch' || e.buttons) setScrub(idxFromPointer(e)) }}
                      onPointerDown={(e) => setScrub(idxFromPointer(e))}
                      onPointerLeave={(e) => { if (e.pointerType === 'mouse') setScrub(null) }}
                      onKeyDown={onPlotKey}
                    />
                    <AnimatePresence>
                      {scrub !== null && (
                        <motion.div key="tip" className={s.tipWrap} initial={{ opacity: 0, x: x(scrub) }} animate={{ opacity: 1, x: x(scrub) }} exit={{ opacity: 0 }} transition={press} aria-hidden="true">
                          <div className={s.tip} data-flip={x(scrub) > width * 0.6 || undefined}>
                            <strong>{dateAt(range, scrub, true)}</strong>
                            <span>This period {fmt(def, ser.cur[scrub])}</span>
                            <span>Previous {fmt(def, ser.prev[scrub])}</span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <p className={s.note}>{def.note}</p>
                </div>
              </motion.div>
            </motion.div>
          )}
          <span className={s.sr} role="status" aria-live="polite">{note}</span>
        </section>
      </LayoutGroup>
    </div>
  )
}
