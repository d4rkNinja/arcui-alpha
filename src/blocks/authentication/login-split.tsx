'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useState, type FormEvent } from 'react'
import { ArrowLeft } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useAsyncAction, useTimeout } from '../../hooks/use-timers'
import { Mark } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { PasswordField } from '../../components/inputs/password-field/password-field'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import s from './login-split.module.css'

const PROVIDERS = ['Google', 'Apple', 'GitHub'] as const

export interface LoginSplitProps {
  /** Product name in the header and the subtitle. */
  brand?: string
  /** Called with the email and password on the password step. Without it a short delay stands in for the request. */
  onSubmit?: (email: string, password: string) => Promise<unknown>
  /** Email a simulated single sign-on resolves to. */
  demoEmail?: string
  /** Terms link in the footer. */
  termsHref?: string
  /** Privacy link in the footer. */
  privacyHref?: string
}

function Glyph({ name }: { name: string }) {
  return <span className={s.glyph} data-name={name} aria-hidden="true">{name.slice(0, 1)}</span>
}

/** Email first sign in with single sign-on options. Moves to the password and then to a signed in state. Everything is simulated. */
export function LoginSplit({ brand = 'Arc', onSubmit, demoEmail = 'maya@northwind.studio', termsHref = '#terms', privacyHref = '#privacy' }: LoginSplitProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState<'email' | 'password'>('email')
  const [error, setError] = useState('')
  const [provider, setProvider] = useState('')
  const [sso, setSso] = useState('')
  const auth = useAsyncAction(onSubmit ? () => onSubmit(email, password) : undefined)
  const signedIn = auth.state === 'done' || !!sso
  const signUp = mode === 'sign-up'

  const submit = (e: FormEvent) => {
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
  const social = (name: string) => {
    if (provider) return
    setProvider(name)
    later(() => { setSso(demoEmail); setProvider('') }, 800)
  }
  const reset = () => { auth.reset(); setSso(''); setPassword(''); setStep('email'); setError('') }
  const slide = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -4 } }
  const key = signedIn ? 'done' : step

  return (
    <motion.div className={s.page} {...enter}>
      <header className={s.top}>
        <span className={s.brand}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="var(--accent)" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M3.5 16a8.5 8.5 0 0 1 17 0" /><circle cx="12" cy="16" r="1.4" fill="var(--accent)" stroke="none" /></svg>
          {brand}
        </span>
        <p className={s.switch}>
          {signUp ? 'Have an account?' : 'No account?'}
          <button type="button" className={s.link} onClick={() => { setMode(signUp ? 'sign-in' : 'sign-up'); reset() }}>{signUp ? 'Sign in' : 'Sign up'}</button>
        </p>
      </header>

      <div className={s.center}>
        <div className={s.card}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={`${mode}-${key}`} className={s.stack} {...slide} transition={reduced ? { duration: 0 } : transitions.enter}>
              {signedIn ? (
                <div className={s.done}>
                  <Mark />
                  <p role="status" className={s.sub}>Signed in as {sso || email}</p>
                  <Button variant="secondary" onClick={reset}>Sign out</Button>
                </div>
              ) : (
                <form className={s.stack} onSubmit={submit} noValidate>
                  <div>
                    {step === 'password' && <Avatar name={email} src={v2Avatar(email)} size="lg" />}
                    <h3 className={s.title}>{step === 'email' ? (signUp ? 'Create your account' : 'Welcome back') : 'Enter your password'}</h3>
                    <p className={s.sub}>{step === 'email' ? (signUp ? `Start with ${brand} using your work email.` : `Sign in to ${brand} with your work email.`) : email}</p>
                  </div>
                  {step === 'email' ? (
                    <>
                      <Input label="Email" type="email" autoComplete="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={error || undefined} />
                      <Button type="submit" className={s.wide}>Continue</Button>
                      <div className={s.or} role="separator" aria-label="or"><span>or</span></div>
                      <div className={s.social}>
                        {PROVIDERS.map((p) => (
                          <Button key={p} type="button" variant="secondary" loading={provider === p} disabled={!!provider && provider !== p} onClick={() => social(p)}>
                            <Glyph name={p} />{p}
                          </Button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <PasswordField label="Password" autoComplete={signUp ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                      {(error || auth.state === 'error') && <p className={s.error} role="alert" id={`${uid}-e`}>{error || 'Sign in failed.'}</p>}
                      <div className={s.actions}>
                        <Button type="button" variant="ghost" onClick={() => { setStep('email'); setError('') }}><ArrowLeft size={16} aria-hidden="true" />Back</Button>
                        <Button type="submit" loading={auth.state === 'pending'}>{signUp ? 'Create account' : 'Sign in'}</Button>
                      </div>
                    </>
                  )}
                </form>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      <footer className={s.bottom}>
        <a className={s.link} href={termsHref}>Terms</a>
        <a className={s.link} href={privacyHref}>Privacy</a>
      </footer>
    </motion.div>
  )
}
