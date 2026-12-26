'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { compact } from '../../../utilities/cx'
import { kit, Panel, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** A context window as 100 cells filled by category, with attach and compact actions. */
export function TokenBudget({ limit = 200_000 }: { limit?: number }) {
  const [files, setFiles] = useState(1)
  const [compacted, setCompacted] = useState(false)
  const parts = [{ name: 'System', tokens: 8000, color: 'var(--series-2)' }, { name: 'Tools', tokens: 14000, color: 'var(--series-3)' }, { name: 'Files', tokens: files * 22000, color: 'var(--series-4)' }, { name: 'Messages', tokens: compacted ? 9000 : 64000, color: 'var(--series-1)' }]
  const used = parts.reduce((a, p) => a + p.tokens, 0)
  const cells = parts.flatMap((p) => Array.from({ length: Math.round((p.tokens / limit) * 100) }, () => p.color)).slice(0, 100)
  return (
    <Panel title="Context window" description={<Swap id={used}>{compact(used)} of {compact(limit)} tokens used</Swap>}>
      <div role="img" aria-label={`${Math.round((used / limit) * 100)} percent full`} style={{ display: 'grid', gridTemplateColumns: 'repeat(20, minmax(0, 1fr))', gap: 'var(--space-1)' }}>
        {Array.from({ length: 100 }, (_, i) => (
          <span key={i} style={{ aspectRatio: '1', borderRadius: 'var(--space-1)', background: 'var(--surface-muted)', overflow: 'hidden' }}>
            <AnimatePresence initial={false}>
              {cells[i] && <motion.span key={cells[i]} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={transitions.spring} style={{ display: 'block', width: '100%', height: '100%', background: cells[i] }} />}
            </AnimatePresence>
          </span>
        ))}
      </div>
      <Row wrap>{parts.map((p) => <span key={p.name} className={kit.row}><span aria-hidden="true" style={{ width: 'var(--space-2)', height: 'var(--space-2)', borderRadius: '50%', background: p.color }} />{p.name} {compact(p.tokens)}</span>)}</Row>
      {used / limit > 0.8 && <p role="alert" className={kit.warning}>Close to the limit. Compact the conversation.</p>}
      <Row>
        <Button size="sm" variant="secondary" disabled={used + 22000 > limit} onClick={() => setFiles(files + 1)}>Attach file</Button>
        <Button size="sm" disabled={compacted} onClick={() => setCompacted(true)}>Compact</Button>
      </Row>
    </Panel>
  )
}
