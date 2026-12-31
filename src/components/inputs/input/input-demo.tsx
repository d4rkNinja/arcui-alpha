'use client'
import { useState } from 'react'
import Button, { type ButtonStatus } from '../../actions/button/button'
import { useTimeout } from '../../../hooks/use-timers'
import { Input } from './input'
import styles from './input-demo.module.css'

const taken = ['acme', 'admin', 'app', 'billing']

/** A workspace form with every field state: counted, checked, locked and unavailable. */
export function InputDemo() {
  const [name, setName] = useState('Northwind Studio')
  const [slug, setSlug] = useState('northwind')
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const check = useTimeout()
  const later = useTimeout()
  const slugError = checking ? undefined : !slug ? 'Enter an address' : taken.includes(slug) ? `${slug} is already taken` : undefined
  const ready = Boolean(name.trim()) && !checking && !slugError

  const changeSlug = (next: string) => {
    setSlug(next.toLowerCase().replace(/[^a-z0-9-]/g, ''))
    setChecking(true)
    check(() => setChecking(false), 700)
  }
  const create = () => {
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => setStatus('idle'), 1700)
    }, 900)
  }

  return (
    <div className={styles.scene}>
      <form className={styles.panel} noValidate onSubmit={(event) => { event.preventDefault(); if (ready) create() }}>
        <div className={styles.head}>
          <h2 className={styles.title}>Create a workspace</h2>
          <p className={styles.note}>You can rename it later.</p>
        </div>
        <Input label="Workspace name" value={name} maxLength={32} showCount clearable autoComplete="off" description="Shown to everyone you invite." error={name.trim() ? undefined : 'Enter a workspace name'} onChange={(event) => setName(event.target.value)} />
        <Input label="Workspace address" value={slug} trailing=".example.app" autoComplete="off" spellCheck={false} loading={checking} success={!checking && !slugError} error={slugError}
          description={checking ? 'Checking availability' : 'This address is available'} onChange={(event) => changeSlug(event.target.value)} />
        <Input label="Owner" value="daniel.kim@example.com" readOnly description="Ownership moves from the members page." />
        <Input label="Custom domain" placeholder="work.northwind.com" disabled description="Available on the Business plan." />
        <Button type="submit" status={status} successLabel="Workspace created" disabled={!ready}>Create workspace</Button>
      </form>
      <p className={styles.note}>Sample form. The address check is simulated.</p>
    </div>
  )
}
