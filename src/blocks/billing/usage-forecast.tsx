'use client'
import { motion } from 'motion/react'
import { GripVertical } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { clamp } from '../../utilities/cx'
import { InlineCounter, Swap } from '../../components/kit/kit'
import s from './usage-forecast.module.css'

export type UsageMetric = 'api' | 'storage' | 'seats'

interface MetricConfig {
  label: string
  /** Suffix shown after figures. */
  unit: string
  /** Short suffix used on the allowance flag. */
  short: string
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

/** The keys stay the same so saved choices keep working. Here they stand for diesel, fresh water and pump-outs at a boat hire yard. */
const METRICS: Record<UsageMetric, MetricConfig> = {
  api: { label: 'Diesel', unit: ' kL', short: 'kL', decimals: 1, factor: 1, budget: 36, min: 24, max: 46, step: 1, axisMax: 48, axisStep: 12, unitCost: 1380, costNote: 'Priced at £1.38 a litre' },
  storage: { label: 'Fresh water', unit: ' m³', short: 'm³', decimals: 0, factor: 10, budget: 340, min: 240, max: 460, step: 10, axisMax: 500, axisStep: 100, unitCost: 2.9, costNote: 'Priced at £2.90 per extra m³' },
  seats: { label: 'Pump-outs', unit: ' pump-outs', short: 'trips', decimals: 0, factor: 1.5, budget: 52, min: 36, max: 72, step: 1, axisMax: 80, axisStep: 20, unitCost: 14, costNote: 'Priced at £14 per extra pump-out' },
}
const ORDER: UsageMetric[] = ['api', 'storage', 'seats']

/** Sample running total in the base unit (thousands of litres of diesel), as [day, value] vertices. */
const BASE: ReadonlyArray<readonly [number, number]> = [[0, 0], [3, 4.1], [7, 9.2], [10, 12.4], [14, 18.6], [16, 21.3], [19, 27.4]]
const TODAY = 19
const LAST = 30
const USED = 27.4
const RATE = 1.46
const HIGH = 1.72
const LOW = 1.18
/** Warning points as a share of the allowance, with the short name shown on the gauge. */
const ALERTS = [{ p: 60, name: 'Early' }, { p: 85, name: 'Order' }, { p: 110, name: 'Over' }] as const
const MAX_DAILY = 3
const GW = 560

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
/** Drawn (or expected to be drawn) on one day, in the base unit. */
const dailyAt = (d: number) => (d <= TODAY ? baseAt(d) - baseAt(d - 1) : RATE)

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
  const lo = Math.ceil(TODAY + (b - USED) / HIGH)
  const hi = Math.ceil(TODAY + (b - USED) / LOW)
  const cost = Math.max(0, projected - b) * cfg.factor * cfg.unitCost
  const fmt = (base: number) => (base * cfg.factor).toFixed(cfg.decimals)
  let headline: string
  let detail: string
  if (fd === null) {
    headline = 'The month should close under the allowance'
    detail = `Forecast finish is ${fmt(projected)}${cfg.unit}, which leaves ${fmt(b - projected)}${cfg.unit} spare.`
  } else if (fd <= TODAY) {
    headline = `The allowance ran out on ${date(Math.max(1, Math.ceil(fd)))}`
    detail = `${fmt(USED - b)}${cfg.unit} has been drawn past the cap so far.`
  } else {
    const day = Math.ceil(fd)
    const left = LAST - day
    headline = `The cap is reached around ${date(day)}`
    detail = `${left === 0 ? 'That is the last day of the month' : `${left} ${left === 1 ? 'day' : 'days'} of the month would still remain`}. The likely range is ${date(clamp(lo, TODAY + 1, LAST))} to ${date(clamp(hi, TODAY + 1, LAST))}.`
  }
  const alerts = ALERTS.map(({ p, name }) => {
    const f = firstCross((b * p) / 100)
    const day = f === null ? null : Math.max(1, Math.ceil(f))
    const text = f === null ? 'Not expected this month' : f <= TODAY ? `Passed on ${date(day ?? 1)}` : `Expected ${date(day ?? 1)}`
    return { p, name, f, text }
  })
  return { b, fd, projected, cost, headline, detail, alerts, fmt, low: USED + (LAST - TODAY) * LOW, high: USED + (LAST - TODAY) * HIGH, usedPct: Math.round((USED / b) * 100) }
}

export interface UsageForecastProps {
  /** Title shown in the header band. */
  title?: string
  /** Yard, fleet and month line beside the title. */
  subtitle?: string
  /** Which supply is selected first. */
  defaultMetric?: UsageMetric
  /** Called when the budget moves, with the metric and its new budget in display units. */
  onBudgetChange?: (metric: UsageMetric, budget: number) => void
}

