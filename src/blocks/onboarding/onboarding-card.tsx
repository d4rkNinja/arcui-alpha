'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions, draw } from '../../design-system/motion/presets'
import { kit, Panel, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const scenes = [{ title: 'Create a space', body: 'Folders keep related work together.', d: 'M20 30h22l8 8h30v34H20z' }, { title: 'Add files', body: 'Drop anything in. It stays searchable.', d: 'M32 20h26l12 12v48H32zM58 20v12h12' }, { title: 'Invite the team', body: 'Everyone sees the same page.', d: 'M36 42a10 10 0 1 0 .1 0M64 42a10 10 0 1 0 .1 0M20 76c4-20 28-20 32 0M48 76c4-20 28-20 32 0' }, { title: 'Ship', body: 'Mark it done and celebrate quietly.', d: 'M50 18l24 10v20c0 18-12 28-24 34-12-6-24-16-24-34V28zM40 50l8 8 14-16' }]

/** A short tour with a line illustration that redraws for each idea. */
export function OnboardingCard({ onDone }: { onDone?: () => void }) {
  const [at, setAt] = useState(0)
  const scene = scenes[at]
  return (
    <Panel className={kit.center} style={{ maxWidth: 'var(--width-popover)' }}>
      <svg viewBox="0 0 100 100" width="128" aria-hidden="true" style={{ alignSelf: 'center' }}><motion.path key={at} d={scene.d} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" {...draw} transition={transitions.page} /></svg>
      <Step id={at}><h3 className={kit.heading}>{scene.title}</h3><p className={kit.muted}>{scene.body}</p></Step>
      <Row className={kit.center}>{scenes.map((s, i) => <button key={s.title} type="button" aria-label={`Step ${i + 1}: ${s.title}`} aria-current={i === at ? 'step' : undefined} onClick={() => setAt(i)} className={kit.bare} style={{ display: 'grid', placeItems: 'center', width: 'var(--control-height-xs)', height: 'var(--control-height-xs)' }}><motion.span animate={{ scale: i === at ? 1.6 : 1, backgroundColor: i === at ? 'var(--accent)' : 'var(--border-strong)' }} style={{ width: 'var(--space-2)', height: 'var(--space-2)', borderRadius: '50%' }} /></button>)}</Row>
      <Button onClick={() => { if (at === scenes.length - 1) { setAt(0); onDone?.() } else setAt(at + 1) }}>{at === scenes.length - 1 ? 'Start over' : 'Next'}</Button>
    </Panel>
  )
}
