'use client'
import { CartesianCard, type CartesianCardProps } from './scatter-chart-card'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const latency = [
  { name: 'API', values: [182, 176, 188, 179, 192, 204, 246, 231, 205, 196, 184, 172] },
  { name: 'Web', values: [224, 216, 232, 221, 238, 252, 291, 274, 248, 233, 225, 214] },
  { name: 'Workers', values: [128, 134, 141, 136, 149, 156, 194, 183, 162, 151, 139, 131] },
]
const milliseconds = (v: number) => `${Math.round(v)} ms`

/** Points per category in a card: a headline that follows the crosshair, a range switch, legend filtering and pinning. */
export function ScatterChart({ labels = months, series = latency, title = 'Response time', detail = series === latency ? 'Median by service' : undefined, summary = 'average', goodDirection = series === latency ? 'down' : 'up', format = series === latency ? milliseconds : undefined, ...rest }: Partial<CartesianCardProps>) {
  return <CartesianCard {...rest} labels={labels} title={title} detail={detail} summary={summary} goodDirection={goodDirection} format={format} series={series.map((s) => ({ ...s, type: 'scatter' }))} />
}

export { ScatterChartDemo } from './scatter-chart-demo'
