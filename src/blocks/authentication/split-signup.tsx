'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, EyeOff, GitBranch, TriangleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import styles from './split-signup.module.css'

export type SignInProvider = 'google' | 'github'

export interface SplitSignupProps {
  /** Product name next to the mark and in the footnote. */
  brand?: string
  /** Your own logo. Defaults to a layered panes mark. */
  logo?: ReactNode
  /** Heading. */
  title?: ReactNode
  /** One line under the heading. */
  description?: ReactNode
  /** Prefilled email for a returning user. Pass an empty string for a blank field. */
  defaultEmail?: string
  /** Provider buttons above the form, in order. Pass an empty list to hide them and the divider. */
  providers?: SignInProvider[]
  /** Testimonial over the artwork from 760px. Pass null to hide it. */
  quote?: ReactNode | null
  /** Who said the quote. */
  author?: { name: string; role: string }
  /** Signs in after validation. Throw an Error to show its message under the password. Without it the preview simulates a request and rejects the password "password". */
  onSignIn?: (credentials: { email: string; password: string }) => void | Promise<void>
  /** Starts a provider flow. Throw an Error to show its message. Without it the preview simulates success. */
  onProvider?: (provider: SignInProvider) => void | Promise<void>
  /** Called by Forgot password. */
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

function Mark() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" className={styles.mark}>
      <rect x="2" y="3" width="9" height="14" rx="3" className={styles.markBack} />
      <rect x="8" y="3" width="9" height="14" rx="3" className={styles.markFront} />
    </svg>
  )
}

/** Fanned glass panes over blue-violet, coral and amber fields. Drawn in SVG so it needs no image files. */
function Panes() {
  const panes = Array.from({ length: 14 }, (_, i) => i)
  return (
    <svg className={styles.art} viewBox="0 0 600 720" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <defs>
        <filter id="glass-split-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="46" />
        </filter>
        <linearGradient id="glass-split-pane" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="white" stopOpacity=".05" />
          <stop offset=".35" stopColor="white" stopOpacity=".42" />
          <stop offset=".6" stopColor="white" stopOpacity=".1" />
          <stop offset="1" stopColor="white" stopOpacity=".32" />
        </linearGradient>
      </defs>
      <rect width="600" height="720" className={styles.base} />
      <g filter="url(#glass-split-soft)">
        <circle cx="470" cy="90" r="190" className={styles.blobBlue} />
        <circle cx="150" cy="620" r="160" className={styles.blobCoral} />
        <circle cx="430" cy="470" r="150" className={styles.blobAmber} />
      </g>
      <g transform="translate(600 -30)">
        {panes.map((i) => (
          <g key={i} transform={`rotate(${-18 + i * 7.5})`}>
            <rect x={-210 - i * 3} y="0" width={34 + (i % 3) * 6} height="860" rx="10" fill="url(#glass-split-pane)" className={styles.pane} />
          </g>
        ))}
      </g>
    </svg>
  )
}

