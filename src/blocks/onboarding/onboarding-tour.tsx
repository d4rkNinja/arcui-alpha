'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { kit, Mark, Meter, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const stops = [{ id: 'nav', title: 'Navigation', tip: 'Switch areas from here.' }, { id: 'search', title: 'Search', tip: 'Find anything with one query.' }, { id: 'create', title: 'Create', tip: 'Start new work from this button.' }]

/** A checklist that moves a highlight around the app and keeps progress so you can resume. */
export function OnboardingTour() {
  const [active, setActive] = useState<number | null>(null)
  const [done, setDone] = useState<string[]>([])
  const next = () => {
    const i = active!
    setDone([...new Set([...done, stops[i].id])])
    setActive(i + 1 < stops.length ? i + 1 : null)
  }
  return (
    <div className={kit.split} style={{ ['--split-a' as string]: '2fr' }}>
      <Panel title="Your app">
        {stops.map((s, i) => (
          <div key={s.id} className={kit.item} style={{ position: 'relative' }}>
            {active === i && <motion.span layoutId="tour-ring" aria-hidden="true" transition={transitions.layout} style={{ position: 'absolute', inset: -2, borderRadius: 'var(--radius-control)', boxShadow: '0 0 0 2px var(--accent)' }} />}
            {s.title} area
          </div>
        ))}
        {active !== null && <motion.div key={active} className={kit.tile} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} role="dialog" aria-label="Tour tip"><p>{stops[active].tip}</p><Row><Button size="sm" onClick={next}>{active === stops.length - 1 ? 'Finish' : 'Next'}</Button><Button size="sm" variant="ghost" onClick={() => setActive(null)}>Close</Button></Row></motion.div>}
      </Panel>
      <Panel title="Getting started">
        <Meter label="Tour progress" value={done.length} max={stops.length} />
        {stops.map((s) => <Row key={s.id}>{done.includes(s.id) ? <Mark size="var(--icon-md)" /> : <span aria-hidden="true" style={{ width: 'var(--icon-md)' }}>○</span>}<span>{s.title}</span></Row>)}
        <Button size="sm" onClick={() => setActive(Math.max(0, stops.findIndex((s) => !done.includes(s.id))))}>{done.length === 0 ? 'Start tour' : done.length === stops.length ? 'Replay tour' : 'Resume tour'}</Button>
      </Panel>
    </div>
  )
}
