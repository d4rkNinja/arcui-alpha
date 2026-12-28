'use client'
import { Clock } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { HeatmapChart } from './heatmap-chart'
import d from './heatmap-chart-demo.module.css'

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const hours = ['8h', '10h', '12h', '14h', '16h', '18h']

/* The reading room fills at lunch on weekdays, Saturday morning is the busiest stretch, and Sunday stays quiet. */
const visits = [
  [12, 34, 61, 55, 38, 16],
  [10, 31, 58, 52, 41, 14],
  [14, 36, 64, 57, 35, 18],
  [11, 33, 59, 61, 44, 20],
  [15, 38, 66, 54, 30, 12],
  [22, 58, 72, 48, 26, 8],
  [9, 24, 31, 22, 12, 4],
]

/** The reference state: a weekly rhythm panel. Cells select, arrow keys walk the grid and the intensity scale filters. */
export function HeatmapChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Reading room rhythm">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Reading room rhythm</span>
            <span className={d.sub}>Carnegie annex, visits per hour</span>
          </div>
          <span className={d.headMeta}><Clock size={iconSize.sm} aria-hidden="true" />Open 8h to 20h</span>
        </header>
        <div className={d.body}>
          <HeatmapChart rows={days} columns={hours} values={visits} title="Visits" />
        </div>
        <footer className={d.foot}>
          <span>Saturday 10h to 12h is the peak</span>
          <span data-push="">Use the scale to isolate one band</span>
        </footer>
      </section>
      <p className={d.muted}>Sample counts. The selection, keyboard grid and band filter are real.</p>
    </div>
  )
}
