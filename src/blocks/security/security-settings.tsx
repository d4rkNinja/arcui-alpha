'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, Copy, Download, KeyRound, Laptop, LogOut, Monitor, QrCode, Shield, Smartphone, Tablet } from 'lucide-react'
import { collapse, enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { writeClipboard } from '../../utilities/arc/use-copy-feedback'
import { cx, seeded } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import s from './security-settings.module.css'

export type SessionDevice = 'laptop' | 'phone' | 'desktop' | 'tablet'
export interface SecuritySession {
  id: string
  name: string
  device: SessionDevice
  detail: string
  current?: boolean
  /** Shows the "New location" badge. */
  newLocation?: boolean
}

const SETUP_KEY = 'N4XG K3LQ 7RPM 2VWD Y6HT A5CJ'
const BACKUP_CODES = ['4F7K-92QD', 'M3XA-7LTW', 'P8ZC-1VBN', 'R2HE-6YJU', 'T9KD-5SGA', 'W6QN-3CFM', 'B1VL-8XRE', 'Z5JP-4DHT']
const SESSIONS: SecuritySession[] = [
  { id: 'mac', name: 'MacBook Pro', device: 'laptop', detail: 'Chrome 129 · San Francisco, US · Active now', current: true },
  { id: 'iphone', name: 'iPhone 15 Pro', device: 'phone', detail: 'Fieldnote for iOS · San Francisco, US · 2 hours ago' },
  { id: 'win', name: 'Windows desktop', device: 'desktop', detail: 'Edge 128 · Austin, US · Yesterday at 4:12 PM' },
  { id: 'ipad', name: 'iPad Air', device: 'tablet', detail: 'Safari 18 · Lisbon, PT · Sep 14' },
  { id: 'thinkpad', name: 'ThinkPad X1', device: 'laptop', detail: 'Firefox 130 · Berlin, DE · Sep 9', newLocation: true },
]
const STEPS = [
  { id: 'scan', label: 'Scan', icon: QrCode },
  { id: 'verify', label: 'Verify', icon: Shield },
  { id: 'save', label: 'Save codes', icon: Download },
] as const
type StepId = (typeof STEPS)[number]['id']
const deviceIcon = { laptop: Laptop, phone: Smartphone, desktop: Monitor, tablet: Tablet }

/** Sample QR pattern: three finder squares and a deterministic field of modules. Not a scannable code. */
function QrPattern() {
  const cells = useMemo(() => {
    const rand = seeded(24681)
    const size = 25
    const out: Array<[number, number]> = []
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const inFinder = (x < 8 && y < 8) || (x > size - 9 && y < 8) || (x < 8 && y > size - 9)
        if (!inFinder && rand() > 0.52) out.push([x, y])
      }
    return out
  }, [])
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} rx={1.6} fill="currentColor" />
      <rect x={x + 1.1} y={y + 1.1} width={4.8} height={4.8} rx={1} fill="var(--surface)" />
      <rect x={x + 2} y={y + 2} width={3} height={3} rx={0.8} fill="currentColor" />
    </g>
  )
  return (
    <svg className={s.qr} viewBox="0 0 25 25" role="img" aria-label="Sample QR code for the setup key" shapeRendering="crispEdges">
      {[finder(0, 0), finder(18, 0), finder(0, 18)]}
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={0.92} height={0.92} fill="currentColor" />)}
    </svg>
  )
}

function Section({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cx(s.section, className)}>{children}</section>
}

export interface SecuritySettingsProps {
  /** Account email shown under the title. */
  account?: string
  /** Manual setup key for authenticator apps. */
  setupKey?: string
  /** The code the simulated authenticator accepts. */
  demoCode?: string
  /** Single use backup codes shown after verification. */
  backupCodes?: string[]
  /** Signed in sessions. The one marked current cannot be revoked. */
  initialSessions?: SecuritySession[]
  /** Starts with two-factor setup open on the scan step. */
  defaultSettingUp?: boolean
  /** Called when two-factor is turned on. */
  onEnable?: () => void
  /** Called with the session id when a session is revoked. */
  onRevoke?: (id: string) => void
  /** Called with the new password after a simulated update. */
  onPasswordChange?: (password: string) => void
}

