'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { collapse, draw, page, success, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { PasswordField } from '../../components/inputs/password-field/password-field'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { LOGIN_ART } from './login-split-art'
import s from './login-split.module.css'

export interface LoginSplitAccount {
  /** Name shown with the recognised email. */
  name?: string
  /** Picture shown with the recognised email. */
  avatar?: string
}

export interface LoginSplitProps {
  /** Product name beside the mark and in the subtitle. */
  brand?: string
  /** Called with the email and password on the password step. Without it the request is simulated. */
  onSubmit?: (email: string, password: string) => Promise<unknown>
  /** Called with the email before the password step, to show the recognised account. Without it the lookup is simulated. */
  onLookup?: (email: string) => Promise<LoginSplitAccount | void>
  /** The password the simulated sign in accepts. Ignored when `onSubmit` is given. */
  demoPassword?: string
  /** Email a simulated provider sign in resolves to. */
  demoEmail?: string
  /** Sign in providers under the form. */
  providers?: readonly string[]
  /** Called when a provider is chosen. Without it the redirect is simulated. */
  onProvider?: (provider: string) => Promise<unknown>
  /** Called from the forgot password link. Without it the reset email is simulated. */
  onForgotPassword?: (email: string) => void
  /** Brand photograph for the right half. Defaults to original artwork. */
  imageSrc?: string
  /** Text alternative for the photograph. Leave empty when it is decorative. */
  imageAlt?: string
  /** Fill the viewport without a frame, for use as the whole page. */
  fullScreen?: boolean
  /** Terms link in the footer. */
  termsHref?: string
  /** Privacy link in the footer. */
  privacyHref?: string
}

/** Provider marks. Google keeps its own colours; the rest follow the text colour. */
const MARKS: Record<string, ReactNode> = {
  Google: (
    <>
      <path /* token-ok: Google brand mark */ fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path /* token-ok: Google brand mark */ fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path /* token-ok: Google brand mark */ fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
      <path /* token-ok: Google brand mark */ fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </>
  ),
  Microsoft: <path d="M3 3h8.5v8.5H3zM12.5 3H21v8.5h-8.5zM3 12.5h8.5V21H3zM12.5 12.5H21V21h-8.5z" />,
  GitHub: <path d="M12 .5C5.37.5 0 5.87 0 12.5c0 5.3 3.44 9.8 8.21 11.39.6.11.82-.26.82-.58v-2.03c-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.33-1.76-1.33-1.76-1.09-.75.08-.73.08-.73 1.2.09 1.84 1.24 1.84 1.24 1.07 1.83 2.81 1.3 3.5 1 .1-.78.42-1.31.76-1.61-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.13-.3-.54-1.52.11-3.18 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.65 1.66.24 2.88.12 3.18.77.84 1.23 1.91 1.23 3.22 0 4.61-2.81 5.63-5.48 5.92.43.37.81 1.1.81 2.22v3.29c0 .32.22.7.83.58A12 12 0 0 0 24 12.5C24 5.87 18.63.5 12 .5z" />,
}

const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()) || /^\S+@\S+\.\S+$/.test(value.trim())

