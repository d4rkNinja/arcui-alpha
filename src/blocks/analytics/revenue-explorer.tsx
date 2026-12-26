'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { kit, Panel, Row, Swap } from '../../components/kit/kit'
import { CartesianChart } from '../../components/charts/core/cartesian'
import { BrushChart } from '../../components/charts/brush-chart/brush-chart'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { months, sampleSeries } from '../../components/charts/core/sample'

const brush = Array.from({ length: 90 }, (_, i) => ({ date: Date.UTC(2026, 0, 1 + i), value: Math.round(400 + i * 4 + Math.sin(i / 5) * 60) }))

/** Revenue by channel plus a brushable daily series with figures that follow the range. */
export function RevenueExplorer() {
  const [range, setRange] = useState('12')
  const n = Number(range)
  const series = sampleSeries.map((s) => ({ ...s, values: s.values.slice(-n) }))
  const total = series.flatMap((s) => s.values).reduce((a, b) => a + b, 0) * 1000
  return (
    <Panel title="Revenue" actions={<SegmentedControl label="Range" value={range} onValueChange={setRange} options={[{ value: '3', label: '3 months' }, { value: '6', label: '6 months' }, { value: '12', label: '1 year' }]} />}>
      <Row><span className={kit.display}><Swap id={total}>{money(total)}</Swap></span></Row>
      <CartesianChart title="Revenue by channel" labels={months.slice(-n)} series={series.map((s) => ({ ...s, type: 'area' }))} stacked format={(v) => `${v}k`} />
      <BrushChart data={brush} label="Daily revenue" />
    </Panel>
  )
}
