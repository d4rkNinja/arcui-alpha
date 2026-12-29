'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { ComparisonChart } from './comparison-chart'

/** Two years of revenue with the loading and empty states one click away. */
export function ComparisonChartDemo() {
  return (
    <ChartDemo label="Comparison chart">
      {({ loading, empty }) => <ComparisonChart loading={loading} labels={empty ? [] : undefined} />}
    </ChartDemo>
  )
}
