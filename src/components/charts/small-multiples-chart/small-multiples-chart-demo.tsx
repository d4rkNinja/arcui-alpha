'use client'
import { CalendarDays } from 'lucide-react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { SmallMultiplesChart } from './small-multiples-chart'
import d from './small-multiples-chart-demo.module.css'

/** The reference state: a weekly sales pulse in a retail panel. One cursor reads every tile, while sorting and scale switching reshape the trellis. */
export function SmallMultiplesChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Regional sales pulse">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Sales pulse</span>
            <span className={d.sub}>Northwind retail group</span>
          </div>
          <span className={d.headMeta}><CalendarDays size={iconSize.sm} aria-hidden="true" />Sixteen weekly points</span>
        </header>
        <div className={d.body}>
          <SmallMultiplesChart />
        </div>
        <footer className={d.foot}>
          <span>Online ends highest; Asia ends lowest</span>
          <span data-push="">Move across one panel to read them all</span>
        </footer>
      </section>
      <p className={d.muted}>Sample sales. Counts are invented; shared scale, sorting and the synchronised cursor are real.</p>
    </div>
  )
}
