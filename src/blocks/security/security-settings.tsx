'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Download, KeyRound, Laptop, LogOut, Monitor, QrCode, ShieldCheck, Smartphone, Tablet } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { ConfirmMorph } from '../../components/actions/confirm-morph/confirm-morph'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Badge } from '../../components/data-display/badge/badge'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { PasswordField } from '../../components/inputs/password-field/password-field'
import { PasswordStrength, createPasswordRules } from '../../components/inputs/password-strength/password-strength'
import { OtpInput } from '../authentication/otp-input/otp-input'
import { encodeQr } from '../authentication/two-factor-setup-qr'
import { collapse, transitions } from '../../design-system/motion/presets'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { BACKUP_CODES, SAMPLE_SESSIONS, SETUP_KEY } from './security-settings-art'
import s from './security-settings.module.css'

export type SessionDevice = 'laptop' | 'phone' | 'desktop' | 'tablet'
export interface SecuritySession {
  id: string
  name: string
  device: SessionDevice
  /** App, place and last activity, separated by " · ". */
  detail: string
  current?: boolean
  /** Marks a sign in from a place the account has not used before. */
  newLocation?: boolean
}

export interface SecuritySettingsProps {
  /** Account email shown under the heading. */
  account?: string
  /** Manual setup key for authenticator apps. The QR code is built from it. */
  setupKey?: string
  /** The code the simulated authenticator accepts. Replace this check in real use. */
  demoCode?: string
  /** Single use backup codes shown after the code check. */
  backupCodes?: string[]
  /** Signed in sessions. The one marked current cannot be ended from here. */
  initialSessions?: SecuritySession[]
  /** Starts with two-factor setup open on the first step. */
  defaultSettingUp?: boolean
  /** Called when two-factor authentication is turned on. */
  onEnable?: () => void
  /** Called with the session id when a session is revoked. */
  onRevoke?: (id: string) => void
  /** Called with the new password after a simulated update. */
  onPasswordChange?: (password: string) => void
}

const deviceIcon = { laptop: Laptop, phone: Smartphone, desktop: Monitor, tablet: Tablet }
const STEPS = [
  { id: 'scan', label: 'Scan', icon: QrCode },
  { id: 'verify', label: 'Verify', icon: ShieldCheck },
  { id: 'save', label: 'Save codes', icon: Download },
] as const
const rules = createPasswordRules({ minLength: 10 })

function SetupQr({ value, label }: { value: string; label: string }) {
  const qr = useMemo(() => encodeQr(value), [value])
  if (!qr) return <span className={s.hint}>Use the setup key instead.</span>
  const path = qr.modules.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('')
  return (
    <svg className={s.qr} viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <path d={path} fill="currentColor" />
    </svg>
  )
}

