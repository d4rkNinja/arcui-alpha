'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { SmallMultiplesChart } from './small-multiples-chart'

/** The chart on its own with sample data. */
export function SmallMultiplesChartDemo() {
  return (
    <ChartDemo label="Weekly active teams" note="Sample counts">
      {({ loading, empty }) => <SmallMultiplesChart loading={loading} {...(empty ? { panels: [] } : {})} />}
    </ChartDemo>
  )
}
