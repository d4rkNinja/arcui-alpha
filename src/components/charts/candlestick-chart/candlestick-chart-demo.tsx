'use client'
import { ChartDemo } from '../radial-chart/radial-chart-card'
import { CandlestickChart } from './candlestick-chart'

/** The price card with its loading and empty states one click away. */
export function CandlestickChartDemo() {
  return (
    <ChartDemo label="Candlestick chart" note="Sample prices">
      {({ loading, empty }) => <CandlestickChart loading={loading} data={empty ? [] : undefined} />}
    </ChartDemo>
  )
}
