'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { RadialHierarchy } from './radial-hierarchy'

/** The chart on its own with sample data. */
export function RadialHierarchyDemo() {
  return (
    <ChartDemo label="Cloud spend" note="Sample spend">
      {({ loading, empty }) => <RadialHierarchy loading={loading} {...(empty ? { datasets: [] } : {})} />}
    </ChartDemo>
  )
}
