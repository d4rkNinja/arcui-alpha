'use client'
import { CartesianChart, type CartesianProps } from '../core/cartesian'
import { months, sampleSeries } from '../core/sample'

/** Filled trend lines with crosshair, legend filtering and drag zoom. */
export function AreaChart({ labels = months, series = sampleSeries, title = 'Revenue and cost by month', ...rest }: Partial<CartesianProps>) {
  return <CartesianChart {...rest} labels={labels} title={title} series={series.map((s) => ({ ...s, type: 'area' }))} />
}

export { AreaChartDemo } from './area-chart-demo'
