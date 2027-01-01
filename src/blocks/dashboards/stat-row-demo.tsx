'use client'
import { useState } from 'react'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { StatRow, type Stat } from './stat-row'
import s from './stat-row-demo.module.css'

const MONTHS = ['Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']
const PERIODS: Record<'aug' | 'sep', Stat[]> = {
  aug: [
    { label: 'Revenue', value: 43000, prefix: '$', change: 5, trend: [31200, 34100, 36800, 36200, 40900, 43000], trendLabels: MONTHS.slice(0, 6) },
    { label: 'Active users', value: 1736, change: 6, trend: [1440, 1510, 1580, 1660, 1640, 1736], trendLabels: MONTHS.slice(0, 6) },
    { label: 'Churn', value: 2.4, suffix: '%', change: -11, goodWhen: 'down', trend: [3.9, 3.6, 3.2, 3.3, 2.7, 2.4], trendLabels: MONTHS.slice(0, 6) },
  ],
  sep: [
    { label: 'Revenue', value: 48200, prefix: '$', change: 12, trend: [34100, 36800, 36200, 40900, 43000, 48200], trendLabels: MONTHS.slice(1) },
    { label: 'Active users', value: 1840, change: 6, trend: [1510, 1580, 1660, 1640, 1736, 1840], trendLabels: MONTHS.slice(1) },
    { label: 'Churn', value: 2.6, suffix: '%', change: 8, goodWhen: 'down', trend: [3.6, 3.2, 3.3, 2.7, 2.4, 2.6], trendLabels: MONTHS.slice(1) },
  ],
}

/** Sample figures: switching the month rolls the numbers and reshapes each line. */
export function StatRowDemo() {
  const [view, setView] = useState('sep')
  const [month, setMonth] = useState<'aug' | 'sep'>('sep')
  return (
    <div className={s.stage}>
      <StatRow
        stats={PERIODS[month]}
        status={view === 'loading' || view === 'empty' || view === 'error' ? view : 'ready'}
        onRetry={() => setView(month)}
      />
      <SegmentedControl
        label="Sample data"
        value={view}
        onValueChange={(next) => {
          setView(next)
          if (next === 'aug' || next === 'sep') setMonth(next)
        }}
        options={[{ value: 'aug', label: 'August' }, { value: 'sep', label: 'September' }, { value: 'loading', label: 'Loading' }, { value: 'empty', label: 'No data' }, { value: 'error', label: 'Failed' }]}
      />
      <p className={s.note}>Sample figures. Nothing is fetched.</p>
    </div>
  )
}
