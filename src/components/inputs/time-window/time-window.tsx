'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { seeded } from '../../../utilities/cx'
import { kit, Panel, Row, Swap } from '../../kit/kit'
import { Slider } from '../slider/slider'

const random = seeded(7)
const sample = Array.from({ length: 30 }, () => Math.round(20 + random() * 80))

/** Pick a start and end over a bar preview of the series; bars outside the window fade. */
export function TimeWindow({ values = sample, labelFor = (i: number) => `Day ${i + 1}`, onChange }: { values?: number[]; labelFor?: (index: number) => string; onChange?: (range: [number, number]) => void }) {
  const [range, setRange] = useState<[number, number]>([Math.floor(values.length / 4), Math.floor((values.length * 3) / 4)])
  const max = Math.max(...values, 1)
  const total = values.slice(range[0], range[1] + 1).reduce((a, b) => a + b, 0)
  return (
    <Panel title="Time window" description={`${labelFor(range[0])} to ${labelFor(range[1])}`}>
      <Row between><span className={kit.muted}>Total in window</span><span className={kit.title}><Swap id={total}>{total}</Swap></span></Row>
      <div aria-hidden="true" style={{ display: 'flex', alignItems: 'flex-end', gap: 'var(--space-1)', height: 'var(--space-24)' }}>
        {values.map((v, i) => (
          <motion.span key={i} style={{ flex: 1, height: `${(v / max) * 100}%`, background: 'var(--accent)', borderRadius: 'var(--space-1)', transformOrigin: 'bottom' }} initial={{ scaleY: 0 }} animate={{ scaleY: 1, opacity: i >= range[0] && i <= range[1] ? 1 : 0.2 }} transition={transitions.chart} />
        ))}
      </div>
      <Slider<[number, number]> label="Window" min={0} max={values.length - 1} value={range} format={labelFor} thumbLabels={['Window start', 'Window end']} onValueChange={(v) => { setRange(v); onChange?.(v) }} />
    </Panel>
  )
}
