'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { StackedBarChart } from './stacked-bar-chart'

/** The chart on its own with sample data. */
export function StackedBarChartDemo() {
  return (
    <ChartDemo label="Orders" note="Sample orders">
      {({ loading, empty }) => <StackedBarChart loading={loading} {...(empty ? { labels: [], series: [] } : {})} />}
    </ChartDemo>
  )
}
