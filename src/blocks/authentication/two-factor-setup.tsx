'use client'
import { motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, Download, Smartphone } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { OtpInput } from './otp-input/otp-input'
import { draw, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { ISSUER_MARK } from './two-factor-setup-art'
import { encodeQr } from './two-factor-setup-qr'
import { checkTotp, counterNow, TOTP_STEP, totpAt } from './two-factor-setup-totp'
import s from './two-factor-setup.module.css'

export type TwoFactorStep = 'scan' | 'verify' | 'backup' | 'enabled'
const STEPS: TwoFactorStep[] = ['scan', 'verify', 'backup', 'enabled']
const DEMO_CODE = '123456'
const sampleCodes = ['7KQ4-M2XD', 'P9WN-4HTR', 'C3VB-8LZE', 'R6FJ-1QSA', 'H2TY-9MNK', 'X5DG-3WPC', 'B8LM-6VRF', 'N4ZS-7EJH']

export interface TwoFactorSetupProps {
  /** Product name, written into the otpauth URI and shown as the entry name inside the authenticator app. */
  issuer?: string
  /** Account label written into the otpauth URI, usually the email. */
  account?: string
  /** Base32 TOTP secret from your server. The QR code and the four character key groups are built from it. */
  secret?: string
  /** One-time recovery codes from your server. */
  backupCodes?: string[]
  /** Checks the six digit code on your server. Resolve true to continue, false for the mismatch message, reject for the retry message. */
  verifyCode?: (code: string, signal: AbortSignal) => Promise<boolean>
  /** Synchronous local check for simple setups. Ignored when verifyCode is passed. */
  verify?: (code: string) => boolean
  /** Called from Turn on once the recovery codes are stored. Save the setting here, or reject to show an inline error. */
  onEnable?: (signal: AbortSignal) => Promise<void> | void
  /** Called the moment Turn on is pressed. */
  onEnabled?: () => void
  /** Adds a Cancel button to the first step. */
  onCancel?: () => void
  /** Called from Done on the final step. Without it, Done restarts the sample. */
  onDone?: () => void
  /** Fires whenever the step changes. */
  onStepChange?: (step: TwoFactorStep) => void
  /** Date text for the linked app row on the final step. */
  addedLabel?: string
  /** Class for the root. */
  className?: string
}

const chunk = (value: string) => value.replace(/\s/g, '').match(/.{1,4}/g) ?? []

function QrCode({ text, label }: { text: string; label: string }) {
  const qr = useMemo(() => encodeQr(text), [text])
  if (!qr) return <span className={s.qrFallback}>Use the key instead</span>
  const { size, modules } = qr
  const inEye = (x: number, y: number) => (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7)
  let path = ''
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (!modules[y][x] || inEye(x, y)) continue
      let run = 1
      while (x + run < size && modules[y][x + run] && !inEye(x + run, y)) run += 1
      path += `M${x} ${y}h${run}v1h-${run}z`
      x += run - 1
    }
  }
  const eyes: [number, number][] = [[0, 0], [size - 7, 0], [0, size - 7]]
  return (
    <svg className={s.qr} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
      <path d={path} fill="currentColor" shapeRendering="crispEdges" />
      {eyes.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.8" fill="none" stroke="currentColor" strokeWidth="1" />
          <rect x={x + 2} y={y + 2} width="3" height="3" rx="1" fill="currentColor" />
        </g>
      ))}
    </svg>
  )
}

/** One face of the card. All faces share a cell, so the card never changes size; the current one slides in. */
function Panel({ index, step, children }: { index: number; step: number; children: ReactNode }) {
  const active = index === step
  return (
    <div className={s.panel} data-active={active || undefined} data-side={index < step ? 'before' : 'after'} inert={!active} aria-hidden={!active || undefined}>
      {children}
    </div>
  )
}

