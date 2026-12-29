'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { WaterfallChart } from './waterfall-chart'

/** The chart on its own with sample data. */
export function WaterfallChartDemo() {
  return (
    <ChartDemo label="Recurring revenue" note="Sample figures">
      {({ loading, empty }) => <WaterfallChart loading={loading} {...(empty ? { periods: {} } : {})} />}
    </ChartDemo>
  )
}
