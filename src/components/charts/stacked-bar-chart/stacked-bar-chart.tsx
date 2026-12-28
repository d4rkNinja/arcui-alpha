'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { CartesianChart, type CartesianProps } from '../core/cartesian'
import { chartStyles as s } from '../core/chart'
import { months, sampleSeries } from '../core/sample'

export { StackedBarChartDemo } from './stacked-bar-chart-demo'

/** Stacked or grouped bars; bars glide between the two layouts and the header totals the range. */
export function StackedBarChart({ labels = months, series = sampleSeries, title = 'Orders by channel', stacked = true, format = (v) => v.toLocaleString('en-US'), ...rest }: Partial<CartesianProps>) {
  const [mode, setMode] = useState(stacked ? 'stacked' : 'grouped')
  const total = series.reduce((sum, sr) => sum + sr.values.reduce((a, b) => a + b, 0), 0)
  return (
    <CartesianChart
      {...rest}
      labels={labels}
      title={title}
      format={format}
      stacked={mode === 'stacked'}
      series={series.map((sr) => ({ ...sr, type: 'bar' }))}
      heading={<p className={s.readout}><span className={s.figureValue}>{format(total)}</span><span className={s.muted}>{title}, {labels[0]} to {labels[labels.length - 1]}</span></p>}
      actions={<SegmentedControl label="Layout" value={mode} onValueChange={setMode} options={[{ value: 'stacked', label: 'Stacked' }, { value: 'grouped', label: 'Grouped' }]} />}
    />
  )
}
