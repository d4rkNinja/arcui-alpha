'use client'
import { motion } from 'motion/react'
import { Check, GripVertical } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { InlineCounter, Swap } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp } from '../../utilities/cx'
import s from './usage-forecast.module.css'

export type UsageMetric = 'api' | 'storage' | 'seats'

interface MetricConfig {
  label: string
  /** Suffix shown after figures. */
  unit: string
  decimals: number
  /** Multiplies the shared sample curve to this metric's units. */
  factor: number
  budget: number
  min: number
  max: number
  step: number
  axisMax: number
  /** Cost of one display unit over budget. */
  unitCost: number
  costNote: string
}

const METRICS: Record<UsageMetric, MetricConfig> = {
  api: { label: 'API calls', unit: 'M', decimals: 1, factor: 1, budget: 36, min: 24, max: 48, step: 1, axisMax: 48, unitCost: 150, costNote: 'At $150 per extra million' },
  storage: { label: 'Storage', unit: ' GB', decimals: 0, factor: 10, budget: 340, min: 240, max: 480, step: 10, axisMax: 500, unitCost: 0.9, costNote: 'At $0.90 per extra GB' },
  seats: { label: 'Seats', unit: ' seats', decimals: 0, factor: 0.6, budget: 22, min: 14, max: 30, step: 1, axisMax: 32, unitCost: 16, costNote: 'At $16 per extra seat' },
}
const ORDER: UsageMetric[] = ['api', 'storage', 'seats']

/** Sample running total for the period in base units, as [day, value] vertices. */
const BASE: ReadonlyArray<readonly [number, number]> = [[0, 0], [3, 4.1], [7, 9.2], [10, 12.4], [14, 18.6], [16, 21.3], [19, 27.4]]
const TODAY = 19
const LAST = 30
const USED = 27.4
const RATE = 1.46
const HIGH = 1.72
const LOW = 1.18
/** Alert points as a share of the budget, in percent. */
const ALERTS = [60, 85, 100] as const
const H = 260
const PLOT_TOP = 24
const PLOT_BOTTOM = 232
const LEFT = 36
const RIGHT = 8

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

/** First (fractional) day the expected total reaches a level, or null if it never does. */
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
  const lo = clamp(Math.ceil(TODAY + (b - USED) / HIGH), TODAY + 1, LAST)
  const hi = clamp(Math.ceil(TODAY + (b - USED) / LOW), TODAY + 1, LAST)
  const cost = Math.max(0, projected - b) * cfg.factor * cfg.unitCost
  const fmt = (base: number) => `${(base * cfg.factor).toFixed(cfg.decimals)}${cfg.unit}`
  const crossDay = fd === null ? null : Math.max(1, Math.ceil(fd))
  let headline: string
  let detail: string
  if (fd === null || crossDay === null) {
    headline = 'Projected to stay within budget'
    detail = `The period should close near ${fmt(projected)}, leaving ${fmt(b - projected)} spare.`
  } else if (fd <= TODAY) {
    headline = `Budget passed on ${date(crossDay)}`
    detail = `${fmt(USED - b)} used beyond the budget so far.`
  } else {
    const left = LAST - crossDay
    headline = `Projected to reach budget on ${date(crossDay)}`
    detail = `${left === 0 ? 'That is the last day of the period' : `${left} ${left === 1 ? 'day' : 'days'} before the period ends`}, likely ${date(lo)} to ${date(hi)}.`
  }
  return { b, fd, crossDay, projected, cost, headline, detail, fmt, low: USED + (LAST - TODAY) * LOW, high: USED + (LAST - TODAY) * HIGH }
}

export interface UsageForecastProps {
  /** Card title. */
  title?: string
  /** Workspace, plan and renewal line under the title. */
  subtitle?: string
  /** Which metric is selected first. */
  defaultMetric?: UsageMetric
  /** Called when the budget moves, with the metric and its new budget in display units. */
  onBudgetChange?: (metric: UsageMetric, budget: number) => void
}

