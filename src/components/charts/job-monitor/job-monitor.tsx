'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { Panel, Pill, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Progress } from '../../feedback/progress/progress'

const loss = (step: number, offset: number) => 2.2 * Math.exp(-step / 22) + offset + Math.sin(step * 1.3) * 0.04

/** A long-running job: loss curves draw over a fixed axis that doubles as progress. Simulated. */
export function JobMonitor({ steps = 60, onDeploy }: { steps?: number; onDeploy?: () => void }) {
  const [at, setAt] = useState(1)
  const [status, setStatus] = useState<'running' | 'paused' | 'cancelled'>('running')
  const [deployed, setDeployed] = useState(false)
  const done = at >= steps
  useInterval(() => setAt(at + 1), status === 'running' && !done ? 160 : null)
  const path = (o: number) => Array.from({ length: at }, (_, i) => `${i ? 'L' : 'M'}${(i / (steps - 1)) * 300},${100 - loss(i, o) * 38}`).join('')
  return (
    <Panel title="Fine-tuning job" actions={<Pill tone={done ? 'success' : status === 'running' ? 'accent' : 'warning'}>{done ? 'Finished' : status}</Pill>}>
      <svg viewBox="0 0 300 100" width="100%" role="img" aria-label={`Training loss ${loss(at, 0.2).toFixed(2)}, validation loss ${loss(at, 0.35).toFixed(2)}`}>
        {[25, 50, 75].map((y) => <line key={y} x1="0" x2="300" y1={y} y2={y} stroke="var(--border)" />)}
        <motion.path d={path(0.2)} fill="none" stroke="var(--series-1)" strokeWidth="1.5" initial={false} />
        <motion.path d={path(0.35)} fill="none" stroke="var(--series-3)" strokeWidth="1.5" initial={false} strokeDasharray="4 3" />
        <motion.circle r="3" fill="var(--series-1)" initial={false} animate={{ cx: ((at - 1) / (steps - 1)) * 300, cy: 100 - loss(at - 1, 0.2) * 38 }} transition={transitions.chart} />
      </svg>
      <Progress value={at} max={steps} label={`Step ${at} of ${steps}`} showValue />
      <Row between wrap>
        <span><Pill tone="accent">Train <Swap id={at}>{loss(at, 0.2).toFixed(2)}</Swap></Pill> <Pill tone="warning">Validation {loss(at, 0.35).toFixed(2)}</Pill></span>
        <Row>
          {done ? <Button size="sm" disabled={deployed} onClick={() => { setDeployed(true); onDeploy?.() }}>{deployed ? 'Deployed' : 'Deploy'}</Button> : status === 'cancelled' ? <Button size="sm" onClick={() => { setAt(1); setStatus('running') }}>Restart</Button> : (
            <><Button size="sm" variant="secondary" onClick={() => setStatus(status === 'paused' ? 'running' : 'paused')}>{status === 'paused' ? 'Resume' : 'Pause'}</Button><Button size="sm" variant="ghost" onClick={() => setStatus('cancelled')}>Cancel</Button></>
          )}
        </Row>
      </Row>
    </Panel>
  )
}
