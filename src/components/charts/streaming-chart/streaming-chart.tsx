'use client'
import { useState } from 'react'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Row } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { CartesianChart } from '../core/cartesian'

const start = Array.from({ length: 40 }, (_, i) => 50 + Math.round(Math.sin(i / 3) * 18))

/** A rolling window of live readings. Pause to inspect; anomalies are counted. */
export function StreamingChart({ initial = start, ms = 700, limit = 80, read }: { initial?: number[]; ms?: number; limit?: number; read?: (tick: number) => number }) {
  const [data, setData] = useState(() => initial.map((v, i) => ({ t: i, v })))
  const [paused, setPaused] = useState(false)
  useInterval(() => setData((d) => { const t = d[d.length - 1].t + 1; const v = read?.(t) ?? 50 + Math.round(Math.sin(t / 3) * 18 + (t % 17 === 0 ? 34 : (t * 13) % 9)); return [...d.slice(-initial.length + 1), { t, v }] }), paused ? null : ms)
  const anomalies = data.filter((d) => d.v > limit).length
  return (
    <div className={kit.stack}>
      <Row between><span role="status" className={anomalies ? kit.warning : kit.muted}>{anomalies} above {limit}</span><Button size="sm" variant="secondary" aria-pressed={paused} onClick={() => setPaused(!paused)}>{paused ? 'Resume' : 'Pause'}</Button></Row>
      <CartesianChart title="Live readings" zoomable={false} labels={data.map((d) => `${d.t}s`)} series={[{ name: 'Requests', values: data.map((d) => d.v), type: 'area' }, { name: 'Limit', values: data.map(() => limit), color: 'var(--warning)', dashed: true }]} />
    </div>
  )
}
