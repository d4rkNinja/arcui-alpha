'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { CartesianChart, type Series } from '../core/cartesian'
import { ChartSync, chartStyles as s, useHoverIndex } from '../core/chart'
import { months, sampleSeries } from '../core/sample'

type Props = { labels?: string[]; current?: Series; previous?: Series; loading?: boolean; emptyLabel?: string }

/** Current against previous, absolute or indexed to the first point, with synchronised crosshairs and a live gap readout. */
export function ComparisonChart(props: Props) {
  return (
    <ChartSync>
      <Comparison {...props} />
    </ChartSync>
  )
}

export { ComparisonChartDemo } from './comparison-chart-demo'

function Comparison({ labels = months, current = sampleSeries[0], previous = sampleSeries[1], loading, emptyLabel }: Props) {
  const [mode, setMode] = useState('value')
  const [hover] = useHoverIndex()
  const shape = (sr: Series): Series => (mode === 'index' ? { ...sr, values: sr.values.map((v) => Math.round((v / (sr.values[0] || 1)) * 100)) } : sr)
  const [now, before] = [shape(current), shape(previous)]
  const delta = current.values.map((v, i) => v - previous.values[i])
  const at = hover !== null && hover < now.values.length ? hover : now.values.length - 1
  const gap = (now.values[at] ?? 0) - (before.values[at] ?? 0)
  return (
    <div className={s.figure}>
      <CartesianChart
        title="Current and previous period"
        loading={loading}
        emptyLabel={emptyLabel}
        labels={labels}
        series={[{ ...now, color: now.color ?? 'var(--series-1)' }, { ...before, color: before.color ?? 'var(--series-2)', dashed: true }]}
        heading={loading || !now.values.length ? undefined :
          <p className={s.readout}>
            <span className={s.figureValue}>{now.values[at]}</span>
            <span className={s.delta} data-tone={gap > 0 ? 'up' : gap < 0 ? 'down' : undefined}>{gap > 0 ? '+' : ''}{gap} vs {previous.name}</span>
            <span className={s.muted}>{current.name}, {labels[at]}</span>
          </p>
        }
        actions={<SegmentedControl label="Scale" value={mode} onValueChange={setMode} options={[{ value: 'value', label: 'Values' }, { value: 'index', label: 'Indexed to 100' }]} />}
      />
      <span className={s.muted}>Difference, {current.name} minus {previous.name}</span>
      <CartesianChart title="Difference" loading={loading} emptyLabel={emptyLabel} height={112} labels={labels} series={[{ name: 'Difference', values: delta, type: 'bar', color: 'var(--series-4)' }]} />
    </div>
  )
}
