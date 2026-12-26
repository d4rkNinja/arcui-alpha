'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { seeded } from '../../utilities/cx'
import { Panel } from '../../components/kit/kit'
import { Slider } from '../../components/inputs/slider/slider'
import { Switch } from '../../components/inputs/switch/switch'

const r = seeded(77)
const data = Array.from({ length: 7 }, (_, d) => Array.from({ length: 12 }, (_, h) => Math.round(r() * 30 + (d < 5 && h > 3 && h < 9 ? 60 : 8))))

/** Hourly activity as a CSS 3D terrain you can rotate, or flatten into a heatmap. */
export function ActivitySurface() {
  const [angle, setAngle] = useState(30)
  const [flat, setFlat] = useState(false)
  const peak = Math.max(...data.flat())
  return (
    <Panel title="Activity terrain" description={`Peak ${peak} events in one slot`}>
      <div style={{ perspective: '60rem', height: '18rem', display: 'grid', placeItems: 'center', overflow: 'hidden' }} role="img" aria-label="Activity by day and hour, taller and darker is busier">
        <motion.div animate={{ rotateX: flat ? 0 : 58, rotateZ: flat ? 0 : angle }} transition={transitions.layout} style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1.25rem)', gap: 'var(--space-1)', transformStyle: 'preserve-3d' }}>
          {data.flat().map((v, i) => <motion.span key={i} animate={{ z: flat ? 0 : (v / peak) * 60 }} transition={transitions.chart} style={{ width: '1.25rem', height: '1.25rem', borderRadius: 'var(--space-1)', background: `color-mix(in oklab, var(--series-1) ${10 + (v / peak) * 90}%, var(--surface-muted))`, boxShadow: flat ? 'none' : 'var(--shadow-raised)' }} />)}
        </motion.div>
      </div>
      <Slider label="Orbit" min={-90} max={90} value={angle} onValueChange={setAngle} disabled={flat} format={(v) => `${v}°`} />
      <Switch label="Flatten to heatmap" checked={flat} onCheckedChange={setFlat} />
    </Panel>
  )
}
