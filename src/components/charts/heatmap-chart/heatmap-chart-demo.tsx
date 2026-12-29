'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { HeatmapChart } from './heatmap-chart'

/** A support queue's weekly rhythm with the loading and empty states one click away. */
export function HeatmapChartDemo() {
  return (
    <ChartDemo label="Heatmap chart">
      {({ loading, empty }) => <HeatmapChart loading={loading} values={empty ? [] : undefined} />}
    </ChartDemo>
  )
}
