'use client'
import { motion } from 'motion/react'
import { useId, useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { clamp, seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { chartStyles as s } from '../core/chart'
import { areaPath } from '../core/scale'

const sample = ['api', 'auth', 'billing', 'search', 'worker', 'web'].map((name, k) => { const r = seeded(k + 31); let v = 40; return { name, values: Array.from({ length: 48 }, () => (v = clamp(v + (r() - 0.5) * 24, 0, 100))) } })

/** Folded area rows: darker bands mean higher values, so many series fit in little height. */
export function HorizonChart({ series = sample, title = 'Load by service' }: { series?: { name: string; values: number[] }[]; title?: string }) {
  const [bands, setBands] = useState('3')
  const [at, setAt] = useState<number | null>(null)
  const uid = useId()
  const n = series[0]?.values.length ?? 0
  const max = Math.max(...series.flatMap((x) => x.values), 1)
  const count = Number(bands)
  const band = max / count
  const layer = (values: number[], i: number) => areaPath(values.map((v, j) => [(j / (n - 1)) * 400, 24 - (clamp(v - i * band, 0, band) / band) * 24]), values.map((_, j) => [(j / (n - 1)) * 400, 24]))
  return (
    <figure className={s.figure} aria-label={title}>
      <SegmentedControl label="Bands" value={bands} onValueChange={setBands} options={['2', '3', '4'].map((v) => ({ value: v, label: `${v} bands` }))} />
      {series.map((x, k) => (
        <div key={x.name} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <span style={{ width: '4rem', flex: 'none' }}>{x.name}</span>
          <svg viewBox="0 0 400 24" preserveAspectRatio="none" role="img" aria-label={`${x.name}, latest ${Math.round(x.values[n - 1])}, peak ${Math.round(Math.max(...x.values))}`} style={{ flex: 1, height: 'var(--space-8)', minWidth: 0 }} onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); setAt(clamp(Math.round(((e.clientX - r.left) / r.width) * (n - 1)), 0, n - 1)) }} onPointerLeave={() => setAt(null)}>
            <clipPath id={`${uid}-${k}`}><rect width="400" height="24" /></clipPath>
            <g clipPath={`url(#${uid}-${k})`}>{Array.from({ length: count }, (_, i) => <motion.path key={i} fill="var(--series-1)" fillOpacity={1 / count + 0.1} initial={false} animate={{ d: layer(x.values, i) }} transition={transitions.chart} />)}</g>
            {at !== null && <line className={s.cross} x1={(at / (n - 1)) * 400} x2={(at / (n - 1)) * 400} y1="0" y2="24" />}
          </svg>
          <span style={{ width: '2.5rem', textAlign: 'end', fontVariantNumeric: 'tabular-nums' }}>{Math.round(x.values[at ?? n - 1])}</span>
        </div>
      ))}
    </figure>
  )
}