/** Two-factor setup in one fixed-size card: scan a real TOTP QR code, confirm a code, keep the backup codes, then turn it on. The preview also accepts 123456; always verify on your server. */
export function TwoFactorSetup({ issuer = 'Northline', account = 'maya.chen@northline.example', secret = 'HRN4WZ5GCJ6TQ2YB', backupCodes = sampleCodes, verifyCode, verify, onEnable, onEnabled, onCancel, onDone, onStepChange, addedLabel = 'Added just now', className }: TwoFactorSetupProps) {
  const reduced = useReducedMotion()
  const baseId = useId()
  const later = useTimeout()
  const codeRef = useRef<HTMLDivElement>(null)
  const aborter = useRef<AbortController | null>(null)
  const ticket = useRef(0)
  const [step, setStep] = useState(0)
  const [code, setCode] = useState('')
  const [error, setError] = useState<null | 'mismatch' | 'failed'>(null)
  const [checking, setChecking] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [saved, setSaved] = useState(false)
  const [enabling, setEnabling] = useState(false)
  const [enableFailed, setEnableFailed] = useState(false)
  const [note, setNote] = useState('')
  const [now, setNow] = useState(0)
  const [demoCode, setDemoCode] = useState(DEMO_CODE)

  const cleanSecret = secret.replace(/\s/g, '')
  const uri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${cleanSecret}&issuer=${encodeURIComponent(issuer)}`
  const simulated = !verifyCode && !verify

  useEffect(() => {
    aborter.current = new AbortController()
    const current = aborter.current
    return () => current.abort()
  }, [])

  const goTo = useCallback((next: number) => {
    setStep(next)
    onStepChange?.(STEPS[next])
  }, [onStepChange])

  // Clock for the countdown ring and the sample authenticator, only while the confirm step shows.
  useEffect(() => { if (step === 1) setNow(Date.now()) }, [step])
  useInterval(() => setNow(Date.now()), step === 1 ? 1000 : null)
  const counter = now ? counterNow(now) : 0
  useEffect(() => {
    if (!simulated || !counter) return
    let live = true
    void totpAt(cleanSecret, counter).then((next) => { if (live && next) setDemoCode(next) })
    return () => { live = false }
  }, [simulated, counter, cleanSecret])
  const remaining = now ? TOTP_STEP - (Math.floor(now / 1000) % TOTP_STEP) : TOTP_STEP

  const focusSlot = useCallback((i: number) => codeRef.current?.querySelectorAll('input')[i]?.focus({ preventScroll: true }), [])
  useEffect(() => {
    if (step !== 1) return
    const inputs = Array.from(codeRef.current?.querySelectorAll('input') ?? [])
    ;(inputs.find((el) => !el.value) ?? inputs[5])?.focus({ preventScroll: true })
  }, [step])

  const submit = useCallback(async (value: string) => {
    const mine = ++ticket.current
    const signal = (aborter.current ??= new AbortController()).signal
    setChecking(true)
    setNote('Checking the code')
    try {
      const ok = verifyCode ? await verifyCode(value, signal) : verify ? verify(value) : value === DEMO_CODE || (await checkTotp(cleanSecret, value))
      if (mine !== ticket.current || signal.aborted) return
      setChecking(false)
      if (ok) {
        setError(null)
        setAccepted(true)
        setNote('Code accepted')
        // The slots turn green before the card moves on, so the result is seen where it was typed.
        later(() => goTo(2), 500)
      } else {
        setError('mismatch')
        setNote('That code does not match')
        later(() => focusSlot(5), 0)
      }
    } catch {
      if (mine !== ticket.current || signal.aborted) return
      setChecking(false)
      setError('failed')
      setNote('The code could not be checked')
    }
  }, [verifyCode, verify, cleanSecret, goTo, later, focusSlot])

  const change = (next: string) => {
    if (accepted) return
    setCode(next)
    setError(null)
    if (next.length === 6) void submit(next)
  }
  const onKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault()
      focusSlot(event.key === 'Home' ? 0 : 5)
    } else if (event.key === 'Enter' && code.length === 6 && !accepted) {
      event.preventDefault()
      void submit(code)
    }
  }

  const back = () => {
    ticket.current += 1
    setChecking(false)
    setAccepted(false)
    setCode('')
    setError(null)
    goTo(step - 1)
  }

  const enable = async () => {
    onEnabled?.()
    const signal = (aborter.current ??= new AbortController()).signal
    setEnabling(true)
    setEnableFailed(false)
    try {
      await onEnable?.(signal)
      if (signal.aborted) return
      setEnabling(false)
      setNote('Two-factor authentication is on')
      goTo(3)
    } catch {
      if (signal.aborted) return
      setEnabling(false)
      setEnableFailed(true)
      setNote('Two-factor authentication could not be turned on')
    }
  }

  const restart = () => {
    setCode('')
    setError(null)
    setAccepted(false)
    setSaved(false)
    setEnableFailed(false)
    setNote('')
    goTo(0)
  }

  const download = () => {
    const blob = new Blob([`${issuer} backup codes\n${account}\n\n${backupCodes.join('\n')}\n`], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${issuer.toLowerCase().replace(/\W+/g, '-')}-backup-codes.txt`
    link.click()
    URL.revokeObjectURL(url)
    setNote('Backup codes saved to a file')
  }

  const primary =
    step === 0 ? { label: 'I added it', onClick: () => goTo(1), disabled: false }
    : step === 1 ? { label: 'Verify', onClick: () => void submit(code), disabled: code.length !== 6 || accepted }
    : step === 2 ? { label: 'Turn on', onClick: () => void enable(), disabled: !saved }
    : { label: 'Done', onClick: () => (onDone ? onDone() : restart()), disabled: false }

  return (
    <section data-house="" className={cx(s.card, className)} aria-labelledby={`${baseId}-title`}>
      <header className={s.head}>
        <h3 className={s.title} id={`${baseId}-title`}>Two-factor authentication</h3>
        <p className={s.stepLabel}>{step < 3 ? `Step ${step + 1} of 3` : 'On'}</p>
      </header>
      <div className={s.progress} aria-hidden="true">
        {[0, 1, 2].map((i) => <span key={i} className={s.segment} data-filled={step >= i || undefined} />)}
      </div>

      <div className={s.faces}>
        <Panel index={0} step={step}>
          <div>
            <h4 className={s.heading}>Scan the QR code</h4>
            <p className={s.copy}>Add {issuer} in 1Password, Google Authenticator or any other authenticator app.</p>
          </div>
          <div className={s.qrTile}><QrCode text={uri} label={`QR code for ${issuer}, account ${account}`} /></div>
          <div className={s.keyBlock}>
            <span className={s.keyLabel} id={`${baseId}-key`}>Can’t scan it? Enter this key</span>
            <div className={s.keyRow}>
              <ul className={s.groups} aria-labelledby={`${baseId}-key`}>
                {chunk(cleanSecret).map((group, i) => <li key={i}>{group}</li>)}
              </ul>
              <CopyButton value={cleanSecret} variant="plain" iconOnly label="Copy the key" />
            </div>
          </div>
        </Panel>

        <Panel index={1} step={step}>
          <div>
            <h4 className={s.heading}>Enter the 6-digit code</h4>
            <p className={s.copy}>Open your authenticator app and type the code for {issuer}.</p>
          </div>
          {simulated && (
            // reuse-ok: the whole sample authenticator entry is one hit area
            <button type="button" className={s.phone} onClick={() => change(demoCode)} aria-label={`Fill in the sample code ${demoCode}`} disabled={accepted || checking}>
              <span className={s.issuerMark}>
                <svg viewBox="0 0 24 24" aria-hidden="true">{ISSUER_MARK.map((d) => <path key={d} d={d} />)}</svg>
              </span>
              <span className={s.entry}>
                <span className={s.entryName}>Sample app</span>
                <span className={s.entryHint}>Press to fill in</span>
              </span>
              <span className={s.entryCode}>{demoCode.slice(0, 3)} {demoCode.slice(3)}</span>
              <span className={s.countdown} aria-hidden="true" data-low={remaining <= 5 || undefined}>
                <svg viewBox="0 0 24 24">
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="9" pathLength={1} style={{ strokeDashoffset: 1 - remaining / TOTP_STEP }} />
                </svg>
                <span>{remaining}s</span>
              </span>
            </button>
          )}
          <div ref={codeRef} className={s.code} onKeyDown={onKey}>
            <OtpInput
              label="Six digit code"
              value={code}
              onChange={change}
              success={accepted}
              disabled={checking}
              description={error ? undefined : accepted ? 'Code accepted.' : 'The app shows a new code every 30 seconds.'}
              error={error === 'mismatch' ? 'That code did not match. Try the newest one.' : error === 'failed' ? 'The code could not be checked. Try once more.' : undefined}
            />
          </div>
        </Panel>

        <Panel index={2} step={step}>
          <div>
            <h4 className={s.heading}>Save your backup codes</h4>
            <p className={s.copy}>Each code signs you in once if you lose your phone. Keep them in a password manager.</p>
          </div>
          <ul className={s.codes} aria-label="Backup codes">
            {backupCodes.map((item) => <li key={item}>{item}</li>)}
          </ul>
          <div className={s.tools}>
            <CopyButton value={backupCodes.join('\n')} label="Copy codes" />
            <Button size="sm" variant="secondary" onClick={download}>
              <span className={s.face}><Download size={iconSize.sm} aria-hidden="true" />Download</span>
            </Button>
          </div>
          <Checkbox label="I saved my backup codes" checked={saved} onCheckedChange={(value) => setSaved(value === true)} />
          {enableFailed && <p className={s.error} role="alert">Two-factor authentication could not be turned on. Try again.</p>}
        </Panel>

        <Panel index={3} step={step}>
          <div className={s.done}>
            <svg className={s.tick} viewBox="0 0 48 48" aria-hidden="true">
              <circle cx="24" cy="24" r="23" />
              {step === 3 && <motion.path d="M15 24.5l6.5 6.5L34 18" {...(reduced ? {} : { ...draw, transition: { ...draw.transition, delay: transitions.page.duration } })} />}
            </svg>
            <h4 className={s.heading}>Two-factor authentication is on</h4>
            <p className={s.copy}>After your password, {issuer} now asks for a code from your authenticator app.</p>
            <div className={s.device}>
              <Smartphone size={iconSize.lg} aria-hidden="true" />
              <span className={s.entry}>
                <span className={s.entryName}>Authenticator app</span>
                <span className={s.entryHint}>{addedLabel}</span>
              </span>
              <Check size={iconSize.md} className={s.deviceOk} aria-hidden="true" />
            </div>
          </div>
        </Panel>
      </div>

      <footer className={s.foot}>
        {step === 0 && onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
        {(step === 1 || step === 2) && <Button variant="ghost" onClick={back}>Back</Button>}
        <Button className={s.primary} disabled={primary.disabled} loading={checking || enabling} onClick={primary.onClick}>{primary.label}</Button>
      </footer>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
