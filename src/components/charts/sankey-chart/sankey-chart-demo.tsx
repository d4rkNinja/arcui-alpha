'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { SankeyChart } from './sankey-chart'

/** The chart on its own with sample data. */
export function SankeyChartDemo() {
  return (
    <ChartDemo label="Support ticket flow" note="Sample tickets">
      {({ loading, empty }) => <SankeyChart loading={loading} {...(empty ? { datasets: [] } : {})} />}
    </ChartDemo>
  )
}
