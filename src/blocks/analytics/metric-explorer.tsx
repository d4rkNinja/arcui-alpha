'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Panel, Grid } from '../../components/kit/kit'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { CartesianChart } from '../../components/charts/core/cartesian'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { months, sampleSeries } from '../../components/charts/core/sample'

const metrics = [{ name: 'Visitors', series: sampleSeries[0].values }, { name: 'Signups', series: sampleSeries[1].values }, { name: 'Orders', series: sampleSeries[2].values }]

/** KPI cards that select which metric the chart morphs to, over a chosen range. */
export function MetricExplorer() {
  const [active, setActive] = useState(0)
  const [range, setRange] = useState('12')
  const n = Number(range)
  return (
    <Panel title="Metrics" actions={<SegmentedControl label="Range" value={range} onValueChange={setRange} options={[{ value: '6', label: '6M' }, { value: '12', label: '12M' }]} />}>
      <Grid min="8rem">
        {metrics.map((m, i) => (
          <button key={m.name} type="button" className={kit.choice} aria-pressed={active === i} onClick={() => setActive(i)} style={{ position: 'relative' }}>
            {active === i && <motion.span layoutId="metric-ring" transition={transitions.layout} aria-hidden="true" style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', boxShadow: 'inset 0 0 0 2px var(--accent)' }} />}
            <span><span className={kit.muted} style={{ display: 'block' }}>{m.name}</span><span className={kit.title}><AnimatedCounter value={m.series.slice(-n).reduce((a, b) => a + b, 0)} /></span></span>
          </button>
        ))}
      </Grid>
      <CartesianChart title={metrics[active].name} labels={months.slice(-n)} series={[{ name: metrics[active].name, values: metrics[active].series.slice(-n), type: 'area' }]} />
    </Panel>
  )
}
