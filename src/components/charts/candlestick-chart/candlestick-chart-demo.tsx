'use client'
import { CandlestickChart } from './candlestick-chart'
import d from './candlestick-chart-demo.module.css'

/** The reference state: the chart inside a named report panel, with sample data labelled as sample. */
export function CandlestickChartDemo() {
  return (
    <div className={d.demo} data-house="">
      <section className={d.panel} aria-label="Daily price report">
        <header className={d.head}>
          <div className={d.titles}>
            <span className={d.title}>Daily price and volume</span>
            <span className={d.sub}>Sample instrument</span>
          </div>
          <span className={d.headMeta}>60 sample days</span>
        </header>
        <div className={d.body}>
          <CandlestickChart />
        </div>
        <footer className={d.foot}>
          <span>Hollow candles rose, filled candles fell</span>
          <span data-push="">Point at a day or use the arrow keys</span>
        </footer>
      </section>
      <p className={d.muted}>Sample prices, invented. The range switch and day inspection are real.</p>
    </div>
  )
}
