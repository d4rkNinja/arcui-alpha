'use client'
import { useState } from 'react'
import { useStream } from '../../hooks/use-timers'
import { Collapse, kit, Meter, Panel, Pill, Row } from '../../components/kit/kit'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { Button } from '../../components/actions/button/button'

const drivers = [{ name: 'Fewer paid clicks', share: 58 }, { name: 'Checkout errors', share: 27 }, { name: 'Holiday week', share: 15 }]
const answers: Record<string, string> = { why: 'Orders fell 9% mainly because paid traffic dropped after the campaign ended.', next: 'Restart the two best campaigns and fix the checkout validation error.' }

/** A KPI that explains itself with ranked drivers and follow up questions. Sample analysis. */
export function AiInsightCard() {
  const [ask, setAsk] = useState('')
  const stream = useStream(answers[ask] ?? '', !!ask)
  return (
    <Panel title="Orders" actions={<Pill tone="danger">-9%</Pill>} style={{ maxWidth: 'var(--width-panel)' }}>
      <span className={kit.display}>1,284</span>
      <Sparkline data={[60, 64, 63, 68, 66, 61, 55, 52]} label="Orders trend" tone="danger" />
      <Button variant="secondary" aria-expanded={!!ask} onClick={() => setAsk(ask ? '' : 'why')}>{ask ? 'Hide explanation' : 'Explain this'}</Button>
      <Collapse open={!!ask}>
        <div className={kit.stack}>
          <p aria-live="polite">{stream.text}</p>
          {drivers.map((d, i) => <Row key={d.name}><span className={kit.avatarDot}>{i + 1}</span><span className={kit.grow}>{d.name}<Meter label={d.name} value={d.share} /></span><span className={kit.num}>{d.share}%</span></Row>)}
          <Button size="sm" variant="ghost" onClick={() => setAsk(ask === 'why' ? 'next' : 'why')}>{ask === 'why' ? 'What should we do?' : 'Why did it change?'}</Button>
        </div>
      </Collapse>
    </Panel>
  )
}
