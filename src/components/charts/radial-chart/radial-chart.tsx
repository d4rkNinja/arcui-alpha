'use client'
import { motion } from 'motion/react'
import { useState, type CSSProperties } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { ChartState, chartStyles as s, DataTable, useHidden } from '../core/chart'
import { arc, seriesColor } from '../core/scale'
import m from './radial-chart.module.css'

export type Ring = { name: string; value: number; max: number }
const sample: Ring[] = [{ name: 'Storage', value: 72, max: 100 }, { name: 'Bandwidth', value: 45, max: 100 }, { name: 'Seats', value: 18, max: 20 }]

const share = (r: Ring) => Math.round((r.value / (r.max || 1)) * 100)

/** Concentric radial bars, each against its own maximum. The legend shows what is left of each and hides rings on demand. */
export function RadialChart({ rings = sample, title = 'Plan usage', loading = false, emptyLabel = 'Nothing is being metered' }: { rings?: Ring[]; title?: string; loading?: boolean; emptyLabel?: string }) {
  const { hidden, toggle } = useHidden()
  const [active, setActive] = useState<string | null>(null)
  const reduced = useReducedMotion()
  const shown = rings.filter((r) => !hidden.includes(r.name))
  const focus = shown.find((r) => r.name === active)
  const fullest = [...shown].sort((a, b) => share(b) - share(a))[0]
  const center = focus ?? fullest
  if (loading || !rings.length) return <figure className={s.figure} aria-busy={loading || undefined}><ChartState state={loading ? 'loading' : 'empty'} height={208} shape="ring" message={emptyLabel} /></figure>
  return (
    <figure className={s.figure}>
      <div className={m.layout}>
        <svg className={m.dial} viewBox="0 0 200 200" role="group" aria-label={title} onPointerLeave={() => setActive(null)}>
          {rings.map((r, i) => {
            if (hidden.includes(r.name)) return null
            const radius = 92 - i * 16
            return (
              <g key={r.name} className={m.ring} tabIndex={0} role="img" aria-label={`${r.name}: ${r.value} of ${r.max}`} opacity={focus && focus !== r ? 0.32 : 1} onPointerEnter={() => setActive(r.name)} onFocus={() => setActive(r.name)} onBlur={() => setActive(null)}>
                <circle className={m.track} cx="100" cy="100" r={radius} strokeWidth="12" />
                <motion.circle cx="100" cy="100" r={radius} fill="none" stroke={seriesColor(i)} strokeWidth="12" strokeLinecap="round" transform="rotate(-90 100 100)" initial={{ pathLength: reduced ? Math.min(1, r.value / r.max) : 0 }} animate={{ pathLength: Math.min(1, r.value / r.max) }} transition={reduced ? { duration: 0 } : { ...transitions.chart, delay: i * stagger.line }} />
              </g>
            )
          })}
          {center && <><text className={m.center} x="100" y="102" textAnchor="middle">{share(center)}%</text><text className={s.axis} x="100" y="118" textAnchor="middle">{center.name}</text></>}
          {!center && <text className={s.axis} x="100" y="104" textAnchor="middle">All hidden</text>}
        </svg>
        <ul className={m.list} aria-label="Legend" onPointerLeave={() => setActive(null)}>
          {rings.map((r, i) => (
            <li key={r.name}>
              <button type="button" className={m.item} style={{ '--series': seriesColor(i) } as CSSProperties} aria-pressed={!hidden.includes(r.name)} data-on={active === r.name || undefined} onClick={() => toggle(r.name)} onPointerEnter={() => setActive(r.name)} onFocus={() => setActive(r.name)} onBlur={() => setActive(null)}>
                <span className={m.swatch} aria-hidden="true" />
                <span className={m.name}>{r.name}</span>
                <span className={m.figure}>{share(r)}%</span>
                <span className={m.left}>{r.value} of {r.max}, {Math.max(0, r.max - r.value)} left</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <DataTable caption={title} head={['Metric', 'Value', 'Maximum']} rows={rings.map((r) => [r.name, r.value, r.max])} />
    </figure>
  )
}

/** Half-circle gauge segments for a single score. */
export function RadialGauge({ value = 68, label = 'Health score' }: { value?: number; label?: string }) {
  const reduced = useReducedMotion()
  const tone = value >= 70 ? 'var(--success)' : value >= 40 ? 'var(--warning)' : 'var(--danger)'
  const end = 0.75 + Math.max(0.001, value / 200)
  return (
    <svg className={m.gauge} viewBox="0 0 200 110" role="meter" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <path d={arc(100, 100, 90, 74, 0.75, 1.25)} fill="var(--surface-muted)" />
      <motion.path fill={tone} initial={{ d: arc(100, 100, 90, 74, 0.75, reduced ? end : 0.751) }} animate={{ d: arc(100, 100, 90, 74, 0.75, end) }} transition={reduced ? { duration: 0 } : transitions.chart} />
      <text className={m.value} x="100" y="96" textAnchor="middle">{value}</text>
    </svg>
  )
}

export { RadialChartDemo } from './radial-chart-demo'
