'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { chartStyles as s, DataTable, Legend, useHidden } from '../core/chart'
import { arc, seriesColor } from '../core/scale'

export type Ring = { name: string; value: number; max: number }
const sample: Ring[] = [{ name: 'Storage', value: 72, max: 100 }, { name: 'Bandwidth', value: 45, max: 100 }, { name: 'Seats', value: 18, max: 20 }]

/** Concentric radial bars, each against its own maximum, with legend filtering. */
export function RadialChart({ rings = sample, title = 'Plan usage' }: { rings?: Ring[]; title?: string }) {
  const { hidden, toggle } = useHidden()
  const [active, setActive] = useState<string | null>(null)
  const shown = rings.filter((r) => !hidden.includes(r.name))
  const focus = shown.find((r) => r.name === active)
  return (
    <figure className={s.figure}>
      <Legend items={rings.map((r, i) => ({ name: r.name, color: seriesColor(i) }))} hidden={hidden} onToggle={toggle} />
      <svg viewBox="0 0 200 200" role="group" aria-label={title} style={{ width: '100%', maxWidth: 'var(--width-popover)', alignSelf: 'center' }}>
        {rings.map((r, i) => {
          if (hidden.includes(r.name)) return null
          const radius = 90 - i * 18
          return (
            <g key={r.name} tabIndex={0} role="img" aria-label={`${r.name}: ${r.value} of ${r.max}`} onPointerEnter={() => setActive(r.name)} onFocus={() => setActive(r.name)} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}>
              <circle cx="100" cy="100" r={radius} fill="none" stroke="var(--surface-muted)" strokeWidth="12" />
              <motion.circle cx="100" cy="100" r={radius} fill="none" stroke={seriesColor(i)} strokeWidth={active === r.name ? 15 : 12} strokeLinecap="round" transform="rotate(-90 100 100)" initial={{ pathLength: 0 }} animate={{ pathLength: Math.min(1, r.value / r.max) }} transition={transitions.chart} />
            </g>
          )
        })}
        <text x="100" y="104" textAnchor="middle" className={s.label}>{focus ? `${Math.round((focus.value / focus.max) * 100)}%` : `${shown.length} metrics`}</text>
      </svg>
      <DataTable caption={title} head={['Metric', 'Value', 'Maximum']} rows={rings.map((r) => [r.name, r.value, r.max])} />
    </figure>
  )
}

/** Half-circle gauge segments for a single score. */
export function RadialGauge({ value = 68, label = 'Health score' }: { value?: number; label?: string }) {
  const tone = value >= 70 ? 'var(--success)' : value >= 40 ? 'var(--warning)' : 'var(--danger)'
  return (
    <svg viewBox="0 0 200 110" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100} style={{ width: '100%', maxWidth: 'var(--width-popover)' }}>
      <path d={arc(100, 100, 90, 74, 0.75, 1.25)} fill="var(--surface-muted)" />
      <motion.path fill={tone} initial={{ d: arc(100, 100, 90, 74, 0.75, 0.751) }} animate={{ d: arc(100, 100, 90, 74, 0.75, 0.75 + Math.max(0.001, value / 200)) }} transition={transitions.chart} />
      <text x="100" y="96" textAnchor="middle" fill="var(--foreground)" style={{ font: 'var(--weight-medium) var(--text-4xl) var(--font-display)' }}>{value}</text>
    </svg>
  )
}
