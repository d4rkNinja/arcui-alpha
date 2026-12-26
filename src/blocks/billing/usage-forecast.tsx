'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, GripVertical } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp } from '../../utilities/cx'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { InlineCounter, Swap } from '../../components/kit/kit'
import s from './usage-forecast.module.css'

export type UsageMetric = 'api' | 'storage' | 'seats'

interface MetricConfig {
  label: string
  /** Suffix shown after figures. */
  unit: string
  /** Suffix used on the chart axis. */
  axisUnit: string
  decimals: number
  /** Multiplies the shared sample curve to this metric's units. */
  factor: number
  budget: number
  min: number
  max: number
  step: number
  axisMax: number
  axisStep: number
  /** Cost of one display unit over budget. */
  unitCost: number
  costNote: string
}

const METRICS: Record<UsageMetric, MetricConfig> = {
  api: { label: 'API calls', unit: 'M', axisUnit: 'M', decimals: 1, factor: 1, budget: 38, min: 20, max: 50, step: 1, axisMax: 50, axisStep: 10, unitCost: 200, costNote: 'At $0.20 per 1k calls' },
  storage: { label: 'Storage', unit: ' GB', axisUnit: '', decimals: 0, factor: 10, budget: 380, min: 200, max: 500, step: 10, axisMax: 500, axisStep: 100, unitCost: 0.3, costNote: 'At $0.30 per extra GB' },
  seats: { label: 'Seats', unit: ' seats', axisUnit: '', decimals: 0, factor: 1.5, budget: 57, min: 30, max: 75, step: 1, axisMax: 75, axisStep: 15, unitCost: 12, costNote: 'At $12 per extra seat' },
}
const ORDER: UsageMetric[] = ['api', 'storage', 'seats']

/** Sample daily usage in the base unit (millions of calls), as [day, value] vertices. */
const BASE: ReadonlyArray<readonly [number, number]> = [[0, 0], [4, 6.8], [6, 8.3], [11, 16.5], [13, 18.2], [15, 22], [17, 25.5], [18, 27], [20, 28.9], [22, 32.3]]
const TODAY = 22
const LAST = 30
const USED = 32.3
const RATE = 1.618125
const HIGH = 1.95
const LOW = 1.375
const ALERTS = [50, 80, 100] as const
const TICK_DAYS = [1, 8, 15, 22, 29]
const H = 252
const MT = 24
const MB = 28

const date = (d: number) => `Sep ${d}`

function baseAt(d: number): number {
  if (d >= TODAY) return USED + (d - TODAY) * RATE
  for (let i = 1; i < BASE.length; i++) {
    const [d1, v1] = BASE[i]
    if (d <= d1) {
      const [d0, v0] = BASE[i - 1]
      return v0 + ((d - d0) / (d1 - d0)) * (v1 - v0)
    }
  }
  return USED
}

/** First (fractional) day the expected line reaches a level, or null if it never does. */
function firstCross(level: number): number | null {
  let prev = baseAt(0)
  for (let d = 1; d <= LAST; d++) {
    const v = baseAt(d)
    if (v >= level) return d - 1 + (level - prev) / (v - prev)
    prev = v
  }
  return null
}

