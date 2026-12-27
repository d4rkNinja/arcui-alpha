'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Eye, EyeOff, Mountain, TriangleAlert, Waves } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { InputGroup, InputGroupButton, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { BENCHES, BENCH_STROKE, DOOR, DOOR_FILL, DOOR_RING, HOT_EDGE, PLAN_FILL, PLAN_VIEWBOX, POOLS, SCALE, STEAM, STEAM_STROKE, WALK, WALK_STROKE, WALLS, WALL_STROKE } from './split-signup-art'
import styles from './split-signup.module.css'

export type SignInProvider = 'google' | 'github'

export interface SplitSignupProps {
  /** Lodge name next to the mark and in the footnote. */
  brand?: string
  /** Your own logo. Defaults to a two line water mark. */
  logo?: ReactNode
  /** Heading. */
  title?: ReactNode
  /** One line under the heading. */
  description?: ReactNode
  /** Prefilled email for a returning guest. Pass an empty string for a blank field. */
  defaultEmail?: string
  /** Provider icon buttons beside the form, in order. Pass an empty list to hide the row. */
  providers?: SignInProvider[]
  /** Guest comment over the plan. Pass null to hide it. */
  quote?: ReactNode | null
  /** Who said the quote. */
  author?: { name: string; role: string }
  /** Signs in after validation. Throw an Error to show its message under the password. Without it the preview simulates a request and rejects the password "password". */
  onSignIn?: (credentials: { email: string; password: string }) => void | Promise<void>
  /** Starts a provider flow. Throw an Error to show its message. Without it the preview simulates success. */
  onProvider?: (provider: SignInProvider) => void | Promise<void>
  /** Called when the reset note opens. */
  onForgotPassword?: () => void
  /** Called by Reserve a first stay. */
  onCreateAccount?: () => void
  /** Called by Continue in the signed in state. */
  onContinue?: (session: { email: string; via: string }) => void
  /** Extra class on the section. */
  className?: string
}

const providerName: Record<SignInProvider, string> = { google: 'Bathhouse pass', github: 'Trailhead ID' }
const emailPattern = /^\S+@\S+\.\S+$/
const fallbackEmail = 'wren@fernhollow.example'

function Mark() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" className={styles.mark}>
      <path d="M2 8c2.500-2.500 5 2.500 8 0s5.500 2.500 8 0" className={styles.wave} />
      <path d="M2 14c2.500-2.500 5 2.500 8 0s5.500 2.500 8 0" className={styles.wave} />
    </svg>
  )
}

/** A floor plan of the bathhouse: four pools, steam over the hot one, and a dashed walk from the entrance door. */
function BathPlan() {
  return (
    <svg className={styles.art} viewBox={PLAN_VIEWBOX} preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="600" height="800" style={{ fill: PLAN_FILL }} />
      {BENCHES.map((b) => (
        <rect key={b.x} x={b.x} y={b.y} width={b.w} height={b.h} className={styles.bench} style={{ stroke: BENCH_STROKE }} />
      ))}
      {POOLS.map((p) => (
        <g key={p.id}>
          <rect x={p.x} y={p.y} width={p.w} height={p.h} className={styles.pool} style={{ fill: p.fill, stroke: WALL_STROKE }} />
          <path d={p.ripples} className={styles.ripple} style={{ stroke: STEAM_STROKE }} />
        </g>
      ))}
      <path d={WALLS} className={styles.wall} style={{ stroke: WALL_STROKE }} />
      {STEAM.map((d, i) => (
        <path key={d} d={d} className={styles.steam} style={{ stroke: STEAM_STROKE, animationDelay: `calc(var(--duration-ambient) * -${i * 0.33})` }} />
      ))}
      {SCALE.map((t) => (
        <path key={t.x} d={`M${t.x} 760 v${t.tall ? 20 : 10}`} className={styles.scale} style={{ stroke: WALL_STROKE }} />
      ))}
      <path d={WALK} className={styles.walk} style={{ stroke: WALK_STROKE }} />
      <circle cx={HOT_EDGE.cx} cy={HOT_EDGE.cy} r="6" style={{ fill: DOOR_FILL }} />
      <circle cx={DOOR.cx} cy={DOOR.cy} r="14" className={styles.halo} style={{ stroke: DOOR_RING }} />
      <circle cx={DOOR.cx} cy={DOOR.cy} r="7" style={{ fill: DOOR_FILL }} />
    </svg>
  )
}

