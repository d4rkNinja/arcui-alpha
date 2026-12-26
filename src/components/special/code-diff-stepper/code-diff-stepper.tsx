'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { kit, Panel, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const sample = [
  { note: 'Start with a fetch', code: 'async function load() {\n  const res = await fetch(url)\n  return res.json()\n}' },
  { note: 'Handle failures', code: 'async function load() {\n  const res = await fetch(url)\n  if (!res.ok) throw new Error("Failed")\n  return res.json()\n}' },
  { note: 'Allow cancellation', code: 'async function load(signal) {\n  const res = await fetch(url, { signal })\n  if (!res.ok) throw new Error("Failed")\n  return res.json()\n}' },
]

/** Step through versions of a snippet; unchanged lines glide to their new position. */
export function CodeDiffStepper({ steps = sample }: { steps?: { note: string; code: string }[] }) {
  const [at, setAt] = useState(0)
  const seen = new Map<string, number>()
  const lines = steps[at].code.split('\n').map((line) => { const n = seen.get(line) ?? 0; seen.set(line, n + 1); return { key: `${line}#${n}`, line } })
  const previous = new Set(steps[Math.max(0, at - 1)].code.split('\n'))
  return (
    <Panel title={<Swap id={at}>{steps[at].note}</Swap>}>
      <pre className={kit.code} aria-label={`Version ${at + 1} of ${steps.length}`} tabIndex={0}>
        <AnimatePresence mode="popLayout" initial={false}>
          {lines.map(({ key, line }) => (
            <motion.div key={key} layout="position" initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={transitions.layout} style={{ background: at > 0 && !previous.has(line) ? 'var(--accent-subtle)' : undefined }}>{line || ' '}</motion.div>
          ))}
        </AnimatePresence>
      </pre>
      <Row between>
        <Button size="sm" variant="secondary" disabled={at === 0} onClick={() => setAt(at - 1)}>Previous</Button>
        <span role="status" className={kit.muted}>{at + 1} / {steps.length}</span>
        <Button size="sm" variant="secondary" disabled={at === steps.length - 1} onClick={() => setAt(at + 1)}>Next</Button>
      </Row>
    </Panel>
  )
}
