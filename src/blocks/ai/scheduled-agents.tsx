'use client'
import { useState } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { Collapse, kit, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Switch } from '../../components/inputs/switch/switch'
import { Select } from '../../components/inputs/select/select'

const start = [{ name: 'Triage new issues', every: 'hourly', to: 'the tracker', on: true, next: 1800, runs: 0 }, { name: 'Summarise support', every: 'daily', to: 'team chat', on: true, next: 36000, runs: 0 }]
const seconds: Record<string, number> = { hourly: 3600, daily: 86400, weekly: 604800 }
const left = (s: number) => (s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m` : `${Math.floor(s / 60)}m ${s % 60}s`)

/** Scheduled agents that read as sentences, with countdowns, editing and run now. */
export function ScheduledAgents() {
  const [list, setList] = useState(start)
  const [open, setOpen] = useState('')
  useInterval(() => setList((l) => l.map((r) => (r.on ? { ...r, next: r.next <= 1 ? seconds[r.every] : r.next - 1 } : r))), 1000)
  const patch = (name: string, p: Partial<(typeof start)[number]>) => setList(list.map((r) => (r.name === name ? { ...r, ...p } : r)))
  return (
    <Panel title="Routines">
      {list.map((r) => (
        <div key={r.name} className={kit.item} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <button type="button" className={kit.bare} aria-expanded={open === r.name} onClick={() => setOpen(open === r.name ? '' : r.name)}>{r.name}, <Swap id={r.every}>{r.every}</Swap>, posting to {r.to}.</button>
          <Row between wrap><span className={kit.muted} role="timer">{r.on ? `Next run in ${left(r.next)}` : 'Paused'}</span><Pill>{r.runs} manual runs</Pill></Row>
          <Collapse open={open === r.name}>
            <div className={kit.stack}>
              <Select label="Schedule" value={r.every} onValueChange={(every) => patch(r.name, { every, next: seconds[every] })} options={Object.keys(seconds).map((k) => ({ value: k, label: k }))} />
              <Switch label="Enabled" checked={r.on} onCheckedChange={(on) => patch(r.name, { on })} />
              <Button size="sm" onClick={() => patch(r.name, { runs: r.runs + 1 })}>Run now</Button>
            </div>
          </Collapse>
        </div>
      ))}
    </Panel>
  )
}
