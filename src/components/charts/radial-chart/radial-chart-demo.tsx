'use client'
import { HardDrive } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { RadialChart } from './radial-chart'
import d from './radial-chart-demo.module.css'

/** The reference state: a workspace usage panel. The centre follows the meter under the pointer, and legend rows hide rings. */
export function RadialChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Workspace usage report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Workspace usage</span>
            <span className={d.sub}>Tidepool team plan</span>
          </div>
          <span className={d.headMeta}><HardDrive size={iconSize.sm} aria-hidden="true" />Five days left in this cycle</span>
        </header>
        <div className={d.body}>
          <RadialChart />
        </div>
        <footer className={d.foot}>
          <span>Seats are closest to their limit</span>
          <span data-push="">Select a legend row to hide a ring</span>
        </footer>
      </section>
      <p className={d.muted}>Sample usage. Quotas are invented; hiding, focusing and the ring motion are real.</p>
    </div>
  )
}
