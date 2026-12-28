'use client'
import { TimelineChart } from './timeline-chart'
import d from './timeline-chart-demo.module.css'

/** The reference state: the chart inside a named report panel, with sample data labelled as sample. */
export function TimelineChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Launch plan report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Launch plan</span>
            <span className={d.sub}>Tidepool workspace</span>
          </div>
          <span className={d.headMeta}>Week 8 of 16</span>
        </header>
        <div className={d.body}>
          <TimelineChart />
        </div>
        <footer className={d.foot}>
          <span>The darker part of a bar is done</span>
          <span data-push="">Use the legend to hide a group</span>
        </footer>
      </section>
      <p className={d.muted}>Sample plan. Tasks are invented; zoom and group filtering are real.</p>
    </div>
  )
}
