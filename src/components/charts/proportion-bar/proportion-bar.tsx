'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { chartStyles as s, Legend, useHidden } from '../core/chart'
import { seriesColor } from '../core/scale'

const sample = [{ name: 'Compute', value: 52 }, { name: 'Storage', value: 24 }, { name: 'Network', value: 16 }, { name: 'Other', value: 8 }]

/** One bar split into shares; toggle segments and the rest reflow to 100%. */
export function ProportionBar({ parts = sample, title = 'Cost share' }: { parts?: { name: string; value: number }[]; title?: string }) {
  const { hidden, toggle } = useHidden()
  const [focus, setFocus] = useState('')
  const total = parts.filter((p) => !hidden.includes(p.name)).reduce((a, p) => a + p.value, 0) || 1
  const current = parts.find((p) => p.name === focus && !hidden.includes(p.name))
  return (
    <figure className={s.figure}>
      <div role="group" aria-label={title} style={{ display: 'flex', height: 'var(--space-12)', borderRadius: 'var(--radius-control)', overflow: 'hidden', background: 'var(--surface-muted)' }}>
        {parts.map((p, i) => {
          const share = hidden.includes(p.name) ? 0 : (p.value / total) * 100
          return <motion.button key={p.name} type="button" aria-label={`${p.name}: ${Math.round(share)}%`} disabled={!share} initial={{ width: 0 }} animate={{ width: `${share}%`, opacity: focus && focus !== p.name ? 0.5 : 1 }} transition={transitions.chart} onPointerEnter={() => setFocus(p.name)} onPointerLeave={() => setFocus('')} onFocus={() => setFocus(p.name)} onBlur={() => setFocus('')} style={{ padding: 0, border: 0, minWidth: 0, background: seriesColor(i), cursor: 'pointer' }} />
        })}
      </div>
      <figcaption role="status">{current ? `${current.name}: ${current.value} (${Math.round((current.value / total) * 100)}%)` : `Total ${total}`}</figcaption>
      <Legend items={parts.map((p, i) => ({ name: p.name, color: seriesColor(i) }))} hidden={hidden} onToggle={toggle} />
    </figure>
  )
}
