'use client'
import { useState } from 'react'
import { Gauge } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { chartStyles as cs } from '../core/chart'
import { ScatterChart } from './scatter-chart'
import d from './scatter-chart-demo.module.css'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/* One platform, three services. Latency spikes during the July migration; failed jobs climb in the autumn release crunch. */
const datasets: Record<string, { label: string; unit: string; series: { name: string; values: number[] }[] }> = {
  latency: {
    label: 'median latency',
    unit: 'ms',
    series: [
      { name: 'api', values: [62, 58, 65, 61, 66, 70, 88, 82, 71, 68, 64, 60] },
      { name: 'web', values: [74, 71, 78, 73, 79, 84, 96, 91, 82, 77, 74, 70] },
      { name: 'worker', values: [48, 51, 55, 52, 58, 61, 76, 72, 63, 59, 54, 50] },
    ],
  },
  failures: {
    label: 'failed jobs',
    unit: 'jobs',
    series: [
      { name: 'api', values: [9, 7, 8, 6, 8, 10, 14, 11, 12, 16, 18, 13] },
      { name: 'web', values: [5, 6, 5, 7, 8, 7, 9, 8, 10, 12, 14, 11] },
      { name: 'worker', values: [12, 10, 13, 11, 14, 15, 19, 16, 18, 23, 25, 20] },
    ],
  },
}

/** The reference state: service health in an operations panel. The metric switch morphs every point, and pinning compares services month by month. */
export function ScatterChartDemo() {
  const [metric, setMetric] = useState('latency')
  const data = datasets[metric] ?? datasets.latency
  const latest = Math.round(data.series.reduce((sum, sr) => sum + (sr.values[sr.values.length - 1] ?? 0), 0) / data.series.length)
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Service health report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Service health</span>
            <span className={d.sub}>Tidepool platform, monthly samples</span>
          </div>
          <span className={d.headMeta}><Gauge size={iconSize.sm} aria-hidden="true" />July migration marked the peak</span>
        </header>
        <div className={d.body}>
          <ScatterChart
            labels={months}
            series={data.series}
            title={`${data.label} by service, 2025`}
            format={(v) => String(Math.round(v))}
            heading={
              <p className={cs.readout}>
                <span className={cs.figureValue}>{latest}</span>
                <span className={cs.muted}>{data.unit} across services in Dec</span>
              </p>
            }
            actions={<SegmentedControl label="Metric" value={metric} onValueChange={setMetric} options={[{ value: 'latency', label: 'Latency' }, { value: 'failures', label: 'Failures' }]} />}
          />
        </div>
        <footer className={d.foot}>
          <span>{metric === 'latency' ? 'Milliseconds, median per month' : 'Failed jobs per month'}</span>
          <span data-push="">Pin a month to compare services</span>
        </footer>
      </section>
      <p className={d.muted}>Sample telemetry. Measurements are invented; filtering, pinning and zooming are real.</p>
    </div>
  )
}
