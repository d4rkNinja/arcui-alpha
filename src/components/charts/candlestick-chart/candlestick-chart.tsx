'use client'
import { motion } from 'motion/react'
import { useState, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { chartStyles as s, DataTable, Tooltip, useWidth } from '../core/chart'
import { linear, niceTicks } from '../core/scale'

export type Candle = { label: string; open: number; high: number; low: number; close: number; volume: number }
const r = seeded(5)
let price = 120
const sample: Candle[] = Array.from({ length: 60 }, (_, i) => {
  const open = price
  const close = Math.round((open + (r() - 0.47) * 8) * 100) / 100
  price = close
  return { label: `D${i + 1}`, open, close, high: Math.round((Math.max(open, close) + r() * 4) * 100) / 100, low: Math.round((Math.min(open, close) - r() * 4) * 100) / 100, volume: Math.round(200 + r() * 800) }
})

/** Financial candles with volume, a range selector and a crosshair. Rising candles are hollow, so colour is not the only cue. */
export function CandlestickChart({ data = sample, height = 260, title = 'Sample instrument price' }: { data?: Candle[]; height?: number; title?: string }) {
  const [ref, width] = useWidth()
  const [range, setRange] = useState('30')
  const [at, setAt] = useState<number | null>(null)
  const shown = data.slice(-Number(range))
  const ticks = niceTicks(Math.min(...shown.map((c) => c.low)), Math.max(...shown.map((c) => c.high)))
  const y = linear(ticks[0], ticks[ticks.length - 1], height - 60, 8)
  const slot = (width - 44) / shown.length
  const x = (i: number) => 40 + slot * (i + 0.5)
  const maxVol = Math.max(...shown.map((c) => c.volume))
  const key = (e: KeyboardEvent) => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); setAt(clamp((at ?? shown.length) + d, 0, shown.length - 1)) } }
  const c = at !== null ? shown[at] : null
  return (
    <figure className={s.figure}>
      <SegmentedControl label="Range" value={range} onValueChange={(v) => { setRange(v); setAt(null) }} options={['15', '30', '60'].map((v) => ({ value: v, label: `${v} days` }))} />
      <div ref={ref} className={s.plot}>
        <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} role="application" aria-label={`${title}. Arrow keys inspect days.`} tabIndex={0} onKeyDown={key} onPointerLeave={() => setAt(null)} onPointerMove={(e) => { const b = e.currentTarget.getBoundingClientRect(); setAt(clamp(Math.floor((((e.clientX - b.left) / (b.width || width)) * width - 40) / slot), 0, shown.length - 1)) }}>
          {ticks.map((t) => <motion.g key={t} initial={false} animate={{ y: y(t) }} transition={transitions.chart}><line className={s.grid} x1="40" x2={width} /><text className={s.axis} x="34" dy="0.32em" textAnchor="end">{t}</text></motion.g>)}
          {shown.map((k, i) => {
            const up = k.close >= k.open
            const color = up ? 'var(--success)' : 'var(--danger)'
            return (
              <g key={k.label}>
                <motion.line stroke={color} initial={{ x1: x(i), x2: x(i), y1: y(k.open), y2: y(k.open) }} animate={{ x1: x(i), x2: x(i), y1: y(k.high), y2: y(k.low) }} transition={transitions.chart} />
                <motion.rect stroke={color} fill={up ? 'var(--surface)' : color} initial={{ x: x(i) - slot * 0.3, width: slot * 0.6, y: y(k.open), height: 0 }} animate={{ x: x(i) - slot * 0.3, width: slot * 0.6, y: y(Math.max(k.open, k.close)), height: Math.max(1, Math.abs(y(k.open) - y(k.close))) }} transition={transitions.chart} />
                <motion.rect fill={color} opacity="0.35" initial={false} animate={{ x: x(i) - slot * 0.3, width: slot * 0.6, height: (k.volume / maxVol) * 44, y: height - (k.volume / maxVol) * 44 }} transition={transitions.chart} />
              </g>
            )
          })}
          {at !== null && <motion.line className={s.cross} y1="0" y2={height} initial={false} animate={{ x1: x(at), x2: x(at) }} transition={transitions.press} />}
        </svg>
        <Tooltip show={!!c} x={at === null ? 0 : x(at)} width={width}>{c && <><strong>{c.label}</strong><div>Open {c.open.toFixed(2)}</div><div>High {c.high.toFixed(2)}</div><div>Low {c.low.toFixed(2)}</div><div>Close {c.close.toFixed(2)}</div><div>Volume {c.volume}</div></>}</Tooltip>
      </div>
      <DataTable caption={title} head={['Day', 'Open', 'High', 'Low', 'Close', 'Volume']} rows={shown.map((k) => [k.label, k.open, k.high, k.low, k.close, k.volume])} />
    </figure>
  )
}
