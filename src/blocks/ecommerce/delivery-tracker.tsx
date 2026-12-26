'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const stops = ['Packed', 'Dispatched', 'In your city', 'Out for delivery', 'Delivered']

/** Order progress whose marker glides between stops while the estimate updates. Simulated. */
export function DeliveryTracker({ order = 'Order 1048', ms = 1800 }: { order?: string; ms?: number }) {
  const [at, setAt] = useState(1)
  useInterval(() => setAt(at + 1), at < stops.length - 1 ? ms : null)
  const eta = (stops.length - 1 - at) * 12
  return (
    <Panel title={order} description={<Swap id={eta}>{eta ? `Arrives in about ${eta} minutes` : 'Delivered'}</Swap>}>
      <div style={{ position: 'relative', height: 'var(--space-8)' }}>
        <div className={kit.meter} style={{ position: 'absolute', top: 'var(--space-2)' }}><motion.div className={kit.meterFill} animate={{ scaleX: at / (stops.length - 1) }} transition={transitions.layout} /></div>
        <motion.span aria-hidden="true" animate={{ left: `${(at / (stops.length - 1)) * 100}%` }} transition={transitions.layout} style={{ position: 'absolute', top: 0, marginLeft: 'calc(var(--space-3) * -1)', width: 'var(--space-6)', height: 'var(--space-6)', borderRadius: '50%', background: 'var(--accent)', boxShadow: '0 0 0 var(--space-1) var(--accent-subtle)' }} />
      </div>
      <ol className={kit.list}>{stops.map((s, i) => <li key={s} className={i <= at ? undefined : kit.muted} aria-current={i === at ? 'step' : undefined}>{s}</li>)}</ol>
      <Row><Button size="sm" variant="secondary" onClick={() => setAt(0)}>Replay demo</Button></Row>
    </Panel>
  )
}
