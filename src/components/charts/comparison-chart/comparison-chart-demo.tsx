'use client'
import { CalendarDays } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { ComparisonChart } from './comparison-chart'
import d from './comparison-chart-demo.module.css'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/* A ferry canteen with a summer peak. This season ran ahead of last season, and the gap widened into autumn. */
const thisYear = { name: 'This year', values: [42, 38, 51, 63, 78, 95, 112, 118, 96, 74, 58, 49] }
const lastYear = { name: 'Last year', values: [38, 35, 44, 55, 70, 85, 98, 103, 84, 66, 51, 44] }

/** The reference state: a seasonal report in an analytics panel. The scale switch, the twin crosshairs and the difference readout all work. */
export function ComparisonChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Table bookings report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Table bookings</span>
            <span className={d.sub}>Northferry Canteen</span>
          </div>
          <span className={d.headMeta}><CalendarDays size={iconSize.sm} aria-hidden="true" />Two seasons, monthly</span>
        </header>
        <div className={d.body}>
          <ComparisonChart labels={months} current={thisYear} previous={lastYear} />
        </div>
        <footer className={d.foot}>
          <span>Hundreds of covers</span>
          <span data-push="">Point at a month to read the gap</span>
        </footer>
      </section>
      <p className={d.muted}>Sample report. Bookings are invented; the comparison is real.</p>
    </div>
  )
}
