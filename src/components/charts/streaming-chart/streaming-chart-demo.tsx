'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { StreamingChart } from './streaming-chart'

/** The chart on its own with a simulated feed. */
export function StreamingChartDemo() {
  return (
    <ChartDemo label="API latency" note="Simulated feed">
      {({ loading, empty }) => <StreamingChart loading={loading} {...(empty ? { points: [] } : {})} />}
    </ChartDemo>
  )
}
