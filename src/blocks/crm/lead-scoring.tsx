'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { Collapse, kit, Meter, Panel, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const leads = [{ name: 'Northwind', score: 82, reason: 'Visited pricing three times', signals: { Fit: 90, Intent: 80, Timing: 70 } }, { name: 'Initech', score: 54, reason: 'Downloaded one guide', signals: { Fit: 70, Intent: 45, Timing: 40 } }, { name: 'Globex', score: 91, reason: 'Asked for a demo', signals: { Fit: 95, Intent: 92, Timing: 85 } }]

/** Leads ranked by fit score with reasons and breakdowns, then pushed to a CRM. Sample data. */
export function LeadScoring() {
  const [open, setOpen] = useState('')
  const [pushed, setPushed] = useState<string[]>([])
  return (
    <Panel title="Inbound leads">
      {[...leads].sort((a, b) => b.score - a.score).map((l) => (
        <div key={l.name}>
          <button type="button" className={kit.choice} aria-expanded={open === l.name} onClick={() => setOpen(open === l.name ? '' : l.name)}>
            <svg viewBox="0 0 36 36" width="36" aria-hidden="true"><circle cx="18" cy="18" r="15" fill="none" stroke="var(--surface-muted)" strokeWidth="3" /><motion.circle cx="18" cy="18" r="15" fill="none" stroke={l.score > 75 ? 'var(--success)' : 'var(--warning)'} strokeWidth="3" transform="rotate(-90 18 18)" initial={{ pathLength: 0 }} animate={{ pathLength: l.score / 100 }} transition={transitions.chart} /><text x="18" y="22" textAnchor="middle" fontSize="11" fill="var(--foreground)">{l.score}</text></svg>
            <span className={kit.grow}>{l.name}<span className={`${kit.muted} ${kit.small}`} style={{ display: 'block' }}>{l.reason}</span></span>
          </button>
          <Collapse open={open === l.name}>
            <div className={kit.tile}>
              {Object.entries(l.signals).map(([k, v]) => <Row key={k}><span style={{ width: '4rem' }}>{k}</span><Meter label={`${l.name} ${k}`} value={v} /></Row>)}
              <Button size="sm" disabled={pushed.includes(l.name)} onClick={() => setPushed([...pushed, l.name])}>{pushed.includes(l.name) ? 'Sent to CRM (demo)' : 'Send to CRM'}</Button>
            </div>
          </Collapse>
        </div>
      ))}
    </Panel>
  )
}
