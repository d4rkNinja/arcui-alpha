'use client'
import { motion } from 'motion/react'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { kit, Row } from '../../kit/kit'

const patterns = {
  wave: (x: number, y: number) => (x + y) * 0.1,
  rows: (_: number, y: number) => y * 0.18,
  columns: (x: number) => x * 0.18,
  spiral: (x: number, y: number) => ((Math.atan2(y - 1.5, x - 1.5) + Math.PI) / (2 * Math.PI)) * 0.8,
  pulse: (x: number, y: number) => Math.hypot(x - 1.5, y - 1.5) * 0.25,
  checker: (x: number, y: number) => ((x + y) % 2) * 0.4,
}
export type DotPattern = keyof typeof patterns

/** 4 by 4 dot grid: plays a pattern while waiting, or fills with real progress. */
export function DotLoader({ pattern = 'wave', progress, label = 'Loading' }: { pattern?: DotPattern; progress?: number; label?: string }) {
  const reduced = useReducedMotion()
  return (
    <Row>
      <span aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, var(--space-1))', gap: 'var(--space-1)' }}>
        {Array.from({ length: 16 }, (_, i) => (
          <motion.span key={i} style={{ width: 'var(--space-1)', height: 'var(--space-1)', borderRadius: '50%', background: 'var(--accent)' }} animate={progress !== undefined ? { opacity: i < (progress / 100) * 16 ? 1 : 0.15 } : reduced ? { opacity: 0.6 } : { opacity: [0.15, 1, 0.15] }} transition={progress !== undefined || reduced ? { duration: duration.fast } : { duration: duration.ambient * 0.75, repeat: Infinity, delay: patterns[pattern](i % 4, Math.floor(i / 4)) }} />
        ))}
      </span>
      <span role={progress === undefined ? 'status' : 'progressbar'} aria-label={label} aria-valuenow={progress} className={kit.muted}>{progress === undefined ? label : progress >= 100 ? 'Done' : `${progress}%`}</span>
    </Row>
  )
}
