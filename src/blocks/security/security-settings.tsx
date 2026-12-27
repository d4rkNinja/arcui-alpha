'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Check, Copy, KeyRound, Laptop, LogOut, Monitor, Shield, Smartphone, Tablet } from 'lucide-react'
import { collapse, enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { writeClipboard } from '../../utilities/arc/use-copy-feedback'
import { seeded } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import { PasswordField } from '../../components/inputs/password-field/password-field'
import { BADGE_GRID, WHEEL_BADGE, inBadge } from './security-settings-art'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import s from './security-settings.module.css'

export type SessionDevice = 'laptop' | 'phone' | 'desktop' | 'tablet'
export interface SecuritySession {
  id: string
  name: string
  device: SessionDevice
  /** App, place and last activity, separated by " · ". Shown as three facts in the inspector when all three are present. */
  detail: string
  current?: boolean
  /** Marks a sign in from a place the account has not used before. */
  newLocation?: boolean
}

const SETUP_KEY = 'SKT8 RNK2 WHL5 LAP9 DJB4 ICE7'
const BACKUP_CODES = ['LAP1-48QZ', 'WHL7-3MXD', 'RNK2-9TBV', 'ICE5-6JNA', 'DJB3-2HCP', 'SKT9-7WLE', 'OVL4-1RGU', 'PRO6-5YKF']
const SESSIONS: SecuritySession[] = [
  { id: 'till', name: 'Skate shop till', device: 'desktop', detail: 'Rinkdesk 4.2 · Skate shop · Live now', current: true },
  { id: 'door', name: 'Front door tablet', device: 'tablet', detail: 'Rinkdesk 4.2 · Entrance · 12 minutes ago' },
  { id: 'booth', name: 'DJ booth laptop', device: 'laptop', detail: 'Rinkdesk web · Booth · Yesterday, 9:40 PM' },
  { id: 'manager', name: 'Manager phone', device: 'phone', detail: 'Rinkdesk 4.1 · Parking lot · 3 days ago' },
  { id: 'borrowed', name: 'Borrowed laptop', device: 'laptop', detail: 'Rinkdesk web · Harbour Mall cafe · Nov 6', newLocation: true },
]
const STEPS = [
  { id: 'scan', label: 'Link an app' },
  { id: 'verify', label: 'Enter a code' },
  { id: 'save', label: 'Store reserve codes' },
] as const
type StepId = (typeof STEPS)[number]['id']
const deviceIcon = { laptop: Laptop, phone: Smartphone, desktop: Monitor, tablet: Tablet }
const STRENGTH = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']
const FACTS = ['App', 'Place', 'Last active']

/** Sample pairing pattern with a wheel badge in the middle. It is drawn for show and cannot be scanned. */
function PairingPattern() {
  const cells = useMemo(() => {
    const rand = seeded(7319)
    const size = BADGE_GRID
    const out: Array<[number, number]> = []
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const inFinder = (x < 8 && y < 8) || (x > size - 9 && y < 8) || (x < 8 && y > size - 9)
        if (!inFinder && !inBadge(x, y) && rand() > 0.5) out.push([x, y])
      }
    return out
  }, [])
  const finder = (x: number, y: number) => (
    <g key={`${x}-${y}`}>
      <rect x={x} y={y} width={7} height={7} fill="currentColor" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="var(--surface)" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="currentColor" />
    </g>
  )
  return (
    <svg className={s.pattern} viewBox={`0 0 ${BADGE_GRID} ${BADGE_GRID}`} role="img" aria-label="Sample pairing pattern with a skate wheel in the middle" shapeRendering="crispEdges">
      {[finder(0, 0), finder(18, 0), finder(0, 18)]}
      {cells.map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width={0.92} height={0.92} fill="currentColor" />)}
      {WHEEL_BADGE.map((c, i) => <circle key={i} cx={c.cx} cy={c.cy} r={c.r} fill={c.fill} />)}
    </svg>
  )
}

export interface SecuritySettingsProps {
  /** Account email shown in the header band. */
  account?: string
  /** Manual setup key for authenticator apps. */
  setupKey?: string
  /** The code the simulated authenticator accepts. Replace this in real use. */
  demoCode?: string
  /** Single use backup codes shown after the code check. */
  backupCodes?: string[]
  /** Signed in sessions. The one marked current cannot be ended from here. */
  initialSessions?: SecuritySession[]
  /** Starts with two-step setup open on the first step. */
  defaultSettingUp?: boolean
  /** Called when two-step sign in is turned on. */
  onEnable?: () => void
  /** Called with the session id when a session is ended. */
  onRevoke?: (id: string) => void
  /** Called with the new password after a simulated update. */
  onPasswordChange?: (password: string) => void
}

