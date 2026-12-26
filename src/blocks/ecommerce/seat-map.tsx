'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { money } from '../../utilities/cx'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const rowNames = ['A', 'B', 'C', 'D', 'E']
const priceOf = (r: number) => (r < 2 ? 80 : r < 4 ? 55 : 35)
const sold = new Set(['A3', 'A4', 'B7', 'C2', 'D5', 'E8'])

/** A curved hall with tiers, sold seats, zoom, a hold countdown and a live total. */
export function SeatMap({ fee = 3 }: { fee?: number }) {
  const [picked, setPicked] = useState<string[]>([])
  const [zoom, setZoom] = useState(1)
  const [left, setLeft] = useState(300)
  useInterval(() => { if (left <= 1) { setPicked([]); setLeft(300) } else setLeft(left - 1) }, picked.length ? 1000 : null)
  const total = picked.reduce((a, s) => a + priceOf(rowNames.indexOf(s[0])) + fee, 0)
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : picked.length < 6 ? [...picked, id] : picked)
  return (
    <Panel title="Choose seats" actions={<Row><Button size="sm" variant="secondary" aria-label="Zoom out" disabled={zoom <= 1} onClick={() => setZoom(zoom - 0.25)}>−</Button><Button size="sm" variant="secondary" aria-label="Zoom in" disabled={zoom >= 2} onClick={() => setZoom(zoom + 0.25)}>+</Button></Row>}>
      <div className={kit.scroll} tabIndex={0} role="region" aria-label="Hall plan" style={{ height: '17rem' }}>
        <motion.svg viewBox="0 0 300 170" animate={{ width: `${zoom * 100}%` }} transition={transitions.spring} style={{ display: 'block' }}>
          <path d="M80 14 Q150 0 220 14" fill="none" stroke="var(--border-strong)" strokeWidth="5" /><text x="150" y="26" textAnchor="middle" fontSize="8" fill="var(--text-muted)">Stage</text>
          {rowNames.map((r, ri) => Array.from({ length: 10 }, (_, i) => {
            const id = `${r}${i + 1}`, a = ((i - 4.5) / 9) * 1.3
            const rad = 110 + ri * 22, x = 150 + rad * Math.sin(a), y = -55 + rad * Math.cos(a)
            const taken = sold.has(id), on = picked.includes(id)
            return <motion.circle key={id} cx={x} cy={y} r="7" role="checkbox" aria-checked={on} aria-disabled={taken || undefined} aria-label={`Seat ${id}, ${taken ? 'sold' : money(priceOf(ri))}`} tabIndex={taken ? -1 : 0} onClick={() => !taken && toggle(id)} onKeyDown={(e) => { if (!taken && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(id) } }} animate={{ scale: on ? 1.2 : 1 }} transition={transitions.gesture} fill={taken ? 'var(--border)' : on ? 'var(--accent)' : 'var(--surface)'} stroke={`var(--series-${ri < 2 ? 2 : ri < 4 ? 1 : 4})`} strokeWidth="1.5" style={{ cursor: taken ? 'default' : 'pointer' }} />
          }))}
        </motion.svg>
      </div>
      <Row between wrap><span role="status"><Swap id={picked.join()}>{picked.length ? `${picked.join(', ')} held for ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'No seats selected'}</Swap></span><span className={kit.title}><Swap id={total}>{money(total)}</Swap></span></Row>
      <span className={kit.muted}>Includes {money(fee)} fee per seat. Up to 6 seats.</span>
    </Panel>
  )
}
