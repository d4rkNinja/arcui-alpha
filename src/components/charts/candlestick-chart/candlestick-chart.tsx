'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, compact, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable, useWidth } from '../core/chart'
import { linear, niceTicks } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import m from './candlestick-chart.module.css'

export { CandlestickChartDemo } from './candlestick-chart-demo'

export type Candle = { label: string; open: number; high: number; low: number; close: number; volume: number }

/* Sixty weekdays of sample prices from a fixed seed, so every render draws the same chart. */
const r = seeded(5)
const day = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const dates = Array.from({ length: 90 }, (_, i) => new Date(Date.UTC(2025, 9, 6 + i))).filter((d) => d.getUTCDay() % 6 !== 0 && !['Nov 27', 'Dec 25'].includes(day.format(d))).slice(0, 60)
const cents = (v: number) => Math.round(v * 100) / 100
let price = 120
const sample: Candle[] = dates.map((date) => {
  const open = price
  const close = cents(open + (r() - 0.47) * 8)
  price = close
  return { label: day.format(date), open, close, high: cents(Math.max(open, close) + r() * 4), low: cents(Math.min(open, close) - r() * 4), volume: Math.round(200 + r() * 800) * 1000 }
})

const RANGES = [15, 30, 60]

export interface CandlestickChartProps {
  /** Trading days, oldest first. Labels must be unique. */
  data?: Candle[]
  /** Plot height in pixels, volume and dates included. */
  height?: number
  /** Card title, also the accessible name of the plot. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** Printed before every price. */
  currency?: string
  /** Show a skeleton in place of the plot. */
  loading?: boolean
  /** Message when there is nothing to plot. */
  emptyLabel?: string
}

