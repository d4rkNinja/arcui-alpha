'use client'
import { Panel } from '../../components/kit/kit'
import { SmallMultiplesChart } from '../../components/charts/small-multiples-chart/small-multiples-chart'
import { StatRow } from '../dashboards/stat-row'

/** Headline totals over a sortable trellis of regional trends. */
export function RegionalMultiples() {
  return (
    <Panel title="Regional performance">
      <StatRow stats={[{ label: 'Regions up', value: 5 }, { label: 'Regions flat', value: 1 }]} />
      <SmallMultiplesChart />
    </Panel>
  )
}
