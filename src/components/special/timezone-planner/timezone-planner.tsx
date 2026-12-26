'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Panel, Pill, Swap } from '../../kit/kit'
import { Slider } from '../../inputs/slider/slider'

const sample = [{ city: 'Lisbon', offset: 0 }, { city: 'New York', offset: -5 }, { city: 'Bengaluru', offset: 5.5 }, { city: 'Tokyo', offset: 9 }]
const fmt = (h: number) => { const v = ((h % 24) + 24) % 24; return `${String(Math.floor(v)).padStart(2, '0')}:${v % 1 ? '30' : '00'}` }

/** Drag an hour in UTC and see who is inside working hours. */
export function TimezonePlanner({ cities = sample, workday = [9, 18] }: { cities?: { city: string; offset: number }[]; workday?: [number, number] }) {
  const [utc, setUtc] = useState(13)
  const state = cities.map((c) => { const local = (((utc + c.offset) % 24) + 24) % 24; return { ...c, local, working: local >= workday[0] && local < workday[1] } })
  return (
    <Panel title="Find a shared hour" description={`${state.filter((s) => s.working).length} of ${cities.length} cities at work`}>
      <Slider label="Hour (UTC)" min={0} max={23} value={utc} onValueChange={setUtc} format={(v) => fmt(v)} />
      <ul className={kit.list}>
        {state.map((c) => (
          <li key={c.city} className={kit.item}>
            <span className={kit.grow}>{c.city}</span>
            <span aria-hidden="true" className={kit.meter} style={{ maxWidth: 'var(--space-24)' }}>
              <motion.span className={kit.meterFill} data-tone={c.working ? 'success' : undefined} animate={{ scaleX: c.local / 24 }} transition={transitions.spring} />
            </span>
            <span className={kit.num}><Swap id={c.local}>{fmt(utc + c.offset)}</Swap></span>
            <Pill tone={c.working ? 'success' : 'neutral'}>{c.working ? 'Working' : 'Off'}</Pill>
          </li>
        ))}
      </ul>
    </Panel>
  )
}
