'use client'
import { useState, type FormEvent } from 'react'
import { AnimatedList, Collapse, kit, Panel, Pill, Row } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'

export function readRequest(text: string) {
  const minutes = Number(text.match(/(\d+)\s*min/)?.[1] ?? 30)
  const people = [...text.matchAll(/\b(Maya|Leo|Ana|Marc)\b/g)].map((m) => m[1])
  const when = /next week/i.test(text) ? 'Next week' : 'This week'
  const part = /morning/i.test(text) ? 'Mornings' : /afternoon/i.test(text) ? 'Afternoons' : 'Any time'
  return { minutes, people, when, part }
}

/** One sentence becomes chips and three ranked slots, then a draft invite. Sample availability. */
export function SmartScheduler() {
  const [text, setText] = useState('Find 30 min with Maya and Leo next week, mornings')
  const [req, setReq] = useState<ReturnType<typeof readRequest> | null>(null)
  const [slot, setSlot] = useState('')
  const [sent, setSent] = useState(false)
  const times = req?.part === 'Afternoons' ? ['14:00', '15:30', '16:00'] : ['09:00', '10:30', '11:00']
  const slots = times.map((t, i) => ({ label: `${['Tue', 'Wed', 'Thu'][i]} ${t}`, conflicts: i === 2 ? req?.people.slice(0, 1) ?? [] : [] }))
  return (
    <Panel title="Schedule">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); setReq(readRequest(text)); setSlot(''); setSent(false) }}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Describe the meeting" value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit">Find times</Button></Row></form>
      {req && <Row wrap><Pill tone="accent">{req.minutes} min</Pill>{req.people.map((p) => <Pill key={p}>{p}</Pill>)}<Pill>{req.when}</Pill><Pill>{req.part}</Pill></Row>}
      <AnimatedList items={req ? slots : []} getKey={(s) => s.label} label="Suggested times">
        {(s) => <button type="button" className={kit.choice} aria-pressed={slot === s.label} onClick={() => { setSlot(s.label); setSent(false) }}><span className={kit.grow}>{s.label}</span>{s.conflicts.length ? <Pill tone="warning">{s.conflicts[0]} busy</Pill> : <Pill tone="success">Everyone free</Pill>}</button>}
      </AnimatedList>
      <Collapse open={!!slot}><div className={kit.tile}><span>Invite: {req?.minutes} minutes, {slot}, video link included.</span><Button size="sm" disabled={sent} onClick={() => setSent(true)}>{sent ? 'Invite sent (demo)' : 'Send invite'}</Button></div></Collapse>
    </Panel>
  )
}
