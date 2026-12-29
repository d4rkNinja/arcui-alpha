'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { RunTimeline } from './run-timeline'

/** A finished run with sample data. Press play to replay it. */
export function RunTimelineDemo() {
  return (
    <ChartDemo label="Agent run" note="Sample run, simulated">
      {({ loading, empty }) => <RunTimeline autoPlay={false} speed={4} loading={loading} {...(empty ? { spans: [], handoffs: [] } : {})} />}
    </ChartDemo>
  )
}
