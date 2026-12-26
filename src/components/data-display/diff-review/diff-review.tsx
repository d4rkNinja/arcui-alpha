'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { collapse } from '../../../design-system/motion/presets'
import { kit, Panel, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

export type Hunk = { id: string; before: string; after: string }
const sample: Hunk[] = [{ id: 'a', before: 'const t = 300', after: 'const t = duration.standard' }, { id: 'b', before: 'color: "black"', after: 'color: "var(--foreground)"' }, { id: 'c', before: 'if (x == null)', after: 'if (x === null)' }]

/** Accept or reject proposed edits one by one, or all with Ctrl or Cmd plus Enter. */
export function DiffReview({ hunks = sample, onDone }: { hunks?: Hunk[]; onDone?: (accepted: string[]) => void }) {
  const [decided, setDecided] = useState<Record<string, boolean>>({})
  const pending = hunks.filter((h) => decided[h.id] === undefined)
  const decide = (ids: string[], ok: boolean) => {
    const next = { ...decided }
    ids.forEach((id) => (next[id] = ok))
    setDecided(next)
    if (hunks.every((h) => next[h.id] !== undefined)) onDone?.(hunks.filter((h) => next[h.id]).map((h) => h.id))
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') decide(pending.map((h) => h.id), true) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return (
    <Panel title="Suggested edits" description={<Swap id={pending.length}>{pending.length} pending</Swap>} actions={<Button size="sm" disabled={!pending.length} onClick={() => decide(pending.map((h) => h.id), true)}>Accept all</Button>}>
      <AnimatePresence initial={false}>
        {pending.map((h) => (
          <motion.div key={h.id} {...collapse} style={{ overflow: 'hidden' }} className={kit.stack}>
            <pre className={kit.code} tabIndex={0} aria-label="Proposed change"><del className={kit.danger}>- {h.before}</del>{'\n'}<ins className={kit.success} style={{ textDecoration: 'none' }}>+ {h.after}</ins></pre>
            <Row><Button size="sm" variant="secondary" onClick={() => decide([h.id], true)}>Accept</Button><Button size="sm" variant="ghost" onClick={() => decide([h.id], false)}>Reject</Button></Row>
          </motion.div>
        ))}
      </AnimatePresence>
      <pre className={kit.code} tabIndex={0} aria-label="Result">{hunks.map((h) => (decided[h.id] ? h.after : h.before)).join('\n')}</pre>
      {!pending.length && <Button size="sm" variant="ghost" onClick={() => setDecided({})}>Review again</Button>}
    </Panel>
  )
}
