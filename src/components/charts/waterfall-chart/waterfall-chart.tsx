'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { compact } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { chartStyles as s, DataTable, useWidth } from '../core/chart'
import { linear, niceTicks } from '../core/scale'

export type Bridge = Record<string, { start: number; steps: { label: string; delta: number }[] }>
const sample: Bridge = {
  Month: { start: 120, steps: [{ label: 'New', delta: 34 }, { label: 'Expansion', delta: 12 }, { label: 'Contraction', delta: -8 }, { label: 'Churn', delta: -15 }] },
  Quarter: { start: 90, steps: [{ label: 'New', delta: 78 }, { label: 'Expansion', delta: 31 }, { label: 'Contraction', delta: -19 }, { label: 'Churn', delta: -37 }] },
}

/** A bridge from a starting value to an ending value; bars float and morph between periods. */
export function WaterfallChart({ periods = sample, height = 240, title = 'Recurring revenue bridge', onSelect }: { periods?: Bridge; height?: number; title?: string; onSelect?: (label: string) => void }) {
  const [ref, width] = useWidth()
  const [period, setPeriod] = useState(Object.keys(periods)[0])
  const [active, setActive] = useState('')
  const data = periods[period]
  let run = data.start
  const bars = [{ label: 'Start', from: 0, to: data.start, delta: data.start }, ...data.steps.map((st) => ({ label: st.label, from: run, to: (run += st.delta), delta: st.delta })), { label: 'End', from: 0, to: run, delta: run }]
  const ticks = niceTicks(0, Math.max(...bars.map((b) => Math.max(b.from, b.to))))
  const y = linear(0, ticks[ticks.length - 1], height - 22, 16)
  const slot = (width - 40) / bars.length
  return (
    <figure className={s.figure}>
      <SegmentedControl label="Period" value={period} onValueChange={setPeriod} options={Object.keys(periods).map((k) => ({ value: k, label: k }))} />
      <div ref={ref} className={s.plot}>
        <svg className={s.svg} viewBox={`0 0 ${width} ${height}`} role="group" aria-label={title}>
          {ticks.map((t) => <g key={t}><line className={s.grid} x1="36" x2={width} y1={y(t)} y2={y(t)} /><text className={s.axis} x="30" y={y(t)} dy="0.32em" textAnchor="end">{compact(t)}</text></g>)}
          {bars.map((b, i) => {
            const total = i === 0 || i === bars.length - 1
            const left = 40 + slot * i + slot * 0.18
            return (
              <g key={b.label} tabIndex={0} role="button" aria-label={`${!total && b.delta > 0 ? '+' : ''}${total ? b.to : b.delta} ${slot < 56 ? b.label.slice(0, 4) : b.label}`} aria-pressed={active === b.label} onClick={() => { setActive(b.label); onSelect?.(b.label) }} onKeyDown={(e) => e.key === 'Enter' && setActive(b.label)}>
                <motion.rect rx="4" fill={total ? 'var(--series-1)' : b.delta >= 0 ? 'var(--success)' : 'var(--danger)'} initial={{ x: left, width: slot * 0.64, y: y(0), height: 0 }} animate={{ x: left, width: slot * 0.64, y: y(Math.max(b.from, b.to)), height: Math.abs(y(b.from) - y(b.to)), opacity: active && active !== b.label ? 0.45 : 1 }} transition={transitions.chart} />
                <motion.text className={s.label} textAnchor="middle" initial={false} animate={{ x: left + slot * 0.32, y: y(Math.max(b.from, b.to)) - 4 }} transition={transitions.chart}>{!total && b.delta > 0 ? '+' : ''}{total ? b.to : b.delta}</motion.text>
                {' '}
                <text className={s.axis} x={left + slot * 0.32} y={height - 6} textAnchor="middle">{slot < 56 ? b.label.slice(0, 4) : b.label}</text>
              </g>
            )
          })}
        </svg>
      </div>
      <DataTable caption={title} head={['Step', 'Change', 'Total']} rows={bars.map((b) => [b.label, b.delta, b.to])} />
    </figure>
  )
}
