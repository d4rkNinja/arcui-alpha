'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { page } from '../../design-system/motion/presets'
import { kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

const queue = [{ id: 1, tool: 'send_email', reason: 'The customer asked for the invoice copy.', args: 'to: billing@example.com' }, { id: 2, tool: 'run_migration', reason: 'The new field needs a column.', args: 'ALTER TABLE orders ADD note text' }, { id: 3, tool: 'send_email', reason: 'Follow up after the call.', args: 'to: lead@example.com' }]

/** Permission prompts for agent actions: approve, deny or always allow a tool. */
export function AgentApprovals() {
  const [pending, setPending] = useState(queue)
  const [allowed, setAllowed] = useState<string[]>([])
  const [log, setLog] = useState<string[]>([])
  const current = pending[0]
  const decide = (verb: string) => {
    if (verb === 'Always') { setAllowed([...allowed, current.tool]); const auto = pending.filter((p) => p.tool === current.tool); setPending(pending.filter((p) => p.tool !== current.tool)); setLog([...log, ...auto.map((a) => `Approved ${a.tool}`)]); return }
    setLog([...log, `${verb} ${current.tool}`])
    setPending(pending.slice(1))
  }
  return (
    <Panel title="Approvals" actions={<Pill tone={pending.length ? 'warning' : 'success'}>{pending.length} waiting</Pill>}>
      <AnimatePresence mode="wait" initial={false}>
        {current ? (
          <motion.div key={current.id} className={kit.tile} {...page()}>
            <span className={kit.heading}>{current.tool}</span><p>{current.reason}</p><pre className={kit.code}>{current.args}</pre>
            <Row wrap><Button onClick={() => decide('Approved')}>Approve</Button><Button variant="secondary" onClick={() => decide('Denied')}>Deny</Button><Button variant="ghost" onClick={() => decide('Always')}>Always allow {current.tool}</Button></Row>
          </motion.div>
        ) : <motion.div key="empty" {...page()}><p>Nothing waiting.</p><Button size="sm" variant="ghost" onClick={() => { setPending(queue); setLog([]); setAllowed([]) }}>Reset demo</Button></motion.div>}
      </AnimatePresence>
      {log.length > 0 && <ul className={kit.list} aria-label="Decisions">{log.map((l, i) => <li key={i} className={kit.muted}>{l}</li>)}</ul>}
    </Panel>
  )
}
