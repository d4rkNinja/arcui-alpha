'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { chartStyles as s } from '../core/chart'

export type Stage = { name: string; value: number }
const sample: Record<string, Stage[]> = {
  Desktop: [{ name: 'Visited', value: 4200 }, { name: 'Signed up', value: 1680 }, { name: 'Activated', value: 960 }, { name: 'Paid', value: 310 }],
  Mobile: [{ name: 'Visited', value: 5100 }, { name: 'Signed up', value: 1220 }, { name: 'Activated', value: 480 }, { name: 'Paid', value: 120 }],
}

/** Conversion funnel with drop-off at every step; widths are proportional to the first stage. */
export function FunnelChart({ segments = sample, title = 'Conversion funnel' }: { segments?: Record<string, Stage[]>; title?: string }) {
  const [segment, setSegment] = useState(Object.keys(segments)[0])
  const stages = segments[segment]
  const first = stages[0]?.value || 1
  return (
    <figure className={s.figure}>
      <SegmentedControl label="Segment" value={segment} onValueChange={setSegment} options={Object.keys(segments).map((k) => ({ value: k, label: k }))} />
      <ol aria-label={title} style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
        {stages.map((st, i) => (
          <li key={st.name}>
            {i > 0 && <span style={{ display: 'block', textAlign: 'center', color: 'var(--text-muted)' }}>{Math.round((1 - st.value / (stages[i - 1].value || 1)) * 100)}% drop-off</span>}
            <div style={{ position: 'relative', height: 'var(--space-10)' }}>
              <motion.span aria-hidden="true" initial={{ scaleX: 0 }} animate={{ scaleX: st.value / first }} transition={transitions.chart} style={{ position: 'absolute', inset: 0, borderRadius: 'var(--radius-control)', background: 'color-mix(in oklab, var(--series-1) 25%, var(--surface))' }} />
              <span style={{ position: 'relative', display: 'grid', placeItems: 'center', height: '100%' }}>{st.name}: {st.value.toLocaleString('en-US')} ({Math.round((st.value / first) * 100)}%)</span>
            </div>
          </li>
        ))}
      </ol>
    </figure>
  )
}
