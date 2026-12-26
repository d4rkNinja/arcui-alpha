'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { Button } from '../../actions/button/button'
import { chartStyles as s } from '../core/chart'
import { seriesColor } from '../core/scale'

const sample = [{ name: 'Focus', value: 3, goal: 4, unit: 'h' }, { name: 'Reviews', value: 6, goal: 5, unit: '' }, { name: 'Walks', value: 1, goal: 3, unit: '' }]

/** Daily goals as tick rings; going past the goal starts a second lap. */
export function GoalRings({ goals = sample }: { goals?: { name: string; value: number; goal: number; unit: string }[] }) {
  const [extra, setExtra] = useState<number[]>(goals.map(() => 0))
  return (
    <figure className={s.figure} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
      {goals.map((g, i) => {
        const value = g.value + extra[i]
        const ratio = value / g.goal
        return (
          <div key={g.name} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-2)' }}>
            <svg viewBox="0 0 100 100" width="112" role="meter" aria-label={g.name} aria-valuenow={value} aria-valuemin={0} aria-valuemax={g.goal}>
              {Array.from({ length: 36 }, (_, t) => (
                <motion.rect key={t} x="49" y="4" width="2" height="12" rx="1" transform={`rotate(${t * 10} 50 50)`} initial={{ fill: 'var(--surface-muted)' }} animate={{ fill: t / 36 < ratio - 1 ? 'var(--foreground)' : t / 36 < ratio ? seriesColor(i) : 'var(--surface-muted)' }} transition={{ ...transitions.chart, delay: t * 0.008 }} />
              ))}
              <text x="50" y="55" textAnchor="middle" fill="var(--foreground)" style={{ font: 'var(--weight-medium) var(--text-xl) var(--font-body)' }}>{value}{g.unit}</text>
            </svg>
            <span>{g.name}: {Math.round(ratio * 100)}%</span>
            <Button size="sm" variant="secondary" aria-label={`Add one to ${g.name}`} onClick={() => setExtra(extra.map((v, k) => (k === i ? v + 1 : v)))}>Add one</Button>
          </div>
        )
      })}
    </figure>
  )
}
