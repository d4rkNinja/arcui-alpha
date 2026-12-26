'use client'
import { motion } from 'motion/react'
import { GitBranch, Mail, Sparkles, Send } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { Collapse, kit, Mark, Panel, Spinner } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type FlowStep = { title: string; icon: ReactNode; output: string }
const sample: FlowStep[] = [{ title: 'Email arrives', icon: <Mail size={16} />, output: 'From: customer@example.com' }, { title: 'Summarise', icon: <Sparkles size={16} />, output: 'Asks to move the renewal date.' }, { title: 'If billing', icon: <GitBranch size={16} />, output: 'Condition matched.' }, { title: 'Notify channel', icon: <Send size={16} />, output: 'Posted to #billing.' }]

/** An automation on a single rail; a test run travels down and opens each output. */
export function WorkflowSteps({ steps = sample }: { steps?: FlowStep[] }) {
  const [at, setAt] = useState(-1)
  const [open, setOpen] = useState<number | null>(null)
  useInterval(() => { setOpen(at); setAt(at + 1) }, at >= 0 && at < steps.length ? 800 : null)
  return (
    <Panel title="Automation" actions={<Button size="sm" onClick={() => { setOpen(null); setAt(0) }}>Test run</Button>}>
      <ol className={kit.list} style={{ position: 'relative' }}>
        <motion.span aria-hidden="true" style={{ position: 'absolute', left: 'var(--space-6)', top: 0, bottom: 0, width: 'var(--border-width)', background: 'var(--accent)', transformOrigin: 'top' }} animate={{ scaleY: Math.max(0, at) / steps.length }} transition={transitions.chart} />
        {steps.map((s, i) => (
          <li key={s.title} style={{ position: 'relative' }}>
            <button type="button" className={kit.choice} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              <span aria-hidden="true">{s.icon}</span>
              <span className={kit.grow}>{s.title}</span>
              {at === i ? <Spinner /> : at > i ? <Mark size="var(--icon-md)" /> : null}
            </button>
            <Collapse open={open === i}><p className={kit.tile}>{at > i ? s.output : 'Run a test to see output.'}</p></Collapse>
          </li>
        ))}
      </ol>
    </Panel>
  )
}
