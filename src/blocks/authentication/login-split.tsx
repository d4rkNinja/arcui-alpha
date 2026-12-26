'use client'
import { useState, type FormEvent } from 'react'
import { useAsyncAction } from '../../hooks/use-timers'
import { kit, Mark, Row, Step } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { PasswordField } from '../../components/inputs/password-field/password-field'

/** Email first sign in that steps to the password beside a brand panel. */
export function LoginSplit({ brand = 'Acme', onSubmit }: { brand?: string; onSubmit?: (email: string, password: string) => Promise<unknown> }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState<'email' | 'password'>('email')
  const [error, setError] = useState('')
  const auth = useAsyncAction(onSubmit ? () => onSubmit(email, password) : undefined)
  const next = (e: FormEvent) => {
    e.preventDefault()
    if (step === 'email') {
      if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
      setError('')
      return setStep('password')
    }
    if (password.length < 8) return setError('Passwords have at least 8 characters.')
    setError('')
    void auth.run()
  }
  return (
    <div className={kit.split}>
      <div className={kit.panel} style={{ background: 'var(--arc-gradient)', color: 'var(--arc-gradient-foreground)', justifyContent: 'flex-end', minHeight: 'var(--height-chart)' }}>
        <p className={kit.title}>{brand}</p>
        <p>Plan, build and ship from one place.</p>
      </div>
      <form className={kit.panel} onSubmit={next} noValidate>
        <Step id={auth.state === 'done' ? 'done' : step}>
          {auth.state === 'done' ? (
            <Row><Mark /><span role="status">Signed in as {email}</span></Row>
          ) : step === 'email' ? (
            <>
              <h3 className={kit.title}>Sign in</h3>
              <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error || undefined} />
              <Button type="submit">Continue</Button>
            </>
          ) : (
            <>
              <h3 className={kit.title}>Welcome back</h3>
              <p className={kit.muted}>{email}</p>
              <PasswordField label="Password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
              {(error || auth.state === 'error') && <p className={kit.danger} role="alert">{error || 'Sign in failed.'}</p>}
              <Row><Button variant="ghost" onClick={() => setStep('email')}>Back</Button><Button type="submit" loading={auth.state === 'pending'}>Sign in</Button></Row>
            </>
          )}
        </Step>
      </form>
    </div>
  )
}
