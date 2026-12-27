'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { Check, CircleAlert, Copy, Download, Smartphone } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { draw, fade, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { authAppSvg, valveWheelSvg } from './two-factor-setup-art'
import { encodeQr } from './two-factor-setup-qr'
import { checkTotp, counterNow, TOTP_STEP, totpAt } from './two-factor-setup-totp'
import s from './two-factor-setup.module.css'

export type TwoFactorStep = 'scan' | 'verify' | 'backup' | 'enabled'
const STEPS: TwoFactorStep[] = ['scan', 'verify', 'backup', 'enabled']
const DEMO_CODE = '123456'
const sampleCodes = ['w4ke-27ru', 'h8dp-93ta', 'c5yn-16ob', 'z2gm-70xv', 'l9qa-48sj', 'u3fi-55ec', 'p6bo-81nd', 'y1th-39lw']
const railLabels = ['Pair a phone', 'Prove it works', 'Keep spare codes']

export interface TwoFactorSetupProps {
  /** Name of the controller, written into the otpauth URI and shown as the entry name inside the authenticator app. */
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

/** Phone codes for the greenhouse controller login. A working TOTP key and QR code pair a phone, a code check proves it, and spare codes are stored last. The key sits above the QR code as four separate groups with their own copy control, and the app list lives in the steps column. The sample also accepts 123456; always verify on your server. */
export function TwoFactorSetup({ issuer = 'Rillwater', account = 'ines.holloway@brightfen.farm', secret = 'HRN4WZ5GCJ6TQ2YB', backupCodes = sampleCodes, verifyCode, verify, onEnable, onEnabled, onCancel, onDone, onStepChange, addedLabel = 'Paired on 14 Feb 2027', className }: TwoFactorSetupProps) {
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

  // Clock for the countdown track and the simulated authenticator, only while the confirm step shows.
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
      setNote('Checking the code')
      try {
        const ok = verifyCode ? await verifyCode(code, signal) : verify ? verify(code) : code === DEMO_CODE || (await checkTotp(cleanSecret, code))
        if (mine !== ticket.current || signal.aborted) return
        setChecking(false)
        if (ok) {
          setError(null)
          setNote(simulated ? 'Code accepted. Sample only, nothing was sent to a server.' : 'Code accepted')
          goTo(2)
        } else {
          setError('mismatch')
          setNote('That code does not match')
          slots.current[5]?.focus()
        }
      } catch {
        if (mine !== ticket.current || signal.aborted) return
        setChecking(false)
        setError('failed')
        setNote('The code could not be checked')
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
      setNote('Phone codes are now required at sign-in')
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
      setNote('Phone codes are now required at sign-in')
      goTo(3)
    } catch {
      if (signal.aborted) return
      setEnabling(false)
      setEnableFailed(true)
      setNote('Phone codes could not be turned on')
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
    const blob = new Blob([`${issuer} spare codes\n${account}\n\n${backupCodes.join('\n')}\n`], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${issuer.toLowerCase().replace(/\W+/g, '-')}-backup-codes.txt`
    a.click()
    URL.revokeObjectURL(url)
    setNote('Spare codes saved to a file')
  }
  const copyCodes = () => {
    void navigator.clipboard?.writeText(backupCodes.join('\n')).then(
      () => {
        setCopied(true)
        setNote('Spare codes copied to the clipboard')
        later(() => setCopied(false), 1600)
      },
      () => setNote('The browser refused to copy'),
    )
  }

  const full = digits.every(Boolean)
  const primary =
    step === 0 ? { label: 'I added it', onClick: () => goTo(1), disabled: false }
    : step === 1 ? { label: 'Verify', onClick: () => void submit(digits.join('')), disabled: !full }
    : step === 2 ? { label: 'Turn on', onClick: () => void enable(), disabled: !saved }
    : { label: 'Done', onClick: () => (onDone ? onDone() : restart()), disabled: false }
  const stepTransition = (active: boolean) => (reduced ? transitions.instant : active ? transitions.spring : { duration: duration.exit, ease: easing.exit })
  const swapMotion = { ...fade, transition: reduced ? transitions.instant : fade.transition }
  const railState = (i: number) => (i < step ? 'done' : i === step ? 'active' : 'todo')

  return (
    <section data-house="" className={cx(s.card, className)} aria-labelledby={`${baseId}-title`}>
      <header className={s.head}>
        <div className={s.headText}>
          <h3 className={s.title} id={`${baseId}-title`}>Phone codes for sign-in</h3>
          <p className={s.stepLabel}>{step < 3 ? `Part ${step + 1} of 3` : 'Active'}</p>
        </div>
        <div className={s.actions}>
          {step === 0 && onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
          {(step === 1 || step === 2) && <Button variant="ghost" onClick={() => goTo(step - 1)}>Back</Button>}
          <Button disabled={primary.disabled} loading={checking || enabling} onClick={primary.onClick}>{primary.label}</Button>
        </div>
      </header>

      <div className={s.layout}>
        <aside className={s.side}>
        <ol className={s.rail} aria-label="Setup steps">
          {railLabels.map((label, i) => (
            <li key={label} className={s.railItem} data-state={railState(i)}>
              <span className={s.railMark}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={railState(i) === 'done' ? 'done' : 'num'} className={s.railMarkInner} {...swapMotion}>
                    {railState(i) === 'done' ? <Check size={iconSize.xs} aria-hidden="true" /> : i + 1}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className={s.railLabel}>{label}</span>
              <span className={s.srOnly}>{railState(i) === 'done' ? ', done' : railState(i) === 'active' ? ', current' : ', waiting'}</span>
              {i < railLabels.length - 1 && (
                <span className={s.railLine} aria-hidden="true">
                  <motion.span className={s.railLineFill} initial={false} animate={{ scaleY: i < step ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
                </span>
              )}
            </li>
          ))}
        </ol>
        <div className={s.apps}>
          <p className={s.appsLabel}>Apps that read this code</p>
          <ul className={s.appList} aria-label="Apps that read this code">
            <li><span aria-hidden="true" dangerouslySetInnerHTML={{ __html: authAppSvg.tallybloom }} />Tallybloom</li>
            <li><span aria-hidden="true" dangerouslySetInnerHTML={{ __html: authAppSvg.keyfern }} />Keyfern</li>
          </ul>
        </div>
        </aside>

        <div className={s.body}>
          <motion.div className={s.step} data-active={step === 0} inert={step !== 0} aria-hidden={step !== 0} initial={false} animate={{ opacity: step === 0 ? 1 : 0, x: reduced || step === 0 ? 0 : -12 }} transition={stepTransition(step === 0)}>
            <h4 className={s.h}>Pair your phone</h4>
            <p className={s.p}>Add this controller to an authenticator app. You can scan the square or type the key.</p>
            <div className={s.keyRow}>
              <span className={s.hint} id={`${baseId}-key`}>Setup key</span>
              <ul className={s.groups} aria-labelledby={`${baseId}-key`}>
                {chunk(cleanSecret).map((g, i) => <li key={i} className={s.keyGroup}>{g}</li>)}
              </ul>
              <CopyButton value={cleanSecret} variant="plain" label="Copy the key" />
            </div>
            <div className={s.scan}>
              <div className={s.qrTile}><QrCode text={uri} label={`QR code for ${issuer}, account ${account}`} /></div>
              <ol className={s.how}>
                <li>Open the authenticator app and add an account.</li>
                <li>Aim the camera at the square.</li>
                <li>Check that {issuer} appears with a six digit code.</li>
              </ol>
            </div>
          </motion.div>

          <motion.div className={s.step} data-active={step === 1} inert={step !== 1} aria-hidden={step !== 1} initial={false} animate={{ opacity: step === 1 ? 1 : 0, x: reduced || step === 1 ? 0 : step < 1 ? 12 : -12 }} transition={stepTransition(step === 1)}>
            <h4 className={s.h}>Type the code from your phone</h4>
            <p className={s.p}>Open {issuer} in the app and read the code on screen now.</p>
            <div className={s.slots} role="group" aria-label="Six digit code">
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
                  aria-label={`Code box ${i + 1} of 6`}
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
                <motion.span key={error ?? 'hint'} className={cx(s.msgSwap, error && s.err)} role={error ? 'alert' : undefined} {...swapMotion}>
                  {error && <CircleAlert size={iconSize.sm} aria-hidden="true" />}
                  {error === 'mismatch' ? 'That code is not a match. Read a fresh one from the app and try again.' : error === 'failed' ? 'The code could not be checked. Try once more.' : 'The app swaps in a new code every half minute.'}
                </motion.span>
              </AnimatePresence>
            </p>
            {simulated && (
              <div className={s.auth}>
                <span className={s.authText}>
                  <span>Sample phone for {issuer}, not a real app</span>
                  <span className={s.authCode}>{demoCode.slice(0, 3)} {demoCode.slice(3)}</span>
                  <span className={s.timer} aria-hidden="true">
                    <span className={s.timerFill} style={{ transform: `scaleX(${remaining / TOTP_STEP})` }} />
                  </span>
                  <span className={s.timerText}>New code in {remaining} s</span>
                </span>
                <button type="button" className={s.link} onClick={() => fill(0, demoCode)}>Fill it in</button>
              </div>
            )}
          </motion.div>

          <motion.div className={s.step} data-active={step === 2} inert={step !== 2} aria-hidden={step !== 2} initial={false} animate={{ opacity: step === 2 ? 1 : 0, x: reduced || step === 2 ? 0 : step < 2 ? 12 : -12 }} transition={stepTransition(step === 2)}>
            <h4 className={s.h}>Keep your spare codes</h4>
            <p className={s.p}>Each code works once if your phone is lost. Print them or put them in a password vault.</p>
            <ol className={s.codes} aria-label="Spare codes">
              {backupCodes.map((c, i) => <li key={c}><span className={s.codeNo}>{i + 1}</span>{c}</li>)}
            </ol>
            <div className={s.tools}>
              <Button size="sm" variant="secondary" onClick={download}><Download size={iconSize.sm} aria-hidden="true" /> Download</Button>
              <Button size="sm" variant="secondary" onClick={copyCodes}>{copied ? <><Check size={iconSize.sm} aria-hidden="true" /> Copied</> : <><Copy size={iconSize.sm} aria-hidden="true" /> Copy</>}</Button>
            </div>
            <Checkbox label="I saved my backup codes" checked={saved} onCheckedChange={(v) => setSaved(v === true)} />
            {enableFailed && <p className={cx(s.msg, s.err)} role="alert">Phone codes could not be turned on. Try again.</p>}
          </motion.div>

          <motion.div className={s.step} data-active={step === 3} inert={step !== 3} aria-hidden={step !== 3} initial={false} animate={{ opacity: step === 3 ? 1 : 0, x: reduced || step === 3 ? 0 : 12 }} transition={stepTransition(step === 3)}>
            <div className={s.done}>
              <span className={s.doneArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: valveWheelSvg }} />
              <div className={s.doneText}>
                <h4 className={s.h} role="status">
                  <svg className={s.tick} viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.500" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {step === 3 && <motion.path d="M5 13l4 4L19 7" {...(reduced ? {} : draw)} />}
                  </svg>
                  Phone codes are now required.
                </h4>
                <p className={s.p}>After your password, the controller will ask for a code from the paired app.</p>
                <div className={s.device}>
                  <Smartphone size={iconSize.md} aria-hidden="true" />
                  <span><strong>Paired app</strong>{addedLabel}</span>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
