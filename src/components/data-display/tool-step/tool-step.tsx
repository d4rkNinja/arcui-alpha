'use client'
import { Wrench } from 'lucide-react'
import { useState } from 'react'
import { useAsyncAction } from '../../../hooks/use-timers'
import { Collapse, kit, Pill, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'

/** One tool call in a transcript: approval, running state, then input and output on demand. */
export function ToolStep({ tool = 'search_docs', input = '{ "query": "motion tokens" }', output = '3 results found', needsApproval = true, run }: { tool?: string; input?: string; output?: string; needsApproval?: boolean; run?: () => Promise<unknown> }) {
  const action = useAsyncAction(run)
  const [open, setOpen] = useState(false)
  const [denied, setDenied] = useState(false)
  const status = denied ? 'Denied' : { idle: needsApproval ? 'Needs approval' : 'Queued', pending: 'Running', done: 'Done', error: 'Failed' }[action.state]
  return (
    <div className={kit.panel} style={{ gap: 'var(--space-2)', padding: 'var(--space-3)' }}>
      <button type="button" className={kit.choice} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Wrench size={16} aria-hidden="true" />
        <span className={`${kit.grow} ${kit.mono}`}>{tool}</span>
        <span role="status"><Swap id={status}><Pill tone={status === 'Done' ? 'success' : status === 'Failed' || denied ? 'danger' : 'accent'}>{status}</Pill></Swap></span>
      </button>
      <Collapse open={open}>
        <div className={kit.stack}><pre className={kit.code} tabIndex={0} aria-label="Input">{input}</pre>{action.state === 'done' && <pre className={kit.code} tabIndex={0} aria-label="Output">{output}</pre>}</div>
      </Collapse>
      {!denied && action.state !== 'done' && (
        <Row>
          <Button size="sm" loading={action.state === 'pending'} onClick={action.run}>{action.state === 'error' ? 'Retry' : needsApproval ? 'Approve' : 'Run'}</Button>
          {needsApproval && action.state === 'idle' && <Button size="sm" variant="ghost" onClick={() => setDenied(true)}>Deny</Button>}
        </Row>
      )}
    </div>
  )
}
