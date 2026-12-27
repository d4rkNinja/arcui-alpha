'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { useId, useState, type FormEvent } from 'react'
import { ArrowLeft, Check } from 'lucide-react'
import { enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useAsyncAction, useTimeout } from '../../hooks/use-timers'
import { Button } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { PasswordField } from '../../components/inputs/password-field/password-field'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { BALL, BALL_CORD, BALL_MERIDIANS, BALL_PARALLELS, BEAMS, FLOOR_LANES, SCENE_FILL, SCENE_GLOW, SCENE_INK, SCENE_VIEWBOX, WHEEL_MARK } from './login-split-art'
import s from './login-split.module.css'

const PROVIDERS = ['Rinkpass', 'Clubkey', 'Lanedoor'] as const
const SESSIONS = [
  { time: '6:00 PM', name: 'Family skate', note: 'All ages' },
  { time: '7:30 PM', name: 'Disco night', note: 'Lights and requests' },
  { time: '9:00 PM', name: 'Adults only', note: 'Backward skating lane' },
]

export interface LoginSplitProps {
  /** Rink name in the top line and the subtitle. */
  brand?: string
  /** Called with the email and password on the password step. Without it a short delay stands in for the request. */
  onSubmit?: (email: string, password: string) => Promise<unknown>
  /** Email a simulated club sign in resolves to. */
  demoEmail?: string
  /** Terms link in the footer. */
  termsHref?: string
  /** Privacy link in the footer. */
  privacyHref?: string
}

function Glyph({ name }: { name: string }) {
  return <span className={s.glyph} data-name={name} aria-hidden="true">{name.slice(0, 1)}</span>
}

/** Two column rink sign in: a left aligned form that asks for the email, then the password, then shows a signed in state, beside a sample session board. Everything is simulated. */
export function LoginSplit({ brand = 'Rollhaven', onSubmit, demoEmail = 'host@rollhaven.example', termsHref = '#terms', privacyHref = '#privacy' }: LoginSplitProps) {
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
  const slide = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, x: -12 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: 8 } }
  const key = signedIn ? 'done' : step

  return (
    <motion.div className={s.page} data-house="" {...enter}>
      <div className={s.split}>
      <div className={s.formCol}>
        <header className={s.top}>
          <span className={s.brand}>
            <svg viewBox="-12 -12 24 24" width="22" height="22" aria-hidden="true">
              {WHEEL_MARK.map((c, i) => <circle key={i} cx={0} cy={0} r={c.r} fill={c.fill} stroke={c.stroke} strokeWidth={c.strokeWidth} />)}
            </svg>
            {brand}
          </span>
          <p className={s.switch}>
            {signUp ? 'Already on the guest list?' : 'New to the rink?'}
            <Button type="button" variant="ghost" size="sm" onClick={() => { setMode(signUp ? 'sign-in' : 'sign-up'); reset() }}>{signUp ? 'Sign in' : 'Join the club'}</Button>
          </p>
        </header>

        <div className={s.formWrap}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={`${mode}-${key}`} className={s.stack} {...slide} transition={reduced ? transitions.instant : transitions.enter}>
              {signedIn ? (
                <div className={s.done}>
                  <span className={s.tick}><Check size={iconSize.lg} aria-hidden="true" /></span>
                  <p role="status" className={s.sub}>Signed in as {sso || email}</p>
                  <Button variant="secondary" onClick={reset}>Sign out</Button>
                </div>
              ) : (
                <form className={s.stack} onSubmit={submit} noValidate>
                  <div>
                    {step === 'password' && <Avatar name={email} src={v2Avatar(email)} size="lg" />}
                    <h3 className={s.title}>{step === 'email' ? (signUp ? 'Join the skate club' : 'Welcome back to the floor') : 'Type your password'}</h3>
                    <p className={s.sub}>{step === 'email' ? (signUp ? `Start with ${brand} using the email you book parties with.` : `Sign in to ${brand} with the email on your booking.`) : email}</p>
                  </div>
                  {step === 'email' ? (
                    <>
                      <Input label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} error={error || undefined} />
                      <Button type="submit" className={s.wide}>Continue</Button>
                      <div className={s.or} role="separator" aria-label="or"><span>or</span></div>
                      <div className={s.social}>
                        {PROVIDERS.map((p) => (
                          <Button key={p} type="button" variant="secondary" className={s.provider} loading={provider === p} disabled={!!provider && provider !== p} onClick={() => social(p)}>
                            <Glyph name={p} />{p}
                          </Button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <>
                      <PasswordField label="Password" autoComplete={signUp ? 'new-password' : 'current-password'} value={password} onChange={(e) => setPassword(e.target.value)} />
                      {(error || auth.state === 'error') && <p className={s.error} role="alert" id={`${uid}-e`}>{error || 'That sign in did not go through.'}</p>}
                      <div className={s.actions}>
                        <Button type="button" variant="ghost" onClick={() => { setStep('email'); setError('') }}><ArrowLeft size={iconSize.md} aria-hidden="true" />Back</Button>
                        <Button type="submit" loading={auth.state === 'pending'}>{signUp ? 'Create account' : 'Sign in'}</Button>
                      </div>
                    </>
                  )}
                </form>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        <footer className={s.bottom}>
          <a className={s.link} href={termsHref}>Terms</a>
          <a className={s.link} href={privacyHref}>Privacy</a>
        </footer>
      </div>

      <aside className={s.board} aria-label="Sample session board">
        <svg className={s.scene} viewBox={SCENE_VIEWBOX} aria-hidden="true" focusable="false">
          <path d={BALL_CORD} stroke={SCENE_INK} strokeWidth={1} fill="none" />
          {BEAMS.map((d) => <path key={d} d={d} stroke={SCENE_GLOW} strokeWidth={1} strokeDasharray="2 4" fill="none" />)}
          {FLOOR_LANES.map((d) => <path key={d} d={d} stroke={SCENE_INK} strokeWidth={1.2} fill="none" />)}
          <circle cx={BALL.cx} cy={BALL.cy} r={BALL.r} fill={SCENE_FILL} stroke={SCENE_INK} strokeWidth={1.2} />
          {BALL_MERIDIANS.map((rx) => <ellipse key={rx} cx={BALL.cx} cy={BALL.cy} rx={rx} ry={BALL.r} fill="none" stroke={SCENE_GLOW} strokeWidth={0.8} />)}
          {BALL_PARALLELS.map((y) => <line key={y} x1={BALL.cx - Math.sqrt(BALL.r ** 2 - (y - BALL.cy) ** 2)} x2={BALL.cx + Math.sqrt(BALL.r ** 2 - (y - BALL.cy) ** 2)} y1={y} y2={y} stroke={SCENE_GLOW} strokeWidth={0.8} />)}
        </svg>
        <div className={s.boardHead}>
          <h4 className={s.boardTitle}>Tonight on the floor</h4>
          <span className={s.sampleChip}>Sample schedule</span>
        </div>
        <ul className={s.sessions}>
          {SESSIONS.map((x) => (
            <li key={x.time} className={s.session}>
              <span className={s.time}>{x.time}</span>
              <span className={s.sessionName}>{x.name}</span>
              <span className={s.sessionNote}>{x.note}</span>
            </li>
          ))}
        </ul>
      </aside>
      </div>
    </motion.div>
  )
}
