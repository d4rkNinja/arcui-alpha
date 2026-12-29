'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { RadialChart, type Ring } from './radial-chart'
import { ChartDemo } from './radial-chart-card'

const periods: Record<string, Ring[] | undefined> = {
  'This cycle': undefined,
  'Last cycle': [
    { name: 'Storage', value: 640, max: 1000, previous: 590, unit: 'GB' },
    { name: 'Build minutes', value: 5300, max: 10000, previous: 4800, unit: 'min' },
    { name: 'Seats', value: 16, max: 20, previous: 15, unit: 'seats' },
  ],
}

/** The chart with a billing cycle switch and sample quotas. */
export function RadialChartDemo() {
  const [period, setPeriod] = useState('This cycle')
  return (
    <ChartDemo label="Plan usage" note="Sample quotas">
      {({ loading, empty }) => (
        <RadialChart
          loading={loading}
          rings={empty ? [] : periods[period]}
          actions={<SegmentedControl label="Billing cycle" value={period} onValueChange={setPeriod} options={Object.keys(periods).map((v) => ({ value: v, label: v }))} />}
        />
      )}
    </ChartDemo>
  )
}
