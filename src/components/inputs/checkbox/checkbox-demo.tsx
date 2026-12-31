'use client'
import { useState } from 'react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { useTimeout } from '../../../hooks/use-timers'
import { Checkbox } from './checkbox'
import styles from './checkbox-demo.module.css'

const records = [
  { id: 'projects', label: 'Projects', detail: 'Briefs, boards and milestones', count: 48 },
  { id: 'invoices', label: 'Invoices', detail: 'Issued and paid, with line items', count: 312 },
  { id: 'tickets', label: 'Support tickets', detail: 'Replies and internal notes', count: 1204 },
]

/** An export form that shows every state: partial selection, a locked choice, an unavailable one and a validation error. */
export function CheckboxDemo() {
  const [chosen, setChosen] = useState(['projects', 'invoices'])
  const [agreed, setAgreed] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const total = records.reduce((sum, record) => sum + (chosen.includes(record.id) ? record.count : 0), 0)
  const all = chosen.length === records.length ? true : chosen.length ? 'indeterminate' : false

  const toggle = (id: string, on: boolean) => setChosen((current) => (on ? [...current, id] : current.filter((value) => value !== id)))
  const submit = () => {
    if (!agreed) return setError('Confirm this before exporting')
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
          <h2 className={styles.title}>Export workspace data</h2>
          <p className={styles.note}>A zip file with one CSV for each type you choose.</p>
        </div>
        <fieldset className={styles.group}>
          <legend className={styles.srOnly}>Record types</legend>
          <Checkbox label="All records" checked={all} onCheckedChange={(next) => setChosen(next === true ? records.map((r) => r.id) : [])} />
          <ul className={styles.list}>
            {records.map((record) => (
              <li key={record.id} className={styles.row}>
                <Checkbox label={record.label} description={record.detail} checked={chosen.includes(record.id)} onCheckedChange={(next) => toggle(record.id, next === true)} />
                <span className={styles.count}>{record.count.toLocaleString('en-US')}</span>
              </li>
            ))}
            <li className={styles.row}>
              <Checkbox label="Account details" description="Always included" checked readOnly />
              <span className={styles.count}>1</span>
            </li>
            <li className={styles.row}>
              <Checkbox label="Audit log" description="Needs the Business plan" disabled />
            </li>
          </ul>
        </fieldset>
        <Checkbox label="I will keep this file private" checked={agreed} error={error || undefined} onCheckedChange={(next) => { setAgreed(next === true); setError('') }} />
        <div className={styles.foot}>
          <p className={styles.total}>
            <span className={styles.figure}><AnimatedCounter value={total} /></span>
            <span className={styles.note}>records selected</span>
          </p>
          <Button status={status} onClick={submit} successLabel="Export ready" disabled={!chosen.length}>Export data</Button>
        </div>
      </div>
      <p className={styles.note}>Sample export. Nothing is downloaded.</p>
    </div>
  )
}
