'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { collapse, fade, pop, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { Button } from '../../actions/button/button'
import { Slider } from '../../inputs/slider/slider'
import { InlineCounter } from '../../kit/kit'
import { between, clamp, compact, group, rng, useKeepFocus, type LoadStatus } from '../sim/sim'
import { SampleNote, Stat, StateView, Swap, sim } from '../sim/sim-parts'
import s from './token-budget-forecast.module.css'

export interface TokenBudgetForecastProps {
  /** Tokens available in the period. */
  budget?: number
  /** Hours in the period. */
  periodHours?: number
  /** Hours already elapsed when the sample first shows. */
  elapsedHours?: number
  /** Seed for the simulated hourly usage. */
  seed?: number
  /** Your own usage so far, one number per elapsed hour. Turns the simulated clock off. */
  usage?: number[]
  /** Advance simulated time by one hour per second on mount. Ignored under reduced motion. */
  autoplay?: boolean
  /** Shows a loading or error view in place of the forecast. */
  status?: LoadStatus
  /** Called when the error view's retry button is pressed. */
  onRetry?: () => void
}

/** 21.767 -> 21:46. Hours past a day keep counting, so a long period stays readable. */
export function hourLabel(h: number) {
  const minutes = Math.round(h * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** Hourly usage with a daytime swell, so the burn rate has something to react to. */
function sampleUsage(seed: number, hours: number, budget: number, period: number) {
  const draw = rng(seed)
  const base = budget / period / 1.15
  return Array.from({ length: hours }, (_, h) => Math.round(base * (0.55 + 0.9 * Math.sin((Math.PI * Math.min(h, 17)) / 17) + between(draw, -8, 8) / 100)))
}

export interface Forecast { used: number; rate: number; remaining: number; runOut: number; within: boolean; projectedEnd: number }
/** The burn rate is the mean of the last three hours; caching discounts it, traffic scales it. */
export function forecast(history: number[], budget: number, periodHours: number, traffic = 1, cache = 0): Forecast {
  const used = history.reduce((n, v) => n + v, 0)
  const recent = history.slice(-3)
  const rate = (recent.length ? recent.reduce((n, v) => n + v, 0) / recent.length : 0) * traffic * (1 - (cache / 100) * 0.9)
  const remaining = Math.max(0, budget - used)
  const runOut = rate > 0 ? history.length + remaining / rate : used >= budget ? history.length : Infinity
  return { used, rate, remaining, runOut, within: runOut > periodHours, projectedEnd: used + rate * Math.max(0, periodHours - history.length) }
}

/** The smallest cache hit rate, in steps of five up to 60, that lasts the period, or null when caching alone cannot. */
export function cacheNeeded(history: number[], budget: number, periodHours: number, traffic = 1) {
  for (let c = 0; c <= 60; c += 5) if (forecast(history, budget, periodHours, traffic, c).within) return c
  return null
}

/** Forecast when a token budget runs out, and see how traffic and caching change the answer before they happen. */
export function TokenBudgetForecast({ budget = 200000, periodHours = 24, elapsedHours = 9, seed = 11, usage, autoplay = false, status = 'ready', onRetry }: TokenBudgetForecastProps = {}) {
  const reduced = useReducedMotion()
  const full = useMemo(() => usage ?? sampleUsage(seed, periodHours, budget, periodHours), [usage, seed, periodHours, budget])
  const start = usage ? full.length : clamp(elapsedHours, 0, full.length)
  const [advanced, setAdvanced] = useState(start)
  const [playing, setPlaying] = useState(autoplay && !reduced)
  const [traffic, setTraffic] = useState(1)
  const [cache, setCache] = useState(0)
  const [cursor, setCursor] = useState<number | null>(null)
  const now = usage ? full.length : Math.min(advanced, full.length)
  const running = playing && !usage && now < full.length
  const actions = useKeepFocus<HTMLDivElement>()
  useInterval(() => setAdvanced((n) => Math.min(full.length, n + 1)), running ? 1000 : null)

  const history = useMemo(() => full.slice(0, now), [full, now])
  const cumulative = useMemo(() => history.reduce<number[]>((out, v) => [...out, (out[out.length - 1] ?? 0) + v], [0]), [history])
  const { used, rate, remaining, runOut, within, projectedEnd } = forecast(history, budget, periodHours, traffic, cache)
  const needed = within ? null : cacheNeeded(history, budget, periodHours, traffic)
  const ymax = Math.max(budget * 1.2, projectedEnd * 1.05, used * 1.05)
  const X = (h: number) => (h / periodHours) * 100
  const Y = (v: number) => 50 - (v / ymax) * 50
  const actual = cumulative.map((c, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(c).toFixed(2)}`).join(' ')
  // Always the same number of points, so the line morphs instead of jumping while the sliders move.
  const future = Array.from({ length: 25 }, (_, i) => now + ((periodHours - now) * i) / 24).map((h, i) => `${i ? 'L' : 'M'}${X(h).toFixed(2)} ${Y(used + rate * (h - now)).toFixed(2)}`).join(' ')
  const tone = !within ? 'danger' : projectedEnd > budget * 0.85 ? 'warning' : 'success'
  const totalAt = (h: number) => (h <= now ? cumulative[h] ?? used : used + rate * (h - now))
  const reset = () => { setPlaying(false); setAdvanced(start); setTraffic(1); setCache(0) }
  const sentence = within ? 'On track to stay within budget.' : `Projected to run out at ${hourLabel(runOut)}.`

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width) setCursor(Math.round(clamp((e.clientX - box.left) / box.width, 0, 1) * periodHours))
  }
  const key = (e: KeyboardEvent) => {
    const at = cursor ?? now
    const to = e.key === 'ArrowLeft' ? at - 1 : e.key === 'ArrowRight' ? at + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? periodHours : null
    if (to === null) return
    e.preventDefault()
    setCursor(clamp(to, 0, periodHours))
  }

  return (
    <section className={sim.root} aria-labelledby="tbf-title">
      <header className={sim.head}>
        <div className={sim.headText}>
          <h3 id="tbf-title" className={sim.title}>Token budget forecast</h3>
          <p className={sim.sub}>The burn rate is the last three hours of use. Change traffic or caching to see when the budget would run out.</p>
        </div>
      </header>
      <StateView status={status} empty={!full.length} emptyText="There is no usage to forecast yet." error="Usage could not be loaded." onRetry={onRetry} rows={5}>
        <div className={sim.stack}>
          <dl className={sim.stats}>
            <Stat label="Used"><InlineCounter value={used} /></Stat>
            <Stat label="Per hour"><InlineCounter value={Math.round(rate)} /></Stat>
            <Stat label="Runs out" tone={tone}>{within ? 'In budget' : hourLabel(runOut)}</Stat>
            <Stat label="Left over" tone={within ? undefined : 'danger'}><InlineCounter value={within ? Math.round(Math.max(0, budget - projectedEnd)) : 0} /></Stat>
          </dl>

          <div className={s.chart}>
            <div className={s.plot} tabIndex={0} role="application" aria-roledescription="chart" aria-label={`Cumulative tokens. ${group(used)} of ${group(budget)} used by hour ${now}. ${sentence} Use the arrow keys to read a single hour.`}
              onPointerMove={point} onPointerDown={point} onPointerLeave={() => setCursor(null)} onBlur={() => setCursor(null)} onKeyDown={key}>
              <svg viewBox="0 0 100 50" preserveAspectRatio="none" aria-hidden="true">
                <line x1="0" x2="100" y1="50" y2="50" className={s.base} vectorEffect="non-scaling-stroke" />
                <motion.line x1="0" x2="100" initial={false} animate={{ y1: Y(budget), y2: Y(budget) }} transition={reduced ? { duration: 0 } : transitions.chart} className={s.limit} vectorEffect="non-scaling-stroke" />
                <motion.path className={s.area} initial={false} animate={{ d: `${actual} L${X(now).toFixed(2)} 50 Z` }} transition={{ duration: 0 }} />
                <motion.path className={s.actual} vectorEffect="non-scaling-stroke" initial={false} animate={{ d: actual }} transition={{ duration: 0 }} />
                <motion.path className={s.projection} data-over={!within || undefined} vectorEffect="non-scaling-stroke" initial={false} animate={{ d: future }} transition={reduced ? { duration: 0 } : transitions.chart} />
              </svg>
              <span className={s.limitLabel} style={{ top: `${(Y(budget) / 50) * 100}%` }}>Budget {compact(budget)}</span>
              <span className={s.nowLine} style={{ left: `${X(now)}%` }} aria-hidden="true" />
              <AnimatePresence>
                {!within && <motion.span key="out" className={s.exhaust} style={{ left: `${X(runOut)}%`, top: `${(Y(budget) / 50) * 100}%` }} aria-hidden="true" {...(reduced ? {} : pop)} />}
                {cursor !== null && (
                  <motion.span key="cursor" className={s.cursor} style={{ left: `${X(cursor)}%` }} {...(reduced ? {} : fade)}>
                    <span className={s.dot} style={{ top: `${(Y(totalAt(cursor)) / 50) * 100}%` }} />
                    <span className={s.tip} data-side={X(cursor) > 55 ? 'left' : 'right'}>
                      <span>{hourLabel(cursor)}{cursor > now ? ', projected' : ''}</span>
                      <strong>{group(Math.round(totalAt(cursor)))}</strong>
                    </span>
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className={s.hours} aria-hidden="true"><span>{hourLabel(0)}</span><span>{hourLabel(periodHours / 2)}</span><span>{hourLabel(periodHours)}</span></div>
          </div>

          <div className={s.sliders}>
            <Slider bubble={false} label="Traffic from now on" min={0.5} max={3} step={0.1} value={traffic} onValueChange={setTraffic} format={(v) => `${v.toFixed(1)}x`} />
            <Slider bubble={false} label="Cache hit rate" min={0} max={60} step={5} value={cache} onValueChange={setCache} format={(v) => `${v}%`} />
          </div>
          <div ref={actions} className={s.after}>
          <AnimatePresence initial={false}>
            {!within && (
              <motion.div key="advice" className={s.clip} {...(reduced ? {} : collapse)}>
                <div className={s.advice}>
                  <p>{needed !== null ? `A ${needed}% cache hit rate would last the period.` : remaining > 0 ? 'Caching alone will not last the period. Lower the traffic as well.' : 'The budget is already used up.'}</p>
                  {needed !== null && <Button size="sm" variant="secondary" onClick={() => setCache(needed)}>Apply {needed}%</Button>}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div className={sim.btnRow}>
            {!usage && (
              <Button variant="primary" onClick={() => setPlaying((p) => !p)} disabled={now >= full.length}>
                <Swap id={running ? 'pause' : 'play'}>{running ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}</Swap>
                {running ? 'Pause time' : 'Advance time'}
              </Button>
            )}
            <Button variant="ghost" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" />Reset</Button>
            <span className={s.clock}>Hour {now} of {periodHours}</span>
          </div>
          </div>
          <p className={sim.srOnly} role="status">{sentence}</p>
        </div>
      </StateView>
      <SampleNote>Simulated usage. The forecast assumes a flat burn rate, and a cached prompt costing one tenth of a fresh one.</SampleNote>
    </section>
  )
}