function readModel(cfg: MetricConfig, budget: number) {
  const b = budget / cfg.factor
  const fd = firstCross(b)
  const projected = baseAt(LAST)
  const lo = Math.ceil(TODAY + (b - USED) / HIGH)
  const hi = Math.ceil(TODAY + (b - USED) / LOW)
  const cost = Math.max(0, projected - b) * cfg.factor * cfg.unitCost
  const fmt = (base: number) => (base * cfg.factor).toFixed(cfg.decimals)
  let headline: string
  let detail: string
  if (fd === null) {
    headline = 'Projected to stay within budget'
    detail = `Expected to end the period at ${fmt(projected)}${cfg.unit}, ${fmt(b - projected)}${cfg.unit} under budget.`
  } else if (fd <= TODAY) {
    headline = `Budget reached on ${date(Math.max(1, Math.ceil(fd)))}`
    detail = `Usage is ${fmt(USED - b)}${cfg.unit} over budget so far.`
  } else {
    const day = Math.ceil(fd)
    const left = LAST - day
    headline = `Projected to reach budget on ${date(day)}`
    detail = `${left === 0 ? 'On the last day of the period' : `${left} ${left === 1 ? 'day' : 'days'} before renewal`}, likely ${date(clamp(lo, TODAY + 1, LAST))} to ${date(clamp(hi, TODAY + 1, LAST))}.`
  }
  const alerts = ALERTS.map((p) => {
    const f = firstCross((b * p) / 100)
    const day = f === null ? null : Math.max(1, Math.ceil(f))
    const text = f === null ? 'Not expected' : f <= TODAY ? `Reached ${date(day ?? 1)}` : `Expected ${date(day ?? 1)}`
    return { p, f, text }
  })
  return { b, fd, projected, cost, headline, detail, alerts, fmt, low: USED + (LAST - TODAY) * LOW, high: USED + (LAST - TODAY) * HIGH, usedPct: Math.round((USED / b) * 100) }
}

export interface UsageForecastProps {
  /** Title shown at the top of the card. */
  title?: string
  /** Account, plan and renewal line under the title. */
  subtitle?: string
  /** Which metric is selected first. */
  defaultMetric?: UsageMetric
  /** Called when the budget moves, with the metric and its new budget in display units. */
  onBudgetChange?: (metric: UsageMetric, budget: number) => void
}

