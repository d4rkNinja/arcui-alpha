'use client'
import { useState } from 'react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { useTimeout } from '../../../hooks/use-timers'
import { TagInput } from './tag-input'
import styles from './tag-input-demo.module.css'

const emailProblem = (value: string) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) ? null : `${value} is not an email address`)

/** Inviting teammates: validation, suggestions, a read-only list and a send that reports itself. */
export function TagInputDemo() {
  const [emails, setEmails] = useState(['priya@northwind.co', 'marcus@northwind.co'])
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const send = () => {
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => {
        setStatus('idle')
        setEmails([])
      }, 1400)
    }, 900)
  }

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <h2 className={styles.title}>Invite teammates</h2>
        <TagInput label="Email addresses" value={emails} onValueChange={setEmails} disabled={status === 'loading'} placeholder="name@northwind.co" description="Press Enter or comma after each address." validate={emailProblem} suggestions={['ava@northwind.co', 'noor@northwind.co']} />
        <TagInput label="Workspace owners" value={['daniel@northwind.co']} readOnly description="Owners are changed in billing." />
        <div className={styles.actions}>
          <Button status={status} successLabel="Invites sent" disabled={!emails.length} onClick={send}>{`Send ${emails.length || ''} ${emails.length === 1 ? 'invite' : 'invites'}`}</Button>
        </div>
      </div>
      <p className={styles.note}>Sample workspace. No email is sent.</p>
    </div>
  )
}
