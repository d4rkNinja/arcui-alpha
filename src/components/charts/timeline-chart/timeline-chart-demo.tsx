'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { TimelineChart } from './timeline-chart'

/** The chart on its own with sample data. */
export function TimelineChartDemo() {
  return (
    <ChartDemo label="Launch plan" note="Sample tasks. The solid part of a bar is done.">
      {({ loading, empty }) => <TimelineChart loading={loading} {...(empty ? { tasks: [] } : {})} />}
    </ChartDemo>
  )
}