/** Full page split sign in. The email step morphs into a password step that shows the recognised account, beside a brand image. */
export function LoginSplit({
  brand = 'Northline', onSubmit, onLookup, demoPassword = 'northline-demo', demoEmail = 'dana.reyes@northline.example',
  providers = ['Google', 'Microsoft', 'GitHub'], onProvider, onForgotPassword, imageSrc = LOGIN_ART, imageAlt = '',
  fullScreen = false, termsHref = '#terms', privacyHref = '#privacy',
}: LoginSplitProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const formRef = useRef<HTMLFormElement | null>(null)
  const returning = useRef(false)
  const run = useRef(0)
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in')
  const [step, setStep] = useState<'email' | 'password' | 'done'>('email')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [account, setAccount] = useState<LoginSplitAccount>({})
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const [emailError, setEmailError] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [provider, setProvider] = useState('')
  const [reset, setReset] = useState(false)
  const [legal, setLegal] = useState('')
  const signUp = mode === 'sign-up'
  const address = email.trim()

  /** The done view and the form swap whole, so focus is handed to whatever arrives. */
  const doneHeading = useCallback((node: HTMLHeadingElement | null) => { node?.focus({ preventScroll: true }) }, [])
  const attachForm = useCallback((node: HTMLFormElement | null) => {
    formRef.current = node
    if (!node || !returning.current) return
    returning.current = false
    node.querySelector<HTMLInputElement>('input[name="email"]')?.focus({ preventScroll: true })
  }, [])

  const wait = (ms: number) => new Promise<void>((resolve) => later(resolve, ms))

  /** A placeholder "#" link would leave the page, so it says what a real one would do. */
  const openLegal = (href: string, label: string) => (event: { preventDefault: () => void }) => {
    if (!href.startsWith('#')) return
    event.preventDefault()
    setLegal(`${label} in your app.`)
  }

  /** Goes back to the first step and drops any request still in flight. */
  const restart = (clearEmail = false) => {
    run.current += 1
    setStep('email'); setStatus('idle'); setPassword(''); setPasswordError(''); setEmailError(''); setProvider(''); setReset(false); setAccount({})
    if (clearEmail) setEmail('')
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (status === 'loading' || status === 'success' || provider) return
    const ticket = ++run.current
    if (step === 'email') {
      if (!isEmail(address)) return setEmailError('Enter a valid email address.')
      setEmailError('')
      setStatus('loading')
      try {
        const found = onLookup ? await onLookup(address) : await wait(450)
        if (ticket !== run.current) return
        setAccount(found ?? {})
        setStatus('idle')
        setStep('password')
      } catch {
        if (ticket !== run.current) return
        setStatus('idle')
        setEmailError('We could not look up that account. Try again.')
      }
      return
    }
    if (password.length < 8) return setPasswordError('Use at least 8 characters.')
    setPasswordError('')
    setReset(false)
    setStatus('loading')
    try {
      if (onSubmit) await onSubmit(address, password)
      else {
        await wait(900)
        if (!signUp && password !== demoPassword) throw new Error('rejected')
      }
      if (ticket !== run.current) return
      setStatus('success')
      later(() => { if (ticket === run.current) setStep('done') }, 650)
    } catch {
      if (ticket !== run.current) return
      setStatus('idle')
      setPasswordError('That password is not right. Try again or reset it.')
    }
  }

  const social = async (name: string) => {
    if (provider || status === 'loading') return
    const ticket = ++run.current
    setProvider(name)
    try {
      if (onProvider) await onProvider(name)
      else await wait(900)
      if (ticket !== run.current) return
      setEmail(demoEmail); setProvider(''); setStep('done')
    } catch {
      if (ticket !== run.current) return
      setProvider('')
      setEmailError(`${name} sign in did not finish. Try again.`)
    }
  }

  const forgot = () => { onForgotPassword?.(address); setPasswordError(''); setReset(true) }

  const fade = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: transitions.instant } : page(1)
  const shown = account.name ?? address
  const title = step === 'password' ? (signUp ? 'Choose a password' : 'Enter your password') : signUp ? 'Create your account' : 'Welcome back'
  const subtitle = step === 'password' ? '' : signUp ? `Start using ${brand} with your work email.` : `Sign in to ${brand} with your work email.`

  return (
    <section className={cx(s.page, fullScreen && s.fullScreen)} aria-label={`${brand} ${signUp ? 'sign up' : 'sign in'}`} data-house="">
      <div className={s.split}>
        <div className={s.formCol}>
          <header className={s.top}>
            <span className={s.brand}>
              <svg className={s.mark} viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 20V11a9 9 0 0 1 18 0v9" />
                <path d="M9 20v-8a3 3 0 0 1 6 0v8" />
              </svg>
              {brand}
            </span>
            <span className={s.switch}>
              <span className={s.switchText}>{signUp ? 'Have an account?' : 'No account?'}</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => { setMode(signUp ? 'sign-in' : 'sign-up'); restart() }}>{signUp ? 'Sign in' : 'Sign up'}</Button>
            </span>
          </header>

          <div className={s.main}>
            <div className={s.panel}>
              <AnimatePresence mode="popLayout" initial={false}>
                {step === 'done' ? (
                  <motion.div key="done" className={s.stack} {...fade}>
                    <motion.span className={s.tick} {...(reduced ? {} : success)}>
                      <svg viewBox="0 0 24 24" aria-hidden="true"><motion.path d="M5 12.5l4.5 4.5L19 7.5" {...(reduced ? {} : draw)} /></svg>
                    </motion.span>
                    <div className={s.head}>
                      <h2 ref={doneHeading} tabIndex={-1} className={s.title}>{signUp ? 'Account created' : 'You are signed in'}</h2>
                      <p role="status" className={s.sub}>Signed in as {address}</p>
                    </div>
                    <Button type="button" variant="secondary" onClick={() => { returning.current = true; restart(true) }}>Sign out</Button>
                  </motion.div>
                ) : (
                  <motion.form key="form" ref={attachForm} className={s.stack} onSubmit={submit} noValidate {...fade}>
                    <div className={s.head}>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div key={title} {...fade}>
                          <h2 className={s.title}>{title}</h2>
                          {subtitle && <p className={s.sub}>{subtitle}</p>}
                        </motion.div>
                      </AnimatePresence>
                    </div>

                    <AnimatePresence mode="popLayout" initial={false}>
                      {step === 'email' ? (
                        <motion.div key="email" className={s.fields} {...fade}>
                          <Input label="Email" type="email" name="email" autoComplete="email" placeholder="name@company.com" value={email} onChange={(event) => { setEmail(event.target.value); setEmailError('') }} error={emailError || undefined} />
                        </motion.div>
                      ) : (
                        <motion.div key="password" className={s.fields} {...fade}>
                          {/* reuse-ok: an account chip (avatar, email, change) is one hit area */}
                          <button type="button" className={s.account} onClick={() => { restart(); window.requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus({ preventScroll: true })) }} aria-label={`Change email, ${address}`}>
                            <Avatar name={shown} src={account.avatar ?? v2Avatar(address)} size="sm" aria-hidden="true" />
                            <span className={s.accountText}>{account.name ? `${account.name}, ${address}` : address}</span>
                            <span className={s.change}>Change</span>
                          </button>
                          {/* reuse-ok: hidden username field for password managers */}
                          <input type="email" name="username" autoComplete="username" value={address} readOnly hidden />
                          <PasswordField
                            autoFocus
                            label="Password"
                            autoComplete={signUp ? 'new-password' : 'current-password'}
                            value={password}
                            onChange={(event) => { setPassword(event.target.value); setPasswordError(''); if (status !== 'success') setStatus('idle') }}
                            error={passwordError || undefined}
                            description={signUp ? 'At least 8 characters.' : onSubmit ? undefined : `Simulated sign in. The password is ${demoPassword}.`}
                          />
                          {!signUp && (
                            <div className={s.forgot}>
                              {/* reuse-ok: a link-styled text control under the field */}
                              <button type="button" className={s.link} onClick={forgot} aria-describedby={reset ? `${uid}-reset` : undefined}>Forgot password?</button>
                            </div>
                          )}
                          <AnimatePresence initial={false}>
                            {reset && (
                              <motion.div key="reset" className={s.clip} {...(reduced ? { ...collapse, transition: transitions.instant } : collapse)}>
                                <p id={`${uid}-reset`} role="status" className={s.note}>A reset link is on its way to {address}.{onForgotPassword ? '' : ' (Simulated.)'}</p>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <Button type="submit" size="lg" className={s.wide} status={status} successLabel={signUp ? 'Account created' : 'Signed in'}>
                      {step === 'email' ? 'Continue' : signUp ? 'Create account' : 'Sign in'}
                    </Button>

                    <AnimatePresence initial={false}>
                      {step === 'email' && providers.length > 0 && (
                        <motion.div key="providers" className={s.clip} {...(reduced ? { ...collapse, transition: transitions.instant } : collapse)}>
                          <div className={s.alt}>
                            <div className={s.or} role="separator" aria-label="or"><span>or</span></div>
                            <div className={s.providers}>
                              {providers.map((name) => (
                                <Button key={name} type="button" variant="secondary" className={s.provider} aria-label={`Continue with ${name}`} loading={provider === name} disabled={!!provider && provider !== name} onClick={() => void social(name)}>
                                  <span className={s.providerFace}>
                                    <svg className={s.providerMark} viewBox="0 0 24 24" aria-hidden="true">{MARKS[name] ?? <circle cx="12" cy="12" r="9" />}</svg>
                                    <span className={s.providerName}>{name}</span>
                                  </span>
                                </Button>
                              ))}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </div>

          <footer className={s.bottom}>
            <a className={s.footLink} href={termsHref} onClick={openLegal(termsHref, 'Terms open')}>Terms</a>
            <a className={s.footLink} href={privacyHref} onClick={openLegal(privacyHref, 'Privacy policy opens')}>Privacy</a>
            <span className={s.legal} role="status">{legal}</span>
          </footer>
        </div>

        <div className={s.media}>
          <img className={s.image} src={imageSrc} alt={imageAlt} />
        </div>
      </div>
    </section>
  )
}
