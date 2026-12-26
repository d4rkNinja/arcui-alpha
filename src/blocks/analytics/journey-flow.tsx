'use client'
import { useState } from 'react'
import { Panel } from '../../components/kit/kit'
import { SankeyChart, type Flow } from '../../components/charts/sankey-chart/sankey-chart'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const journeys: Record<string, Flow[]> = {
  All: [{ from: 'Search', to: 'Landing', value: 60 }, { from: 'Social', to: 'Landing', value: 30 }, { from: 'Landing', to: 'Signup', value: 50 }, { from: 'Landing', to: 'Exit', value: 40 }, { from: 'Signup', to: 'Paid', value: 20 }, { from: 'Signup', to: 'Trial', value: 30 }],
  Search: [{ from: 'Search', to: 'Landing', value: 60 }, { from: 'Landing', to: 'Signup', value: 38 }, { from: 'Landing', to: 'Exit', value: 22 }, { from: 'Signup', to: 'Paid', value: 16 }, { from: 'Signup', to: 'Trial', value: 22 }],
  Social: [{ from: 'Social', to: 'Landing', value: 30 }, { from: 'Landing', to: 'Signup', value: 12 }, { from: 'Landing', to: 'Exit', value: 18 }, { from: 'Signup', to: 'Paid', value: 4 }, { from: 'Signup', to: 'Trial', value: 8 }],
}

/** User journeys as flows that morph by acquisition channel. */
export function JourneyFlow() {
  const [channel, setChannel] = useState('All')
  return (
    <Panel title="Journeys" actions={<SegmentedControl label="Channel" value={channel} onValueChange={setChannel} options={Object.keys(journeys).map((k) => ({ value: k, label: k }))} />}>
      <SankeyChart flows={journeys[channel]} title={`${channel} journeys`} />
    </Panel>
  )
}