/** Rink desk account protection under a jump strip: devices come first as a list with an inspector beside it, then an inline password change, then a vertical two-step setup with the pairing pattern under its steps. Everything is simulated. */
export function SecuritySettings({ account = 'ines@wheelhouse-rink.example', setupKey = SETUP_KEY, demoCode = '582014', backupCodes = BACKUP_CODES, initialSessions = SESSIONS, defaultSettingUp = true, onEnable, onRevoke, onPasswordChange }: SecuritySettingsProps) {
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
  const [changed, setChanged] = useState('March 17, 2026')
  const [sessions, setSessions] = useState(initialSessions)
  const [pick, setPick] = useState(() => (initialSessions.find((x) => x.newLocation) ?? initialSessions.find((x) => !x.current) ?? initialSessions[0])?.id ?? '')
  const [message, setMessage] = useState('')
  const [place, setPlace] = useState<'devices' | 'password' | 'twofactor'>('devices')
  const pendingFocus = useRef<string | null>(null)
  const headings = useRef(new Map<string, HTMLHeadingElement>())
  const rowRefs = useRef(new Map<string, HTMLButtonElement>())
  const stepIndex = STEPS.findIndex((x) => x.id === step)
  const strength = Math.min(4, (next.length >= 8 ? 1 : 0) + (/[A-Z]/.test(next) && /[a-z]/.test(next) ? 1 : 0) + (/\d/.test(next) ? 1 : 0) + (/[^A-Za-z0-9]/.test(next) ? 1 : 0))
  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
  const disclosure = reduced ? fade : collapse
  const still = reduced ? transitions.instant : undefined
  const chosen = sessions.find((x) => x.id === pick) ?? sessions[0]

  useEffect(() => {
    const id = pendingFocus.current
    if (!id) return
    pendingFocus.current = null
    const target = id === 'heading' ? headings.current.get('devices') : rowRefs.current.get(id)
    target?.focus()
  }, [sessions])

  const jump = (id: 'devices' | 'password' | 'twofactor') => {
    setPlace(id)
    const node = headings.current.get(id)
    node?.scrollIntoView?.({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
    node?.focus({ preventScroll: true })
  }
  const bindHeading = (id: string) => (node: HTMLHeadingElement | null) => { if (node) headings.current.set(id, node); else headings.current.delete(id) }

  const startSetup = () => { setTwoFactor('setup'); setStep('scan'); setCode(''); setCodeError(''); setSaved(false); setMessage('Pairing started. Part 1 of 3, link an app.') }
  const cancelSetup = () => { setTwoFactor('off'); setMessage('Pairing stopped.') }
  const copy = async (text: string, kind: 'key' | 'codes') => {
    try { await writeClipboard(text); setCopied(kind); setMessage(kind === 'key' ? 'Setup key copied.' : 'Reserve codes copied.') } catch { setMessage('The browser refused the copy.') }
    later(() => setCopied(''), 1800)
  }
  const verify = (e: FormEvent) => {
    e.preventDefault()
    if (code.length < 6) return setCodeError('Enter all 6 digits.')
    setCodeError('')
    setVerifying(true)
    later(() => {
      setVerifying(false)
      if (code === demoCode) { setStep('save'); setMessage('Code matched. Store your reserve codes.') }
      else { setCodeError('That code did not match. Check the app and try once more.'); setMessage('Code did not match.') }
    }, 600)
  }
  const turnOn = () => { setTwoFactor('on'); setMessage('The account now asks for a code at sign in.'); onEnable?.() }
  const updatePassword = (e: FormEvent) => {
    e.preventDefault()
    if (!current || next.length < 8) return
    setPwBusy(true)
    later(() => { setPwBusy(false); setPwOpen(false); setChanged('just now'); setMessage('New password saved.'); onPasswordChange?.(next); setCurrent(''); setNext('') }, 700)
  }
  const revoke = (id: string) => {
    const idx = sessions.findIndex((x) => x.id === id)
    const neighbour = sessions[idx + 1] ?? sessions[idx - 1]
    pendingFocus.current = neighbour ? neighbour.id : 'heading'
    if (neighbour) setPick(neighbour.id)
    setSessions((all) => all.filter((x) => x.id !== id))
    setMessage('Session ended.')
    onRevoke?.(id)
  }
  const signOutOthers = () => {
    const mine = sessions.find((x) => x.current)
    sessions.filter((x) => !x.current).forEach((x) => onRevoke?.(x.id))
    setSessions((all) => all.filter((x) => x.current))
    if (mine) setPick(mine.id)
    pendingFocus.current = 'heading'
    setMessage('All other sessions ended.')
  }
  const onListKey = (e: KeyboardEvent) => {
    const keys: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, Home: -Infinity, End: Infinity }
    if (!(e.key in keys) || sessions.length === 0) return
    e.preventDefault()
    const i = Math.max(0, sessions.findIndex((x) => x.id === chosen?.id))
    const n = e.key === 'Home' ? 0 : e.key === 'End' ? sessions.length - 1 : Math.max(0, Math.min(sessions.length - 1, i + keys[e.key]))
    setPick(sessions[n].id)
    rowRefs.current.get(sessions[n].id)?.focus()
  }
  const others = sessions.filter((x) => !x.current).length
  const indexItems = [
    { id: 'devices', label: 'Devices', note: String(sessions.length) },
    { id: 'password', label: 'Password', note: changed === 'just now' ? 'Just changed' : 'Set' },
    { id: 'twofactor', label: 'Sign in codes', note: twoFactor === 'on' ? 'Protected' : twoFactor === 'setup' ? 'Pairing' : 'Not protected' },
  ] as const
  const parts = chosen ? chosen.detail.split(' · ') : []
  const facts: Array<readonly [string, string]> = parts.length === 3 ? parts.map((p, i) => [FACTS[i], p] as const) : chosen ? [['Details', chosen.detail]] : []
  const ChosenIcon = chosen ? deviceIcon[chosen.device] : Monitor

  return (
    <motion.div className={s.panel} data-house="" {...enter}>
      <header className={s.band}>
        <h3 className={s.title}>Account protection</h3>
        <p className={s.account}>{account}</p>
      </header>

      <nav className={s.index} aria-label="Protection sections">
        <ul className={s.indexList}>
          <ElasticIndicator selector='[aria-current="location"]' className={s.place} />
          {indexItems.map((x) => (
            <li key={x.id}>
              {/* reuse-ok: a two-part link to a section on this page, marked aria-current=location; Tabs and SegmentedControl would claim it swaps views */}
              <button type="button" className={s.indexLink} aria-current={place === x.id ? 'location' : undefined} onClick={() => jump(x.id)}>
                <span className={s.indexName}>{x.label}</span>
                <span className={s.indexNote}>{x.note}</span>
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className={s.main}>
        <section className={s.section} aria-labelledby={`${uid}-h-dev`}>
          <div className={s.head}>
            <Monitor className={s.lead} aria-hidden="true" />
            <div className={s.grow}>
              <h4 id={`${uid}-h-dev`} className={s.label} tabIndex={-1} ref={bindHeading('devices')}>
                Where you are signed in <motion.span key={sessions.length} className={s.count} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>{sessions.length}</motion.span>
              </h4>
              <p className={s.sub}>Sessions opened in the last 30 days. Pick one to see its details.</p>
            </div>
          </div>
          {chosen ? (
            <div className={s.devGrid}>
              <ul className={s.list} aria-label="Signed in sessions" onKeyDown={onListKey}>
                <GlideHighlight hover="[data-glide-row]" className={s.glide} />
                <ElasticIndicator selector='[aria-current="true"]' className={s.rowGlide} />
                <AnimatePresence initial={false} mode="popLayout">
                  {sessions.map((x) => {
                    const Icon = deviceIcon[x.device]
                    const on = x.id === chosen.id
                    const last = x.detail.split(' · ').slice(-1)[0]
                    return (
                      <motion.li key={x.id} layout={reduced ? false : 'position'} className={s.item} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0 } : { opacity: 0, x: 24 }} transition={still ?? transitions.layout}>
                        {/* reuse-ok: the whole device row (icon, two lines, status) is one hit area under the shared row marks */}
                        <button type="button" data-glide-row="" className={s.row} aria-current={on ? 'true' : undefined} ref={(node) => { if (node) rowRefs.current.set(x.id, node); else rowRefs.current.delete(x.id) }} onClick={() => setPick(x.id)}>
                          <Icon size={iconSize.md} className={s.rowIcon} aria-hidden="true" />
                          <span className={s.rowText}>
                            <span className={s.rowName}>{x.name}</span>
                            <span className={s.rowSub}>{last}</span>
                          </span>
                          {x.current && <span className={s.status} data-tone="accent">Here</span>}
                          {x.newLocation && <span className={s.status} data-tone="warning">New place</span>}
                        </button>
                      </motion.li>
                    )
                  })}
                </AnimatePresence>
              </ul>
              <div className={s.inspector}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={chosen.id} className={s.inspectorBody} {...fade} transition={still ?? transitions.enter}>
                    <div className={s.inspectorHead}>
                      <ChosenIcon size={iconSize.lg} className={s.rowIcon} aria-hidden="true" />
                      <h5 className={s.inspectorName}>{chosen.name}</h5>
                    </div>
                    <dl className={s.facts}>
                      {facts.map(([k, v]) => <div key={k} className={s.fact}><dt>{k}</dt><dd>{v}</dd></div>)}
                    </dl>
                    {chosen.newLocation && <p className={s.warn}>This sign in came from a place the account has not used before. End it if it was not you.</p>}
                    {chosen.current ? (
                      <p className={s.hint}>You are using this device now, so it stays signed in.</p>
                    ) : (
                      <div><Button size="sm" variant="secondary" aria-label={`End session on ${chosen.name}`} onClick={() => revoke(chosen.id)}>End session</Button></div>
                    )}
                  </motion.div>
                </AnimatePresence>
                <div className={s.inspectorFoot}>
                  <Button size="sm" variant="ghost" disabled={others === 0} onClick={signOutOthers}><LogOut size={iconSize.md} aria-hidden="true" />End all other sessions</Button>
                </div>
              </div>
            </div>
          ) : (
            <p className={s.hint}>No sessions are open.</p>
          )}
        </section>

        <section className={s.section} aria-labelledby={`${uid}-h-pw`}>
          <div className={s.head}>
            <KeyRound className={s.lead} aria-hidden="true" />
            <div className={s.grow}>
              <h4 id={`${uid}-h-pw`} className={s.label} tabIndex={-1} ref={bindHeading('password')}>Sign in password</h4>
              <p className={s.sub}>Last changed {changed}</p>
            </div>
            <Button size="sm" variant="secondary" aria-expanded={pwOpen} aria-controls={`${uid}-pw`} onClick={() => setPwOpen((v) => !v)}>
              Choose a new one
            </Button>
          </div>
          <AnimatePresence initial={false}>
            {pwOpen && (
              <motion.div id={`${uid}-pw`} key="pw" className={s.clip} {...disclosure}>
                <form className={s.pwForm} onSubmit={updatePassword}>
                  <div className={s.field}>
                    <PasswordField label="Current password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
                  </div>
                  <div className={s.field}>
                    <PasswordField label="New password" autoComplete="new-password" value={next} aria-describedby={`${uid}-strength`} onChange={(e) => setNext(e.target.value)} />
                  </div>
                  <div className={s.strength} id={`${uid}-strength`}>
                    <div className={s.bars} aria-hidden="true">
                      {[1, 2, 3, 4].map((n) => <motion.span key={n} className={s.bar} data-on={strength >= n || undefined} data-level={strength} initial={false} animate={{ scaleX: strength >= n ? 1 : 0.4 }} transition={still ?? transitions.press} />)}
                    </div>
                    <span className={s.hint}>{next ? STRENGTH[strength] : 'Use at least 8 characters'}</span>
                  </div>
                  <div className={s.buttons}>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setPwOpen(false)}>Cancel</Button>
                    <Button type="submit" size="sm" variant={twoFactor === 'setup' ? 'soft' : 'primary'} loading={pwBusy} disabled={!current || next.length < 8}>Save new password</Button>
                  </div>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        <section className={s.section} aria-labelledby={`${uid}-h-tf`}>
          <div className={s.head}>
            <Shield className={s.lead} aria-hidden="true" />
            <div className={s.grow}>
              <h4 id={`${uid}-h-tf`} className={s.label} tabIndex={-1} ref={bindHeading('twofactor')}>Code at sign in</h4>
              <p className={s.sub}>Ask for a one time code from an authenticator app whenever a new device signs in to the rink desk.</p>
              <p className={s.state} data-state={twoFactor}>
                <span className={s.stateDot} aria-hidden="true" />
                {twoFactor === 'on' ? 'Protected' : twoFactor === 'setup' ? `Pairing, step ${stepIndex + 1} of 3` : 'Not protected'}
              </p>
            </div>
            <div className={s.actions}>
              {twoFactor === 'off' && <Button size="sm" variant="secondary" onClick={startSetup}>Start pairing</Button>}
              {twoFactor === 'setup' && <Button size="sm" variant="ghost" onClick={cancelSetup}>Stop setup</Button>}
              {twoFactor === 'on' && <Button size="sm" variant="secondary" onClick={() => { setTwoFactor('off'); setMessage('Sign in codes are switched off.') }}>Switch off</Button>}
            </div>
          </div>
          <AnimatePresence initial={false}>
            {twoFactor === 'setup' && (
              <motion.div key="setup" className={s.clip} {...disclosure}>
                <ol className={s.steps} aria-label="Setup steps">
                  {STEPS.map((x, i) => {
                    const active = x.id === step
                    const state = i < stepIndex ? 'done' : active ? 'current' : 'todo'
                    return (
                      <li key={x.id} className={s.step} data-state={state}>
                        {/* reuse-ok: a full-width step header that carries the number mark and the disclosure state of its step */}
                        <button type="button" className={s.stepHead} aria-current={active ? 'step' : undefined} aria-expanded={active} aria-controls={`${uid}-step-${x.id}`} disabled={i > stepIndex} onClick={() => setStep(x.id)}>
                          <span className={s.stepNum}>
                            {/* reuse-ok: the ring travels down between step numbers; ElasticIndicator only travels along a row and jumps between rows */}
                            {active && <motion.span layoutId={`${uid}-ring`} className={s.ring} transition={still ?? transitions.layout} />}
                            <span className={s.stepGlyph}>{state === 'done' ? <Check size={iconSize.sm} aria-hidden="true" /> : i + 1}</span>
                          </span>
                          <span className={s.stepName}>{x.label}</span>
                        </button>
                        <AnimatePresence initial={false}>
                          {active && (
                            <motion.div id={`${uid}-step-${x.id}`} key={x.id} className={s.clip} {...disclosure}>
                              <div className={s.stepBody}>
                                {x.id === 'scan' && (
                                  <div className={s.stack}>
                                    <p className={s.body}>Open an authenticator app such as Pivotpass or Lacecode and add an account for {account}. Scan the pattern below, or type the setup key by hand.</p>
                                    <div className={s.keyRow}>
                                      <code className={s.key}>{setupKey}</code>
                                      <Button size="sm" variant="secondary" aria-label={copied === 'key' ? 'Setup key copied' : 'Copy setup key'} onClick={() => void copy(setupKey, 'key')}>
                                        {copied === 'key' ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                                        {copied === 'key' ? 'Copied' : 'Copy'}
                                      </Button>
                                    </div>
                                    <figure className={s.figure}>
                                      <div className={s.patternFrame}><PairingPattern /></div>
                                      <figcaption className={s.hint}>Sample pattern for the demo. It does not scan.</figcaption>
                                    </figure>
                                    <div><Button size="sm" onClick={() => { setStep('verify'); setMessage('Part 2 of 3, enter a code.') }}>Next, enter a code</Button></div>
                                  </div>
                                )}
                                {x.id === 'verify' && (
                                  <form className={s.stack} onSubmit={verify} noValidate>
                                    <p className={s.body}>Enter the 6 digit code your app shows for Wheelhouse. Sample code for this demo: {demoCode}.</p>
                                    <div className={s.field}>
                                      <Input label="Verification code" error={codeError || undefined} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} placeholder="000000" onChange={(e) => { setCode(e.target.value.replace(/\D/g, '')); setCodeError('') }} />
                                    </div>
                                    <div className={s.buttons}>
                                      <Button type="button" size="sm" variant="ghost" onClick={() => setStep('scan')}>Back</Button>
                                      <Button type="submit" size="sm" loading={verifying}>Check code</Button>
                                    </div>
                                  </form>
                                )}
                                {x.id === 'save' && (
                                  <div className={s.stack}>
                                    <p className={s.body}>Each reserve code works once, for the day your phone is lost or flat.</p>
                                    <ol className={s.codes} aria-label="Reserve codes">
                                      {backupCodes.map((c) => <li key={c}><code>{c}</code></li>)}
                                    </ol>
                                    <div className={s.buttons}>
                                      <Button variant="secondary" size="sm" onClick={() => void copy(backupCodes.join('\n'), 'codes')}>
                                        {copied === 'codes' ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                                        {copied === 'codes' ? 'Copied' : 'Copy all'}
                                      </Button>
                                    </div>
                                    <Checkbox label="These codes are stored somewhere safe" checked={saved} onCheckedChange={(v) => setSaved(v === true)} />
                                    <div><Button size="sm" disabled={!saved} onClick={turnOn}>Finish and protect account</Button></div>
                                  </div>
                                )}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </li>
                    )
                  })}
                </ol>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{message}</span>
    </motion.div>
  )
}
