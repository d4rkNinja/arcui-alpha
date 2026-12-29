'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { SwarmPlot } from './swarm-plot'

/** The chart on its own with sample data. */
export function SwarmPlotDemo() {
  return (
    <ChartDemo label="Support tickets" note="Sample tickets">
      {({ loading, empty }) => <SwarmPlot loading={loading} {...(empty ? { items: [] } : {})} />}
    </ChartDemo>
  )
}
