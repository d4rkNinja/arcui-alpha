'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { RadarChart } from './radar-chart'

/** The chart on its own with sample data. */
export function RadarChartDemo() {
  return (
    <ChartDemo label="Team scorecard" note="Sample data, scores out of 100">
      {({ loading, empty }) => <RadarChart loading={loading} {...(empty ? { axes: [] } : {})} />}
    </ChartDemo>
  )
}
