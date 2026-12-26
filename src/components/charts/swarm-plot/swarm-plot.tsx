'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Slider } from '../../inputs/slider/slider'
import { chartStyles as s, useWidth } from '../core/chart'
import { linear, niceTicks } from '../core/scale'

export type Item = { name: string; values: Record<string, number> }
const r = seeded(41)
const sample: Item[] = Array.from({ length: 90 }, (_, i) => ({ name: `Item ${i + 1}`, values: { Latency: Math.round(40 + r() * r() * 400), Score: Math.round(30 + r() * 70) } }))

/** Greedy dot packing: each dot takes the nearest free offset from the centre line. */
export function pack(xs: number[], radius: number): number[] {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0])
  const placed: [number, number][] = []
  const ys = new Array<number>(xs.length).fill(0)
  for (const [x, i] of order) {
    const near = placed.filter((p) => Math.abs(p[0] - x) < radius * 2)
    for (let k = 0; ; k++) {
      const y = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * radius
      if (near.every((p) => (p[0] - x) ** 2 + (p[1] - y) ** 2 >= (radius * 2) ** 2 - 0.01)) { placed.push([x, y]); ys[i] = y; break }
    }
  }
  return ys
}

/** Every item as a dot without overlap; dots flow when the metric changes and a range selects. */
export function SwarmPlot({ items = sample, height = 200, title = 'Distribution' }: { items?: Item[]; height?: number; title?: string }) {
  const [ref, width] = useWidth()
  const metrics = Object.keys(items[0].values)
  const [metric, setMetric] = useState(metrics[0])
  const [range, setRange] = useState<[number, number]>([0, 100])
  const values = items.map((i) => i.values[metric])
  const ticks = niceTicks(Math.min(...values), Math.max(...values), 5)
  const x = linear(ticks[0], ticks[ticks.length - 1], 12, width - 12)
  const ys = pack(values.map(x), 4)
  const span = ticks[ticks.length - 1] - ticks[0]
  const [lo, hi] = range.map((v) => ticks[0] + (v / 100) * span)
  const selected = values.filter((v) => v >= lo && v <= hi).length
  return (
    <figure className={s.figure}>
      <SegmentedControl label="Metric" value={metric} onValueChange={setMetric} options={metrics.map((m) => ({ value: m, label: m }))} />
      <div ref={ref} className={s.plot}>
        <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${title}: ${items.length} items by ${metric}`}>
          {ticks.map((t) => <g key={t}><line className={s.grid} x1={x(t)} x2={x(t)} y1="0" y2={height - 18} /><text className={s.axis} x={x(t)} y={height - 4} textAnchor="middle">{t}</text></g>)}
          {items.map((it, i) => <motion.circle key={it.name} r="3.5" fill="var(--series-1)" initial={{ cx: x(values[i]), cy: (height - 18) / 2, opacity: 0 }} animate={{ cx: x(values[i]), cy: (height - 18) / 2 + ys[i], opacity: values[i] >= lo && values[i] <= hi ? 1 : 0.2 }} transition={transitions.chart}><title>{`${it.name}: ${values[i]}`}</title></motion.circle>)}
        </svg>
      </div>
      <Slider<[number, number]> label="Select range" value={range} onValueChange={setRange} format={(v) => String(Math.round(ticks[0] + (v / 100) * span))} thumbLabels={['From', 'To']} />
      <figcaption role="status">{selected} of {items.length} selected</figcaption>
    </figure>
  )
}
