'use client'
import { WaterfallChart } from './waterfall-chart'
import d from './waterfall-chart-demo.module.css'

/** The reference state: the chart inside a named report panel, with sample data labelled as sample. */
export function WaterfallChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Recurring revenue report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Recurring revenue</span>
            <span className={d.sub}>Tidepool workspace</span>
          </div>
          <span className={d.headMeta}>Sample figures</span>
        </header>
        <div className={d.body}>
          <WaterfallChart />
        </div>
        <footer className={d.foot}>
          <span>Green adds, red takes away</span>
          <span data-push="">Point at a bar to read the change</span>
        </footer>
      </section>
      <p className={d.muted}>Sample report. Numbers are invented; the period switch is real.</p>
    </div>
  )
}
