'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { Collapse, kit, Mark, Spinner, Swap } from '../../kit/kit'

const sample = ['Reading the repository', 'Planning the change', 'Editing two files', 'Running tests']

/** A live status pill for a running agent that opens into the steps so far. */
export function AgentPill({ steps = sample, agent = 'Assistant', stepMs = 2000 }: { steps?: string[]; agent?: string; stepMs?: number }) {
  const [at, setAt] = useState(0)
  const [seconds, setSeconds] = useState(0)
  const [open, setOpen] = useState(false)
  const done = at >= steps.length
  useInterval(() => setAt(at + 1), done ? null : stepMs)
  useInterval(() => setSeconds((s) => s + 1), done ? null : 1000)
  return (
    <motion.div layout transition={transitions.layout} className={kit.panel} style={{ maxWidth: 'var(--width-panel)', borderRadius: 'var(--radius-surface)', padding: 'var(--space-2)' }}>
      <motion.button layout="position" type="button" className={kit.choice} aria-expanded={open} onClick={() => setOpen(!open)}>
        {done ? <Mark /> : <Spinner label={`${agent} working`} />}
        <span className={`${kit.grow} ${kit.truncate}`} role="status"><Swap id={at}>{done ? `${agent} finished` : steps[at]}</Swap></span>
        <span className={`${kit.num} ${kit.muted}`}>{seconds}s</span>
      </motion.button>
      <Collapse open={open}>
        <ol className={kit.list}>{steps.slice(0, at + 1).map((s, i) => <li key={s} className={kit.row}>{i < at ? <Mark size="var(--icon-md)" /> : <Spinner />}{s}</li>)}</ol>
      </Collapse>
    </motion.div>
  )
}
