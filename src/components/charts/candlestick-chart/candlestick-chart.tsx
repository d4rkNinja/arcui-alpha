'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, compact, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartState, chartStyles as s, DataTable, Tooltip, TooltipBody, useWidth } from '../core/chart'
import { linear, niceTicks } from '../core/scale'

export { CandlestickChartDemo } from './candlestick-chart-demo'

export type Candle = { label: string; open: number; high: number; low: number; close: number; volume: number }
const r = seeded(5)
let price = 120
const sample: Candle[] = Array.from({ length: 60 }, (_, i) => {
  const open = price
  const close = Math.round((open + (r() - 0.47) * 8) * 100) / 100
  price = close
  return { label: `D${i + 1}`, open, close, high: Math.round((Math.max(open, close) + r() * 4) * 100) / 100, low: Math.round((Math.min(open, close) - r() * 4) * 100) / 100, volume: Math.round(200 + r() * 800) }
})

const percent = (from: number, to: number) => `${to >= from ? '+' : '−'}${Math.abs(((to - from) / (from || 1)) * 100).toFixed(2)}%`

/** Financial candles with volume, a period change readout, a range selector and a price-tagged crosshair. Rising candles are hollow, so colour is not the only cue. */
export function CandlestickChart({ data = sample, height = 260, title = 'Sample instrument price', loading = false, emptyLabel = 'No trades in this range' }: { data?: Candle[]; height?: number; title?: string; loading?: boolean; emptyLabel?: string }) {
  const [ref, width] = useWidth()
  const reduced = useReducedMotion()
  const [range, setRange] = useState('30')
  const [at, setAt] = useState<number | null>(null)
  const [keyboard, setKeyboard] = useState(false)
  const shown = data.slice(-Number(range))
  const empty = shown.length === 0
  const ticks = niceTicks(Math.min(...shown.map((c) => c.low)), Math.max(...shown.map((c) => c.high)))
  const volume = 40
  const labelsH = 16
  const axis = 44
  const y = linear(ticks[0], ticks[ticks.length - 1], height - volume - labelsH - 8, 8)
  const slot = (width - axis) / Math.max(1, shown.length)
  const x = (i: number) => slot * (i + 0.5)
  const maxVol = Math.max(1, ...shown.map((c) => c.volume))
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (e.key === 'Escape') setAt(null)
    if (d) { e.preventDefault(); setKeyboard(true); setAt(clamp((at ?? shown.length) + d, 0, shown.length - 1)) }
  }
  const c = at !== null ? shown[at] : null
  const head = c ?? shown[shown.length - 1]
  const reference = c ? c.open : (shown[0]?.open ?? 0)
  const travel = reduced || keyboard ? { duration: 0 } : transitions.glide
  const body = Math.min(16, Math.max(1, slot * 0.64))
  // Sparse date labels: the stride grows as slots narrow, so labels never collide at any width.
  const widest = Math.max(3, ...shown.map((k) => k.label.length)) * 5.5 + 12
  const everyL = Math.max(1, Math.ceil(widest / Math.max(1, slot)))

  return (
    <figure className={s.figure} aria-busy={loading || undefined}>
      <div className={s.toolbar}>
        <p className={s.readout}>
          {head && !loading && (
            <>
              <span className={s.figureValue}>{head.close.toFixed(2)}</span>
              <span className={s.delta} data-tone={head.close >= reference ? 'up' : 'down'}>{percent(reference, head.close)}</span>
              <span className={s.muted}>{c ? `${c.label}, open to close` : `last ${shown.length} days`}</span>
            </>
          )}
        </p>
        <SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v); setAt(null) }} options={['15', '30', '60'].map((v) => ({ value: v, label: `${v} days` }))} />
      </div>
      <div ref={ref} className={s.plot}>
        {loading ? <ChartState state="loading" height={height} shape="bars" /> : empty ? <ChartState state="empty" height={height} message={emptyLabel} /> : (
          <>
            <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} role="application" aria-label={`${title}. Arrow keys inspect days.`} tabIndex={0} onKeyDown={key} onBlur={() => setAt(null)}
              onPointerLeave={() => setAt(null)}
              onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setKeyboard(false); setAt(clamp(Math.floor((((e.clientX - b.left) / (b.width || width)) * width) / slot), 0, shown.length - 1)) }}>
              {ticks.map((t) => (
                // The last-price pill owns the axis gutter, so a tick that would collide with it steps aside.
                <motion.g key={t} initial={false} animate={{ y: y(t) }} transition={transitions.chart}>
                  <line className={s.grid} x1="0" x2={width - axis} />
                  {head && Math.abs(y(t) - y(head.close)) > 11 && <text className={s.axis} x={width} dy="0.32em" textAnchor="end">{t}</text>}
                </motion.g>
              ))}
              {shown.map((k, i) => i % everyL !== 0 ? null : (
                <text key={k.label} className={s.axis} x={clamp(x(i), k.label.length * 3 + 2, width - axis - k.label.length * 3)} y={height - 4} textAnchor="middle">{k.label}</text>
              ))}
              <motion.rect className={s.band} rx="4" y="0" height={height - labelsH} width={slot} initial={false} animate={{ x: x(at ?? shown.length - 1) - slot / 2, opacity: at === null ? 0 : 1 }} transition={travel} />
              <g className={s.wipe} key={range}>
                {shown.map((k, i) => {
                  const up = k.close >= k.open
                  const color = up ? 'var(--success)' : 'var(--danger)'
                  return (
                    <g key={k.label}>
                      <line stroke={color} x1={x(i)} x2={x(i)} y1={y(k.high)} y2={y(k.low)} />
                      <rect rx="1" stroke={color} fill={up ? 'var(--surface)' : color} x={x(i) - body / 2} width={body} y={y(Math.max(k.open, k.close))} height={Math.max(1, Math.abs(y(k.open) - y(k.close)))} />
                      <rect rx="1" fill={color} opacity={at === i ? 0.8 : 0.32} x={x(i) - body / 2} width={body} height={(k.volume / maxVol) * volume} y={height - labelsH - (k.volume / maxVol) * volume} />
                    </g>
                  )
                })}
              </g>
              {head && (
                <motion.g initial={false} animate={{ y: y(head.close) }} transition={travel} pointerEvents="none" aria-hidden="true">
                  <line className={s.cross} x1="0" x2={width - axis} strokeDasharray="3 3" />
                  <rect className={s.tag} x={width - axis + 2} y="-9" width={axis - 2} height="18" rx="4" />
                  <text className={s.tagText} x={width - axis / 2 + 1} dy="0.32em" textAnchor="middle">{head.close.toFixed(1)}</text>
                </motion.g>
              )}
            </svg>
            <Tooltip show={!!c} x={at === null ? 0 : x(at)} width={width} instant={keyboard}>
              {c && <TooltipBody title={c.label} aside={percent(c.open, c.close)} rows={[{ name: 'Open', value: c.open.toFixed(2) }, { name: 'High', value: c.high.toFixed(2) }, { name: 'Low', value: c.low.toFixed(2) }, { name: 'Close', value: c.close.toFixed(2) }, { name: 'Volume', value: compact(c.volume) }]} />}
            </Tooltip>
          </>
        )}
      </div>
      <DataTable caption={title} head={['Day', 'Open', 'High', 'Low', 'Close', 'Volume']} rows={shown.map((k) => [k.label, k.open, k.high, k.low, k.close, k.volume])} />
    </figure>
  )
}