/** Financial candles with volume. The headline and price row read whichever day the crosshair is on. Rising candles are hollow, so colour is not the only cue. */
export function CandlestickChart({ data = sample, height = 300, title = 'Northbeam share price', detail = 'Daily price and volume', currency = '$', loading = false, emptyLabel = 'No trades in this range' }: CandlestickChartProps) {
  const [ref, width] = useWidth()
  const reduced = useReducedMotion()
  const [range, setRange] = useState('30')
  const clip = useId()
  const [at, setAt] = useState<number | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const all = data.slice(-Math.max(...RANGES))
  const shown = data.slice(-Number(range))
  const empty = shown.length === 0
  const ticks = niceTicks(Math.min(...shown.map((c) => c.low)), Math.max(...shown.map((c) => c.high)))
  const volume = 48
  const labelsH = 24
  const axis = 52
  const floor = height - labelsH
  const y = linear(ticks[0], ticks[ticks.length - 1], floor - volume - 12, 10)
  const slot = Math.max(1, width - axis) / Math.max(1, shown.length)
  const x = (i: number) => slot * (i + 0.5)
  const maxVol = Math.max(1, ...shown.map((c) => c.volume))
  const index = at !== null && at < shown.length ? at : null
  const inspected = index === null ? null : shown[index]
  const head = inspected ?? shown[shown.length - 1]
  const reference = inspected ? inspected.open : (shown[0]?.open ?? 0)
  const move = keyboard || reduced ? { duration: 0 } : transitions.glide
  const morph = reduced ? { duration: 0 } : transitions.chart
  const body = Math.min(14, Math.max(2, slot * 0.64))
  // Sparse date labels: the stride grows as slots narrow, so labels never collide at any width.
  const widest = Math.max(3, ...shown.map((k) => k.label.length)) * 7 + 18
  const every = Math.max(1, Math.ceil(widest / slot))
  const money = (v: number) => `${currency}${v.toFixed(2)}`
  const tagX = (i: number) => clamp(x(i), 28, width - axis - 28)

  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape') setAt(null)
    const last = shown.length - 1
    const next = e.key === 'ArrowLeft' ? (index ?? shown.length) - 1 : e.key === 'ArrowRight' ? (index ?? last) + 1 : e.key === 'Home' ? 0 : e.key === 'End' ? last : null
    if (next === null) return
    e.preventDefault()
    setKeyboard(true)
    setAt(clamp(next, 0, last))
  }
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect()
    setKeyboard(false)
    setAt(clamp(Math.floor((((e.clientX - b.left) / (b.width || width)) * width) / slot), 0, shown.length - 1))
  }

  return (
    <ChartCard
      title={title}
      detail={detail}
      actions={<SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v); setAt(null) }} options={RANGES.map((v) => ({ value: String(v), label: `${v} days` }))} />}
    >
      <div className={m.summary}>
        <ChartHeadline
          loading={loading}
          empty={empty}
          value={head?.close}
          prefix={currency}
          decimals={2}
          change={head ? percentChange(head.close, reference) : null}
          caption={inspected ? `${inspected.label}, open to close` : `Close on ${head?.label}, change over ${shown.length} ${shown.length === 1 ? 'day' : 'days'}`}
        />
        <dl className={m.prices} data-idle={loading || empty || undefined}>
          {([['Open', head && money(head.open)], ['High', head && money(head.high)], ['Low', head && money(head.low)], ['Volume', head && compact(head.volume)]] as const).map(([name, value]) => (
            <div key={name}><dt>{name}</dt><dd>{loading || !value ? '-' : value}</dd></div>
          ))}
        </dl>
      </div>
      <figure className={s.figure} aria-busy={loading || undefined}>
        <div ref={ref} className={s.plot}>
          {loading ? <ChartState state="loading" height={height} shape="bars" /> : empty ? <ChartState state="empty" height={height} message={emptyLabel} /> : (
            <svg className={`${s.svg} ${m.svg}`} viewBox={`0 0 ${width} ${height}`} role="application" aria-label={`${title}. Arrow keys inspect days, Home and End jump to either end.`} tabIndex={0}
              onKeyDown={key} onBlur={() => setAt(null)} onPointerDown={point} onPointerMove={point} onPointerLeave={(e) => { if (e.pointerType !== 'touch') setAt(null) }}>
              <AnimatePresence initial={false}>
                {ticks.map((t) => (
                  // A tick that has to move is replaced, so labels never travel through one another.
                  <motion.g key={`${t}:${Math.round(y(t))}`} initial={{ opacity: 0, y: y(t) }} animate={{ opacity: 1, y: y(t) }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.instant }} transition={morph}>
                    <line className={s.grid} x1="0" x2={width - axis} />
                    {/* The price tag owns the gutter, so a tick that would collide with it steps aside. */}
                    <text className={s.axis} x={width} dy="0.32em" textAnchor="end" opacity={Math.abs(y(t) - y(head.close)) > 16 ? 1 : 0}>{t}</text>
                  </motion.g>
                ))}
              </AnimatePresence>
              <line className={s.baseline} x1="0" x2={width - axis} y1={floor} y2={floor} />
              {shown.map((k, i) => (shown.length - 1 - i) % every === 0 && (
                <text key={k.label} className={s.axis} x={i === shown.length - 1 ? x(i) + body / 2 : tagX(i)} y={height - 6} textAnchor={i === shown.length - 1 ? 'end' : 'middle'} opacity={index !== null && Math.abs(tagX(i) - tagX(index)) < widest ? 0 : 1}>{k.label}</text>
              ))}
              {index !== null && <motion.line className={s.cross} y1="0" y2={floor} initial={{ x1: x(index), x2: x(index) }} animate={{ x1: x(index), x2: x(index) }} transition={move} />}
              <clipPath id={clip}><rect x="0" y="0" width={Math.max(0, width - axis)} height={floor} /></clipPath>
              <g className={s.wipe} clipPath={`url(#${clip})`}>
                {/* Every day the longest range holds is always mounted, so a range change is one pan and zoom: nothing
                    enters late or leaves early, and days outside the range wait clipped off the left edge. */}
                {all.map((k, n) => {
                  const i = n - (all.length - shown.length)
                  const up = k.close >= k.open
                  const color = up ? 'var(--success)' : 'var(--danger)'
                  const bar = (k.volume / maxVol) * volume
                  return (
                    <motion.g key={k.label} initial={false} animate={{ opacity: index === null || index === i ? 1 : 0.5, x: x(i) }} transition={morph}>
                      <motion.line stroke={color} strokeWidth="1.25" x1="0" x2="0" initial={false} animate={{ y1: y(k.high), y2: y(k.low) }} transition={morph} />
                      <motion.rect rx="1.5" stroke={color} strokeWidth="1.25" fill={up ? 'var(--surface)' : color} initial={false} animate={{ x: -body / 2, width: body, y: y(Math.max(k.open, k.close)), height: Math.max(1, Math.abs(y(k.open) - y(k.close))) }} transition={morph} />
                      <motion.rect className={m.volume} rx="1.5" fill={color} initial={false} animate={{ x: -body / 2, width: body, y: floor - bar, height: bar }} transition={morph} />
                    </motion.g>
                  )
                })}
              </g>
              <motion.g initial={false} animate={{ y: y(head.close) }} transition={move} pointerEvents="none" aria-hidden="true">
                <line className={s.cross} x1="0" x2={width - axis} strokeDasharray="3 4" />
                <rect className={s.tag} x={width - axis + 2} y="-11" width={axis - 2} height="22" rx="6" />
                <text className={s.tagText} x={width - axis / 2 + 1} dy="0.32em" textAnchor="middle">{head.close.toFixed(2)}</text>
              </motion.g>
              {index !== null && (
                <motion.g initial={{ x: tagX(index) }} animate={{ x: tagX(index) }} transition={move} pointerEvents="none" aria-hidden="true">
                  <rect className={s.tag} x="-28" y={height - 21} width="56" height="21" rx="6" />
                  <text className={s.tagText} y={height - 10.5} dy="0.32em" textAnchor="middle">{shown[index].label}</text>
                </motion.g>
              )}
            </svg>
          )}
        </div>
        <DataTable caption={title} head={['Day', 'Open', 'High', 'Low', 'Close', 'Volume']} rows={shown.map((k) => [k.label, k.open, k.high, k.low, k.close, k.volume])} />
      </figure>
      <p className={m.key}>
        <span><i className={m.rose} aria-hidden="true" />Hollow candles rose</span>
        <span><i className={m.fell} aria-hidden="true" />Filled candles fell</span>
      </p>
      <span className={m.spoken} role="status">{keyboard && inspected ? `${inspected.label}: open ${money(inspected.open)}, high ${money(inspected.high)}, low ${money(inspected.low)}, close ${money(inspected.close)}` : ''}</span>
    </ChartCard>
  )
}
