'use client'
import { useState } from 'react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { useTimeout } from '../../../hooks/use-timers'
import { NumberField } from './number-field'
import styles from './number-field-demo.module.css'

const people = 6
const seatPrice = 12
const minuteBlock = 4

/** A plan change: a seat count with a real rule, a scrubbable label and a fixed allowance. */
export function NumberFieldDemo() {
  const [seats, setSeats] = useState(8)
  const [minutes, setMinutes] = useState(2000)
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const short = seats < people
  const update = () => {
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => setStatus('idle'), 1700)
    }, 900)
  }

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.head}>
          <h2 className={styles.title}>Change your plan</h2>
          <p className={styles.note}>Billed monthly. Takes effect today.</p>
        </div>
        <NumberField label="Seats" value={seats} onValueChange={setSeats} min={1} max={25} scrub suffix={(n) => (n === 1 ? ' seat' : ' seats')}
          description={`$${seatPrice} per seat each month`} error={short ? `${people} people are active. Remove a member first.` : undefined} />
        <NumberField label="Build minutes" value={minutes} onValueChange={setMinutes} min={0} max={10000} step={500} largeStep={2000} description={`$${minuteBlock} per 1,000 minutes`} />
        <NumberField label="Storage" value={100} suffix=" GB" readOnly description="Included with every plan." />
        <div className={styles.foot}>
          <p className={styles.total}>
            <span className={styles.note}>Due monthly</span>
            <span className={styles.figure}><AnimatedCounter value={seats * seatPrice + (minutes / 1000) * minuteBlock} prefix="$" decimals={2} /></span>
          </p>
          <Button status={status} successLabel="Updated" disabled={short} onClick={update}>Update plan</Button>
        </div>
      </div>
      <p className={styles.note}>Sample plan. No payment is taken.</p>
    </div>
  )
}
