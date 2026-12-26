'use client'
import { useState, type FormEvent } from 'react'
import { money } from '../../utilities/cx'
import { useAsyncAction } from '../../hooks/use-timers'
import { AnimatedList, Collapse, kit, Mark, Panel, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Badge } from '../../components/data-display/badge/badge'

const items = [{ name: 'Desk lamp', price: 64 }, { name: 'Notebook set', price: 18 }]

/** Order lines, promo code chip, tax and a pay button with states. */
export function OrderSummary({ lines = items, taxRate = 0.08 }: { lines?: { name: string; price: number }[]; taxRate?: number }) {
  const [code, setCode] = useState('')
  const [applied, setApplied] = useState('')
  const [error, setError] = useState('')
  const pay = useAsyncAction()
  const subtotal = lines.reduce((a, l) => a + l.price, 0)
  const discount = applied ? subtotal * 0.1 : 0
  const total = (subtotal - discount) * (1 + taxRate)
  const apply = (e: FormEvent) => { e.preventDefault(); if (code.trim().toUpperCase() === 'SAVE10') { setApplied('SAVE10'); setError(''); setCode('') } else setError('That code is not valid. Try SAVE10.') }
  return (
    <Panel title="Order summary" style={{ maxWidth: 'var(--width-panel)' }}>
      <AnimatedList items={lines} getKey={(l) => l.name}>{(l) => <Row between><span>{l.name}</span><span className={kit.num}>{money(l.price, 'USD', 2)}</span></Row>}</AnimatedList>
      {applied ? <Row><Badge onRemove={() => setApplied('')} removeLabel="Remove promo code">{applied}</Badge><span className={kit.success}>10% off</span></Row> : <form onSubmit={apply}><Row><input className={`${kit.input} ${kit.grow}`} aria-label="Promo code" placeholder="Promo code" value={code} onChange={(e) => setCode(e.target.value)} /><Button type="submit" variant="secondary">Apply</Button></Row>{error && <p role="alert" className={kit.danger}>{error}</p>}</form>}
      <Collapse open={!!discount}><Row between><span>Discount</span><span className={kit.success}>-{money(discount, 'USD', 2)}</span></Row></Collapse>
      <Row between><span className={kit.muted}>Tax</span><span className={kit.num}>{money(total - (subtotal - discount), 'USD', 2)}</span></Row>
      <Row between><span className={kit.heading}>Total</span><span className={kit.title}><Swap id={total}>{money(total, 'USD', 2)}</Swap></span></Row>
      {pay.state === 'done' ? <Row><Mark /><span role="status">Payment received (demo)</span></Row> : <Button loading={pay.state === 'pending'} onClick={pay.run}>Pay {money(total, 'USD', 2)}</Button>}
    </Panel>
  )
}
