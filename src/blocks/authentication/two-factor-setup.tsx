'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Check, CircleAlert, Copy, Download, Smartphone } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { draw, fade, transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { encodeQr } from './two-factor-setup-qr'
import { checkTotp, counterNow, TOTP_STEP, totpAt } from './two-factor-setup-totp'
import s from './two-factor-setup.module.css'

export type TwoFactorStep = 'scan' | 'verify' | 'backup' | 'enabled'
const STEPS: TwoFactorStep[] = ['scan', 'verify', 'backup', 'enabled']
const DEMO_CODE = '123456'
const sampleCodes = ['4kd9-22aa', 'p0qm-7v1x', 'z83n-kk20', 'h5tt-9c4e', 'w2rb-6mnd', 'y7xe-31gq', 'c9fa-80tj', 'u4lz-5hsv']

export interface TwoFactorSetupProps {
  /** Product name written into the otpauth URI and shown in the authenticator entry. */
  issuer?: string
  /** Account label written into the otpauth URI, usually the email. */
  account?: string
  /** Base32 TOTP secret from your server. The QR code and grouped setup key are built from it. */
  secret?: string
  /** One-time recovery codes from your server. */
  backupCodes?: string[]
  /** Checks the six digit code on your server. Resolve true to continue, false for the mismatch error, reject for a retry error. */
  verifyCode?: (code: string, signal: AbortSignal) => Promise<boolean>
  /** Synchronous local check, kept for simple setups. Ignored when verifyCode is passed. */
  verify?: (code: string) => boolean
  /** Called from Turn on after the codes are saved. Persist two-factor here; reject to show an inline error. */
  onEnable?: (signal: AbortSignal) => Promise<void> | void
  /** Called as soon as Turn on is pressed. */
  onEnabled?: () => void
  /** Shows a Cancel button on the first step. */
  onCancel?: () => void
  /** Called from Done on the enabled state. Without it, Done restarts the demo. */
  onDone?: () => void
  /** Fires whenever the step changes. */
  onStepChange?: (step: TwoFactorStep) => void
  /** Date label for the authenticator row on the enabled state. */
  addedLabel?: string
  /** Class for the card root. */
  className?: string
}

const group = (value: string) => value.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim()

function QrCode({ text, label }: { text: string; label: string }) {
  const qr = useMemo(() => encodeQr(text), [text])
  if (!qr) return <span className={s.qrFallback}>Use the setup key</span>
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

const AuthGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="3" r="1.800" fill="var(--tone-rose)" />
    <circle cx="12.500" cy="6" r="1.800" fill="var(--tone-amber)" />
    <circle cx="11" cy="11.500" r="1.800" fill="var(--tone-teal)" />
    <circle cx="5" cy="11.500" r="1.800" fill="var(--tone-sky)" />
    <circle cx="3.500" cy="6" r="1.800" fill="var(--tone-violet)" />
  </svg>
)
const VaultGlyph = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
    <circle cx="8" cy="8" r="7" fill="var(--accent)" />
    <rect x="7" y="4" width="2" height="8" rx="1" fill="var(--accent-foreground)" />
  </svg>
)

