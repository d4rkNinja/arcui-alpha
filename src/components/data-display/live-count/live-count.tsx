'use client'
import { duration } from '../../../design-system/tokens/tokens'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Panel, Meter, Row } from '../../kit/kit'
import { AnimatedCounter } from '../animated-counter/animated-counter'

/** A realtime visitors card: rolling count, map pings and reordering top pages. Simulated data. */
export function LiveCount({ start = 128, ms = 1500 }: { start?: number; ms?: number }) {
  const [tick, setTick] = useState(0)
  const reduced = useReducedMotion()
  useInterval(() => setTick(tick + 1), ms)
  const count = start + ((tick * 7) % 23) - 8
  const pages = ['/pricing', '/docs', '/home'].map((p, i) => ({ p, n: 20 + ((tick * (i + 3) * 5) % 41) })).sort((a, b) => b.n - a.n)
  const ping = [[20, 30], [48, 22], [70, 45], [82, 68], [30, 62]][tick % 5]
  return (
    <Panel title="Visitors now">
      <span className={kit.display} role="status"><AnimatedCounter value={count} /></span>
      <svg viewBox="0 0 100 80" width="100%" aria-hidden="true">
        {Array.from({ length: 160 }, (_, i) => <circle key={i} cx={(i % 20) * 5 + 2.5} cy={Math.floor(i / 20) * 10 + 5} r="0.8" fill="var(--border-strong)" />)}
        {!reduced && <motion.circle key={tick} cx={ping[0]} cy={ping[1]} fill="none" stroke="var(--accent)" initial={{ r: 1, opacity: 1 }} animate={{ r: 8, opacity: 0 }} transition={{ ...transitions.page, duration: duration.ambient / 1.6 }} />}
        <circle cx={ping[0]} cy={ping[1]} r="1.5" fill="var(--accent)" />
      </svg>
      <ul className={kit.list} aria-label="Top pages">
        {pages.map((x) => <motion.li layout transition={transitions.layout} key={x.p}><Row><span style={{ width: '5rem' }}>{x.p}</span><Meter label={`${x.p} visitors`} value={x.n} max={60} /><span className={kit.num}>{x.n}</span></Row></motion.li>)}
      </ul>
    </Panel>
  )
}