/** Account security: guided two-factor setup, password change and active sessions you can revoke. Everything is simulated. */
export function SecuritySettings({ account = 'maya@fieldnote.example', setupKey = SETUP_KEY, demoCode = '246810', backupCodes = BACKUP_CODES, initialSessions = SESSIONS, defaultSettingUp = true, onEnable, onRevoke, onPasswordChange }: SecuritySettingsProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const uid = useId()
  const [twoFactor, setTwoFactor] = useState<'off' | 'setup' | 'on'>(defaultSettingUp ? 'setup' : 'off')
  const [step, setStep] = useState<StepId>('scan')
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState<'' | 'key' | 'codes'>('')
  const [pwOpen, setPwOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [pwBusy, setPwBusy] = useState(false)
  const [changed, setChanged] = useState('March 4, 2026')
  const [sessions, setSessions] = useState(initialSessions)
  const [message, setMessage] = useState('')
  const pendingFocus = useRef<string | null>(null)
  const sessionsHeading = useRef<HTMLHeadingElement>(null)
  const revokeRefs = useRef(new Map<string, HTMLButtonElement>())
  const stepIndex = STEPS.findIndex((x) => x.id === step)
  const strength = Math.min(4, (next.length >= 8 ? 1 : 0) + (/[A-Z]/.test(next) && /[a-z]/.test(next) ? 1 : 0) + (/\d/.test(next) ? 1 : 0) + (/[^A-Za-z0-9]/.test(next) ? 1 : 0))
  const slide = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, x: 16 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -16 } }

  useEffect(() => {
    const id = pendingFocus.current
    if (!id) return
    pendingFocus.current = null
    const target = id === 'heading' ? sessionsHeading.current : revokeRefs.current.get(id)
    target?.focus()
  }, [sessions])

  const startSetup = () => { setTwoFactor('setup'); setStep('scan'); setCode(''); setCodeError(''); setSaved(false); setMessage('Two-factor setup started. Step 1 of 3, scan.') }
  const cancelSetup = () => { setTwoFactor('off'); setMessage('Two-factor setup cancelled.') }
  const goto = (id: StepId) => setStep(id)
  const copy = async (text: string, kind: 'key' | 'codes') => {
    try { await writeClipboard(text); setCopied(kind); setMessage(kind === 'key' ? 'Setup key copied.' : 'Backup codes copied.') } catch { setMessage('Copy failed.') }
    later(() => setCopied(''), 1800)
  }
  const verify = (e: FormEvent) => {
    e.preventDefault()
    if (code.length < 6) return setCodeError('Enter the 6 digit code.')
    setCodeError('')
    setVerifying(true)
    later(() => {
      setVerifying(false)
      if (code === demoCode) { setStep('save'); setMessage('Code verified. Save your backup codes.') }
      else { setCodeError('That code did not match. Try again.'); setMessage('Verification failed.') }
    }, 600)
  }
  const turnOn = () => { setTwoFactor('on'); setMessage('Two-factor authentication is on.'); onEnable?.() }
  const updatePassword = (e: FormEvent) => {
    e.preventDefault()
    if (!current || next.length < 8) return
    setPwBusy(true)
    later(() => { setPwBusy(false); setPwOpen(false); setChanged('just now'); setMessage('Password updated.'); onPasswordChange?.(next); setCurrent(''); setNext('') }, 700)
  }
  const revoke = (id: string) => {
    const list = sessions.filter((x) => !x.current)
    const i = list.findIndex((x) => x.id === id)
    const neighbour = list[i + 1] ?? list[i - 1]
    pendingFocus.current = neighbour ? neighbour.id : 'heading'
    setSessions((all) => all.filter((x) => x.id !== id))
    setMessage('Session revoked.')
    onRevoke?.(id)
  }
  const signOutOthers = () => {
    sessions.filter((x) => !x.current).forEach((x) => onRevoke?.(x.id))
    setSessions((all) => all.filter((x) => x.current))
    pendingFocus.current = 'heading'
    setMessage('Signed out of all other sessions.')
  }
  const others = sessions.filter((x) => !x.current).length

  return (
    <motion.div className={s.card} {...enter}>
      <header className={s.header}>
        <h3 className={s.title}>Security</h3>
        <p className={s.sub}>{account}</p>
      </header>

      <Section>
        <div className={s.row}>
          <Shield className={s.lead} aria-hidden="true" />
          <div className={s.grow}>
            <h4 className={s.label}>Two-factor authentication</h4>
            <p className={s.sub}>Require an authenticator code on new devices.</p>
          </div>
          <div className={s.actions}>
            {twoFactor === 'setup' && <span className={s.badge} data-tone="accent">Setting up</span>}
            {twoFactor === 'on' && <span className={s.badge} data-tone="success">On</span>}
            {twoFactor === 'off' && <Button size="sm" variant="secondary" onClick={startSetup}>Turn on</Button>}
            {twoFactor === 'setup' && <Button size="sm" variant="ghost" onClick={cancelSetup}>Cancel</Button>}
            {twoFactor === 'on' && <Button size="sm" variant="secondary" onClick={() => { setTwoFactor('off'); setMessage('Two-factor authentication is off.') }}>Turn off</Button>}
          </div>
        </div>
        <AnimatePresence initial={false}>
          {twoFactor === 'setup' && (
            <motion.div key="setup" className={s.clip} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : collapse)}>
              <div className={s.setup}>
                <div className={s.tabs} role="group" aria-label="Setup steps">
                  {STEPS.map((x, i) => {
                    const Icon = x.icon
                    const active = x.id === step
                    return (
                      <button key={x.id} type="button" className={s.tab} data-active={active || undefined} aria-current={active ? 'step' : undefined} disabled={i > stepIndex} onClick={() => goto(x.id)}>
                        {active && <motion.span layoutId={`${uid}-marker`} className={s.marker} transition={reduced ? { duration: 0 } : transitions.layout} />}
                        <Icon size={16} aria-hidden="true" className={s.tabIcon} />
                        <span className={s.tabText}>{x.label}</span>
                      </button>
                    )
                  })}
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={step} className={s.stepBody} {...slide} transition={reduced ? { duration: 0 } : transitions.enter}>
                    {step === 'scan' && (
                      <div className={s.scan}>
                        <div className={s.qrFrame}><QrPattern /></div>
                        <div className={s.scanText}>
                          <h5 className={s.stepTitle}>Scan with your authenticator app</h5>
                          <p className={s.body}>1Password, Authy, and Google Authenticator all work. It adds Fieldnote for {account}.</p>
                          <p className={s.hint}>Can’t scan it? Enter this setup key</p>
                          <div className={s.keyRow}>
                            <code className={s.key}>{setupKey}</code>
                            <Button size="sm" variant="secondary" onClick={() => void copy(setupKey, 'key')}>
                              {copied === 'key' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                              {copied === 'key' ? 'Copied' : 'Copy key'}
                            </Button>
                          </div>
                          <div><Button onClick={() => { setStep('verify'); setMessage('Step 2 of 3, verify.') }}>Continue</Button></div>
                        </div>
                      </div>
                    )}
                    {step === 'verify' && (
                      <form className={s.verify} onSubmit={verify} noValidate>
                        <h5 className={s.stepTitle}>Enter the 6 digit code</h5>
                        <p className={s.body}>Open your authenticator app and type the code it shows for Fieldnote. Demo code: {demoCode}.</p>
                        <label className={s.field}>
                          <span className={s.fieldLabel}>Verification code</span>
                          <input className={s.input} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} aria-invalid={codeError ? true : undefined} aria-describedby={codeError ? `${uid}-err` : undefined} placeholder="000000" onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setCodeError('') }} />
                        </label>
                        {codeError && <p id={`${uid}-err`} role="alert" className={s.error}>{codeError}</p>}
                        <div className={s.buttons}>
                          <Button type="button" variant="ghost" onClick={() => setStep('scan')}>Back</Button>
                          <Button type="submit" loading={verifying}>Verify</Button>
                        </div>
                      </form>
                    )}
                    {step === 'save' && (
                      <div className={s.verify}>
                        <h5 className={s.stepTitle}>Save your backup codes</h5>
                        <p className={s.body}>Each code works once if you lose access to your authenticator.</p>
                        <ul className={s.codes} aria-label="Backup codes">
                          {backupCodes.map((c) => <li key={c}><code>{c}</code></li>)}
                        </ul>
                        <div className={s.buttons}>
                          <Button variant="secondary" size="sm" onClick={() => void copy(backupCodes.join('\n'), 'codes')}>
                            {copied === 'codes' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                            {copied === 'codes' ? 'Copied' : 'Copy codes'}
                          </Button>
                        </div>
                        <label className={s.check}>
                          <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
                          <span>I saved my backup codes</span>
                        </label>
                        <div><Button disabled={!saved} onClick={turnOn}>Turn on</Button></div>
                      </div>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Section>

      <Section>
        <div className={s.row}>
          <KeyRound className={s.lead} aria-hidden="true" />
          <div className={s.grow}>
            <h4 className={s.label}>Password</h4>
            <p className={s.sub}>Last changed {changed}</p>
          </div>
          <Button size="sm" variant="secondary" aria-expanded={pwOpen} aria-controls={`${uid}-pw`} onClick={() => setPwOpen((v) => !v)}>
            Change password
          </Button>
        </div>
        <AnimatePresence initial={false}>
          {pwOpen && (
            <motion.div id={`${uid}-pw`} key="pw" className={s.clip} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : collapse)}>
              <form className={s.pwForm} onSubmit={updatePassword}>
                <label className={s.field}>
                  <span className={s.fieldLabel}>Current password</span>
                  <input className={s.input} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
                </label>
                <label className={s.field}>
                  <span className={s.fieldLabel}>New password</span>
                  <input className={s.input} type="password" autoComplete="new-password" value={next} aria-describedby={`${uid}-strength`} onChange={(e) => setNext(e.target.value)} />
                </label>
                <div className={s.strength} id={`${uid}-strength`}>
                  <div className={s.bars} aria-hidden="true">
                    {[1, 2, 3, 4].map((n) => <motion.span key={n} className={s.bar} data-on={strength >= n || undefined} data-level={strength} initial={false} animate={{ scaleX: strength >= n ? 1 : 0.4 }} transition={reduced ? { duration: 0 } : transitions.press} />)}
                  </div>
                  <span className={s.hint}>{next ? ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][strength] : 'Use at least 8 characters'}</span>
                </div>
                <div className={s.buttons}>
                  <Button type="button" variant="ghost" onClick={() => setPwOpen(false)}>Cancel</Button>
                  <Button type="submit" loading={pwBusy} disabled={!current || next.length < 8}>Update password</Button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </Section>

      <Section>
        <div className={s.row}>
          <Monitor className={s.lead} aria-hidden="true" />
          <div className={s.grow}>
            <h4 className={s.label} tabIndex={-1} ref={sessionsHeading}>
              Active sessions <motion.span key={sessions.length} className={s.count} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>{sessions.length}</motion.span>
            </h4>
            <p className={s.sub}>Signed in within 30 days.</p>
          </div>
        </div>
        <ul className={s.sessions} aria-label="Active sessions">
          <AnimatePresence initial={false} mode="popLayout">
            {sessions.map((x) => {
              const Icon = deviceIcon[x.device]
              return (
                <motion.li key={x.id} layout={reduced ? false : 'position'} className={s.session} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }} transition={reduced ? { duration: 0 } : transitions.layout}>
                  <Icon size={16} className={s.lead} aria-hidden="true" />
                  <div className={s.grow}>
                    <p className={s.sessionName}>
                      {x.name}
                      {x.current && <span className={s.badge} data-tone="accent">This device</span>}
                      {x.newLocation && <span className={s.badge} data-tone="warning">New location</span>}
                    </p>
                    <p className={s.sub}>{x.detail}</p>
                  </div>
                  {!x.current && (
                    <Button size="sm" variant="ghost" aria-label={`Revoke ${x.name}`} ref={(node) => { if (node) revokeRefs.current.set(x.id, node); else revokeRefs.current.delete(x.id) }} onClick={() => revoke(x.id)}>Revoke</Button>
                  )}
                </motion.li>
              )
            })}
          </AnimatePresence>
        </ul>
        <div className={s.foot}>
          <p className={s.sub}>You stay signed in on this device</p>
          <Button size="sm" variant="secondary" disabled={others === 0} onClick={signOutOthers}><LogOut size={16} aria-hidden="true" />Sign out of other sessions</Button>
        </div>
      </Section>
      <span className={s.srOnly} role="status" aria-live="polite">{message}</span>
    </motion.div>
  )
}