/** Authenticator app setup: scan a real TOTP QR code, confirm a code, save backup codes. The demo also accepts the code 123456; verify on your server. */
export function TwoFactorSetup({ issuer = 'Northwind', account = 'maya@northwind.io', secret = 'QK7MR2XD5LVNA3WE', backupCodes = sampleCodes, verifyCode, verify, onEnable, onEnabled, onCancel, onDone, onStepChange, addedLabel = 'Added Oct 27, 2026', className }: TwoFactorSetupProps) {
  const reduced = useReducedMotion()
  const baseId = useId()
  const later = useTimeout()
  const slots = useRef<(HTMLInputElement | null)[]>([])
  const aborter = useRef<AbortController | null>(null)
  const ticket = useRef(0)
  const [step, setStep] = useState(0)
  const [digits, setDigits] = useState<string[]>(() => Array(6).fill(''))
  const [error, setError] = useState<null | 'mismatch' | 'failed'>(null)
  const [checking, setChecking] = useState(false)
  const [saved, setSaved] = useState(false)
  const [enabling, setEnabling] = useState(false)
  const [enableFailed, setEnableFailed] = useState(false)
  const [copied, setCopied] = useState(false)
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

  const goTo = useCallback(
    (next: number) => {
      setStep(next)
      onStepChange?.(STEPS[next])
    },
    [onStepChange],
  )

  // Clock for the countdown ring and the simulated authenticator, only while the verify step shows.
  useEffect(() => {
    if (step === 1) setNow(Date.now())
  }, [step])
  useInterval(() => setNow(Date.now()), step === 1 ? 1000 : null)
  const counter = now ? counterNow(now) : 0
  useEffect(() => {
    if (!simulated || !counter) return
    let live = true
    void totpAt(cleanSecret, counter).then((code) => {
      if (live && code) setDemoCode(code)
    })
    return () => {
      live = false
    }
  }, [simulated, counter, cleanSecret])
  const remaining = now ? TOTP_STEP - (Math.floor(now / 1000) % TOTP_STEP) : TOTP_STEP

  useEffect(() => {
    if (step !== 1) return
    const first = slots.current.findIndex((el) => el && !el.value)
    slots.current[first < 0 ? 5 : first]?.focus()
  }, [step])

  const submit = useCallback(
    async (code: string) => {
      const mine = ++ticket.current
      const signal = (aborter.current ??= new AbortController()).signal
      setChecking(true)
      setNote('Checking code')
      try {
        const ok = verifyCode ? await verifyCode(code, signal) : verify ? verify(code) : code === DEMO_CODE || (await checkTotp(cleanSecret, code))
        if (mine !== ticket.current || signal.aborted) return
        setChecking(false)
        if (ok) {
          setError(null)
          setNote(simulated ? 'Code verified. Simulated, nothing was sent to a server.' : 'Code verified')
          goTo(2)
        } else {
          setError('mismatch')
          setNote('That code did not match')
          slots.current[5]?.focus()
        }
      } catch {
        if (mine !== ticket.current || signal.aborted) return
        setChecking(false)
        setError('failed')
        setNote('Could not check the code')
      }
    },
    [verifyCode, verify, cleanSecret, simulated, goTo],
  )

  const fill = (from: number, text: string) => {
    const next = [...digits]
    text.split('').slice(0, 6 - from).forEach((d, i) => {
      next[from + i] = d
    })
    setDigits(next)
    setError(null)
    const end = Math.min(5, from + text.length)
    const target = next.findIndex((d) => !d)
    slots.current[target < 0 ? end : target]?.focus()
    if (next.every(Boolean)) void submit(next.join(''))
  }

  const onChange = (i: number, raw: string) => {
    const value = raw.replace(/\D/g, '')
    if (!value) {
      const next = [...digits]
      next[i] = ''
      setDigits(next)
      setError(null)
      return
    }
    fill(i, value.length > 1 ? value : value.slice(-1))
  }
  const onKey = (i: number, event: KeyboardEvent<HTMLInputElement>) => {
    const move = (to: number) => {
      event.preventDefault()
      slots.current[Math.max(0, Math.min(5, to))]?.focus()
    }
    if (event.key === 'Backspace' && !digits[i] && i > 0) {
      event.preventDefault()
      const next = [...digits]
      next[i - 1] = ''
      setDigits(next)
      setError(null)
      slots.current[i - 1]?.focus()
    } else if (event.key === 'ArrowLeft') move(i - 1)
    else if (event.key === 'ArrowRight') move(i + 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(5)
    else if (event.key === 'Enter' && digits.every(Boolean)) {
      event.preventDefault()
      void submit(digits.join(''))
    }
  }
  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const text = event.clipboardData.getData('text').replace(/\D/g, '')
    if (!text) return
    event.preventDefault()
    const next = Array<string>(6).fill('')
    text.split('').slice(0, 6).forEach((d, i) => {
      next[i] = d
    })
    setDigits(next)
    setError(null)
    slots.current[Math.min(5, text.length)]?.focus()
    if (next.every(Boolean)) void submit(next.join(''))
  }

  const enable = async () => {
    onEnabled?.()
    if (!onEnable) {
      setNote('Two-factor authentication is on')
      goTo(3)
      return
    }
    const signal = (aborter.current ??= new AbortController()).signal
    setEnabling(true)
    setEnableFailed(false)
    try {
      await onEnable(signal)
      if (signal.aborted) return
      setEnabling(false)
      setNote('Two-factor authentication is on')
      goTo(3)
    } catch {
      if (signal.aborted) return
      setEnabling(false)
      setEnableFailed(true)
      setNote('Could not turn on two-factor authentication')
    }
  }

  const restart = () => {
    setDigits(Array(6).fill(''))
    setError(null)
    setSaved(false)
    setEnableFailed(false)
    goTo(0)
  }

  const download = () => {
    const blob = new Blob([`${issuer} backup codes\n${account}\n\n${backupCodes.join('\n')}\n`], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${issuer.toLowerCase().replace(/\W+/g, '-')}-backup-codes.txt`
    a.click()
    URL.revokeObjectURL(url)
    setNote('Backup codes downloaded')
  }
  const copyCodes = () => {
    void navigator.clipboard?.writeText(backupCodes.join('\n')).then(
      () => {
        setCopied(true)
        setNote('Backup codes copied')
        later(() => setCopied(false), 1600)
      },
      () => setNote('Copy was blocked by the browser'),
    )
  }

  const full = digits.every(Boolean)
  const primary =
    step === 0 ? { label: 'I added it', onClick: () => goTo(1), disabled: false }
    : step === 1 ? { label: 'Verify', onClick: () => void submit(digits.join('')), disabled: !full }
    : step === 2 ? { label: 'Turn on', onClick: () => void enable(), disabled: !saved }
    : { label: 'Done', onClick: () => (onDone ? onDone() : restart()), disabled: false }
  const circumference = remaining / TOTP_STEP
  const stepTransition = (active: boolean) => (reduced ? { duration: 0 } : active ? transitions.spring : { duration: duration.exit, ease: easing.exit })

  return (
    <section className={cx(s.card, className)} aria-labelledby={`${baseId}-title`}>
      <div className={s.head}>
        <h3 className={s.title} id={`${baseId}-title`}>Two-factor authentication</h3>
        <span className={s.stepLabel}>{step < 3 ? `Step ${step + 1} of 3` : 'Enabled'}</span>
      </div>
      <ol className={s.progress} aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <li key={i} className={s.seg}>
            <motion.span className={s.segFill} initial={false} animate={{ scaleX: i <= step ? 1 : 0 }} transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter }} />
          </li>
        ))}
      </ol>

      <div className={s.body}>
        <motion.div className={s.step} data-active={step === 0} inert={step !== 0} aria-hidden={step !== 0} initial={false} animate={{ opacity: step === 0 ? 1 : 0, x: reduced || step === 0 ? 0 : -12 }} transition={stepTransition(step === 0)}>
          <div className={s.scan}>
            <div className={s.qrTile}><QrCode text={uri} label={`QR code for ${issuer}, account ${account}`} /></div>
            <div className={s.col}>
              <h4 className={s.h}>Scan the QR code</h4>
              <p className={s.p}>Add {issuer} in your authenticator app.</p>
              <ul className={s.apps}>
                <li><AuthGlyph />Google Authenticator</li>
                <li><VaultGlyph />1Password</li>
              </ul>
              <p className={s.hint}>Can’t scan it? Enter this key</p>
              <div className={s.keyBox}>
                <span className={s.mono}>{group(cleanSecret)}</span>
                <CopyButton value={cleanSecret} iconOnly variant="plain" label="Copy setup key" />
              </div>
            </div>
          </div>
        </motion.div>

        <motion.div className={s.step} data-active={step === 1} inert={step !== 1} aria-hidden={step !== 1} initial={false} animate={{ opacity: step === 1 ? 1 : 0, x: reduced || step === 1 ? 0 : step < 1 ? 12 : -12 }} transition={stepTransition(step === 1)}>
          <h4 className={s.h}>Enter the 6 digit code</h4>
          <p className={s.p}>Open your authenticator app and type the code for {issuer}.</p>
          <div className={s.slots} role="group" aria-label="Verification code">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  slots.current[i] = el
                }}
                className={s.slot}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete={i === 0 ? 'one-time-code' : 'off'}
                aria-label={`Digit ${i + 1} of 6`}
                aria-invalid={error === 'mismatch' || undefined}
                aria-describedby={`${baseId}-msg`}
                value={d}
                disabled={checking}
                onChange={(e) => onChange(i, e.target.value)}
                onKeyDown={(e) => onKey(i, e)}
                onPaste={onPaste}
                onFocus={(e) => e.target.select()}
              />
            ))}
          </div>
          <p className={s.msg} id={`${baseId}-msg`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={error ?? 'hint'} className={cx(s.msgSwap, error && s.err)} role={error ? 'alert' : undefined} {...fade} transition={reduced ? { duration: 0 } : fade.transition}>
                {error && <CircleAlert size={14} aria-hidden="true" />}
                {error === 'mismatch' ? 'That code did not match. Check your app and try again.' : error === 'failed' ? 'Could not check the code. Try again.' : 'Codes refresh every 30 seconds.'}
              </motion.span>
            </AnimatePresence>
          </p>
          {simulated && (
            <div className={s.auth}>
              <span className={s.authText}>
                <span>Simulated authenticator, {issuer}</span>
                <span className={s.authCode}>{demoCode.slice(0, 3)} {demoCode.slice(3)}</span>
              </span>
              <svg className={s.ring} viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" fill="none" stroke="var(--border)" strokeWidth="3" />
                <motion.circle cx="12" cy="12" r="9" fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="butt" transform="rotate(-90 12 12)" initial={false} animate={{ pathLength: circumference }} transition={reduced ? { duration: 0 } : { duration: duration.ambient * 0.625, ease: 'linear' }} />
              </svg>
              <button type="button" className={s.link} onClick={() => fill(0, demoCode)}>Fill code</button>
            </div>
          )}
        </motion.div>

        <motion.div className={s.step} data-active={step === 2} inert={step !== 2} aria-hidden={step !== 2} initial={false} animate={{ opacity: step === 2 ? 1 : 0, x: reduced || step === 2 ? 0 : step < 2 ? 12 : -12 }} transition={stepTransition(step === 2)}>
          <h4 className={s.h}>Save your backup codes</h4>
          <p className={s.p}>Each code works once if you lose your phone. Store them somewhere safe.</p>
          <ul className={s.codes} aria-label="Backup codes">
            {backupCodes.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <div className={s.tools}>
            <Button size="sm" variant="secondary" onClick={download}><Download size={14} aria-hidden="true" /> Download</Button>
            <Button size="sm" variant="secondary" onClick={copyCodes}>{copied ? <><Check size={14} aria-hidden="true" /> Copied</> : <><Copy size={14} aria-hidden="true" /> Copy</>}</Button>
          </div>
          <Checkbox label="I saved my backup codes" checked={saved} onCheckedChange={(v) => setSaved(v === true)} />
          {enableFailed && <p className={cx(s.msg, s.err)} role="alert">Could not turn on two-factor authentication. Try again.</p>}
        </motion.div>

        <motion.div className={s.step} data-active={step === 3} inert={step !== 3} aria-hidden={step !== 3} initial={false} animate={{ opacity: step === 3 ? 1 : 0, x: reduced || step === 3 ? 0 : 12 }} transition={stepTransition(step === 3)}>
          <div className={s.done}>
            <span className={s.doneIcon}>
              {step === 3 && (
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <motion.path d="M5 13l4 4L19 7" {...(reduced ? {} : draw)} />
                </svg>
              )}
            </span>
            <h4 className={s.h} role="status">Two-factor authentication is on.</h4>
            <p className={s.p}>You will be asked for a code when you sign in.</p>
            <div className={s.device}>
              <Smartphone size={18} aria-hidden="true" />
              <span><strong>Authenticator app</strong>{addedLabel}</span>
            </div>
          </div>
        </motion.div>
      </div>

      <div className={s.foot}>
        {step === 0 && onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
        {(step === 1 || step === 2) && <Button variant="ghost" onClick={() => goTo(step - 1)}>Back</Button>}
        <div className={s.footEnd}>
          <Button disabled={primary.disabled} loading={checking || enabling} onClick={primary.onClick}>{primary.label}</Button>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