/** An account security page: guided two-factor setup, password change and active sessions. Requests are simulated. */
export function SecuritySettings({ account = 'maya.chen@northline.example', setupKey = SETUP_KEY, demoCode = '582014', backupCodes = BACKUP_CODES, initialSessions = SAMPLE_SESSIONS, defaultSettingUp = true, onEnable, onRevoke, onPasswordChange }: SecuritySettingsProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const after = useTimeout()
  const codeRef = useRef<HTMLDivElement>(null)
  const sessionsHeading = useRef<HTMLHeadingElement>(null)
  const passwordToggle = useRef<HTMLButtonElement>(null)
  const [twoFactor, setTwoFactor] = useState<'off' | 'setup' | 'on'>(defaultSettingUp ? 'setup' : 'off')
  const [step, setStep] = useState(0)
  const [code, setCode] = useState('')
  const [codeState, setCodeState] = useState<'idle' | 'checking' | 'ok' | 'wrong'>('idle')
  const [saved, setSaved] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [passwordStatus, setPasswordStatus] = useState<ButtonStatus>('idle')
  const [changed, setChanged] = useState('March 4, 2026')
  const [sessions, setSessions] = useState<SecuritySession[]>(initialSessions)
  const [message, setMessage] = useState('')
  const others = sessions.filter((x) => !x.current).length

  useEffect(() => {
    if (twoFactor !== 'setup' || step !== 1) return
    codeRef.current?.querySelector('input')?.focus({ preventScroll: true })
  }, [twoFactor, step])

  const resetSetup = () => { setStep(0); setCode(''); setCodeState('idle'); setSaved(false) }
  const check = (value: string) => {
    setCodeState('checking')
    later(() => {
      if (value !== demoCode) {
        setCodeState('wrong')
        setMessage('Code did not match.')
        // The boxes were disabled while checking, which drops focus, so hand it back for the retry.
        window.requestAnimationFrame(() => { if (document.activeElement === document.body) codeRef.current?.querySelectorAll('input')[value.length - 1]?.focus({ preventScroll: true }) })
        return
      }
      setCodeState('ok')
      setMessage('Code accepted. Save your backup codes.')
      after(() => setStep(2), 600)
    }, 500)
  }
  const type = (value: string) => {
    if (codeState === 'checking' || codeState === 'ok') return
    setCode(value)
    setCodeState('idle')
    if (value.length === 6) check(value)
  }
  const turnOn = () => { setTwoFactor('on'); setMessage('Two-factor authentication is on.'); onEnable?.() }
  const updatePassword = (event: FormEvent) => {
    event.preventDefault()
    if (passwordStatus !== 'idle' || !current || next.length < 10) return
    setPasswordStatus('loading')
    later(() => {
      setPasswordStatus('success')
      setMessage('Password updated.')
      onPasswordChange?.(next)
      after(() => { if (document.getElementById(`${uid}-pw-form`)?.contains(document.activeElement)) passwordToggle.current?.focus({ preventScroll: true }); setPasswordOpen(false); setPasswordStatus('idle'); setCurrent(''); setNext(''); setChanged('just now') }, 900)
    }, 800)
  }
  const revoke = (id: string) => {
    setSessions((all) => all.filter((x) => x.id !== id))
    setMessage('Session revoked.')
    onRevoke?.(id)
    sessionsHeading.current?.focus({ preventScroll: true })
  }
  const revokeOthers = () => {
    sessions.filter((x) => !x.current).forEach((x) => onRevoke?.(x.id))
    setSessions((all) => all.filter((x) => x.current))
    setMessage('All other sessions were signed out.')
  }

  const unfold = reduced ? { ...collapse, transition: transitions.instant } : collapse
  const face = reduced
    ? { initial: false as const, animate: { opacity: 1 }, transition: transitions.instant }
    : { initial: { opacity: 0, x: 12 }, animate: { opacity: 1, x: 0 }, transition: transitions.enter }

  return (
    <section className={s.root} data-house="" aria-labelledby={`${uid}-title`}>
      <header className={s.header}>
        <h3 id={`${uid}-title`} className={s.title}>Security</h3>
        <p className={s.account}>{account}</p>
      </header>

      <section className={s.section} aria-labelledby={`${uid}-tf`}>
        <div className={s.sectionHead}>
          <ShieldCheck className={s.lead} size={iconSize.lg} aria-hidden="true" />
          <div className={s.sectionText}>
            <h4 id={`${uid}-tf`} className={s.label}>Two-factor authentication</h4>
            <p className={s.sub}>Require an authenticator code on new devices.</p>
          </div>
          <div className={s.sectionAction}>
            <Badge tone={twoFactor === 'on' ? 'success' : twoFactor === 'setup' ? 'info' : 'neutral'}>{twoFactor === 'on' ? 'On' : twoFactor === 'setup' ? 'Setting up' : 'Off'}</Badge>
            {twoFactor === 'off' && <Button type="button" variant="secondary" size="sm" onClick={() => { resetSetup(); setTwoFactor('setup') }}>Set up</Button>}
            {twoFactor === 'setup' && <Button type="button" variant="ghost" size="sm" onClick={() => { setTwoFactor('off'); setMessage('Setup cancelled.') }}>Cancel setup</Button>}
            {twoFactor === 'on' && (
              <ConfirmMorph label="Turn off" prompt="Turn off two-factor?" confirmLabel="Turn off" doneLabel="Turned off" resultTimeout={0} onConfirm={() => { setTwoFactor('off'); setMessage('Two-factor authentication is off.') }} />
            )}
          </div>
        </div>

        <AnimatePresence initial={false}>
          {twoFactor === 'setup' && (
            <motion.div key="setup" className={s.clip} {...unfold}>
              <ol className={s.rail} aria-label="Setup steps">
                <ElasticIndicator selector='[aria-current="step"]' className={s.marker} />
                {STEPS.map((item, i) => {
                  const Icon = i < step ? Check : item.icon
                  return (
                    <li key={item.id}>
                      {/* reuse-ok: a step on a rail under the travelling marker; SegmentedControl would let later steps be chosen */}
                      <button type="button" className={s.railStep} aria-current={i === step ? 'step' : undefined} data-done={i < step || undefined} disabled={i > step} onClick={() => { setStep(i); setCode(''); setCodeState('idle') }}>
                        <Icon size={iconSize.md} aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    </li>
                  )
                })}
              </ol>

              <motion.div key={step} className={s.face} {...face}>
                {step === 0 && (
                  <div className={s.scan}>
                    <div className={s.qrTile}><SetupQr value={`otpauth://totp/Northline:${encodeURIComponent(account)}?secret=${setupKey}&issuer=Northline`} label={`QR code to add ${account} to an authenticator app`} /></div>
                    <div className={s.scanText}>
                      <h5 className={s.stepTitle}>Scan with your authenticator app</h5>
                      <p className={s.sub}>1Password, Google Authenticator and others work. It adds Northline for {account}.</p>
                      <span className={s.sub}>Can’t scan it? Enter this setup key</span>
                      <div className={s.keyRow}>
                        <code className={s.key}>{setupKey.match(/.{1,4}/g)?.join(' ')}</code>
                        <CopyButton value={setupKey} label="Copy key" />
                      </div>
                      <div><Button type="button" onClick={() => { setStep(1); setMessage('Enter the code from your app.') }}>Continue</Button></div>
                    </div>
                  </div>
                )}
                {step === 1 && (
                  <div className={s.stack}>
                    <div>
                      <h5 className={s.stepTitle}>Enter the 6-digit code</h5>
                      <p className={s.sub}>Sample code for this preview: {demoCode}.</p>
                    </div>
                    <div ref={codeRef}>
                      <OtpInput label="Verification code" value={code} onChange={type} success={codeState === 'ok'} disabled={codeState === 'checking'} error={codeState === 'wrong' ? 'That code did not match. Try the newest one.' : undefined} description={codeState === 'checking' ? 'Checking the code' : codeState === 'ok' ? 'Code accepted.' : undefined} />
                    </div>
                    <div><Button type="button" variant="ghost" size="sm" onClick={() => { setStep(0); setCode(''); setCodeState('idle') }}>Back to the QR code</Button></div>
                  </div>
                )}
                {step === 2 && (
                  <div className={s.stack}>
                    <div>
                      <h5 className={s.stepTitle}>Save your backup codes</h5>
                      <p className={s.sub}>Each code signs you in once if you lose your phone.</p>
                    </div>
                    <ul className={s.codes} aria-label="Backup codes">{backupCodes.map((item) => <li key={item}>{item}</li>)}</ul>
                    <div><CopyButton value={backupCodes.join('\n')} label="Copy codes" /></div>
                    <Checkbox label="I stored these codes somewhere safe" checked={saved} onCheckedChange={(value) => setSaved(value === true)} />
                    <div><Button type="button" disabled={!saved} onClick={turnOn}>Turn on two-factor</Button></div>
                  </div>
                )}
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      <section className={s.section} aria-labelledby={`${uid}-pw`}>
        <div className={s.sectionHead}>
          <KeyRound className={s.lead} size={iconSize.lg} aria-hidden="true" />
          <div className={s.sectionText}>
            <h4 id={`${uid}-pw`} className={s.label}>Password</h4>
            <p className={s.sub}>Last changed {changed}</p>
          </div>
          <div className={s.sectionAction}>
            <Button ref={passwordToggle} type="button" variant="secondary" size="sm" aria-expanded={passwordOpen} aria-controls={`${uid}-pw-form`} onClick={() => setPasswordOpen((open) => !open)}>Change password</Button>
          </div>
        </div>
        <div id={`${uid}-pw-form`}>
          <AnimatePresence initial={false}>
            {passwordOpen && (
              <motion.div key="password" className={s.clip} {...unfold}>
                <form className={s.passwordForm} onSubmit={updatePassword}>
                  <PasswordField label="Current password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} />
                  <PasswordStrength label="New password" autoComplete="new-password" rules={rules} value={next} onValueChange={(value) => setNext(value)} />
                  <div className={s.formActions}>
                    <Button type="button" variant="ghost" onClick={() => { passwordToggle.current?.focus({ preventScroll: true }); setPasswordOpen(false); setCurrent(''); setNext('') }}>Cancel</Button>
                    <Button type="submit" variant={twoFactor === 'setup' ? 'secondary' : 'primary'} status={passwordStatus} successLabel="Updated" disabled={!current || next.length < 10}>Update password</Button>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      <section className={s.section} aria-labelledby={`${uid}-ss`}>
        <div className={s.sectionHead}>
          <Monitor className={s.lead} size={iconSize.lg} aria-hidden="true" />
          <div className={s.sectionText}>
            <h4 id={`${uid}-ss`} ref={sessionsHeading} tabIndex={-1} className={s.label}>Active sessions <span className={s.count}>{sessions.length}</span></h4>
            <p className={s.sub}>Signed in within the last 30 days.</p>
          </div>
        </div>
        <ul className={s.sessions} aria-label="Active sessions">
          <AnimatePresence initial={false}>
            {sessions.map((session) => {
              const Icon = deviceIcon[session.device]
              return (
                <motion.li key={session.id} className={s.clip} {...unfold}>
                  <div className={s.session}>
                    <Icon className={s.lead} size={iconSize.lg} aria-hidden="true" />
                    <div className={s.sectionText}>
                      <p className={s.device}>
                        {session.name}
                        {session.current && <Badge size="sm" tone="success">This device</Badge>}
                        {session.newLocation && <Badge size="sm" tone="warning">New location</Badge>}
                      </p>
                      <p className={s.detail}>{session.detail}</p>
                    </div>
                    {!session.current && <ConfirmMorph className={s.revoke} label={<>Revoke<span className={s.srOnly}> {session.name}</span></>} prompt="Sign out?" confirmLabel="Revoke" resultTimeout={0} onConfirm={() => revoke(session.id)} />}
                  </div>
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
        <div className={s.sessionsFoot}>
          <p className={s.sub}>{others ? 'You stay signed in on this device.' : 'This is your only session.'}</p>
          {others > 0 && (
            <ConfirmMorph label="Sign out of other sessions" icon={<LogOut size={iconSize.md} aria-hidden="true" />} prompt={`Sign out ${others} ${others === 1 ? 'session' : 'sessions'}?`} confirmLabel="Sign out" doneLabel="Signed out" resultTimeout={0} onConfirm={revokeOthers} />
          )}
        </div>
      </section>
      <p className={s.srOnly} role="status" aria-live="polite">{message}</p>
    </section>
  )
}
