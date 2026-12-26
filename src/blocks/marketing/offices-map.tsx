'use client'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { draw, transitions } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Row, Step } from '../../components/kit/kit'

const offices = [{ city: 'San Francisco', x: 14, y: 36, offset: -8 }, { city: 'Lisbon', x: 45, y: 34, offset: 0 }, { city: 'Bengaluru', x: 68, y: 50, offset: 5.5 }, { city: 'Tokyo', x: 85, y: 36, offset: 9 }]

/** A dotted world with office pulses, local times and an arc from headquarters. */
export function OfficesMap() {
  const [active, setActive] = useState(1)
  // Unknown until mounted, so server and client render the same markup.
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => setNow(new Date()), [])
  useInterval(() => setNow(new Date()), 30000)
  const o = offices[active]
  const local = (offset: number) => (now ? new Date(now.getTime() + offset * 3600000).toISOString().slice(11, 16) : '--:--')
  const hq = offices[1]
  return (
    <Panel title="Offices">
      <svg viewBox="0 0 100 70" width="100%" role="img" aria-label="World map with office locations">
        {Array.from({ length: 280 }, (_, i) => <circle key={i} cx={(i % 28) * 3.6 + 1.5} cy={Math.floor(i / 28) * 7 + 2} r="0.45" fill="var(--border-strong)" />)}
        {active !== 1 && <motion.path key={active} d={`M${hq.x} ${hq.y} Q ${(hq.x + o.x) / 2} ${Math.min(hq.y, o.y) - 18} ${o.x} ${o.y}`} fill="none" stroke="var(--accent)" strokeWidth="0.6" {...draw} />}
        {offices.map((f, i) => <motion.circle key={f.city} cx={f.x} cy={f.y} fill="var(--accent)" initial={false} animate={{ r: i === active ? 2.2 : 1.2 }} transition={transitions.gesture} />)}
      </svg>
      <Row wrap role="group" aria-label="Choose an office">{offices.map((f, i) => <button key={f.city} type="button" className={kit.choice} style={{ width: 'auto' }} aria-pressed={i === active} onClick={() => setActive(i)}>{f.city}</button>)}</Row>
      <Step id={active}><p role="status">{o.city}: {local(o.offset)} local time</p></Step>
    </Panel>
  )
}
