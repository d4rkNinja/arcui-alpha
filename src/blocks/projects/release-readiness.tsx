'use client'
import { useState } from 'react'
import { kit, Mark, Meter, Panel, Row, Swap } from '../../components/kit/kit'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Button } from '../../components/actions/button/button'

const checks = ['Tests are green', 'Changelog written', 'Accessibility reviewed', 'Rollback plan ready']

/** A launch checklist that keeps prerequisites, progress and the final action together. */
export function ReleaseReadiness({ items = checks, version = '1.0.0', onShip }: { items?: string[]; version?: string; onShip?: () => void }) {
  const [done, setDone] = useState<string[]>([])
  const [shipped, setShipped] = useState(false)
  const ready = done.length === items.length
  return (
    <Panel title={`Release ${version}`} description={<Swap id={done.length}>{done.length} of {items.length} ready</Swap>}>
      <Meter label="Readiness" value={done.length} max={items.length} tone={ready ? 'success' : undefined} />
      {items.map((c) => <Checkbox key={c} label={c} disabled={shipped} checked={done.includes(c)} onCheckedChange={(v) => setDone(v === true ? [...done, c] : done.filter((x) => x !== c))} />)}
      {shipped ? <Row><Mark /><span role="status">Release {version} shipped.</span></Row> : <Button disabled={!ready} onClick={() => { setShipped(true); onShip?.() }}>Ship release</Button>}
      {!ready && <span className={kit.muted}>Finish every check to ship.</span>}
    </Panel>
  )
}
