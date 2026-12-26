'use client'
import { useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { AnimatedList, kit, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Select } from '../../components/inputs/select/select'
import { Textarea } from '../../components/inputs/textarea/textarea'

const payloads: Record<string, string> = { 'order.paid': '{\n  "amount": 4200\n}', 'user.invited': '{\n  "email": "ana@example.com"\n}' }
const stages = ['Signed', 'Sent', '200 OK']

/** Edit a payload, send a signed test event and follow it to a response. Simulated endpoint. */
export function WebhookTester() {
  const [type, setType] = useState('order.paid')
  const [body, setBody] = useState(payloads['order.paid'])
  const [stage, setStage] = useState(-1)
  const [log, setLog] = useState<{ id: number; type: string }[]>([])
  useInterval(() => { setStage(stage + 1); if (stage + 1 === stages.length - 1) setLog([{ id: log.length + 1, type }, ...log]) }, stage >= 0 && stage < stages.length - 1 ? 500 : null)
  let error = ''
  try { JSON.parse(body) } catch { error = 'Payload is not valid JSON.' }
  return (
    <Panel title="Send a test event">
      <Select label="Event" value={type} onValueChange={(v) => { setType(v); setBody(payloads[v]); setStage(-1) }} options={Object.keys(payloads).map((k) => ({ value: k, label: k }))} />
      <Textarea label="Payload" value={body} onChange={(e) => setBody(e.target.value)} error={error || undefined} />
      <Row><Button disabled={!!error} onClick={() => setStage(0)}>Send event</Button><span role="status">{stage >= 0 && <Pill tone={stage === 2 ? 'success' : 'accent'}><Swap id={stage}>{stages[stage]}</Swap></Pill>}</span></Row>
      {stage === 2 && <pre className={kit.code} tabIndex={0} aria-label="Response">{'HTTP/1.1 200 OK\ncontent-type: application/json\n\n{ "received": true }'}</pre>}
      <AnimatedList items={log} getKey={(l) => l.id} label="Recent deliveries">{(l) => <div className={kit.item}><span className={kit.grow}>{l.type} #{l.id}</span><Button size="sm" variant="ghost" aria-label={`Resend ${l.id}`} onClick={() => { setType(l.type); setStage(0) }}>Resend</Button></div>}</AnimatedList>
    </Panel>
  )
}
