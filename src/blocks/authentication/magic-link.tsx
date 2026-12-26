'use client'
import { useState, type FormEvent } from 'react'
import { useInterval } from '../../hooks/use-timers'
import { kit, Panel, Row, Step, Swap } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'

const typos: Record<string, string> = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'outlok.com': 'outlook.com' }

/** Passwordless sign in with typo suggestions and a resend countdown. */
export function MagicLink({ onSend, cooldown = 30 }: { onSend?: (email: string) => void; cooldown?: number }) {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [wait, setWait] = useState(0)
  const [error, setError] = useState('')
  useInterval(() => setWait(wait - 1), wait > 0 ? 1000 : null)
  const [name, domain] = email.split('@')
  const fix = typos[domain] ? `${name}@${typos[domain]}` : ''
  const send = (e?: FormEvent) => {
    e?.preventDefault()
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
    setError('')
    setSent(true)
    setWait(cooldown)
    onSend?.(email)
  }
  return (
    <Panel style={{ maxWidth: 'var(--width-panel)', minHeight: '16rem' }}>
      <Step id={String(sent)}>
        {sent ? (
          <>
            <h3 className={kit.title}>Check your inbox</h3>
            <p className={kit.secondary} role="status">We sent a sign in link to {email}.</p>
            <Row><Button variant="secondary" disabled={wait > 0} onClick={() => send()}><Swap id={wait}>{wait > 0 ? `Resend in ${wait}s` : 'Resend link'}</Swap></Button><Button variant="ghost" onClick={() => setSent(false)}>Use another email</Button></Row>
          </>
        ) : (
          <form className={kit.stack} onSubmit={send} noValidate>
            <h3 className={kit.title}>Sign in with a link</h3>
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error || undefined} />
            {fix && <Button size="sm" variant="ghost" onClick={() => setEmail(fix)}>Did you mean {fix}?</Button>}
            <Button type="submit">Send link</Button>
          </form>
        )}
      </Step>
    </Panel>
  )
}
