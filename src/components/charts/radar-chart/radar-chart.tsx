'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { chartStyles as s, DataTable, Legend, useHidden } from '../core/chart'
import { polar, seriesColor } from '../core/scale'

const axesSample = ['Speed', 'Quality', 'Cost', 'Reach', 'Support']
const sample = [{ name: 'Current', values: [72, 85, 55, 64, 90] }, { name: 'Target', values: [85, 88, 75, 80, 85] }]

/** Profiles on one web; hover an axis to compare values in place. */
export function RadarChart({ axes = axesSample, series = sample, max = 100, title = 'Capability profile' }: { axes?: string[]; series?: { name: string; values: number[] }[]; max?: number; title?: string }) {
  const { hidden, toggle } = useHidden()
  const [axis, setAxis] = useState<number | null>(null)
  const ring = (values: number[]) => `M${values.map((v, i) => polar(130, 110, (v / max) * 84, i / axes.length).join(',')).join('L')}Z`
  return (
    <figure className={s.figure}>
      <Legend items={series.map((x, i) => ({ name: x.name, color: seriesColor(i) }))} hidden={hidden} onToggle={toggle} />
      <svg viewBox="0 0 260 220" role="group" aria-label={title} style={{ width: '100%', maxWidth: 'var(--width-panel)', alignSelf: 'center' }}>
        {[0.25, 0.5, 0.75, 1].map((k) => <path key={k} d={ring(axes.map(() => max * k))} fill="none" stroke="var(--border)" />)}
        {series.map((x, i) => !hidden.includes(x.name) && <motion.path key={x.name} fill={seriesColor(i)} fillOpacity="0.12" stroke={seriesColor(i)} strokeWidth="2" initial={{ d: ring(axes.map(() => 0)) }} animate={{ d: ring(x.values) }} transition={transitions.chart} />)}
        {axes.map((name, i) => {
          const [x, y] = polar(130, 110, 100, i / axes.length)
          return <text key={name} tabIndex={0} role="button" aria-label={`${name}: ${series.map((v) => `${v.name} ${v.values[i]}`).join(', ')}`} className={s.label} x={x} y={y} textAnchor="middle" dy="0.32em" onPointerEnter={() => setAxis(i)} onFocus={() => setAxis(i)} style={{ fontWeight: axis === i ? 500 : 400, cursor: 'pointer' }}>{name}</text>
        })}
      </svg>
      <figcaption role="status">{axis === null ? 'Hover or focus an axis to compare' : `${axes[axis]}: ${series.map((v) => `${v.name} ${v.values[axis]}`).join(', ')}`}</figcaption>
      <DataTable caption={title} head={['Axis', ...series.map((x) => x.name)]} rows={axes.map((a, i) => [a, ...series.map((x) => x.values[i])])} />
    </figure>
  )
}
