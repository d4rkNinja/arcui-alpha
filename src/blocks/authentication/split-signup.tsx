'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Input } from '../../components/inputs/input/input'
import { PasswordField } from '../../components/inputs/password-field/password-field'
import { collapse, draw, enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { GITHUB_PATH, GOOGLE_PATHS, SPLIT_ART } from './split-signup-art'
import s from './split-signup.module.css'

export type SignInProvider = 'google' | 'github'

export interface SplitSignupProps {
  /** Product name next to the mark and in the copy. */
  brand?: string
  /** Your own logo. Defaults to a simple mark. */
  logo?: ReactNode
  /** Heading. */
  title?: ReactNode
  /** One line under the heading. */
  description?: ReactNode
  /** Prefilled email for a returning person. Pass an empty string for a blank field. */
  defaultEmail?: string
  /** Provider buttons above the form, in order. Pass an empty list to hide them. */
  providers?: SignInProvider[]
  /** Quote or product line over the picture. Pass null to hide it. */
  quote?: ReactNode | null
  /** Who said the quote. */
  author?: { name: string; role: string }
  /** Picture for the visual half. Defaults to original artwork. */
  imageSrc?: string
  /** Signs in after validation. Throw an Error to show its message under the password. Without it the request is simulated and rejects the password "password". */
  onSignIn?: (credentials: { email: string; password: string }) => void | Promise<void>
  /** Starts a provider flow. Throw an Error to show its message. Without it success is simulated. */
  onProvider?: (provider: SignInProvider) => void | Promise<void>
  /** Called when the reset note opens. */
  onForgotPassword?: () => void
  /** Called by Create an account. */
  onCreateAccount?: () => void
  /** Called by Continue in the signed in state. */
  onContinue?: (session: { email: string; via: string }) => void
  /** Extra class on the section. */
  className?: string
}

const providerName: Record<SignInProvider, string> = { google: 'Google', github: 'GitHub' }
const emailPattern = /^\S+@\S+\.\S+$/
const fallbackEmail = 'sam.okafor@northline.example'

function ProviderMark({ provider }: { provider: SignInProvider }) {
  return (
    <svg className={s.providerMark} viewBox="0 0 24 24" aria-hidden="true">
      {provider === 'google' ? GOOGLE_PATHS.map((path) => <path key={path.d} fill={path.fill} d={path.d} />) : <path d={GITHUB_PATH} />}
    </svg>
  )
}

/** Split sign in card: a picture with a quote on one half, and providers, email and password on the other. */
export function SplitSignup({
  brand = 'Northline',
  logo,
  title,
  description = 'Pick up where your team left off.',
  defaultEmail = fallbackEmail,
  providers = ['google', 'github'],
  quote = 'Release notes, reviews and approvals sit in one thread, so nobody has to ask where things stand.',
  author = { name: 'Priya Natarajan', role: 'Engineering lead (sample quote)' },
  imageSrc = SPLIT_ART,
  onSignIn,
  onProvider,
  onForgotPassword,
  onCreateAccount,
  onContinue,
  className,
}: SplitSignupProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const alive = useRef(true)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const [email, setEmail] = useState(defaultEmail)
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [busy, setBusy] = useState<'' | 'form' | SignInProvider>('')
  const [session, setSession] = useState<{ email: string; via: string } | null>(null)
  const [reset, setReset] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])
  const formRef = useRef<HTMLFormElement>(null)
  const returning = useRef(false)
  useEffect(() => {
    if (session) doneHeading.current?.focus({ preventScroll: true })
    else if (returning.current) {
      // Wait a frame so the form that replaces the signed in view is in the document.
      const frame = window.requestAnimationFrame(() => {
        returning.current = false
        formRef.current?.querySelector<HTMLInputElement>('input[name="email"]')?.focus({ preventScroll: true })
      })
      return () => window.cancelAnimationFrame(frame)
    }
  }, [session])

  const wait = (ms: number) => new Promise<void>((resolve) => later(resolve, ms))
  const run = async (kind: 'form' | SignInProvider, job: () => void | Promise<void>, via: string) => {
    setBusy(kind)
    setErrors({})
    setNote('')
    try {
      await job()
      if (alive.current) { setSession({ email: email.trim() || fallbackEmail, via }); setReset(false) }
    } catch (error) {
      if (alive.current) setErrors({ password: error instanceof Error ? error.message : 'Something went wrong. Try again.' })
    } finally {
      if (alive.current) setBusy('')
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const next: { email?: string; password?: string } = {}
    if (!emailPattern.test(email.trim())) next.email = 'Enter an email address like name@company.com.'
    if (password.length < 8) next.password = 'Use at least 8 characters.'
    setErrors(next)
    if (next.email || next.password) return
    void run('form', async () => {
      if (onSignIn) return onSignIn({ email: email.trim(), password })
      await wait(900)
      if (password === 'password') throw new Error('That email and password do not match.')
    }, 'Email and password')
  }

  const provider = (name: SignInProvider) => {
    if (busy) return
    void run(name, async () => {
      if (onProvider) return onProvider(name)
      await wait(900)
    }, providerName[name])
  }

  const open = reduced ? { ...collapse, transition: transitions.instant } : collapse
  const swap = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: transitions.instant } : enter
  const noteLine = (
    <div className={s.live} role="status">
      <AnimatePresence initial={false}>
        {note && (
          <motion.div className={s.clip} {...open}>
            <p className={s.note}>{note}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  return (
    <section className={cx(s.root, className)} aria-label={`Sign in to ${brand}`} data-house="">
      <div className={s.card}>
        <aside className={s.visual}>
          <img className={s.image} src={imageSrc} alt="" />
          {quote !== null && (
            <figure className={s.quote}>
              <blockquote>{quote}</blockquote>
              <figcaption>
                <Avatar name={author.name} src={v2Avatar(author.name)} size="sm" aria-hidden="true" />
                <span className={s.author}>
                  <span className={s.authorName}>{author.name}</span>
                  <span className={s.authorRole}>{author.role}</span>
                </span>
              </figcaption>
            </figure>
          )}
        </aside>

        <div className={s.main}>
          <div className={s.brand}>
            {logo ?? (
              <svg className={s.mark} viewBox="0 0 24 24" aria-hidden="true">
                <path d="M3 20V11a9 9 0 0 1 18 0v9" />
                <path d="M9 20v-8a3 3 0 0 1 6 0v8" />
              </svg>
            )}
            <span>{brand}</span>
          </div>

          <div className={s.body}>
            <AnimatePresence mode="popLayout" initial={false}>
              {session ? (
                <motion.div key="done" className={s.stack} {...swap}>
                  <svg className={s.tick} viewBox="0 0 48 48" aria-hidden="true">
                    <circle cx="24" cy="24" r="23" />
                    <motion.path d="M15 24.5l6.5 6.5L34 18" {...(reduced ? {} : draw)} />
                  </svg>
                  <div>
                    <h2 ref={doneHeading} tabIndex={-1} className={s.title}>You are signed in</h2>
                    <p className={s.lede}>Welcome back to {brand}.</p>
                  </div>
                  <div className={s.account}>
                    <Avatar name={session.email} src={v2Avatar(session.email)} aria-hidden="true" />
                    <span className={s.author}>
                      <span className={s.accountEmail}>{session.email}</span>
                      <span className={s.authorRole}>{session.via}</span>
                    </span>
                  </div>
                  <Button size="lg" className={s.wide} onClick={() => (onContinue ? onContinue(session) : setNote('Simulated. There is nowhere to continue to.'))}>
                    Continue to {brand}
                  </Button>
                  <div className={s.swapRow}>
                    <span>Not you?</span>
                    <Button type="button" variant="ghost" size="sm" onClick={() => { returning.current = true; setSession(null); setNote(''); setPassword('') }}>Sign out</Button>
                  </div>
                  {noteLine}
                </motion.div>
              ) : (
                <motion.div key="form" className={s.stack} {...swap}>
                  <div>
                    <h2 className={s.title}>{title ?? `Sign in to ${brand}`}</h2>
                    {description && <p className={s.lede}>{description}</p>}
                  </div>

                  {providers.length > 0 && (
                    <>
                      <div className={s.providers}>
                        {providers.map((name) => (
                          <Button key={name} type="button" variant="secondary" className={s.wide} aria-label={`Continue with ${providerName[name]}`} loading={busy === name} disabled={Boolean(busy) && busy !== name} onClick={() => provider(name)}>
                            <span className={s.face}><ProviderMark provider={name} />{providerName[name]}</span>
                          </Button>
                        ))}
                      </div>
                      <div className={s.or} role="separator" aria-label="or"><span>or</span></div>
                    </>
                  )}

                  <form ref={formRef} className={s.form} noValidate onSubmit={submit}>
                    <Input label="Email" type="email" name="email" autoComplete="email" placeholder="name@company.com" value={email} error={errors.email} onChange={(event) => { setEmail(event.target.value); setErrors((current) => ({ ...current, email: undefined })) }} />
                    <div className={s.passwordWrap}>
                      <PasswordField
                        label="Password"
                        name="password"
                        autoComplete="current-password"
                        placeholder="8 or more characters"
                        value={password}
                        error={errors.password}
                        description={onSignIn ? undefined : 'Simulated. Any 8 characters work, except "password".'}
                        onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: undefined })) }}
                      />
                      {/* reuse-ok: a link-styled text control on the field label row */}
                      <button type="button" className={s.forgot} aria-expanded={reset} aria-controls={`${uid}-reset`} onClick={() => { if (!reset) onForgotPassword?.(); setReset((open) => !open) }}>
                        Forgot password?
                      </button>
                    </div>
                    <div id={`${uid}-reset`} className={s.live} role="status">
                      <AnimatePresence initial={false}>
                        {reset && (
                          <motion.div className={s.clip} {...open}>
                            <p className={s.reset}>A reset link is on its way to {email.trim() || 'your email'}.{onForgotPassword ? '' : ' (Simulated.)'}</p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                    <Button type="submit" size="lg" className={s.wide} loading={busy === 'form'} disabled={Boolean(busy) && busy !== 'form'}>Sign in</Button>
                  </form>

                  <div className={s.swapRow}>
                    <span>New to {brand}?</span>
                    <Button type="button" variant="ghost" size="sm" onClick={() => { onCreateAccount?.(); if (!onCreateAccount) setNote('Simulated. Connect onCreateAccount to open your sign up.') }}>Create an account</Button>
                  </div>
                  {noteLine}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <p className={s.terms}>
            By continuing you agree to the <a href="#terms" onClick={(event) => { event.preventDefault(); setNote('Terms open in your app.') }}>Terms</a> and <a href="#privacy" onClick={(event) => { event.preventDefault(); setNote('Privacy policy opens in your app.') }}>Privacy Policy</a>.
          </p>
        </div>
      </div>
    </section>
  )
}
