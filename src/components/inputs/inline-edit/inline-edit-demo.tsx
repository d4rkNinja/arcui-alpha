'use client'
import { useState } from 'react'
import { useTimeout } from '../../../hooks/use-timers'
import { Switch } from '../switch/switch'
import { InlineEdit } from './inline-edit'
import styles from './inline-edit-demo.module.css'

/** Project settings edited in place, with a save that can fail and one value that only owners change. */
export function InlineEditDemo() {
  const [name, setName] = useState('Billing portal')
  const [about, setAbout] = useState('Invoices, receipts and payment methods for workspace admins.')
  const [email, setEmail] = useState('billing@example.com')
  const [fail, setFail] = useState(false)
  const [saved, setSaved] = useState('Last edited by Daniel Kim')
  const later = useTimeout()
  const save = (set: (value: string) => void, what: string) => (next: string) =>
    new Promise<void>((resolve, reject) => {
      later(() => {
        if (fail) return reject(new Error('Could not save'))
        set(next)
        setSaved(`${what} saved just now`)
        resolve()
      }, 900)
    })

  return (
    <div className={styles.scene}>
      <div className={styles.panel}>
        <div className={styles.group}>
          <span className={styles.name}>Project name</span>
          <InlineEdit label="Project name" value={name} as="h2" placeholder="Project name" onSave={save(setName, 'Name')} validate={(next) => (next.trim() ? null : 'Enter a project name')} />
        </div>
        <div className={styles.group}>
          <span className={styles.name}>Description</span>
          <InlineEdit label="Description" value={about} multiline variant="body" as="p" placeholder="Add a description" onSave={save(setAbout, 'Description')} />
        </div>
        <div className={styles.group}>
          <span className={styles.name}>Support email</span>
          <InlineEdit label="Support email" value={email} variant="body" onSave={save(setEmail, 'Email')} validate={(next) => (/^\S+@\S+\.\S+$/.test(next.trim()) ? null : 'Enter a full email address')} />
        </div>
        <div className={styles.group}>
          <span className={styles.name}>Workspace ID, set when the project was created</span>
          <InlineEdit label="Workspace ID" value="northwind-billing" variant="body" readOnly onSave={() => {}} />
        </div>
        <div className={styles.foot}>
          <Switch label="Fail the next save" checked={fail} onCheckedChange={setFail} />
          <span className={styles.name} role="status">{saved}</span>
        </div>
      </div>
      <p className={styles.note}>Sample project. Saving is simulated.</p>
    </div>
  )
}
