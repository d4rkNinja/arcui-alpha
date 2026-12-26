'use client'
import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { transitions } from '../../design-system/motion/presets'
import { seeded } from '../../utilities/cx'
import { kit, Panel, Row } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'

const dims: Record<string, string[]> = { plan: ['Free', 'Team', 'Scale'], region: ['Europe', 'Americas', 'Asia'], health: ['Healthy', 'Watch', 'At risk'] }

/** Hundreds of accounts that spiral into clusters by plan, region or health. Sample data. */
export function AccountClusters({ count = 240 }: { count?: number }) {
  const [by, setBy] = useState('plan')
  const accounts = useMemo(() => { const r = seeded(8); return Array.from({ length: count }, () => ({ plan: Math.floor(r() * 3), region: Math.floor(r() * 3), health: Math.floor(r() * 3) })) }, [count])
  const seen = [0, 0, 0]
  const dots = accounts.map((a) => { const g = a[by as 'plan']; const i = seen[g]++; const rad = 3.4 * Math.sqrt(i), t = i * 2.399963; return { g, x: 80 + g * 120 + rad * Math.cos(t), y: 80 + rad * Math.sin(t) } })
  return (
    <Panel title="Accounts" actions={<SegmentedControl label="Group by" value={by} onValueChange={setBy} options={Object.keys(dims).map((d) => ({ value: d, label: d }))} />}>
      <svg viewBox="0 0 400 160" width="100%" role="img" aria-label={dims[by].map((n, i) => `${n} ${seen[i]}`).join(', ')}>
        {dots.map((d, i) => <motion.circle key={i} r="1.8" fill={`var(--series-${d.g + 1})`} initial={{ cx: 200, cy: 80 }} animate={{ cx: d.x, cy: d.y }} transition={transitions.chart} />)}
      </svg>
      <Row className={kit.between}>{dims[by].map((n, i) => <span key={n}><span style={{ color: `var(--series-${i + 1})` }} aria-hidden="true">● </span>{n}: {seen[i]}</span>)}</Row>
    </Panel>
  )
}