/** A boat hire yard's supply run. A horizontal tank gauge shows what has been drawn, what is expected and where the allowance sits, a strip of daily bars covers the month, and a ledger lists the warning points. The supply picker sits in the header. All readings are sample data. */
export function UsageForecast({ title = 'Supply run planner', subtitle = 'Larkspur Cut Hire · 9 narrowboats · Month ends Sep 30', defaultMetric = 'api', onBudgetChange }: UsageForecastProps) {
  const uid = useId().replace(/:/g, '')
  const reduced = useReducedMotion()
  const calm = transitions.instant
  const [metric, setMetric] = useState<UsageMetric>(defaultMetric)
  const [budgets, setBudgets] = useState<Record<UsageMetric, number>>({ api: METRICS.api.budget, storage: METRICS.storage.budget, seats: METRICS.seats.budget })
  const [alertsOn, setAlertsOn] = useState<Record<number, boolean>>({ 60: false, 85: true, 110: true })
  const [width, setWidth] = useState(GW)
  const [dragging, setDragging] = useState(false)
  const [inspect, setInspect] = useState<number | null>(null)
  const gaugeRef = useRef<HTMLDivElement>(null)
  const pickRefs = useRef<Array<HTMLButtonElement | null>>([])

  const cfg = METRICS[metric]
  const budget = budgets[metric]
  const m = readModel(cfg, budget)

  useEffect(() => {
    const node = gaugeRef.current
    if (!node) return
    setWidth(Math.max(240, node.clientWidth))
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(Math.max(240, node.clientWidth)))
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  const pad = 8
  const pw = width - pad * 2
  const u = (v: number) => pad + (clamp(v, 0, cfg.axisMax) / cfg.axisMax) * pw
  const used = USED * cfg.factor
  const proj = m.projected * cfg.factor
  const lowV = m.low * cfg.factor
  const highV = m.high * cfg.factor
  const seg = (a: number, b: number) => ({ x: u(Math.min(a, b)), width: Math.max(0, u(Math.max(a, b)) - u(Math.min(a, b))) })
  const drawnOk = seg(0, Math.min(used, budget))
  const drawnOver = seg(budget, Math.max(used, budget))
  const expOk = seg(used, Math.max(used, Math.min(proj, budget)))
  const expOver = seg(Math.max(used, budget), Math.max(used, budget, proj))
  const ticks = Array.from({ length: Math.round(cfg.axisMax / cfg.axisStep) + 1 }, (_, i) => i * cfg.axisStep)
  const flagLeft = clamp(u(budget), 64, Math.max(64, width - 64))
  const move = dragging || reduced ? calm : transitions.press

  const TRACK_Y = 34, TRACK_H = 22
  const bw = pw / LAST
  const BAR_H = 64
  const crossDay = m.fd === null ? null : Math.max(1, Math.ceil(m.fd))

  const pick = (next: UsageMetric) => { setMetric(next); setInspect(null) }
  const onPickKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const at = ORDER.indexOf(metric)
    const k = e.key
    const to = k === 'ArrowDown' || k === 'ArrowRight' ? at + 1 : k === 'ArrowUp' || k === 'ArrowLeft' ? at - 1 : k === 'Home' ? 0 : k === 'End' ? ORDER.length - 1 : null
    if (to === null) return
    e.preventDefault()
    const i = (to + ORDER.length) % ORDER.length
    pick(ORDER[i])
    pickRefs.current[i]?.focus()
  }

  const setBudget = (next: number) => {
    const v = clamp(Math.round(next / cfg.step) * cfg.step, cfg.min, cfg.max)
    if (v === budget) return
    setBudgets((b) => ({ ...b, [metric]: v }))
    onBudgetChange?.(metric, v)
  }
  const fromPointer = (e: PointerEvent<HTMLElement>) => {
    const rect = gaugeRef.current?.getBoundingClientRect()
    if (!rect) return
    setBudget((cfg.axisMax * (e.clientX - rect.left - pad)) / pw)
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
    return clamp(Math.floor(((e.clientX - rect.left) / rect.width) * LAST) + 1, 1, LAST)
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

  const dailyDecimals = cfg.decimals === 0 && cfg.factor < 5 ? 1 : cfg.decimals
  const dayText = (d: number) => `${date(d)}: ${d <= TODAY ? 'drew' : 'expected to draw'} ${(dailyAt(d) * cfg.factor).toFixed(dailyDecimals)}${cfg.unit}, running total ${(baseAt(d) * cfg.factor).toFixed(cfg.decimals)}${cfg.unit}`
  const fade = reduced ? calm : transitions.page
  const live = `${m.headline}. ${m.detail}`

  return (
    <section className={s.root} aria-label={title} data-house data-dragging={dragging || undefined}>
      <header className={s.head}>
        <div className={s.heading}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}>{subtitle}</p>
        </div>
        <div className={s.picker} role="radiogroup" aria-label="Usage metric">
          {ORDER.map((k, i) => {
            const on = k === metric
            return (
              <button key={k} ref={(n) => { pickRefs.current[i] = n }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} className={s.pickItem} onClick={() => pick(k)} onKeyDown={onPickKey}>
                {on && <motion.span layoutId={`${uid}-mark`} className={s.pickMark} transition={reduced ? calm : transitions.layout} />}
                <span className={s.pickText}>{METRICS[k].label}</span>
              </button>
            )
          })}
        </div>
      </header>

      <div className={s.body}>
        <div className={s.main}>
          <div className={s.headline}>
            <h4 className={s.headlineTitle}><Swap id={m.headline}>{m.headline}</Swap></h4>
            <p className={s.headlineSub}><Swap id={m.detail}>{m.detail}</Swap></p>
          </div>
          <span className={s.sr} role="status" aria-live="polite">{live}</span>

          <ul className={s.legend} aria-label="Chart key">
            <li><span className={s.swDrawn} aria-hidden="true" />Drawn</li>
            <li><span className={s.swExpected} aria-hidden="true" />Expected</li>
            <li><span className={s.swOver} aria-hidden="true" />Beyond the allowance</li>
            <li><span className={s.swRange} aria-hidden="true" />Likely finish</li>
          </ul>

          <motion.div key={metric} ref={gaugeRef} className={s.gauge} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={fade}>
            <svg className={s.svg} width={width} height={120} role="img" aria-label={`${cfg.label} this month: ${m.fmt(USED)}${cfg.unit} drawn by ${date(TODAY)}, expected ${m.fmt(m.projected)}${cfg.unit} by Sep 30 against an allowance of ${budget}${cfg.unit}. ${m.headline}.`}>
              {ticks.map((t) => (
                <g key={t}>
                  <line className={s.grid} x1={u(t)} x2={u(t)} y1={TRACK_Y} y2={92} />
                  <text className={s.tick} x={u(t)} y={110} textAnchor={t === 0 ? 'start' : t === cfg.axisMax ? 'end' : 'middle'}>{t}</text>
                </g>
              ))}
              <rect className={s.trackBg} x={pad} y={TRACK_Y} width={pw} height={TRACK_H} />
              <motion.rect className={s.expected} y={TRACK_Y} height={TRACK_H} initial={false} animate={{ x: expOk.x, width: expOk.width }} transition={move} />
              <motion.rect className={s.expected} data-over="true" y={TRACK_Y} height={TRACK_H} initial={false} animate={{ x: expOver.x, width: expOver.width }} transition={move} />
              <motion.rect className={s.drawn} y={TRACK_Y} height={TRACK_H} initial={reduced ? false : { x: pad, width: 0 }} animate={{ x: drawnOk.x, width: drawnOk.width }} transition={move} />
              <motion.rect className={s.drawn} data-over="true" y={TRACK_Y} height={TRACK_H} initial={false} animate={{ x: drawnOver.x, width: drawnOver.width }} transition={move} />
              <line className={s.stem} x1={u(budget)} x2={u(budget)} y1={26} y2={TRACK_Y + TRACK_H + 4} />

              {m.alerts.map((a) => {
                const v = (m.b * a.p * cfg.factor) / 100
                if (v > cfg.axisMax) return null
                return (
                  <g key={a.p} className={s.notch} data-on={alertsOn[a.p] || undefined}>
                    <line x1={u(v)} x2={u(v)} y1={TRACK_Y + TRACK_H} y2={TRACK_Y + TRACK_H + 8} />
                    <text className={s.notchText} x={u(v)} y={76} textAnchor="middle">{a.name}</text>
                  </g>
                )
              })}

              <line className={s.rangeLine} x1={u(lowV)} x2={u(highV)} y1={88} y2={88} />
              <line className={s.rangeCap} x1={u(lowV)} x2={u(lowV)} y1={84} y2={92} />
              <line className={s.rangeCap} x1={u(highV)} x2={u(highV)} y1={84} y2={92} />
            </svg>

            <div className={s.flagWrap} style={{ left: flagLeft }}>
              <div
                className={s.flag}
                role="slider"
                tabIndex={0}
                aria-label="Allowance"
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
                <GripVertical size={iconSize.xs} className={s.grip} aria-hidden="true" />
                Allowance <strong>{budget} {cfg.short}</strong>
              </div>
            </div>
          </motion.div>

          <div className={s.days}>
            <p className={s.daysTitle}>Daily draw</p>
            <div className={s.daysChart}>
              <svg className={s.svg} width={width} height={92} aria-hidden="true">
                <line className={s.axis} x1={pad} x2={width - pad} y1={BAR_H} y2={BAR_H} />
                {Array.from({ length: LAST }, (_, i) => {
                  const d = i + 1
                  const h = Math.max(2, (dailyAt(d) / MAX_DAILY) * BAR_H)
                  const over = crossDay !== null && d >= crossDay
                  return (
                    <motion.rect
                      key={d} className={s.bar} data-forecast={d > TODAY || undefined} data-over={over || undefined} data-active={inspect === d || undefined}
                      x={pad + i * bw + bw * 0.12} width={bw * 0.76}
                      initial={reduced ? false : { y: BAR_H, height: 0 }} animate={{ y: BAR_H - h, height: h }}
                      transition={reduced ? calm : { ...transitions.page, delay: i * stagger.char * .75 }}
                    />
                  )
                })}
                <path className={s.todayMark} d={`M${pad + (TODAY - 0.5) * bw} ${BAR_H + 6} l-4 6 h8 z`} />
                <text className={s.tick} x={pad} y={90}>Sep 1</text>
                <text className={s.tick} x={pad + (TODAY - 0.5) * bw} y={90} textAnchor="middle">Today</text>
                <text className={s.tick} x={width - pad} y={90} textAnchor="end">Sep 30</text>
              </svg>
              <div
                className={s.plot}
                style={{ left: pad, width: pw, height: BAR_H }}
                role="slider"
                tabIndex={0}
                aria-label="Inspect day"
                aria-valuemin={1}
                aria-valuemax={LAST}
                aria-valuenow={inspect ?? TODAY}
                aria-valuetext={inspect === null ? 'No day inspected' : dayText(inspect)}
                onPointerMove={(e) => { if (e.pointerType !== 'touch' || e.buttons) setInspect(dayFromPointer(e)) }}
                onPointerDown={(e) => setInspect(dayFromPointer(e))}
                onPointerLeave={(e) => { if (e.pointerType === 'mouse') setInspect(null) }}
                onKeyDown={onPlotKey}
              />
            </div>
            <p className={s.readout} aria-hidden="true">
              <Swap id={inspect ?? 'none'}>{inspect === null ? 'Point at a day or use the arrow keys to read it.' : dayText(inspect)}</Swap>
            </p>
          </div>
        </div>

        <aside className={s.ledger} aria-label="Figures and warnings">
          <dl className={s.stats}>
            <div className={s.stat}>
              <dt className={s.statLabel}>Drawn so far</dt>
              <dd className={s.statValue}><InlineCounter value={USED * cfg.factor} decimals={cfg.decimals} /><span className={s.unit}>{cfg.unit}</span></dd>
              <dd className={s.statNote}>{m.usedPct}% of the allowance</dd>
            </div>
            <div className={s.stat}>
              <dt className={s.statLabel}>Expected on Sep 30</dt>
              <dd className={s.statValue}><InlineCounter value={m.projected * cfg.factor} decimals={cfg.decimals} /><span className={s.unit}>{cfg.unit}</span></dd>
              <dd className={s.statNote}>Between {m.fmt(m.low)} and {m.fmt(m.high)}{cfg.unit}</dd>
            </div>
            <div className={s.stat}>
              <dt className={s.statLabel}>Extra cost</dt>
              <dd className={s.statValue} data-tone={m.cost > 0 ? 'danger' : undefined}><InlineCounter value={Math.round(m.cost)} prefix="£" /></dd>
              <dd className={s.statNote}>{cfg.costNote}</dd>
            </div>
          </dl>

          <ul className={s.alerts} aria-label="Allowance warnings">
            {m.alerts.map((a) => {
              const on = !!alertsOn[a.p]
              return (
                <li key={a.p}>
                  <button type="button" className={s.alertRow} aria-pressed={on} aria-label={`Warn at ${a.p}%, ${a.text}, ${on ? 'on' : 'off'}`} onClick={() => setAlertsOn((v) => ({ ...v, [a.p]: !v[a.p] }))}>
                    <strong>Warn at {a.p}%</strong>
                    <span className={s.alertText}>{a.text}</span>
                    <span className={s.track} aria-hidden="true"><span className={s.knob} /></span>
                  </button>
                </li>
              )
            })}
          </ul>
        </aside>
      </div>
    </section>
  )
}
