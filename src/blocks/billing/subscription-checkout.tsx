'use client'
import { motion } from 'motion/react'
import { useState } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { money } from '../../utilities/cx'
import { useAsyncAction } from '../../hooks/use-timers'
import { kit, Mark, Row, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { QuantityStepper } from '../../components/inputs/quantity-stepper/quantity-stepper'

/** A subscription form whose live summary turns into a receipt after payment. */
export function SubscriptionCheckout() {
  const [cycle, setCycle] = useState('yearly')
  const [seats, setSeats] = useState(3)
  const [email, setEmail] = useState('')
  const pay = useAsyncAction()
  const total = seats * (cycle === 'yearly' ? 180 : 19)
  const done = pay.state === 'done'
  return (
    <motion.div layout className={done ? kit.stack : kit.split} transition={transitions.layout}>
      {!done && (
        <motion.form layout className={kit.panel} onSubmit={(e) => { e.preventDefault(); void pay.run() }}>
          <h3 className={kit.title}>Subscribe</h3>
          <SegmentedControl label="Billing cycle" value={cycle} onValueChange={setCycle} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' }]} />
          <span>Seats</span><QuantityStepper label="seat" max={20} value={seats} onChange={setSeats} />
          <Input label="Billing email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" loading={pay.state === 'pending'} disabled={!seats || !/^\S+@\S+\.\S+$/.test(email)}>Start subscription</Button>
        </motion.form>
      )}
      <motion.div layout className={kit.panel} style={done ? { maxWidth: 'var(--width-panel)', marginInline: 'auto' } : undefined}>
        {done ? <Row><Mark /><h3 className={kit.heading}>Receipt</h3></Row> : <h3 className={kit.heading}>Summary</h3>}
        <Row between><span>Seats</span><span>{seats}</span></Row>
        <Row between><span>Cycle</span><span><Swap id={cycle}>{cycle}</Swap></span></Row>
        <Row between><span>Total</span><span className={kit.title} role="status"><Swap id={total}>{money(total)}</Swap></span></Row>
        {done && <><p className={kit.muted}>Sent to {email}. Demo checkout: nothing was charged.</p><Button variant="secondary" onClick={pay.reset}>Start over</Button></>}
      </motion.div>
    </motion.div>
  )
}
