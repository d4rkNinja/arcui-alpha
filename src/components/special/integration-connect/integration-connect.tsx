'use client'
import { useState } from 'react'
import { useInterval } from '../../../hooks/use-timers'
import { Collapse, kit, Panel, Pill, Row, Swap } from '../../kit/kit'
import { Button } from '../../actions/button/button'
import { Progress } from '../../feedback/progress/progress'

const apps = [{ name: 'Calendar', scopes: ['Read events', 'Create events'] }, { name: 'Mail', scopes: ['Read subjects'] }, { name: 'Tracker', scopes: ['Read issues', 'Comment'] }]

function App({ name, scopes }: { name: string; scopes: string[] }) {
  const [sync, setSync] = useState<number | null>(null)
  const [confirm, setConfirm] = useState(false)
  const connected = sync === 100
  useInterval(() => setSync((s) => Math.min(100, (s ?? 0) + 25)), sync !== null && sync < 100 ? 300 : null)
  return (
    <div className={kit.item} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
      <Row between>
        <span className={kit.grow}>{name}</span>
        <span role="status"><Swap id={String(sync === null) + connected}>{connected ? <Pill tone="success">Connected</Pill> : sync !== null ? <Pill tone="accent">Syncing</Pill> : null}</Swap></span>
        {sync === null && <Button size="sm" aria-label={`Connect ${name}`} onClick={() => setSync(0)}>Connect</Button>}
        {connected && !confirm && <Button size="sm" variant="ghost" aria-label={`Disconnect ${name}`} onClick={() => setConfirm(true)}>Disconnect</Button>}
        {confirm && <><Button size="sm" variant="danger" onClick={() => { setSync(null); setConfirm(false) }}>Confirm</Button><Button size="sm" variant="ghost" onClick={() => setConfirm(false)}>Keep</Button></>}
      </Row>
      {sync !== null && !connected && <Progress value={sync} label={`Syncing ${name}`} />}
      <Collapse open={connected}><Row wrap>{scopes.map((s) => <Pill key={s}>{s}</Pill>)}</Row></Collapse>
    </div>
  )
}

/** Connect tools inline: authorise, run a first sync, list granted scopes, disconnect. Simulated. */
export function IntegrationConnect({ integrations = apps }: { integrations?: { name: string; scopes: string[] }[] }) {
  return <Panel title="Connect your tools">{integrations.map((a) => <App key={a.name} {...a} />)}</Panel>
}
