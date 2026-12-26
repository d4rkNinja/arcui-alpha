'use client'
import { useState } from 'react'
import { money } from '../../utilities/cx'
import { kit, Meter, Panel, Pill, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { RecordTable } from '../../components/data-display/record-table/record-table'

const plans = [{ id: 'free', name: 'Free', price: 0, seats: 2 }, { id: 'team', name: 'Team', price: 24, seats: 10 }, { id: 'scale', name: 'Scale', price: 79, seats: 50 }]
const invoices = [{ id: 'INV-031', date: '2026-03-01', total: '$240', status: 'Paid' }, { id: 'INV-030', date: '2026-02-01', total: '$240', status: 'Paid' }]

/** The current plan steps into a plan picker; usage and invoices follow the choice. */
export function BillingOverview() {
  const [plan, setPlan] = useState('team')
  const [picking, setPicking] = useState(false)
  const current = plans.find((p) => p.id === plan)!
  return (
    <Panel title="Billing">
      <Step id={picking ? 'pick' : plan}>
        {picking ? (
          <div role="group" aria-label="Plans" className={kit.grid} style={{ ['--grid-min' as string]: '8rem' }}>
            {plans.map((p) => <button key={p.id} type="button" className={kit.choice} aria-pressed={p.id === plan} onClick={() => { setPlan(p.id); setPicking(false) }}><span>{p.name}<span className={kit.muted} style={{ display: 'block' }}>{money(p.price)} per seat</span></span></button>)}
          </div>
        ) : (
          <div className={kit.tile}>
            <Row between><span className={kit.title}>{current.name} plan</span><Pill tone="accent">{money(current.price * 10)} per month</Pill></Row>
            <Meter label="Seats used" value={7} max={current.seats} tone={7 > current.seats ? 'danger' : undefined} />
            <span className={kit.muted}>7 of {current.seats} seats used</span>
          </div>
        )}
      </Step>
      <Row><Button size="sm" variant="secondary" onClick={() => setPicking(!picking)}>{picking ? 'Keep current plan' : 'Change plan'}</Button></Row>
      <RecordTable label="Invoices" searchable={false} rows={invoices} columns={[{ key: 'id', label: 'Invoice' }, { key: 'date', label: 'Date' }, { key: 'total', label: 'Total' }, { key: 'status', label: 'Status', render: (r) => <Pill tone="success">{r.status}</Pill> }]} />
    </Panel>
  )
}
