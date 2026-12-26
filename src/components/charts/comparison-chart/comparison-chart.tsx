'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { CartesianChart } from '../core/cartesian'
import { ChartSync } from '../core/chart'
import { months, sampleSeries } from '../core/sample'
import type { Series } from '../core/cartesian'

/** Current against previous, absolute or indexed to the first point, with synchronised crosshairs. */
export function ComparisonChart({ labels = months, current = sampleSeries[0], previous = sampleSeries[1] }: { labels?: string[]; current?: Series; previous?: Series }) {
  const [mode, setMode] = useState('value')
  const shape = (s: Series): Series => (mode === 'index' ? { ...s, values: s.values.map((v) => Math.round((v / (s.values[0] || 1)) * 100)) } : s)
  const delta = current.values.map((v, i) => v - previous.values[i])
  return (
    <ChartSync>
      <SegmentedControl label="Scale" value={mode} onValueChange={setMode} options={[{ value: 'value', label: 'Values' }, { value: 'index', label: 'Indexed to 100' }]} />
      <CartesianChart title="Current and previous period" labels={labels} series={[shape(current), { ...shape(previous), dashed: true }]} />
      <CartesianChart title="Difference" height={120} labels={labels} series={[{ name: 'Difference', values: delta, type: 'bar', color: 'var(--series-4)' }]} />
    </ChartSync>
  )
}
