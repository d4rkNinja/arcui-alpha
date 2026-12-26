'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { draw } from '../../design-system/motion/presets'
import { useInterval } from '../../hooks/use-timers'
import { money } from '../../utilities/cx'
import { AnimatedList, kit, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const cities = [{ name: 'Lisbon', lat: 39, lon: -9 }, { name: 'New York', lat: 41, lon: -74 }, { name: 'Lagos', lat: 6, lon: 3 }, { name: 'Mumbai', lat: 19, lon: 73 }, { name: 'São Paulo', lat: -23, lon: -46 }, { name: 'Stockholm', lat: 59, lon: 18 }]
const project = (lat: number, lon: number, rot: number) => { const p = (lat * Math.PI) / 180, l = ((lon + rot) * Math.PI) / 180; return { x: 100 + 85 * Math.cos(p) * Math.sin(l), y: 100 - 85 * Math.sin(p), front: Math.cos(p) * Math.cos(l) > 0 } }

/** A dotted globe where simulated payments arc to headquarters. */
export function PaymentsGlobe() {
  const [rot, setRot] = useState(20)
  const [running, setRunning] = useState(true)
  const [payments, setPayments] = useState([{ id: 1, city: 1, amount: 240 }])
  useInterval(() => setPayments((p) => [{ id: p[0].id + 1, city: 1 + (p[0].id % (cities.length - 1)), amount: 80 + ((p[0].id * 97) % 400) }, ...p].slice(0, 4)), running ? 1600 : null)
  const hq = project(cities[0].lat, cities[0].lon, rot)
  const last = payments[0]
  const from = project(cities[last.city].lat, cities[last.city].lon, rot)
  return (
    <Panel title="Payments" actions={<Button size="sm" variant="secondary" onClick={() => setRunning(!running)}>{running ? 'Pause' : 'Resume'}</Button>}>
      <svg viewBox="0 0 200 200" role="img" aria-label="Globe with live sample payments" style={{ width: '100%', maxWidth: 'var(--width-popover)', alignSelf: 'center', cursor: 'ew-resize', touchAction: 'pan-y' }} onPointerMove={(e) => e.buttons && setRot((v) => v + e.movementX)}>
        <circle cx="100" cy="100" r="88" fill="var(--surface-muted)" />
        {Array.from({ length: 13 }, (_, i) => -60 + i * 10).flatMap((lat) => Array.from({ length: 24 }, (_, j) => { const d = project(lat, j * 15 - 180, rot); return d.front ? <circle key={`${lat}-${j}`} cx={d.x} cy={d.y} r="0.9" fill="var(--border-strong)" /> : null }))}
        {from.front && hq.front && <motion.path key={last.id} d={`M${from.x} ${from.y} Q ${(from.x + hq.x) / 2} ${Math.min(from.y, hq.y) - 30} ${hq.x} ${hq.y}`} fill="none" stroke="var(--accent)" strokeWidth="1.5" {...draw} />}
        {cities.map((c, i) => { const d = project(c.lat, c.lon, rot); return d.front ? <circle key={c.name} cx={d.x} cy={d.y} r={i ? 2.5 : 4} fill="var(--accent)" /> : null })}
      </svg>
      <Row><Button size="sm" variant="ghost" aria-label="Rotate west" onClick={() => setRot(rot - 30)}>←</Button><Button size="sm" variant="ghost" aria-label="Rotate east" onClick={() => setRot(rot + 30)}>→</Button></Row>
      <AnimatedList items={payments} getKey={(p) => p.id} label="Recent payments">{(p) => <div className={kit.item}><span className={kit.grow}>{cities[p.city].name}</span><span className={kit.num}>{money(p.amount)}</span></div>}</AnimatedList>
    </Panel>
  )
}
