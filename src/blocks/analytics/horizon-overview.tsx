'use client'
import { useState } from 'react'
import { Panel } from '../../components/kit/kit'
import { HorizonChart } from '../../components/charts/horizon-chart/horizon-chart'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { seeded, clamp } from '../../utilities/cx'

const names = ['eu-west', 'eu-north', 'us-east', 'us-west', 'ap-south', 'ap-east', 'sa-east', 'af-south', 'me-central', 'us-central']
const series = names.map((name, k) => { const r = seeded(k * 13 + 5); let v = 35; return { name, values: Array.from({ length: 60 }, () => (v = clamp(v + (r() - 0.5) * 22, 0, 100))) } })

/** Many daily series in compact folded rows, sortable by name, peak or latest. */
export function HorizonOverview() {
  const [sort, setSort] = useState('name')
  const sorted = [...series].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : sort === 'peak' ? Math.max(...b.values) - Math.max(...a.values) : b.values[59] - a.values[59]))
  return (
    <Panel title="Fleet load" description="Darker bands mean higher load" actions={<SegmentedControl label="Sort" value={sort} onValueChange={setSort} options={['name', 'peak', 'latest'].map((s) => ({ value: s, label: s }))} />}>
      <HorizonChart series={sorted} title="Fleet load by region" />
    </Panel>
  )
}
