'use client'
import { useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { AnimatedList, Collapse, kit, Mark, Panel, Row, Spinner } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { DiffReview } from '../../components/data-display/diff-review/diff-review'

const steps = [{ title: 'Read the failing test', tool: 'read_file session.test.ts' }, { title: 'Find the cause', tool: 'search "expiresAt"' }, { title: 'Draft a two file change', tool: 'edit session.ts, clock.ts' }]

/** One card following a coding agent: steps stream in, it stops for approval, then reports. */
export function AgentSession() {
  const [at, setAt] = useState(0)
  const [decision, setDecision] = useState<'' | 'approved' | 'returned'>('')
  const [open, setOpen] = useState('')
  const waiting = at >= steps.length && !decision
  useInterval(() => setAt(at + 1), at < steps.length ? 900 : null)
  const restart = () => { setAt(0); setDecision('') }
  return (
    <Panel title="Fix session expiry" description={waiting ? 'Waiting for your review' : decision ? 'Finished' : 'Working'}>
      {decision ? (
        <div className={kit.stack}>
          <Row><Mark ok={decision === 'approved'} /><span role="status">{decision === 'approved' ? '2 files changed, 48 tests passed.' : 'Sent back. Nothing was written.'}</span></Row>
          <Row>{decision === 'approved' && <Button>Open pull request</Button>}<Button variant="ghost" onClick={restart}>Run again</Button></Row>
        </div>
      ) : (
        <AnimatedList items={steps.slice(0, at + 1)} getKey={(s) => s.title} label="Steps">
          {(s, i) => (
            <div>
              <button type="button" className={kit.choice} aria-expanded={open === s.title} onClick={() => setOpen(open === s.title ? '' : s.title)}>{i < at ? <Mark size="var(--icon-md)" /> : <Spinner />}<span>{s.title}</span></button>
              <Collapse open={open === s.title}><pre className={kit.code}>{s.tool}</pre></Collapse>
            </div>
          )}
        </AnimatedList>
      )}
      {waiting && <><DiffReview hunks={[{ id: 'a', before: 'if (now > expiresAt)', after: 'if (clock.now() >= expiresAt)' }]} /><Row><Button onClick={() => setDecision('approved')}>Approve and write</Button><Button variant="secondary" onClick={() => setDecision('returned')}>Send back</Button></Row></>}
    </Panel>
  )
}
