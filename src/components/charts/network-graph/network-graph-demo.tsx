'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartCard, ChartDemo } from '../radial-chart/radial-chart-card'
import { NetworkGraph, type GraphNode } from './network-graph'

/* Each window scales the same topology by its own traffic: node name, x, y, group, then requests per second per window. */
const rows: [string, number, number, number, number, number, number][] = [
  ['Gateway', 200, 98, 0, 1240, 1180, 960],
  ['Auth', 92, 34, 0, 610, 590, 470],
  ['Orders', 306, 34, 1, 420, 405, 330],
  ['Search', 86, 154, 1, 380, 350, 290],
  ['Billing', 318, 154, 1, 160, 150, 120],
  ['Database', 200, 224, 2, 1480, 1390, 1130],
  ['Queue', 330, 224, 3, 220, 240, 180],
  ['Mailer', 70, 224, 3, 90, 84, 66],
]
const windows = [
  { id: '5m', label: '5 min', span: 'the last 5 minutes', previous: 1150 },
  { id: '1h', label: '1 hour', span: 'the last hour', previous: 1204 },
  { id: '24h', label: '24 hours', span: 'the last 24 hours', previous: 902 },
]

/** A service map in a chart card: the window switch updates the traffic, the legend hides a layer and nodes drag. */
export function NetworkGraphDemo() {
  const [range, setRange] = useState('5m')
  const index = Math.max(0, windows.findIndex((w) => w.id === range))
  const nodes: GraphNode[] = rows.map(([id, x, y, group, ...values]) => ({ id, x, y, group, value: values[index] }))
  return (
    <ChartDemo label="Network graph" note="Sample topology">
      {({ loading, empty }) => (
        <ChartCard title="Service map" detail={`Production requests, ${windows[index].span}`} actions={<SegmentedControl label="Window" value={range} onValueChange={setRange} options={windows.map((w) => ({ value: w.id, label: w.label }))} />}>
          <NetworkGraph loading={loading} nodes={empty ? [] : nodes} groups={['Edge', 'Core', 'Data', 'Workers']} previous={windows[index].previous} />
        </ChartCard>
      )}
    </ChartDemo>
  )
}
