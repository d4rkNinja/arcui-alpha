'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import { chartStyles as s } from '../core/chart'
import { linePath } from '../core/scale'

const sample = ['Europe', 'Asia', 'Americas', 'Africa', 'Oceania', 'Online'].map((name, k) => { const r = seeded(k + 2); let v = 20 + k * 12; return { name, values: Array.from({ length: 16 }, () => Math.round((v = clamp(v + (r() - 0.45) * 14, 2, 140)))) } })

/** A trellis that reads as one chart: shared or independent scale, synced crosshair and sorting. */
export function SmallMultiplesChart({ panels = sample, title = 'Sales by region' }: { panels?: { name: string; values: number[] }[]; title?: string }) {
  const [shared, setShared] = useState(true)
  const [sort, setSort] = useState('name')
  const [at, setAt] = useState<number | null>(null)
  const n = panels[0].values.length
  const globalMax = Math.max(...panels.flatMap((p) => p.values))
  const ordered = [...panels].sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : b.values[n - 1] - a.values[n - 1]))
  return (
    <figure className={s.figure} aria-label={title}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center' }}>
        <SegmentedControl label="Sort" value={sort} onValueChange={setSort} options={[{ value: 'name', label: 'Name' }, { value: 'latest', label: 'Latest' }]} />
        <Switch label="Shared scale" checked={shared} onCheckedChange={setShared} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 9rem), 1fr))', gap: 'var(--space-3)' }}>
        {ordered.map((p) => {
          const max = shared ? globalMax : Math.max(...p.values)
          const d = linePath(p.values.map((v, i) => [(i / (n - 1)) * 140, 56 - (v / max) * 52]))
          return (
            <motion.div layout key={p.name} transition={transitions.layout}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{p.name}</span><span>{p.values[at ?? n - 1]}</span></div>
              <svg viewBox="0 0 140 60" width="100%" role="img" aria-label={`${p.name}: latest ${p.values[n - 1]}`} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(clamp(Math.round(((e.clientX - r.left) / r.width) * (n - 1)), 0, n - 1)) }} onPointerLeave={() => setAt(null)}>
                <motion.path fill="none" stroke="var(--series-1)" strokeWidth="2" initial={{ d, pathLength: 0 }} animate={{ d, pathLength: 1 }} transition={transitions.chart} />
                {at !== null && <line className={s.cross} x1={(at / (n - 1)) * 140} x2={(at / (n - 1)) * 140} y1="0" y2="60" />}
              </svg>
            </motion.div>
          )
        })}
      </div>
    </figure>
  )
}
