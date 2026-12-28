'use client'
import { StackedBarChart } from './stacked-bar-chart'
import d from './stacked-bar-chart-demo.module.css'

/** The reference state: the chart inside a named report panel, with sample data labelled as sample. */
export function StackedBarChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Orders by channel report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Orders by channel</span>
            <span className={d.sub}>Tidepool workspace</span>
          </div>
          <span className={d.headMeta}>Jan to Dec</span>
        </header>
        <div className={d.body}>
          <StackedBarChart title="Orders" />
        </div>
        <footer className={d.foot}>
          <span>Split by channel</span>
          <span data-push="">Switch to grouped to compare channels</span>
        </footer>
      </section>
      <p className={d.muted}>Sample report. Numbers are invented; the layout switch is real.</p>
    </div>
  )
}
