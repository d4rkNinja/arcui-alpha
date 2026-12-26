'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useInterval } from '../../../hooks/use-timers'
import { kit, Panel, Pill, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

const sample = [{ name: 'Browser', says: 'Where is app.example.com?' }, { name: 'Resolver', says: 'Not cached. Asking a root server.' }, { name: 'Root server', says: 'Ask the .com servers.' }, { name: 'TLD server', says: 'Ask the authoritative server.' }, { name: 'Authoritative', says: 'The address is 203.0.113.10.' }]

/** Follow one request hop by hop; a second lookup is served from cache. */
export function RequestPath({ hops = sample, stepMs = 900 }: { hops?: { name: string; says: string }[]; stepMs?: number }) {
  const [at, setAt] = useState(-1)
  const [cached, setCached] = useState(false)
  const last = cached ? 1 : hops.length - 1
  useInterval(() => setAt((a) => a + 1), at >= 0 && at < last ? stepMs : null)
  const done = at >= last
  return (
    <Panel title="Name lookup" actions={<Button size="sm" onClick={() => { setCached(done || cached); setAt(0) }}>{at < 0 ? 'Resolve' : 'Look up again'}</Button>}>
      <ol className={kit.list}>
        {hops.map((h, i) => (
          <li key={h.name} className={kit.item} style={{ position: 'relative' }} aria-current={at === i ? 'step' : undefined}>
            {at === i && <motion.span layoutId="request-hop" transition={transitions.layout} style={{ position: 'absolute', inset: 0, borderRadius: 'inherit', background: 'var(--accent-subtle)' }} />}
            <span className={kit.grow} style={{ position: 'relative' }}>{h.name}</span>
            {i <= at && i <= last && <Pill tone={done ? 'success' : 'accent'}>{done ? 'Done' : 'Reached'}</Pill>}
          </li>
        ))}
      </ol>
      <p role="status" className={kit.secondary}><Swap id={`${at}-${cached}`}>{at < 0 ? 'Ready' : cached && done ? 'Answered from the resolver cache.' : hops[Math.min(at, last)].says}</Swap></p>
    </Panel>
  )
}
