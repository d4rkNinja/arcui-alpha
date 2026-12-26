'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { kit, Meter, Panel, Row, Swap } from '../../components/kit/kit'
import { Slider } from '../../components/inputs/slider/slider'
import { Switch } from '../../components/inputs/switch/switch'
import { Button } from '../../components/actions/button/button'

/** Set an alert threshold on live spend, choose channels and preview the message. */
export function SpendAlert({ spend = 620, budget = 1000 }: { spend?: number; budget?: number }) {
  const [threshold, setThreshold] = useState(80)
  const [channels, setChannels] = useState<Record<string, boolean>>({ Email: true, Chat: false, Pager: false })
  const [stop, setStop] = useState(false)
  const [saved, setSaved] = useState(false)
  const at = (budget * threshold) / 100
  const on = Object.keys(channels).filter((c) => channels[c])
  return (
    <Panel title="Spend alert" description={`${money(spend)} of ${money(budget)} used`}>
      <div style={{ position: 'relative' }}><Meter label="Spend" value={spend} max={budget} tone={spend >= at ? 'warning' : undefined} /><span aria-hidden="true" style={{ position: 'absolute', insetBlock: 'calc(var(--space-1) * -1)', left: `${threshold}%`, width: '2px', background: 'var(--foreground)', transition: 'left var(--duration-standard) var(--ease-standard)' }} /></div>
      <Slider label="Alert at" min={10} max={100} step={5} value={threshold} onValueChange={(v) => { setThreshold(v); setSaved(false) }} format={(v) => `${v}%`} />
      {Object.keys(channels).map((c) => <Switch key={c} label={c} checked={channels[c]} onCheckedChange={(v) => { setChannels({ ...channels, [c]: v }); setSaved(false) }} />)}
      <Switch label="Stop usage at the budget" checked={stop} onCheckedChange={setStop} />
      <div className={kit.tile} aria-label="Message preview"><Swap id={`${at}${stop}${on}`}>Spend passed {money(at)} ({threshold}% of {money(budget)}).{stop ? ' Usage stops at the budget.' : ''} Sent to {on.join(', ') || 'nobody'}.</Swap></div>
      <Row><Button disabled={!on.length} onClick={() => setSaved(true)}>Save alert</Button>{saved && <span role="status" className={kit.success}>Saved</span>}</Row>
    </Panel>
  )
}
