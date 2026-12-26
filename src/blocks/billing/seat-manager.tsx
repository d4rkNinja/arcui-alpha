'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { AnimatedList, Collapse, Initials, kit, Meter, Panel, Pill, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { QuantityStepper } from '../../components/inputs/quantity-stepper/quantity-stepper'

/** Seats paid versus used, with a prorated preview and a confirm step before charging. */
export function SeatManager({ price = 12, daysLeft = 18 }: { price?: number; daysLeft?: number }) {
  const [paid, setPaid] = useState(5)
  const [next, setNext] = useState(5)
  const [people, setPeople] = useState([{ name: 'Ana Ruiz', pending: false }, { name: 'Marc Bell', pending: false }, { name: 'sam@example.com', pending: true }])
  const [revoked, setRevoked] = useState('')
  const today = Math.max(0, ((next - paid) * price * daysLeft) / 30)
  return (
    <Panel title="Seats" description={<Swap id={people.length + '/' + paid}>{people.length} of {paid} seats used</Swap>}>
      <Meter label="Seats used" value={people.length} max={paid} tone={people.length >= paid ? 'warning' : undefined} />
      {people.length >= paid && <p role="status" className={kit.warning}>Every seat is taken. Add one to invite more people.</p>}
      <AnimatedList items={people} getKey={(p) => p.name} label="Members and invites">
        {(p) => <div className={kit.item}><Initials name={p.name} /><span className={`${kit.grow} ${kit.truncate}`}>{p.name}</span>{p.pending && <><Pill tone="warning">Invited</Pill><Button size="sm" variant="ghost" aria-label={`Revoke ${p.name}`} onClick={() => { setPeople(people.filter((x) => x !== p)); setRevoked(p.name) }}>Revoke</Button></>}</div>}
      </AnimatedList>
      {revoked && <Row><span role="status">Revoked {revoked}</span><Button size="sm" variant="secondary" onClick={() => { setPeople([...people, { name: revoked, pending: true }]); setRevoked('') }}>Undo</Button></Row>}
      <span>Seats to pay for</span>
      <QuantityStepper label="seat" max={50} value={next} onChange={(n) => setNext(Math.max(n, people.length))} />
      <Collapse open={next !== paid}>
        <div className={kit.tile}>
          <span>Charged today: {money(today, 'USD', 2)}. New monthly total: {money(next * price)}.</span>
          <Row><Button size="sm" onClick={() => setPaid(next)}>Confirm change</Button><Button size="sm" variant="ghost" onClick={() => setNext(paid)}>Cancel</Button></Row>
        </div>
      </Collapse>
    </Panel>
  )
}