/** Usage so far with a forecast range, a draggable budget that dates the crossing, and alert thresholds. All readings are sample data. */
export function UsageForecast({ title = 'Usage forecast', subtitle = 'Northwind Labs · Scale plan · Renews Oct 1', defaultMetric = 'api', onBudgetChange }: UsageForecastProps) {
  const uid = useId().replace(/:/g, '')
  const reduced = useReducedMotion()
  const [metric, setMetric] = useState<UsageMetric>(defaultMetric)
  const [budgets, setBudgets] = useState<Record<UsageMetric, number>>({ api: METRICS.api.budget, storage: METRICS.storage.budget, seats: METRICS.seats.budget })
  const [alertsOn, setAlertsOn] = useState<Record<number, boolean>>({ 50: false, 80: true, 100: true })
  const [width, setWidth] = useState(560)
  const [dragging, setDragging] = useState(false)
  const [inspect, setInspect] = useState<number | null>(null)
  const chartRef = useRef<HTMLDivElement>(null)

  const cfg = METRICS[metric]
  const budget = budgets[metric]
  const m = readModel(cfg, budget)

  useEffect(() => {
    const node = chartRef.current
    if (!node) return
    setWidth(Math.max(240, node.clientWidth))
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(Math.max(240, node.clientWidth)))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  const ml = width < 420 ? 40 : 51
  const mr = 9
  const pw = width - ml - mr
  const ph = H - MT - MB
  const x = (d: number) => ml + (d / LAST) * pw
  const yBase = (v: number) => MT + ph * (1 - (v * cfg.factor) / cfg.axisMax)
  const yDisp = (v: number) => MT + ph * (1 - v / cfg.axisMax)
  const budgetY = yDisp(budget)
  const ticks = Array.from({ length: Math.round(cfg.axisMax / cfg.axisStep) + 1 }, (_, i) => i * cfg.axisStep)

  const setBudget = (next: number) => {
    const v = clamp(Math.round(next / cfg.step) * cfg.step, cfg.min, cfg.max)
    if (v === budget) return
    setBudgets((b) => ({ ...b, [metric]: v }))
    onBudgetChange?.(metric, v)
  }
  const fromPointer = (e: PointerEvent<HTMLElement>) => {
    const rect = chartRef.current?.getBoundingClientRect()
    if (!rect) return
    setBudget(cfg.axisMax * (1 - (e.clientY - rect.top - MT) / ph))
  }
  const onHandleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const k = e.key
    const delta = k === 'ArrowUp' || k === 'ArrowRight' ? cfg.step : k === 'ArrowDown' || k === 'ArrowLeft' ? -cfg.step : k === 'PageUp' ? cfg.step * 5 : k === 'PageDown' ? -cfg.step * 5 : 0
    if (delta) setBudget(budget + delta)
    else if (k === 'Home') setBudget(cfg.min)
    else if (k === 'End') setBudget(cfg.max)
    else return
    e.preventDefault()
  }

  const dayFromPointer = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return clamp(Math.round(((e.clientX - rect.left) / rect.width) * LAST), 1, LAST)
  }
  const onPlotKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const cur = inspect ?? TODAY
    const k = e.key
    if (k === 'Escape') { if (inspect !== null) { setInspect(null); e.preventDefault() } return }
    const next = k === 'ArrowRight' || k === 'ArrowUp' ? cur + 1 : k === 'ArrowLeft' || k === 'ArrowDown' ? cur - 1 : k === 'PageUp' ? cur + 7 : k === 'PageDown' ? cur - 7 : k === 'Home' ? 1 : k === 'End' ? LAST : null
    if (next === null) return
    e.preventDefault()
    setInspect(clamp(next, 1, LAST))
  }

  // Geometry for the chart layers.
  const actualPath = BASE.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d)} ${yBase(v)}`).join(' ')
  const crossX = m.fd === null ? null : x(m.fd)
  const upper = Array.from({ length: LAST - TODAY + 1 }, (_, i) => `${x(TODAY + i)} ${yBase(USED + i * HIGH)}`)
  const lower = Array.from({ length: LAST - TODAY + 1 }, (_, i) => `${x(LAST - i)} ${yBase(USED + (LAST - TODAY - i) * LOW)}`)
  const band = `M${upper.join(' L')} L${lower.join(' L')} Z`
  const overStart = m.fd === null ? null : Math.max(TODAY, m.fd)
  const accentEnd = m.fd === null ? LAST : Math.min(LAST, Math.max(TODAY, m.fd))
  const blueLine = accentEnd > TODAY ? `M${x(TODAY)} ${yBase(USED)} L${x(accentEnd)} ${yBase(baseAt(accentEnd))}` : ''
  const redLine = overStart === null ? '' : `M${x(overStart)} ${yBase(baseAt(overStart))} L${x(LAST)} ${yBase(baseAt(LAST))}`

  const spring = reduced ? { duration: 0 } : transitions.press
  const fade = reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter }
  const inspectValue = inspect === null ? 0 : baseAt(inspect)
  const live = `${m.headline}. ${m.detail}`

  return (
    <section className={s.root} aria-label={title} data-dragging={dragging || undefined}>
      <div className={s.header}>
        <div className={s.titleBlock}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}>{subtitle}</p>
        </div>
        <SegmentedControl label="Usage metric" value={metric} onValueChange={(v) => { setMetric(v as UsageMetric); setInspect(null) }} options={ORDER.map((k) => ({ value: k, label: METRICS[k].label }))} />
      </div>

      <div className={s.headline}>
        <h4 className={s.headlineTitle}><Swap id={m.headline}>{m.headline}</Swap></h4>
        <p className={s.headlineSub}><Swap id={m.detail}>{m.detail}</Swap></p>
      </div>
      <span className={s.sr} role="status" aria-live="polite">{live}</span>

      <div className={s.stats}>
        <div className={s.stat}>
          <p className={s.statLabel}>Used so far</p>
          <div className={s.statValue}><InlineCounter value={USED * cfg.factor} decimals={cfg.decimals} /><span className={s.unit}>{cfg.unit}</span></div>
          <p className={s.statNote}>{m.usedPct}% of budget</p>
        </div>
        <div className={s.stat}>
          <p className={s.statLabel}>Projected by Sep 30</p>
          <div className={s.statValue}><InlineCounter value={m.projected * cfg.factor} decimals={cfg.decimals} /><span className={s.unit}>{cfg.unit}</span></div>
          <p className={s.statNote}>Likely {m.fmt(m.low)}–{m.fmt(m.high)}{cfg.unit}</p>
        </div>
        <div className={s.stat}>
          <p className={s.statLabel}>Cost above budget</p>
          <div className={s.statValue} data-tone={m.cost > 0 ? 'danger' : undefined}><InlineCounter value={Math.round(m.cost)} prefix="$" /></div>
          <p className={s.statNote}>{cfg.costNote}</p>
        </div>
      </div>

      <motion.div key={metric} ref={chartRef} className={s.chart} data-dragging={dragging || undefined} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
        <svg className={s.svg} role="img" aria-label={`${cfg.label} this period: ${m.fmt(USED)}${cfg.unit} used by Sep ${TODAY}, projected ${m.fmt(m.projected)}${cfg.unit} by Sep 30 against a budget of ${budget}${cfg.unit}. ${m.headline}.`}>
          <defs>
            <clipPath id={`${uid}-before`}><rect x={x(TODAY)} y={0} width={Math.max(0, (crossX ?? width) - x(TODAY))} height={H} /></clipPath>
            <clipPath id={`${uid}-after`}><rect x={crossX === null ? width : Math.max(crossX, x(TODAY))} y={0} width={width} height={H} /></clipPath>
          </defs>
          <rect className={s.zone} x={x(TODAY)} y={MT} width={width - mr - x(TODAY)} height={ph} />
          {ticks.map((t) => (
            <g key={t}>
              <line className={t === 0 ? s.axis : s.grid} x1={ml} x2={width - mr} y1={yDisp(t)} y2={yDisp(t)} />
              <text className={s.tick} x={ml - 10} y={yDisp(t)} textAnchor="end" dominantBaseline="central">{t}{t === 0 ? '' : cfg.axisUnit}</text>
            </g>
          ))}
          {TICK_DAYS.map((d) => <text key={d} className={s.tick} x={x(d)} y={H - 6} textAnchor="middle">{date(d)}</text>)}
          <line className={s.todayLine} x1={x(TODAY)} x2={x(TODAY)} y1={MT - 6} y2={MT + ph} />
          <text className={s.todayLabel} x={x(TODAY)} y={MT - 12} textAnchor="middle">Today</text>

          <path className={s.bandBlue} d={band} clipPath={`url(#${uid}-before)`} />
          <path className={s.bandRed} d={band} clipPath={`url(#${uid}-after)`} />
          <motion.path className={s.actual} d={actualPath} initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.considered * 2, ease: easing.enter }} />
          <motion.g initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter, delay: duration.considered * 2 }}>
            {blueLine && <path className={s.fc} d={blueLine} />}
            {redLine && <path className={s.fc} data-over="true" d={redLine} />}
          </motion.g>
          <circle className={s.todayDot} cx={x(TODAY)} cy={yBase(USED)} r={4} />

          <g className={s.budgetGroup} style={{ transform: `translateY(${budgetY}px)` }}>
            <line className={s.budgetLine} x1={ml} x2={width - mr} y1={0} y2={0} />
          </g>

          {m.alerts.filter((a) => a.p < 100 && alertsOn[a.p] && a.f !== null).map((a) => {
            const f = a.f ?? 0
            const px = x(f)
            const py = yBase(baseAt(f))
            return (
              <g key={a.p}>
                <line className={s.pctTick} x1={px} x2={px} y1={py - 8} y2={py + 8} />
                <text className={s.pct} x={px - 8} y={py - 10} textAnchor="end">{a.p}%</text>
              </g>
            )
          })}

          {crossX !== null && m.fd !== null && (
            <g className={s.marker} style={{ transform: `translate(${crossX}px, ${budgetY}px)` }}>
              {m.fd > TODAY && <line className={s.dropLine} x1={0} x2={0} y1={0} y2={MT + ph - budgetY} />}
              <circle className={s.markerRing} cx={0} cy={0} r={5} />
              {alertsOn[100] && <text className={s.pct} x={-10} y={-10} textAnchor="end">100%</text>}
              <g transform={`translate(0, ${MT + ph - budgetY + 10})`}>
                <rect className={s.datePillBg} x={-28} y={-10} width={56} height={20} rx={10} />
                <text className={s.datePill} x={0} y={0} textAnchor="middle" dominantBaseline="central">{date(Math.max(1, Math.ceil(m.fd)))}</text>
              </g>
            </g>
          )}

          {inspect !== null && (
            <g>
              <line className={s.inspectLine} x1={x(inspect)} x2={x(inspect)} y1={MT} y2={MT + ph} />
              <circle className={s.inspectDot} cx={x(inspect)} cy={yBase(inspectValue)} r={4} />
            </g>
          )}
        </svg>

        <div
          className={s.plot}
          style={{ left: ml, top: MT, width: pw, height: ph }}
          role="slider"
          tabIndex={0}
          aria-label="Inspect day"
          aria-valuemin={1}
          aria-valuemax={LAST}
          aria-valuenow={inspect ?? TODAY}
          aria-valuetext={inspect === null ? 'No day inspected' : `${date(inspect)}, ${(inspectValue * cfg.factor).toFixed(cfg.decimals)}${cfg.unit} ${inspect <= TODAY ? 'used' : 'expected'}`}
          onPointerMove={(e) => { if (e.pointerType !== 'touch' || e.buttons) setInspect(dayFromPointer(e)) }}
          onPointerDown={(e) => setInspect(dayFromPointer(e))}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setInspect(null) }}
          onKeyDown={onPlotKey}
        />

        <div className={s.handleWrap} style={{ left: ml + 8, transform: `translateY(${budgetY}px)` }}>
          <div
            className={s.handle}
            role="slider"
            tabIndex={0}
            aria-label="Budget"
            aria-orientation="vertical"
            aria-valuemin={cfg.min}
            aria-valuemax={cfg.max}
            aria-valuenow={budget}
            aria-valuetext={`${budget}${cfg.unit}. ${m.headline}`}
            onKeyDown={onHandleKey}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); fromPointer(e) }}
            onPointerMove={(e) => { if (dragging) fromPointer(e) }}
            onPointerUp={(e) => { e.currentTarget.releasePointerCapture(e.pointerId); setDragging(false) }}
            onPointerCancel={() => setDragging(false)}
          >
            <GripVertical size={12} className={s.grip} aria-hidden="true" />
            Budget <strong>{budget}{cfg.axisUnit}</strong>
          </div>
        </div>

        <AnimatePresence>
          {inspect !== null && (
            <motion.div key="tip" className={s.tipWrap} initial={{ opacity: 0, x: x(inspect) }} animate={{ opacity: 1, x: x(inspect) }} exit={{ opacity: 0 }} transition={spring} aria-hidden="true">
              <div className={s.tip} data-flip={x(inspect) > width * 0.6 || undefined}>
                <strong>{date(inspect)}</strong>
                <span>{inspect <= TODAY ? 'Used' : 'Expected'} {(inspectValue * cfg.factor).toFixed(cfg.decimals)}{cfg.unit}</span>
                {inspect > TODAY && <span>Range {((USED + (inspect - TODAY) * LOW) * cfg.factor).toFixed(cfg.decimals)} to {((USED + (inspect - TODAY) * HIGH) * cfg.factor).toFixed(cfg.decimals)}{cfg.unit}</span>}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      <div className={s.alerts} role="group" aria-label="Budget alerts">
        <span className={s.alertLabel}>Alert at</span>
        {m.alerts.map((a) => {
          const on = !!alertsOn[a.p]
          return (
            <button key={a.p} type="button" className={s.chip} aria-pressed={on} aria-label={`Alert at ${a.p}%, ${a.text}, ${on ? 'on' : 'off'}`} onClick={() => setAlertsOn((v) => ({ ...v, [a.p]: !v[a.p] }))}>
              <AnimatePresence initial={false}>
                {on && (
                  <motion.span key="check" className={s.check} initial={reduced ? false : { opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }} exit={reduced ? { opacity: 0 } : { opacity: 0, width: 0 }} transition={spring} aria-hidden="true">
                    <Check size={14} />
                  </motion.span>
                )}
              </AnimatePresence>
              <strong>{a.p}%</strong>
              <span>{a.text}</span>
            </button>
          )
        })}
      </div>

      <ul className={s.legend} aria-label="Legend">
        <li><span className={s.swSolid} aria-hidden="true" />Actual</li>
        <li><span className={s.swDash} aria-hidden="true" />Forecast</li>
        <li><span className={s.swBand} aria-hidden="true" />Likely range</li>
        <li><span className={s.swOver} aria-hidden="true" />Over budget</li>
      </ul>
    </section>
  )
}
