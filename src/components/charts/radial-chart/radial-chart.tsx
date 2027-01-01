'use client'
import { motion } from 'motion/react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { stagger } from '../../../design-system/tokens/tokens'
import { InlineCounter } from '../../kit/kit'
import { ChartState, chartStyles as s, DataTable, useHidden } from '../core/chart'
import { arc, seriesColor } from '../core/scale'
import { ChartCard, ChartHeadline } from './radial-chart-card'
import m from './radial-chart.module.css'

export type Ring = {
  name: string
  value: number
  max: number
  /** The value one period earlier. Gives the headline its change. */
  previous?: number
  /** Unit after the amounts, such as "GB" or "seats". */
  unit?: string
}
const sample: Ring[] = [
  { name: 'Storage', value: 720, max: 1000, previous: 640, unit: 'GB' },
  { name: 'Build minutes', value: 4100, max: 10000, previous: 5300, unit: 'min' },
  { name: 'Seats', value: 18, max: 20, previous: 16, unit: 'seats' },
]

const share = (value: number, max: number) => Math.round((value / (max || 1)) * 100)
const grouped = new Intl.NumberFormat('en-US')

export interface RadialChartProps {
  /** One ring per quota, outermost first. Four at most read well. */
  rings?: Ring[]
  /** Card title. */
  title?: string
  /** One quiet line under the title. */
  detail?: string
  /** A period switch or another control beside the title. */
  actions?: ReactNode
  loading?: boolean
  emptyLabel?: string
  /** Extra class on the card. */
  className?: string
}

/** Concentric radial bars, each against its own maximum. The headline reads the fullest one; rows hide and focus rings. */
export function RadialChart({ rings = sample, title = 'Plan usage', detail = 'Against the limits of your plan', actions, loading = false, emptyLabel = 'Nothing is being metered', className }: RadialChartProps) {
  const { hidden, toggle } = useHidden()
  const [active, setActive] = useState<string | null>(null)
  const reduced = useReducedMotion()
  const shown = rings.filter((r) => !hidden.includes(r.name))
  const focus = shown.find((r) => r.name === active)
  const fullest = [...shown].sort((a, b) => share(b.value, b.max) - share(a.value, a.max))[0]
  const read = focus ?? fullest
  const empty = !rings.length
  const points = read?.previous === undefined ? null : share(read.value, read.max) - share(read.previous, read.max)

  return (
    <ChartCard title={title} detail={detail} actions={actions} className={className}>
      <ChartHeadline
        loading={loading}
        empty={empty}
        value={read ? share(read.value, read.max) : 0}
        suffix="%"
        goodDirection="down"
        change={points === null ? null : { change: points, text: `${points > 0 ? '+' : ''}${points} pts` }}
        caption={read ? `${read.name}${focus ? '' : ', your fullest limit'}${points === null ? '' : '. Change since the last cycle'}` : 'Every ring is hidden'}
      />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={224} shape="ring" message={emptyLabel} /> : (
        <div className={m.layout} onPointerLeave={(e) => e.pointerType === 'mouse' && setActive(null)}>
          <div className={m.dial}>
            <svg viewBox="0 0 200 200" role="group" aria-label={title}>
              {rings.map((r, i) => {
                // Up to four rings keep their full weight; more share the same band, so none collapses into the figure.
                const step = Math.min(18, 54 / Math.max(1, rings.length - 1))
                const radius = 91 - i * step
                const weight = { strokeWidth: (step * 14) / 18 }
                const off = hidden.includes(r.name)
                const length = off ? 0 : Math.min(1, r.value / (r.max || 1))
                return (
                  <g key={r.name} className={m.ring} data-dim={(focus && focus !== r) || undefined} role="img" aria-label={`${r.name}: ${r.value} of ${r.max}`} onPointerEnter={() => !off && setActive(r.name)} onPointerDown={() => !off && setActive(r.name)}>
                    <circle className={m.track} cx="100" cy="100" r={radius} style={weight} />
                    <motion.circle className={m.arc} cx="100" cy="100" r={radius} stroke={seriesColor(i)} style={weight} transform="rotate(-90 100 100)" initial={{ pathLength: reduced ? length : 0, opacity: length ? 1 : 0 }} animate={{ pathLength: length, opacity: length ? 1 : 0 }} transition={reduced ? { duration: 0 } : { ...transitions.chart, delay: active ? 0 : i * stagger.line }} />
                  </g>
                )
              })}
            </svg>
            <div className={m.center} aria-hidden="true">
              {read ? (
                <>
                  <span className={m.centerValue}><InlineCounter value={Math.max(0, read.max - read.value)} /></span>
                  <span className={m.centerLabel}>{read.unit ?? read.name} left</span>
                </>
              ) : <span className={m.centerLabel}>All hidden</span>}
            </div>
          </div>
          <ul className={m.list} aria-label="Legend">
            {rings.map((r, i) => (
              <li key={r.name}>
                <button type="button" className={m.item} style={{ '--series': seriesColor(i) } as CSSProperties} aria-pressed={!hidden.includes(r.name)} data-on={active === r.name || undefined} onClick={() => toggle(r.name)} onPointerEnter={(e) => e.pointerType !== 'touch' && setActive(r.name)} onFocus={(e) => e.currentTarget.matches(':focus-visible') && setActive(r.name)} onBlur={() => setActive(null)}>
                  <span className={s.swatch} aria-hidden="true" />
                  <span className={m.name}>{r.name}</span>
                  <span className={m.figure}>{share(r.value, r.max)}%</span>
                  <span className={m.left}>{grouped.format(r.value)} of {grouped.format(r.max)} {r.unit}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <DataTable caption={title} head={['Metric', 'Value', 'Maximum']} rows={rings.map((r) => [r.name, r.value, r.max])} />
    </ChartCard>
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
