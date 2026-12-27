'use client'
import { motion } from 'motion/react'
import { item, list } from '../../design-system/motion/presets'
import { Pill } from '../../components/kit/kit'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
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

const MONTHS = ['Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep']
const sample: Stat[] = [
  { label: 'Revenue', value: 48200, prefix: '$', change: 12, trend: [34100, 36800, 36200, 40900, 43000, 48200], trendLabels: MONTHS },
  { label: 'Active users', value: 1840, change: 6, trend: [1510, 1580, 1660, 1640, 1736, 1840], trendLabels: MONTHS },
  { label: 'Churn', value: 2, suffix: '%', change: -1, goodWhen: 'down', trend: [3.6, 3.2, 3.3, 2.7, 2.4, 2], trendLabels: MONTHS },
]

const format = (stat: Stat, value: number) => `${stat.prefix ?? ''}${value.toLocaleString('en-US')}${stat.suffix ?? ''}`
const signed = (change: number) => `${change >= 0 ? '+' : ''}${change}%`
/** Colour follows whether the change is welcome, not its sign. */
const tone = (stat: Stat) => ((stat.change ?? 0) >= 0 === (stat.goodWhen !== 'down') ? 'success' : 'danger') as 'success' | 'danger'

/** One strip of headline numbers, each with its signed change and a line you can scrub to read earlier values. */
export function StatRow({ stats = sample }: { stats?: Stat[] }) {
  return (
    <motion.ul className={s.strip} variants={list} initial="hidden" animate="shown">
      {stats.map((stat) => (
        <motion.li key={stat.label} variants={item} className={s.cell}>
          {stat.trend && stat.trend.length > 1 ? (
            <Sparkline
              label={stat.label}
              value={format(stat, stat.value)}
              change={stat.change === undefined ? undefined : signed(stat.change)}
              tone={stat.change === undefined ? 'accent' : tone(stat)}
              data={stat.trend}
              labels={stat.trendLabels}
              formatValue={(value) => format(stat, value)}
              height={48}
            />
          ) : (
            <div className={s.plain}>
              <span className={s.label}>{stat.label}</span>
              <span className={s.value}><AnimatedCounter value={stat.value} prefix={stat.prefix} suffix={stat.suffix} /></span>
              {stat.change !== undefined && <span><Pill tone={tone(stat)}>{signed(stat.change)}</Pill></span>}
            </div>
          )}
        </motion.li>
      ))}
    </motion.ul>
  )
}