/** A sign in block for lodge guests: a full height bathhouse floor plan with a guest comment on one half, and the email, password and icon provider form centred on the other, with the new guest link under it. */
export function SplitSignup({
  brand = 'Alder Reach',
  logo,
  title,
  description = 'Pick up your bath slot and meal plan where you left them.',
  defaultEmail = fallbackEmail,
  providers = ['google', 'github'],
  quote = 'Steam over the hot pool at dawn, and a key waiting at the desk. Nothing else to arrange.',
  author = { name: 'Tamsin Aldous', role: 'Winter guest, room 7 (sample)' },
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
      if (alive.current) setSession({ email: email || fallbackEmail, via })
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
    if (!emailPattern.test(email)) next.email = 'Enter an email address like name@example.com.'
    if (password.length < 8) next.password = 'Use at least 8 characters.'
    setErrors(next)
    if (next.email || next.password) return
    void run(
      'form',
      async () => {
        if (onSignIn) return onSignIn({ email, password })
        await wait(900)
        if (password === 'password') throw new Error('That email and password do not match a guest.')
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
  const leave = { opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }
  const emailId = `${uid}-email`
  const passId = `${uid}-password`
  const resetId = `${uid}-reset`

  return (
    <section className={cx(styles.root, className)} aria-label={`Sign in to ${brand}`} data-house>
      <div className={styles.card}>
        <aside className={styles.plan}>
          <BathPlan />
          <div className={styles.brand}>
            {logo ?? <Mark />}
            <span>{brand}</span>
          </div>
          {quote !== null && (
            <figure className={styles.quote}>
              <blockquote>{quote}</blockquote>
              <figcaption>
                <img src={v2Avatar(author.name)} alt="" width={32} height={32} />
                <span>
                  <b>{author.name}</b>
                  <span>{author.role}</span>
                </span>
              </figcaption>
            </figure>
          )}
        </aside>

        <div className={styles.main}>
          <div className={styles.compactBrand}>
            {logo ?? <Mark />}
            <span>{brand}</span>
          </div>
          <div className={styles.body}>
            <AnimatePresence mode="wait" initial={false}>
              {session ? (
                <motion.div key="done" className={styles.done} initial={rise} animate={settled} exit={leave} transition={fade} role="status">
                  <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true" className={styles.tickRing}>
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
                  <dl className={styles.ledger}>
                    <div>
                      <dt>Guest</dt>
                      <dd>
                        <img src={v2Avatar(session.email)} alt="" width={24} height={24} />
                        {session.email}
                      </dd>
                    </div>
                    <div>
                      <dt>Signed in with</dt>
                      <dd>{session.via}</dd>
                    </div>
                  </dl>
                  <div className={styles.actions}>
                    <Button
                      size="lg"
                      onClick={() => {
                        if (onContinue) onContinue(session)
                        else setNote('Continue does nothing in this sample.')
                      }}
                    >
                      Continue
                    </Button>
                    <Button
                      variant="ghost"
                      size="lg"
                      onClick={() => {
                        setSession(null)
                        setNote('')
                        setPassword('')
                      }}
                    >
                      Sign out
                    </Button>
                  </div>
                  <p className={styles.note} role="status">
                    {note}
                  </p>
                </motion.div>
              ) : (
                <motion.div key="form" className={styles.formWrap} initial={rise} animate={settled} exit={leave} transition={fade}>
                  <form className={styles.form} noValidate onSubmit={submit}>
                    <div className={styles.heading}>
                      <h2 className={styles.title}>{title ?? `Welcome back to ${brand}`}</h2>
                      {description && <p className={styles.lede}>{description}</p>}
                    </div>

                    <div className={styles.field}>
                      <label htmlFor={emailId}>Email</label>
                      <InputGroup>
                        <InputGroupInput
                          id={emailId}
                          type="email"
                          autoComplete="email"
                          value={email}
                          aria-invalid={errors.email ? true : undefined}
                          aria-describedby={errors.email ? `${emailId}-err` : undefined}
                          onChange={(e) => {
                            setEmail(e.target.value)
                            if (errors.email) setErrors((x) => ({ ...x, email: undefined }))
                          }}
                        />
                      </InputGroup>
                      <div aria-live="polite">
                        <AnimatePresence initial={false}>
                          {errors.email && (
                            <motion.p id={`${emailId}-err`} className={styles.error} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={expand}>
                              <TriangleAlert size={iconSize.sm} aria-hidden="true" /> {errors.email}
                            </motion.p>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    <div className={styles.field}>
                      <div className={styles.labelRow}>
                        <label htmlFor={passId}>Password</label>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          className={styles.forgot}
                          aria-expanded={reset}
                          aria-controls={resetId}
                          onClick={() => {
                            if (!reset) onForgotPassword?.()
                            setReset((r) => !r)
                          }}
                        >
                          Email me a reset link
                        </Button>
                      </div>
                      <InputGroup>
                        <InputGroupInput
                          id={passId}
                          type={show ? 'text' : 'password'}
                          autoComplete="current-password"
                          placeholder="At least 8 characters"
                          value={password}
                          aria-invalid={errors.password || server ? true : undefined}
                          aria-describedby={errors.password || server ? `${passId}-err` : undefined}
                          onChange={(e) => {
                            setPassword(e.target.value)
                            if (errors.password) setErrors((x) => ({ ...x, password: undefined }))
                          }}
                        />
                        <InputGroupButton iconOnly aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow((v) => !v)}>
                          <AnimatePresence mode="wait" initial={false}>
                            <motion.span key={show ? 'off' : 'on'} className={styles.eyeIcon} initial={reduced ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, transition: { duration: duration.instant } }} transition={reduced ? { duration: 0 } : transitions.instant}>
                              {show ? <EyeOff size={iconSize.md} /> : <Eye size={iconSize.md} />}
                            </motion.span>
                          </AnimatePresence>
                        </InputGroupButton>
                      </InputGroup>
                      <div aria-live="polite">
                        <AnimatePresence initial={false}>
                          {(errors.password || server) && (
                            <motion.p id={`${passId}-err`} className={styles.error} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={expand}>
                              <TriangleAlert size={iconSize.sm} aria-hidden="true" /> {errors.password || server}
                            </motion.p>
                          )}
                        </AnimatePresence>
                      </div>
                      <div id={resetId} aria-live="polite">
                        <AnimatePresence initial={false}>
                          {reset && (
                            <motion.p className={styles.reset} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={expand}>
                              A reset link is on its way to {email || 'your email'} (sample).
                            </motion.p>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>

                    <Button type="submit" size="lg" className={styles.full} loading={busy === 'form'} disabled={Boolean(busy) && busy !== 'form'}>
                      Sign in
                    </Button>
                  </form>

                  <div className={styles.rule} />

                  {providers.length > 0 && (
                    <div className={styles.alt}>
                      <span id={`${uid}-alt`} className={styles.altLabel}>Or come in with</span>
                      <div className={styles.providers} role="group" aria-labelledby={`${uid}-alt`}>
                        {providers.map((p) => (
                          <Button key={p} type="button" variant="secondary" size="lg" iconOnly aria-label={`Continue with ${providerName[p]}`} title={providerName[p]} className={styles.providerButton} loading={busy === p} disabled={Boolean(busy) && busy !== p} onClick={() => provider(p)}>
                            {p === 'google' ? <Waves size={iconSize.lg} aria-hidden="true" /> : <Mountain size={iconSize.lg} aria-hidden="true" />}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {!session && (
            <div className={styles.create}>
              <span>New to {brand}?</span>
              <Button type="button" variant="ghost" size="sm" onClick={() => onCreateAccount?.()}>
                Reserve a first stay
              </Button>
            </div>
          )}
          <p className={styles.foot}>
            Signing in means you accept the lodge <a href="#terms">Terms</a> and <a href="#privacy">Privacy policy</a>.
          </p>
        </div>
      </div>
    </section>
  )
}
