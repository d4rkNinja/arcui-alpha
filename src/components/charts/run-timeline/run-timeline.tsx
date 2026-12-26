'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Panel, Swap } from '../../kit/kit'
import { Slider } from '../../inputs/slider/slider'
import { Button } from '../../actions/button/button'

export type Segment = { at: number; len: number; kind: 'think' | 'tool' | 'wait'; label: string }
const sample: { agent: string; segments: Segment[] }[] = [
  { agent: 'Lead', segments: [{ at: 0, len: 4, kind: 'think', label: 'Plan the work' }, { at: 4, len: 10, kind: 'wait', label: 'Waiting on workers' }, { at: 14, len: 6, kind: 'think', label: 'Merge results' }] },
  { agent: 'Research', segments: [{ at: 4, len: 3, kind: 'think', label: 'Choose sources' }, { at: 7, len: 6, kind: 'tool', label: 'Search docs' }] },
  { agent: 'Tests', segments: [{ at: 5, len: 8, kind: 'tool', label: 'Run test suite' }] },
]
const color = { think: 'var(--series-1)', tool: 'var(--series-4)', wait: 'var(--border-strong)' }

/** Replay a multi-agent run on a shared time axis with a scrubbable playhead. */
export function RunTimeline({ lanes = sample }: { lanes?: typeof sample }) {
  const end = Math.max(...lanes.flatMap((l) => l.segments.map((s) => s.at + s.len)))
  const [t, setT] = useState(end)
  const [playing, setPlaying] = useState(false)
  useInterval(() => (t >= end ? setPlaying(false) : setT(t + 1)), playing ? 250 : null)
  const active = lanes.flatMap((l) => l.segments.filter((s) => t > s.at && t <= s.at + s.len).map((s) => `${l.agent}: ${s.label}`))
  return (
    <Panel title="Agent run" actions={<Button size="sm" variant="secondary" onClick={() => { if (t >= end) setT(0); setPlaying(!playing) }}>{playing ? 'Pause' : 'Replay'}</Button>}>
      {lanes.map((lane) => (
        <div key={lane.agent} className={kit.row}>
          <span style={{ width: '5rem' }} className={kit.truncate}>{lane.agent}</span>
          <div className={kit.grow} style={{ position: 'relative', height: 'var(--space-8)' }}>
            {lane.segments.map((s) => (
              <motion.span key={s.at} title={`${s.kind}: ${s.label}`} animate={{ scaleX: Math.max(0, Math.min(1, (t - s.at) / s.len)) }} transition={transitions.chart} style={{ position: 'absolute', insetBlock: 'var(--space-1)', left: `${(s.at / end) * 100}%`, width: `${(s.len / end) * 100}%`, transformOrigin: 'left', borderRadius: 'var(--space-1)', background: color[s.kind] }} />
            ))}
          </div>
        </div>
      ))}
      <Slider label="Playhead" min={0} max={end} value={t} onValueChange={(v) => { setPlaying(false); setT(v) }} format={(v) => `${v}s`} />
      <p role="status" className={kit.secondary}><Swap id={active.join()}>{active.join('. ') || 'Nothing running'}</Swap></p>
    </Panel>
  )
}
