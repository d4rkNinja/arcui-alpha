'use client'
import { motion } from 'motion/react'
import { Pause, Play } from 'lucide-react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { Button } from '../../actions/button/button'
import { Slider } from '../../inputs/slider/slider'
import { chartStyles as s } from '../core/chart'
import { seriesColor } from '../core/scale'

const sample = [2019, 2020, 2021, 2022, 2023, 2024].map((year, k) => ({ label: String(year), values: { Atlas: 30 + k * 12, Borealis: 55 + k * 4, Cinder: 20 + k * k * 3, Delta: 45 + ((k * 17) % 29) } as Record<string, number> }))

/** A ranking over time: bars overtake each other; play or scrub the timeline. */
export function RankingRace({ frames = sample, ms = 1200, title = 'Ranking over time' }: { frames?: { label: string; values: Record<string, number> }[]; ms?: number; title?: string }) {
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(false)
  useInterval(() => (at >= frames.length - 1 ? setPlaying(false) : setAt(at + 1)), playing ? ms : null)
  const names = Object.keys(frames[0].values)
  const rows = names.map((n, i) => ({ n, v: frames[at].values[n], color: seriesColor(i) })).sort((a, b) => b.v - a.v)
  const max = Math.max(...frames.flatMap((f) => Object.values(f.values)))
  return (
    <figure className={s.figure}>
      <ol aria-label={`${title}, ${frames[at].label}`} style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {rows.map((r) => (
          <motion.li layout key={r.n} transition={transitions.layout} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', height: 'var(--control-height-md)' }}>
            <span style={{ width: '5rem' }}>{r.n}</span>
            <span style={{ flex: 1, height: 'var(--space-6)' }}><motion.span initial={{ scaleX: 0 }} animate={{ scaleX: r.v / max }} transition={transitions.chart} style={{ display: 'block', height: '100%', transformOrigin: 'left', borderRadius: 'var(--space-1)', background: r.color }} /></span>
            <span style={{ width: '3rem', textAlign: 'end' }}><AnimatedCounter value={r.v} /></span>
          </motion.li>
        ))}
      </ol>
      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
        <Button iconOnly variant="secondary" aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (at >= frames.length - 1) setAt(0); setPlaying(!playing) }}>{playing ? <Pause size={16} /> : <Play size={16} />}</Button>
        <div style={{ flex: 1 }}><Slider label="Year" min={0} max={frames.length - 1} value={at} onValueChange={(v) => { setPlaying(false); setAt(v) }} format={(v) => frames[v].label} /></div>
      </div>
    </figure>
  )
}
