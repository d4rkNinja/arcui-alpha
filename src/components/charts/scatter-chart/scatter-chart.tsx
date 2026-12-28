'use client'
import { CartesianChart, type CartesianProps } from '../core/cartesian'
import { months, sampleSeries } from '../core/sample'

/** Points per category with hover, keyboard inspection and selection. */
export function ScatterChart({ labels = months, series = sampleSeries, title = 'Samples by month', ...rest }: Partial<CartesianProps>) {
  return <CartesianChart {...rest} labels={labels} title={title} series={series.map((s) => ({ ...s, type: 'scatter' }))} />
}

export { ScatterChartDemo } from './scatter-chart-demo'
