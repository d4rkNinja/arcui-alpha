'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { ScatterChart } from './scatter-chart'

/** The chart on its own with sample data. */
export function ScatterChartDemo() {
  return (
    <ChartDemo label="Response time" note="Sample telemetry. Click a point to pin its month.">
      {({ loading, empty }) => <ScatterChart loading={loading} {...(empty ? { labels: [], series: [] } : {})} />}
    </ChartDemo>
  )
}
