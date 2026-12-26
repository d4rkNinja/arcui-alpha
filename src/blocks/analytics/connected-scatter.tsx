'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { draw, transitions } from '../../design-system/motion/presets'
import { Panel } from '../../components/kit/kit'
import { Slider } from '../../components/inputs/slider/slider'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const data: Record<string, [number, number][]> = { Ads: [[90, 210], [110, 260], [130, 300], [150, 360], [145, 420], [135, 470], [140, 520], [160, 540]], Content: [[40, 120], [45, 180], [50, 230], [48, 290], [55, 340], [60, 400], [58, 430], [62, 480]] }

/** Monthly acquisition cost against lifetime value, traced over time with a scrubber and a 3x target line. */
export function ConnectedScatter() {
  const [channel, setChannel] = useState('Ads')
  const [at, setAt] = useState(7)
  const pts = data[channel].map(([c, l]) => [30 + c * 1.8, 190 - l * 0.32])
  const [cac, ltv] = data[channel][at]
  return (
    <Panel title="Cost against value" description={`Month ${at + 1}: cost $${cac}, value $${ltv}, ratio ${(ltv / cac).toFixed(1)}x`}>
      <SegmentedControl label="Channel" value={channel} onValueChange={setChannel} options={Object.keys(data).map((k) => ({ value: k, label: k }))} />
      <svg viewBox="0 0 340 210" width="100%" role="img" aria-label={`${channel} cost and value by month`}>
        <polygon points="30,190 340,190 340,10 138,10" fill="var(--accent-subtle)" />
        <line x1="30" y1="190" x2="217" y2="10" stroke="var(--text-muted)" strokeDasharray="4 4" /><text x="220" y="20" fontSize="9" fill="var(--text-muted)">3x target</text>
        <motion.path key={channel} d={pts.slice(0, at + 1).map((p, i) => `${i ? 'L' : 'M'}${p}`).join('')} fill="none" stroke="var(--series-1)" strokeWidth="2" {...draw} />
        {pts.map((p, i) => <motion.circle key={i} r="2.5" fill="var(--series-1)" initial={false} animate={{ cx: p[0], cy: p[1], opacity: i <= at ? 1 : 0.2 }} transition={transitions.chart} />)}
        <motion.circle r="6" fill="none" stroke="var(--foreground)" initial={false} animate={{ cx: pts[at][0], cy: pts[at][1] }} transition={transitions.chart} />
        <text x="180" y="207" fontSize="9" textAnchor="middle" fill="var(--text-muted)">Acquisition cost</text><text x="10" y="100" fontSize="9" textAnchor="middle" transform="rotate(-90 10 100)" fill="var(--text-muted)">Lifetime value</text>
      </svg>
      <Slider label="Month" min={0} max={7} value={at} onValueChange={setAt} format={(v) => `Month ${v + 1}`} />
    </Panel>
  )
}
