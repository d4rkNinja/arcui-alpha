'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { HorizonChart } from './horizon-chart'

/** A day of service load with the loading and empty states one click away. */
export function HorizonChartDemo() {
  return (
    <ChartDemo label="Horizon chart">
      {({ loading, empty }) => <HorizonChart loading={loading} series={empty ? [] : undefined} />}
    </ChartDemo>
  )
}
