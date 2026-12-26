'use client'
import { useState } from 'react'
import { useInterval } from '../../../hooks/use-timers'
import { Collapse, kit, Panel, Meter } from '../../kit/kit'
import { AnimatedCounter } from '../animated-counter/animated-counter'
import { Button } from '../../actions/button/button'
import { Sparkline } from '../../charts/sparkline/sparkline'

/** Counters for a streaming response that settle into a breakdown. Simulated stream. */
export function StreamMetrics({ total = 480, costPerToken = 0.000015 }: { total?: number; costPerToken?: number }) {
  const [tokens, setTokens] = useState(0)
  const [speeds, setSpeeds] = useState<number[]>([0])
  const [open, setOpen] = useState(false)
  const done = tokens >= total
  useInterval(() => { const step = 18 + ((speeds.length * 13) % 17); setTokens(Math.min(total, tokens + step)); setSpeeds([...speeds, step * 5]) }, done ? null : 200)
  return (
    <Panel title="Response stats" actions={<Button size="sm" variant="ghost" onClick={() => { setTokens(0); setSpeeds([0]); setOpen(false) }}>Replay</Button>}>
      <div className={kit.grid} style={{ ['--grid-min' as string]: '7rem' }}>
        <div className={kit.tile}><span className={kit.muted}>Output tokens</span><span className={kit.title}><AnimatedCounter value={tokens} /></span></div>
        <div className={kit.tile}><span className={kit.muted}>Tokens per second</span><span className={kit.title}><AnimatedCounter value={speeds[speeds.length - 1]} /></span></div>
        <div className={kit.tile}><span className={kit.muted}>Cost</span><span className={kit.title}><AnimatedCounter value={tokens * costPerToken} decimals={4} prefix="$" /></span></div>
      </div>
      <Sparkline data={speeds.length > 1 ? speeds.slice(-30) : [0, 0]} label="Speed over time" interactive={false} />
      {done && <Button size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen(!open)}>Latency breakdown</Button>}
      <Collapse open={open}><div className={kit.stack}>{[['Queue', 12], ['First token', 34], ['Generation', 100]].map(([n, v]) => <div key={n} className={kit.row}><span style={{ width: '7rem' }}>{n}</span><Meter label={String(n)} value={Number(v)} /></div>)}</div></Collapse>
    </Panel>
  )
}
