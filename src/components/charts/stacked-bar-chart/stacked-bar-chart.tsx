'use client'
import { useState } from 'react'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import type { CartesianProps } from '../core/cartesian'
import { CartesianCard, type CartesianCardProps } from '../scatter-chart/scatter-chart-card'

export { StackedBarChartDemo } from './stacked-bar-chart-demo'

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const orders = [
  { name: 'Online store', values: [820, 860, 910, 980, 1040, 1010, 1090, 1180, 1250, 1320, 1480, 1610] },
  { name: 'Marketplace', values: [410, 430, 470, 450, 520, 560, 540, 600, 640, 690, 760, 830] },
  { name: 'In person', values: [260, 240, 290, 320, 350, 380, 400, 390, 420, 410, 470, 540] },
]

/** Stacked or grouped bars in a card: bars glide between the layouts and the headline totals the month under the pointer. */
export function StackedBarChart({ labels = months, series = orders, title = 'Orders', detail = series === orders ? 'By sales channel' : undefined, stacked = true, ...rest }: Partial<CartesianProps & CartesianCardProps>) {
  const [mode, setMode] = useState(stacked ? 'stacked' : 'grouped')
  return (
    <CartesianCard
      {...rest}
      labels={labels}
      title={title}
      detail={detail}
      stacked={mode === 'stacked'}
      series={series.map((sr) => ({ ...sr, type: 'bar' }))}
      foot={<SegmentedControl label="Layout" value={mode} onValueChange={setMode} options={[{ value: 'stacked', label: 'Stacked' }, { value: 'grouped', label: 'Grouped' }]} />}
    />
  )
}
