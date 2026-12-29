'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { RankingRace } from './ranking-race'

/** The chart on its own with sample data. */
export function RankingRaceDemo() {
  return (
    <ChartDemo label="Integration adoption" note="Sample workspaces">
      {({ loading, empty }) => <RankingRace loading={loading} {...(empty ? { items: [] } : {})} />}
    </ChartDemo>
  )
}