/** A split sign in card: artwork and testimonial on one side, a complete provider, email and password form on the other. */
export function SplitSignup({
  brand = 'Halden',
  logo,
  title,
  description = 'Pick up where your team left off.',
  defaultEmail = 'maya@northwind.com',
  providers = ['google', 'github'],
  quote = 'We replaced three tools in the first week, and nobody missed the old ones.',
  author = { name: 'Sofia Ramirez', role: 'Operations lead, Northwind (sample)' },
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
  const [email, setEmail] = useState(defaultEmail)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [server, setServer] = useState('')
  const [busy, setBusy] = useState<'' | 'form' | SignInProvider>('')
  const [session, setSession] = useState<{ email: string; via: string } | null>(null)
  const [reset, setReset] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const wait = (ms: number) => new Promise<void>((resolve) => later(resolve, ms))
  const run = async (kind: '' | 'form' | SignInProvider, job: () => Promise<void>, via: string) => {
    setBusy(kind)
    setServer('')
    try {
      await job()
      if (alive.current) setSession({ email: email || 'maya@northwind.com', via })
    } catch (err) {
      if (alive.current) setServer(err instanceof Error ? err.message : 'Something went wrong. Try again.')
    } finally {
      if (alive.current) setBusy('')
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    const next: { email?: string; password?: string } = {}
    if (!emailPattern.test(email)) next.email = 'Enter a valid email address.'
    if (password.length < 8) next.password = 'Use at least 8 characters.'
    setErrors(next)
    if (next.email || next.password) return
    void run(
      'form',
      async () => {
        if (onSignIn) return onSignIn({ email, password })
        await wait(900)
        if (password === 'password') throw new Error("That email and password don't match.")
      },
      'email',
    )
  }
  const provider = (p: SignInProvider) => {
    if (busy) return
    void run(
      p,
      async () => {
        if (onProvider) return onProvider(p)
        await wait(900)
      },
      providerName[p],
    )
  }

  const fade = reduced ? { duration: 0 } : transitions.enter
  const rise = reduced ? { opacity: 0 } : { opacity: 0, y: 4, filter: 'blur(2px)' }
  const settled = reduced ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }
  const expand = reduced ? { duration: 0 } : transitions.collapse
  const emailId = `${uid}-email`
  const passId = `${uid}-password`

  return (
    <section className={cx(styles.root, className)} aria-label={`Sign in to ${brand}`}>
     <div className={styles.card}>
      <div className={styles.visual}>
        <Panes />
        {quote !== null && (
          <figure className={styles.quote}>
            <blockquote>{quote}</blockquote>
            <figcaption>
              <img src={v2Avatar(author.name)} alt="" width={36} height={36} />
              <span>
                <b>{author.name}</b>
                <span>{author.role}</span>
              </span>
            </figcaption>
          </figure>
        )}
      </div>

      <div className={styles.side}>
        <div className={styles.brand}>
          {logo ?? <Mark />}
          <span>{brand}</span>
        </div>

        <div className={styles.center}>
          <AnimatePresence mode="wait" initial={false}>
            {session ? (
              <motion.div key="done" className={styles.done} initial={rise} animate={settled} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={fade} role="status">
                <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true" className={styles.tickRing}>
                  <circle cx="24" cy="24" r="22" className={styles.ring} />
                  <motion.path
                    d="M15 25l6 6 12-13"
                    className={styles.tick}
                    initial={reduced ? false : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter, delay: duration.standard }}
                  />
                </svg>
                <h2 className={styles.title}>You are signed in</h2>
                <div className={styles.account}>
                  <img src={v2Avatar(session.email)} alt="" width={32} height={32} />
                  <span>
                    <b>{session.email}</b>
                    <span>via {session.via}</span>
                  </span>
                </div>
                <Button
                  size="lg"
                  className={styles.full}
                  onClick={() => {
                    if (onContinue) onContinue(session)
                    else setNote('Continue is a demo in this preview.')
                  }}
                >
                  Continue
                </Button>
                <Button variant="ghost" className={styles.full} onClick={() => { setSession(null); setNote(''); setPassword('') }}>
                  Sign out
                </Button>
                <p className={styles.note} role="status">{note}</p>
              </motion.div>
            ) : (
              <motion.form key="form" className={styles.form} noValidate onSubmit={submit} initial={rise} animate={settled} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={fade}>
                <h2 className={styles.title}>{title ?? `Sign in to ${brand}`}</h2>
                {description && <p className={styles.lede}>{description}</p>}

                {providers.length > 0 && (
                  <>
                    <div className={styles.providers}>
                      {providers.map((p) => (
                        <Button key={p} type="button" variant="secondary" size="lg" loading={busy === p} disabled={Boolean(busy) && busy !== p} onClick={() => provider(p)}>
                          {p === 'google' ? <span className={styles.g} aria-hidden="true">G</span> : <GitBranch size={16} aria-hidden="true" />}
                          {providerName[p]}
                        </Button>
                      ))}
                    </div>
                    <div className={styles.or} aria-hidden="true">
                      <span>or</span>
                    </div>
                  </>
                )}

                <div className={styles.field}>
                  <label htmlFor={emailId}>Email</label>
                  <input
                    id={emailId}
                    className={styles.input}
                    type="email"
                    autoComplete="email"
                    value={email}
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? `${emailId}-err` : undefined}
                    onChange={(e) => { setEmail(e.target.value); if (errors.email) setErrors((x) => ({ ...x, email: undefined })) }}
                  />
                  <div aria-live="polite">
                    <AnimatePresence initial={false}>
                      {errors.email && (
                        <motion.p id={`${emailId}-err`} className={styles.error} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={expand}>
                          <TriangleAlert size={14} aria-hidden="true" /> {errors.email}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <div className={styles.field}>
                  <div className={styles.labelRow}>
                    <label htmlFor={passId}>Password</label>
                    <button
                      type="button"
                      className={styles.link}
                      onClick={() => { setReset(true); onForgotPassword?.() }}
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className={styles.passwordWrap}>
                    <input
                      id={passId}
                      className={cx(styles.input, styles.password)}
                      type={show ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder="8+ characters"
                      value={password}
                      aria-invalid={errors.password || server ? true : undefined}
                      aria-describedby={errors.password || server ? `${passId}-err` : undefined}
                      onChange={(e) => { setPassword(e.target.value); if (errors.password) setErrors((x) => ({ ...x, password: undefined })) }}
                    />
                    <button type="button" className={styles.eye} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((s) => !s)}>
                      <AnimatePresence mode="wait" initial={false}>
                        <motion.span key={show ? 'off' : 'on'} className={styles.eyeIcon} initial={reduced ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: duration.instant } }} transition={reduced ? { duration: 0 } : transitions.instant}>
                          {show ? <EyeOff size={16} /> : <Eye size={16} />}
                        </motion.span>
                      </AnimatePresence>
                    </button>
                  </div>
                  <div aria-live="polite">
                    <AnimatePresence initial={false}>
                      {(errors.password || server) && (
                        <motion.p id={`${passId}-err`} className={styles.error} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={expand}>
                          <TriangleAlert size={14} aria-hidden="true" /> {errors.password || server}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                </div>

                <Button type="submit" size="lg" className={styles.full} loading={busy === 'form'} disabled={Boolean(busy) && busy !== 'form'}>
                  Sign in
                </Button>

                <p className={styles.create}>
                  <span>New to {brand}?</span>
                  <button type="button" className={styles.linkStrong} onClick={() => onCreateAccount?.()}>
                    Create an account
                  </button>
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        <p className={styles.foot} role="status">
          {reset ? `We sent a reset link to ${email || 'your email'} (demo).` : (
            <>
              By continuing you agree to the <a href="#terms">Terms</a> and <a href="#privacy">Privacy policy</a>.
            </>
          )}
        </p>
      </div>
     </div>
    </section>
  )
}
