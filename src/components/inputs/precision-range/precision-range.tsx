'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Row, Stack, Swap } from '../../kit/kit'
import SegmentedControl from '../segmented-control/segmented-control'
import { Slider } from '../slider/slider'

/** A range with named presets and a magnified readout of both ends. */
export function PrecisionRange({ label = 'Budget', min = 0, max = 500, step = 5, unit = '$', presets = { Starter: [20, 80], Team: [120, 260], Scale: [300, 480] } }: { label?: string; min?: number; max?: number; step?: number; unit?: string; presets?: Record<string, [number, number]> }) {
  const [range, setRange] = useState<[number, number]>(Object.values(presets)[1] ?? [min, max])
  const active = Object.entries(presets).find(([, p]) => p[0] === range[0] && p[1] === range[1])?.[0] ?? 'custom'
  return (
    <Stack>
      <Row between wrap>
        {range.map((v, i) => (
          <motion.span key={i} className={kit.display} animate={{ scale: 1 }} whileHover={{ scale: 1.08 }} transition={transitions.press}>
            <Swap id={v}>{unit}{v}</Swap>
          </motion.span>
        ))}
      </Row>
      <Slider<[number, number]> label={label} min={min} max={max} step={step} value={range} showValue={false} thumbLabels={['Minimum', 'Maximum']} format={(v) => `${unit}${v}`} onValueChange={setRange} />
      <SegmentedControl label="Presets" options={Object.keys(presets).map((k) => ({ value: k, label: k }))} value={active} onValueChange={(k) => setRange(presets[k])} />
    </Stack>
  )
}
