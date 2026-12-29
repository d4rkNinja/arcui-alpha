'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ChartSync, useHoverIndex } from '../core/chart'
import { ChartCard, ChartDemo, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import { AreaChart } from './area-chart'

/* Every range has twelve points, so the fills morph from one to the next instead of being redrawn. */
const channels = ['Organic search', 'Partner referral', 'Direct']
const ranges = [
  {
    id: 'weeks', label: '12 weeks', span: 'the last 12 weeks', previous: 2236,
    labels: ['Oct 6', 'Oct 13', 'Oct 20', 'Oct 27', 'Nov 3', 'Nov 10', 'Nov 17', 'Nov 24', 'Dec 1', 'Dec 8', 'Dec 15', 'Dec 22'],
    values: [
      [82, 88, 79, 91, 96, 90, 102, 84, 98, 107, 101, 94],
      [54, 61, 58, 66, 63, 72, 69, 57, 74, 78, 81, 70],
      [104, 111, 118, 109, 122, 127, 120, 101, 131, 138, 134, 119],
    ],
  },
  {
    id: 'months', label: '12 months', span: 'the last 12 months', previous: 8410,
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    values: [
      [208, 224, 215, 246, 262, 288, 274, 301, 322, 348, 361, 389],
      [120, 132, 148, 141, 165, 182, 175, 198, 215, 232, 248, 266],
      [310, 335, 328, 362, 385, 410, 398, 432, 455, 478, 492, 518],
    ],
  },
  {
    id: 'years', label: '3 years', span: 'the last 3 years', previous: 13980,
    labels: ['Q1 23', 'Q2 23', 'Q3 23', 'Q4 23', 'Q1 24', 'Q2 24', 'Q3 24', 'Q4 24', 'Q1 25', 'Q2 25', 'Q3 25', 'Q4 25'],
    values: [
      [318, 352, 381, 436, 489, 534, 571, 620, 647, 796, 897, 1098],
      [142, 171, 195, 232, 268, 301, 338, 377, 400, 488, 588, 746],
      [506, 551, 602, 668, 742, 806, 858, 931, 973, 1157, 1285, 1488],
    ],
  },
]

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/** The range total, or the hovered point's total and its change while the crosshair is on the plot. */
function Headline({ range, loading, empty }: { range: (typeof ranges)[number]; loading: boolean; empty: boolean }) {
  const [hover] = useHoverIndex()
  const totals = range.labels.map((_, i) => sum(range.values.map((channel) => channel[i])))
  const at = hover !== null && hover < totals.length ? hover : null
  const value = at === null ? sum(totals) : totals[at]
  const before = at === null ? range.previous : totals[at - 1]
  return (
    <ChartHeadline
      loading={loading}
      empty={empty}
      value={value}
      change={percentChange(value, before)}
      caption={at === null ? `Signups in ${range.span}, against the period before` : `Signups in ${range.labels[at]}${at ? `, against ${range.labels[at - 1]}` : ''}`}
    />
  )
}

/** An acquisition report: the range switch morphs every fill, the headline follows the crosshair and the legend filters. */
export function AreaChartDemo() {
  const [id, setId] = useState('months')
  const range = ranges.find((r) => r.id === id) ?? ranges[1]
  return (
    <ChartDemo label="Area chart">
      {({ loading, empty }) => (
        <ChartSync>
          <ChartCard
            title="Signups by channel"
            detail="New accounts, stacked by where they came from"
            actions={<SegmentedControl label="Range" value={id} onValueChange={setId} options={ranges.map((r) => ({ value: r.id, label: r.label }))} />}
          >
            <Headline range={range} loading={loading} empty={empty} />
            <AreaChart
              labels={empty ? [] : range.labels}
              series={channels.map((name, i) => ({ name, values: empty ? [] : range.values[i] }))}
              loading={loading}
              emptyLabel="No signups in this range"
              stacked
              height={280}
              format={(v) => v.toLocaleString('en-US')}
              title={`Signups by channel, ${range.span}`}
            />
          </ChartCard>
        </ChartSync>
      )}
    </ChartDemo>
  )
}
