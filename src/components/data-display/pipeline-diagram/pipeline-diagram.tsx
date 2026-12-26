'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { duration } from '../../../design-system/tokens/tokens'
import { useInterval } from '../../../hooks/use-timers'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Stack, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Records travel from sources through a processor to destinations, with a live count. */
export function PipelineDiagram({ sources = ['App', 'Database', 'Events'], sinks = ['Warehouse', 'Dashboard', 'Alerts'] }: { sources?: string[]; sinks?: string[] }) {
  const reduced = useReducedMotion()
  const [running, setRunning] = useState(true)
  const [count, setCount] = useState(1280)
  useInterval(() => setCount((c) => c + 7), running && !reduced ? 700 : null)
  const yOf = (i: number, n: number) => 30 + (i * 140) / Math.max(1, n - 1)
  const edges = [...sources.map((_, i) => ({ key: `s${i}`, d: `M70 ${yOf(i, sources.length)} C 120 ${yOf(i, sources.length)}, 130 100, 170 100` })), ...sinks.map((_, i) => ({ key: `t${i}`, d: `M230 100 C 270 100, 280 ${yOf(i, sinks.length)}, 330 ${yOf(i, sinks.length)}` }))]
  const node = (x: number, y: number, label: string) => (
    <g key={label}><rect x={x} y={y - 14} width="70" height="28" rx="8" fill="var(--surface)" stroke="var(--border-strong)" /><text x={x + 35} y={y + 4} textAnchor="middle" fontSize="11" fill="var(--foreground)">{label}</text></g>
  )
  return (
    <Stack>
      <svg viewBox="0 0 400 200" width="100%" role="img" aria-label={`Pipeline from ${sources.join(', ')} to ${sinks.join(', ')}`}>
        {edges.map((e, i) => (
          <g key={e.key}>
            <path d={e.d} fill="none" stroke="var(--border-strong)" />
            {running && !reduced && <motion.circle r="3" fill={e.key[0] === 't' ? 'var(--accent)' : 'none'} stroke="var(--accent)" style={{ offsetPath: `path("${e.d}")` }} initial={{ offsetDistance: '0%' }} animate={{ offsetDistance: '100%' }} transition={{ duration: duration.ambient, ease: 'linear', repeat: Infinity, delay: (i % 3) * 0.4 }} />}
          </g>
        ))}
        {sources.map((s, i) => node(0, yOf(i, sources.length), s))}
        {sinks.map((s, i) => node(330, yOf(i, sinks.length), s))}
        <circle cx="200" cy="100" r="30" fill="var(--accent-subtle)" stroke="var(--accent)" />
        <text x="200" y="104" textAnchor="middle" fontSize="11" fill="var(--foreground)">{count}</text>
      </svg>
      <div className={`${kit.row} ${kit.between}`}>
        <span role="status" className={kit.muted}><Swap id={running ? 'r' : 'p'}>{running ? 'Processing records' : 'Paused'}</Swap></span>
        <Button size="sm" variant="secondary" onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Resume'}</Button>
      </div>
    </Stack>
  )
}
