'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { CartesianChart, type CartesianProps } from '../core/cartesian'
import { months, sampleSeries } from '../core/sample'

/** Stacked or grouped bars; bars glide between the two layouts. */
export function StackedBarChart({ labels = months, series = sampleSeries, title = 'Orders by channel', stacked = true, ...rest }: Partial<CartesianProps>) {
  const [mode, setMode] = useState(stacked ? 'stacked' : 'grouped')
  return (
    <>
      <SegmentedControl label="Layout" value={mode} onValueChange={setMode} options={[{ value: 'stacked', label: 'Stacked' }, { value: 'grouped', label: 'Grouped' }]} />
      <CartesianChart {...rest} labels={labels} title={title} stacked={mode === 'stacked'} series={series.map((s) => ({ ...s, type: 'bar' }))} />
    </>
  )
}
