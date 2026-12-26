'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Panel, Pill } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const sample = [{ name: 'Model A', tps: 92 }, { name: 'Model B', tps: 64 }, { name: 'Model C', tps: 131 }]

/** Race several models on output speed; rows reorder as they overtake each other. Sample figures. */
export function ModelBenchmark({ models = sample, tokens = 600 }: { models?: { name: string; tps: number }[]; tokens?: number }) {
  const [t, setT] = useState(0)
  const [running, setRunning] = useState(false)
  useInterval(() => { const next = t + 0.25; setT(next); if (models.every((m) => m.tps * next >= tokens)) setRunning(false) }, running ? 120 : null)
  const rows = models.map((m) => ({ ...m, out: Math.min(tokens, Math.round(m.tps * t)) })).sort((a, b) => b.out - a.out || b.tps - a.tps)
  return (
    <Panel title="Speed comparison" description={`${tokens} output tokens`} actions={<Button size="sm" onClick={() => { setT(0); setRunning(true) }}>{t ? 'Run again' : 'Start'}</Button>}>
      <ul className={kit.list}>
        {rows.map((m, i) => (
          <motion.li key={m.name} layout transition={transitions.layout} className={kit.item}>
            <span style={{ width: '5rem' }}>{m.name}</span>
            <span className={`${kit.grow} ${kit.meter}`}><motion.span className={kit.meterFill} animate={{ scaleX: m.out / tokens }} transition={transitions.chart} /></span>
            <span className={`${kit.num} ${kit.small}`}>{m.out}</span>
            {m.out >= tokens && <Pill tone={i === 0 ? 'success' : 'neutral'}>{(tokens / m.tps).toFixed(1)}s</Pill>}
          </motion.li>
        ))}
      </ul>
    </Panel>
  )
}
