'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { money } from '../../../utilities/cx'
import { kit, Panel, Swap } from '../../kit/kit'
import { Slider } from '../../inputs/slider/slider'
import { Switch } from '../../inputs/switch/switch'

const sample = [{ name: 'Nano', in: 0.1, out: 0.4 }, { name: 'Standard', in: 2, out: 8 }, { name: 'Reasoning', in: 10, out: 40 }, { name: 'Open weights', in: 0.6, out: 0.9 }]

/** Rank models by monthly cost as traffic changes. Sample prices per million tokens. */
export function UsageEstimator({ models = sample }: { models?: { name: string; in: number; out: number }[] }) {
  const [perDay, setPerDay] = useState(2000)
  const [tokens, setTokens] = useState(1500)
  const [cache, setCache] = useState(false)
  const rows = models.map((m) => ({ name: m.name, cost: (perDay * 30 * tokens * (m.in * (cache ? 0.4 : 1) * 0.7 + m.out * 0.3)) / 1e6 })).sort((a, b) => a.cost - b.cost)
  const max = Math.max(...rows.map((r) => r.cost), 1)
  return (
    <Panel title="Cost estimate">
      <Slider label="Requests per day" min={100} max={20000} step={100} value={perDay} onValueChange={setPerDay} />
      <Slider label="Tokens per request" min={100} max={8000} step={100} value={tokens} onValueChange={setTokens} />
      <Switch label="Use prompt caching" checked={cache} onCheckedChange={setCache} />
      <ol className={kit.list} aria-label="Monthly cost by model">
        {rows.map((r) => (
          <motion.li key={r.name} layout transition={transitions.layout} className={kit.item}>
            <span style={{ width: '7rem' }}>{r.name}</span>
            <span className={`${kit.grow} ${kit.meter}`}><motion.span className={kit.meterFill} animate={{ scaleX: r.cost / max }} transition={transitions.chart} /></span>
            <span className={kit.num}><Swap id={r.cost}>{money(r.cost)}</Swap></span>
          </motion.li>
        ))}
      </ol>
    </Panel>
  )
}
