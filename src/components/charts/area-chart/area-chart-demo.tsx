'use client'
import { useState } from 'react'
import { CalendarDays } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { chartStyles as cs } from '../core/chart'
import { AreaChart } from './area-chart'
import d from './area-chart-demo.module.css'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/* One workspace, two metrics. Partner referrals pick up in autumn; organic search carries the spring. */
const datasets: Record<string, { label: string; series: { name: string; values: number[] }[] }> = {
  signups: {
    label: 'signups',
    series: [
      { name: 'Organic search', values: [208, 224, 215, 246, 262, 288, 274, 301, 322, 348, 361, 389] },
      { name: 'Partner referral', values: [120, 132, 148, 141, 165, 182, 175, 198, 215, 232, 248, 266] },
      { name: 'Direct', values: [310, 335, 328, 362, 385, 410, 398, 432, 455, 478, 492, 518] },
    ],
  },
  upgrades: {
    label: 'upgrades',
    series: [
      { name: 'Organic search', values: [51, 56, 53, 62, 68, 75, 71, 82, 88, 95, 99, 108] },
      { name: 'Partner referral', values: [34, 39, 42, 45, 52, 58, 55, 64, 69, 74, 79, 85] },
      { name: 'Direct', values: [88, 92, 96, 104, 118, 122, 119, 131, 138, 146, 152, 161] },
    ],
  },
}

/** The reference state: a growth report in an analytics panel. The metric switch morphs every fill; the legend, crosshair, pinning and drag zoom all work. */
export function AreaChartDemo() {
  const [metric, setMetric] = useState('signups')
  const data = datasets[metric] ?? datasets.signups
  const total = data.series.flatMap((sr) => sr.values).reduce((a, b) => a + b, 0)
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Signups by channel report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Growth</span>
            <span className={d.sub}>Tidepool workspace</span>
          </div>
          <span className={d.headMeta}><CalendarDays size={iconSize.sm} aria-hidden="true" />Jan to Dec 2025</span>
        </header>
        <div className={d.body}>
          <AreaChart
            labels={months}
            series={data.series}
            stacked
            title={`${data.label} by channel, 2025`}
            heading={
              <p className={cs.readout}>
                <span className={cs.figureValue}>{total.toLocaleString('en-US')}</span>
                <span className={cs.muted}>{data.label} this year</span>
              </p>
            }
            actions={<SegmentedControl label="Metric" value={metric} onValueChange={setMetric} options={[{ value: 'signups', label: 'Signups' }, { value: 'upgrades', label: 'Upgrades' }]} />}
          />
        </div>
        <footer className={d.foot}>
          <span>Stacked by channel</span>
          <span data-push="">Drag across the plot to zoom a range</span>
        </footer>
      </section>
      <p className={d.muted}>Sample report. Numbers are invented; filtering, pinning and zooming are real.</p>
    </div>
  )
}
