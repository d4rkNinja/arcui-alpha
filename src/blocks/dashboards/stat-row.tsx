'use client'
import { motion } from 'motion/react'
import { item, list } from '../../design-system/motion/presets'
import { kit, Pill } from '../../components/kit/kit'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'

export type Stat = { label: string; value: number; prefix?: string; suffix?: string; change?: number }
const sample: Stat[] = [{ label: 'Revenue', value: 48200, prefix: '$', change: 12 }, { label: 'Active users', value: 1840, change: 6 }, { label: 'Churn', value: 2, suffix: '%', change: -1 }]

/** A row of animated headline numbers with signed change. */
export function StatRow({ stats = sample }: { stats?: Stat[] }) {
  return (
    <motion.dl className={kit.grid} variants={list} initial="hidden" animate="shown" style={{ margin: 0, ['--grid-min' as string]: '10rem' /* token-ok: grid column minimum width, not spacing */ }}>
      {stats.map((s) => (
        <motion.div key={s.label} variants={item} className={kit.panel} style={{ gap: 'var(--space-1)', padding: 'var(--space-4)' }}>
          <dt className={kit.muted}>{s.label}</dt>
          <dd className={kit.title} style={{ margin: 0 }}><AnimatedCounter value={s.value} prefix={s.prefix} suffix={s.suffix} /></dd>
          {s.change !== undefined && <dd style={{ margin: 0 }}><Pill tone={s.change >= 0 ? 'success' : 'danger'}>{s.change >= 0 ? '+' : ''}{s.change}%</Pill></dd>}
        </motion.div>
      ))}
    </motion.dl>
  )
}