/** Usage for the billing period with a forecast cone and a budget line you can drag; the date it is crossed follows. All readings are sample data. */
export function UsageForecast({ title = 'Usage forecast', subtitle = 'Northwind, Scale plan, renews Oct 1. Sample data.', defaultMetric = 'api', onBudgetChange }: UsageForecastProps) {
  const reduced = useReducedMotion()
  const clipId = useId().replace(/:/g, '')
  const [metric, setMetric] = useState<UsageMetric>(defaultMetric)
  const [budgets, setBudgets] = useState<Record<UsageMetric, number>>({ api: METRICS.api.budget, storage: METRICS.storage.budget, seats: METRICS.seats.budget })
  const [alertsOn, setAlertsOn] = useState<Record<number, boolean>>({ 60: false, 85: true, 100: true })
  const [width, setWidth] = useState(560)
  const [dragging, setDragging] = useState(false)
  const [inspect, setInspect] = useState<number | null>(null)
  const [drawn, setDrawn] = useState(false)
  const chart = useRef<HTMLDivElement>(null)

  const cfg = METRICS[metric]
  const budget = budgets[metric]
  const m = readModel(cfg, budget)

  useEffect(() => {
    const node = chart.current
    if (!node) return
    const measure = () => { if (node.clientWidth) setWidth(node.clientWidth) }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  const plotW = width - LEFT - RIGHT
  const x = (d: number) => LEFT + (d / LAST) * plotW
  const y = (base: number) => PLOT_BOTTOM - (clamp(base * cfg.factor, 0, cfg.axisMax) / cfg.axisMax) * (PLOT_BOTTOM - PLOT_TOP)
  const by = y(m.b)
  const actual = BASE.map(([d, v], i) => `${i ? 'L' : 'M'}${x(d)} ${y(v)}`).join(' ')
  const forecast = `M${x(TODAY)} ${y(USED)} L${x(LAST)} ${y(m.projected)}`
  const cone = `M${x(TODAY)} ${y(USED)} L${x(LAST)} ${y(m.high)} L${x(LAST)} ${y(m.low)} Z`
  const move = dragging || reduced ? transitions.instant : transitions.chart
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * cfg.axisMax)
  const days = width < 420 ? [1, 15, 30] : [1, 8, 15, 22, 30]
  const cross = m.fd !== null && m.fd > TODAY ? m.fd : null

  const setBudget = (next: number) => {
    const v = clamp(Math.round(next / cfg.step) * cfg.step, cfg.min, cfg.max)
    if (v === budget) return
    setBudgets((b) => ({ ...b, [metric]: v }))
    onBudgetChange?.(metric, v)
  }
  const fromPointer = (e: PointerEvent<HTMLElement>) => {
    const rect = chart.current?.getBoundingClientRect()
    if (!rect) return
    setBudget(((PLOT_BOTTOM - (e.clientY - rect.top)) / (PLOT_BOTTOM - PLOT_TOP)) * cfg.axisMax)
  }
  const onBudgetKey = (e: KeyboardEvent) => {
    const to: Record<string, number> = { ArrowUp: budget + cfg.step, ArrowRight: budget + cfg.step, ArrowDown: budget - cfg.step, ArrowLeft: budget - cfg.step, PageUp: budget + cfg.step * 5, PageDown: budget - cfg.step * 5, Home: cfg.min, End: cfg.max }
    if (!(e.key in to)) return
    e.preventDefault()
    setBudget(to[e.key])
  }
  const dayFrom = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    return clamp(Math.round(((e.clientX - rect.left) / rect.width) * LAST), 1, LAST)
  }
  const onPlotKey = (e: KeyboardEvent) => {
    const cur = inspect ?? TODAY
    if (e.key === 'Escape') { setInspect(null); return }
    const to: Record<string, number> = { ArrowRight: cur + 1, ArrowUp: cur + 1, ArrowLeft: cur - 1, ArrowDown: cur - 1, PageUp: cur + 7, PageDown: cur - 7, Home: 1, End: LAST }
    if (!(e.key in to)) return
    e.preventDefault()
    setInspect(clamp(to[e.key], 1, LAST))
  }
  const dayText = (d: number) => `${date(d)}: ${m.fmt(baseAt(d))}${d > TODAY ? ' forecast' : ''}`

  return (
    <section className={s.root} aria-label={title}>
      <header className={s.head}>
        <div>
          <h3 className={s.title}>{title}</h3>
          <p className={s.muted}>{subtitle}</p>
        </div>
        <SegmentedControl label="Usage metric" value={metric} onValueChange={(k) => { setMetric(k as UsageMetric); setInspect(null) }} options={ORDER.map((k) => ({ value: k, label: METRICS[k].label }))} />
      </header>

      <div>
        <h4 className={s.headline}><Swap id={m.headline}>{m.headline}</Swap></h4>
        <p className={s.muted}><Swap id={m.detail}>{m.detail}</Swap></p>
      </div>
      <span className={s.sr} role="status">{m.headline}. {m.detail}</span>

      <dl className={s.stats}>
        <div>
          <dt>Used so far</dt>
          <dd className={s.big}><InlineCounter value={USED * cfg.factor} decimals={cfg.decimals} suffix={cfg.unit} /></dd>
          <dd className={s.muted}>{Math.round((USED / m.b) * 100)}% of budget</dd>
        </div>
        <div>
          <dt>Projected by Sep 30</dt>
          <dd className={s.big}><InlineCounter value={m.projected * cfg.factor} decimals={cfg.decimals} suffix={cfg.unit} /></dd>
          <dd className={s.muted}>{(m.low * cfg.factor).toFixed(cfg.decimals)} to {m.fmt(m.high)}</dd>
        </div>
        <div>
          <dt>Cost above budget</dt>
          <dd className={s.big} data-tone={m.cost >= 1 ? 'danger' : undefined}><InlineCounter value={Math.round(m.cost)} prefix="$" /></dd>
          <dd className={s.muted}>{cfg.costNote}</dd>
        </div>
      </dl>

      <div ref={chart} className={s.chart}>
        <svg className={s.svg} width={width} height={H} role="img" aria-label={`${cfg.label}: ${m.fmt(USED)} used by ${date(TODAY)}, ${m.fmt(m.projected)} projected by Sep 30, budget ${budget}${cfg.unit}.`}>
          <defs>
            <clipPath id={clipId}><motion.rect x={0} y={0} width={width} initial={false} animate={{ height: by }} transition={move} /></clipPath>
          </defs>
          {ticks.map((t) => (
            <g key={t}>
              <line className={s.grid} x1={LEFT} x2={width - RIGHT} y1={y(t / cfg.factor)} y2={y(t / cfg.factor)} />
              <text className={s.tick} x={0} y={y(t / cfg.factor) + 4}>{Math.round(t)}{metric === 'api' && t ? 'M' : ''}</text>
            </g>
          ))}
          {days.map((d) => <text key={d} className={s.tick} x={x(d)} y={H - 6} textAnchor={d === LAST ? 'end' : d === 1 ? 'start' : 'middle'}>{date(d)}</text>)}
          <line className={s.today} x1={x(TODAY)} x2={x(TODAY)} y1={PLOT_TOP - 4} y2={PLOT_BOTTOM} />
          <text className={s.tick} x={x(TODAY)} y={PLOT_TOP - 10} textAnchor="middle">Today</text>

          {/* Keyed by width so a resize redraws from fresh geometry instead of interpolating stale paths. */}
          <g key={width}>
          <motion.path className={s.cone} initial={false} animate={{ d: cone }} transition={move} />
          <motion.path className={s.actual} initial={reduced || drawn ? false : { d: actual, pathLength: 0 }} animate={{ d: actual, pathLength: 1 }} transition={move} onAnimationComplete={() => setDrawn(true)} />
          <motion.path className={s.forecast} initial={false} animate={{ d: forecast }} transition={move} />
          <g clipPath={`url(#${clipId})`}>
            <motion.path className={s.coneOver} initial={false} animate={{ d: cone }} transition={move} />
            <motion.path className={s.actualOver} initial={false} animate={{ d: actual }} transition={move} />
            <motion.path className={s.forecastOver} initial={false} animate={{ d: forecast }} transition={move} />
          </g>
          <motion.line className={s.budget} x1={LEFT} x2={width - RIGHT} initial={false} animate={{ y1: by, y2: by }} transition={move} />

          {ALERTS.map((p) => {
            const f = firstCross((m.b * p) / 100)
            if (!alertsOn[p] || f === null || p === 100) return null
            return (
              <motion.g key={`${p}-${width}`} initial={false} animate={{ x: x(f), y: y((m.b * p) / 100) }} transition={move}>
                <line className={s.notch} x1={0} x2={0} y1={-7} y2={7} />
                {/* On a phone the chips below name each alert date, and a label here would sit on the lines. */}
                {width >= 420 && <text className={s.tick} y={-12} textAnchor="end">{p}%</text>}
              </motion.g>
            )
          })}
          </g>
          <circle className={s.dot} cx={x(TODAY)} cy={y(USED)} r={4} />
          {cross !== null && m.crossDay !== null && (
            <>
              <motion.line className={s.drop} initial={false} animate={{ x1: x(cross), x2: x(cross), y1: by, y2: PLOT_BOTTOM }} transition={move} />
              <motion.circle className={s.crossDot} r={5} initial={false} animate={{ cx: x(cross), cy: by }} transition={move} />
              <motion.text className={s.crossText} textAnchor="middle" initial={false} animate={{ x: clamp(x(cross), LEFT + 20, width - 24), y: by - 12 }} transition={move}>{date(m.crossDay)}</motion.text>
            </>
          )}
          {inspect !== null && (
            <motion.g initial={false} animate={{ x: x(inspect) }} transition={reduced ? transitions.instant : transitions.glide}>
              <line className={s.cursor} x1={0} x2={0} y1={PLOT_TOP} y2={PLOT_BOTTOM} />
              <circle className={s.dot} cx={0} cy={y(baseAt(inspect))} r={4} />
            </motion.g>
          )}
        </svg>

        <div
          className={s.plot}
          style={{ left: LEFT, width: plotW, top: PLOT_TOP, height: PLOT_BOTTOM - PLOT_TOP }}
          role="slider"
          tabIndex={0}
          aria-label="Inspect day"
          aria-valuemin={1}
          aria-valuemax={LAST}
          aria-valuenow={inspect ?? TODAY}
          aria-valuetext={dayText(inspect ?? TODAY)}
          onPointerMove={(e) => { if (e.pointerType !== 'touch' || e.buttons) setInspect(dayFrom(e)) }}
          onPointerDown={(e) => setInspect(dayFrom(e))}
          onPointerLeave={(e) => { if (e.pointerType === 'mouse') setInspect(null) }}
          onBlur={() => setInspect(null)}
          onKeyDown={onPlotKey}
        />
        {inspect !== null && <div className={s.tip} aria-hidden="true" style={{ left: clamp(x(inspect), 64, width - 64), top: PLOT_TOP }}>{dayText(inspect)}</div>}

        <motion.div className={s.handleWrap} initial={false} animate={{ y: by }} transition={move}>
          <div
            className={s.handle}
            data-dragging={dragging || undefined}
            role="slider"
            tabIndex={0}
            aria-label="Budget"
            aria-orientation="vertical"
            aria-valuemin={cfg.min}
            aria-valuemax={cfg.max}
            aria-valuenow={budget}
            aria-valuetext={`${budget}${cfg.unit}. ${m.headline}`}
            onKeyDown={onBudgetKey}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); setDragging(true) }}
            onPointerMove={(e) => { if (dragging) fromPointer(e) }}
            onPointerUp={() => setDragging(false)}
            onPointerCancel={() => setDragging(false)}
          >
            <GripVertical size={iconSize.sm} aria-hidden="true" />
            Budget <strong>{budget}{cfg.unit}</strong>
          </div>
        </motion.div>
      </div>

      <ul className={s.legend} aria-label="Chart key">
        <li data-key="actual">Actual</li>
        <li data-key="forecast">Forecast</li>
        <li data-key="range">Likely range</li>
        <li data-key="over">Over budget</li>
      </ul>

      <div className={s.alerts} role="group" aria-label="Alert me at">
        <span className={s.muted}>Alert at</span>
        {ALERTS.map((p) => {
          const f = firstCross((m.b * p) / 100)
          const day = f === null ? null : Math.max(1, Math.ceil(f))
          const on = !!alertsOn[p]
          return (
            <Button key={p} size="sm" variant={on ? 'soft' : 'secondary'} aria-pressed={on} onClick={() => setAlertsOn((v) => ({ ...v, [p]: !v[p] }))}>
              {on && <Check size={iconSize.sm} aria-hidden="true" />}
              <span>{p}%</span>
              <span className={s.when}>{day === null || f === null ? 'not expected' : f <= TODAY ? `reached ${date(day)}` : `expected ${date(day)}`}</span>
            </Button>
          )
        })}
      </div>
    </section>
  )
}
