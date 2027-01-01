'use client'
import { motion } from 'motion/react'
import { BlockState, type BlockStatus } from './stat-row-state'
import { item, list } from '../../design-system/motion/presets'
import { InlineCounter, Pill } from '../../components/kit/kit'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import s from './stat-row.module.css'

export type Stat = {
  label: string
  value: number
  prefix?: string
  suffix?: string
  /** Signed change in percent. */
  change?: number
  /** Which direction is good news. Churn, cost and latency are better going down. */
  goodWhen?: 'up' | 'down'
  /** Earlier values, oldest first. Draws a line that can be scrubbed with a pointer or the arrow keys. */
  trend?: number[]
  /** One name per trend point, such as a month. */
  trendLabels?: string[]
}

export interface StatRowProps {
  /** The figures, left to right. The default is sample data. */
  stats?: Stat[]
  /** What each change is measured against. Pass an empty string to show the change alone. */
  period?: string
  /** Hold one skeleton card per figure while they are fetched. */
  loading?: boolean
  /** Which data state to show. `loading` holds one skeleton per figure. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']
const sample: Stat[] = [
  { label: 'Revenue', value: 48200, prefix: '$', change: 12, trend: [34100, 36800, 36200, 40900, 43000, 48200], trendLabels: MONTHS },
  { label: 'Active users', value: 1840, change: 6, trend: [1510, 1580, 1660, 1640, 1736, 1840], trendLabels: MONTHS },
  { label: 'Churn', value: 2, suffix: '%', change: -1, goodWhen: 'down', trend: [3.6, 3.2, 3.3, 2.7, 2.4, 2], trendLabels: MONTHS },
]

const format = (stat: Stat, value: number) => `${stat.prefix ?? ''}${value.toLocaleString('en-US')}${stat.suffix ?? ''}`
const signed = (change: number) => `${change < 0 ? '\u2212' : '+'}${Math.abs(change)}%`
/** Colour follows whether the change is welcome, not its sign. */
const welcome = (stat: Stat) => (stat.change ?? 0) >= 0 === (stat.goodWhen !== 'down')

/** A row of headline numbers on one surface, each with its signed change and a line you can scrub to read earlier values. */
export function StatRow({ stats = sample, period = 'vs last month', loading: fetching = false, status = 'ready', onRetry }: StatRowProps) {
  const loading = fetching || status === 'loading'
  return (
    <section className={s.root} aria-label="Key figures" aria-busy={loading || undefined}>
      <BlockState status={status === 'loading' ? 'ready' : status} blank={stats.length === 0} onRetry={onRetry} subject="key figures" className={s.data} emptyTitle="No figures yet" emptyDescription="Totals appear after the first day of activity.">
      <motion.ul className={s.row} data-plain={stats.every((stat) => !stat.trend || stat.trend.length < 2) || undefined} variants={list} initial="hidden" animate="shown">
        {stats.map((stat) => (
          <motion.li key={stat.label} variants={item} className={s.cell}>
            <Skeleton loading={loading} lines={3} label={`Loading ${stat.label}`}>
              {stat.trend && stat.trend.length > 1 ? (
                <Sparkline
                  size="lg"
                  label={stat.label}
                  value={format(stat, stat.value)}
                  change={stat.change === undefined ? undefined : signed(stat.change)}
                  tone={stat.change === undefined || welcome(stat) ? 'accent' : 'danger'}
                  data={stat.trend}
                  labels={stat.trendLabels}
                  formatValue={(value) => format(stat, value)}
                  width={320}
                  height={64}
                />
              ) : (
                <div className={s.plain}>
                  <span className={s.label}>{stat.label}</span>
                  <span className={s.figure}>
                    <span className={s.value}><InlineCounter value={stat.value} decimals={String(stat.value).split('.')[1]?.length ?? 0} prefix={stat.prefix} suffix={stat.suffix} /></span>
                    {stat.change !== undefined && <Pill tone={welcome(stat) ? 'success' : 'danger'}>{signed(stat.change)}</Pill>}
                  </span>
                </div>
              )}
            </Skeleton>
          </motion.li>
        ))}
      </motion.ul>
      {period && stats.some((stat) => stat.change !== undefined) && <p className={s.note}>Change {period}</p>}
      </BlockState>
    </section>
  )
}
