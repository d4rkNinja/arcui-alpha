'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { pop, transitions } from '../../../design-system/motion/presets'
import { kit, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** Days left on a trial as a ring, with a warning tone near the end and a collapsed pill. */
export function TrialCountdown({ total = 14, daysLeft = 9, loses = 'scheduled reports', onUpgrade }: { total?: number; daysLeft?: number; loses?: string; onUpgrade?: () => void }) {
  const [small, setSmall] = useState(false)
  const [upgraded, setUpgraded] = useState(false)
  const tone = upgraded ? 'var(--success)' : daysLeft <= 0 ? 'var(--danger)' : daysLeft <= 3 ? 'var(--warning)' : 'var(--accent)'
  const title = upgraded ? 'Plan active' : daysLeft <= 0 ? 'Trial expired' : `${daysLeft} days left`
  return (
    <motion.div layout {...pop} transition={transitions.layout} className={kit.panel} style={{ width: small ? 'fit-content' : '100%', borderRadius: small ? 'var(--radius-pill)' : 'var(--radius-panel)', padding: small ? 'var(--space-2) var(--space-3)' : undefined }}>
      <motion.div layout="position" className={`${kit.row} ${kit.wrap}`}>
        <svg viewBox="0 0 36 36" width="32" aria-hidden="true" style={{ transform: 'rotate(-90deg)' }}><circle cx="18" cy="18" r="15" fill="none" stroke="var(--surface-muted)" strokeWidth="4" /><motion.circle cx="18" cy="18" r="15" fill="none" stroke={tone} strokeWidth="4" strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: upgraded ? 1 : Math.max(0, daysLeft) / total }} transition={transitions.chart} /></svg>
        <span className={kit.grow} role="status"><Swap id={title}>{title}</Swap>{!small && !upgraded && <span className={kit.muted} style={{ display: 'block' }}>Without a plan you lose {loses}.</span>}</span>
        {!upgraded && <Row><Button size="sm" onClick={() => { setUpgraded(true); onUpgrade?.() }}>Upgrade</Button><Button size="sm" variant="ghost" onClick={() => setSmall(!small)}>{small ? 'Expand' : 'Snooze'}</Button></Row>}
      </motion.div>
    </motion.div>
  )
}
