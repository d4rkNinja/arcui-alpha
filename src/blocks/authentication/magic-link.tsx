'use client'
import { AlertTriangle, ExternalLink, GitBranch, Mail } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import s from './magic-link.module.css'

export type MagicLinkProvider = 'google' | 'github'
export type MagicLinkMailApp = 'gmail' | 'outlook'

const typos: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gamil.com': 'gmail.com', 'gmail.co': 'gmail.com',
  'outlok.com': 'outlook.com', 'outloook.com': 'outlook.com', 'hotmial.com': 'hotmail.com', 'yaho.com': 'yahoo.com', 'yahooo.com': 'yahoo.com',
}
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const providerLabel: Record<MagicLinkProvider, string> = { google: 'Google', github: 'GitHub' }
const mailLabel: Record<MagicLinkMailApp, string> = { gmail: 'Gmail', outlook: 'Outlook' }

/** Resolves after `ms`, or rejects when the signal aborts. */
function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })
}

function ProviderGlyph({ provider }: { provider: MagicLinkProvider }) {
  if (provider === 'github') return <GitBranch size={16} aria-hidden="true" />
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <circle cx="8" cy="8" r="7" fill="none" stroke="var(--link-accent)" strokeWidth="1.5" />
      <path d="M8 8h5" stroke="var(--link-accent)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function Envelope() {
  return (
    <svg className={s.envelope} viewBox="0 0 64 60" width="64" height="60" aria-hidden="true" focusable="false">
      <rect x="6" y="18" width="52" height="34" rx="6" fill="var(--surface-muted)" stroke="var(--border-strong)" strokeWidth="1.5" />
      <rect className={s.letter} x="14" y="10" width="36" height="26" rx="3" fill="var(--surface)" stroke="var(--border-strong)" strokeWidth="1.5" />
      <path className={s.flap} d="M6.8 19 L32 38 L57.2 19 Z" fill="var(--surface-raised)" stroke="var(--border-strong)" strokeWidth="1.5" strokeLinejoin="round" />
      <circle className={s.badge} cx="52" cy="48" r="9" fill="var(--success)" />
      <path className={s.tick} d="M47.5 48.2l3 3 5.2-5.6" fill="none" stroke="var(--surface)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
    </svg>
  )
}

/** Passwordless sign in: an email with inline validation and typo fixes sends a link, then the card crossfades in place to a check your inbox step with a resend countdown. */
export function MagicLink({
  appName = 'Halden',
  sender = 'login@halden.app',
  defaultEmail = '',
  emailLabel = 'Work email',
  providers = ['google', 'github'],
  mailApps = ['gmail', 'outlook'],
  resendAfter = 30,
  expiresInMinutes = 15,
  onSendLink,
  onProviderSignIn,
  onOpenMail,
  validateEmail,
  termsHref = '#',
  privacyHref = '#',
  className,
}: {
  /** Your product's name, used in the title and the card's accessible name. */
  appName?: string
  /** The address the link comes from. */
  sender?: string
  /** Prefills the email field. */
  defaultEmail?: string
  /** Label above the email field. */
  emailLabel?: string
  /** Social sign in buttons, in order. Pass an empty array to hide them. */
  providers?: MagicLinkProvider[]
  /** Inbox shortcuts on the check your inbox step. Pass an empty array to hide them. */
  mailApps?: MagicLinkMailApp[]
  /** Seconds before the link can be sent again. */
  resendAfter?: number
  /** How long the link stays valid. Display only. */
  expiresInMinutes?: number
  /** Sends the link, for the first send and every resend. Throw to show the error. Simulated when omitted. */
  onSendLink?: (email: string, signal: AbortSignal) => Promise<void> | void
  /** Starts a social sign in. Throw to show an inline error. Simulated when omitted. */
  onProviderSignIn?: (provider: MagicLinkProvider, signal: AbortSignal) => Promise<void> | void
  /** Handles the inbox shortcuts. By default Gmail searches for the sender and Outlook opens the web inbox. */
  onOpenMail?: (app: MagicLinkMailApp, email: string) => void
  /** Extra validation after the format check. Return the error message, or nothing to accept. */
  validateEmail?: (email: string) => string | null | undefined
  /** Link to your terms. */
  termsHref?: string
  /** Link to your privacy policy. */
  privacyHref?: string
  /** Class on the root wrapper. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const fieldId = useId()
  const hintId = useId()
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const ctl = useRef<AbortController | null>(null)
  const stepped = useRef(false)
  const [step, setStep] = useState<'email' | 'sent'>('email')
  const [email, setEmail] = useState(defaultEmail)
  const [error, setError] = useState('')
  const [warned, setWarned] = useState('')
  const [busy, setBusy] = useState<'' | 'send' | 'resend' | MagicLinkProvider>('')
  const [wait, setWait] = useState(0)
  const [sends, setSends] = useState(0)
  const [resendError, setResendError] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => () => ctl.current?.abort(), [])
  useEffect(() => {
    if (!stepped.current) {
      stepped.current = true
      return
    }
    if (step === 'sent') heading.current?.focus()
    else {
      input.current?.focus()
      input.current?.select()
    }
  }, [step])
  useInterval(() => setWait((w) => Math.max(0, w - 1)), wait > 0 ? 1000 : null)

  const value = email.trim()
  const at = value.lastIndexOf('@')
  const fix = at > 0 && typos[value.slice(at + 1).toLowerCase()] ? `${value.slice(0, at)}@${typos[value.slice(at + 1).toLowerCase()]}` : ''
  const showFix = !!fix && !error

  const begin = () => {
    ctl.current?.abort()
    const controller = new AbortController()
    ctl.current = controller
    return controller
  }

  const send = async (resend = false) => {
    if (!resend) {
      const message = !emailPattern.test(value) ? 'Enter a valid email address.' : validateEmail?.(value) || ''
      if (message) {
        setError(message)
        input.current?.focus()
        return
      }
      if (fix && warned !== value) {
        setWarned(value)
        return
      }
    }
    const controller = begin()
    setBusy(resend ? 'resend' : 'send')
    setError('')
    setResendError(false)
    try {
      if (onSendLink) await onSendLink(value, controller.signal)
      else await pause(reduced ? 0 : 700, controller.signal)
      if (controller.signal.aborted) return
      setBusy('')
      setStep('sent')
      setWait(resendAfter)
      setSends((n) => n + 1)
      setNotice(onSendLink ? `Link sent to ${value}.` : 'Simulated, nothing was sent.')
    } catch {
      if (controller.signal.aborted) return
      setBusy('')
      if (resend) setResendError(true)
      else setError("We couldn't send the link. Try again.")
    }
  }

  const provider = async (name: MagicLinkProvider) => {
    const controller = begin()
    setBusy(name)
    setError('')
    try {
      if (onProviderSignIn) await onProviderSignIn(name, controller.signal)
      else await pause(reduced ? 0 : 700, controller.signal)
      if (controller.signal.aborted) return
      setBusy('')
      setNotice(onProviderSignIn ? `Continuing with ${providerLabel[name]}.` : 'Simulated, nothing was sent.')
    } catch {
      if (controller.signal.aborted) return
      setBusy('')
      setError(`We couldn't reach ${providerLabel[name]}. Try again.`)
    }
  }

  const openMail = (app: MagicLinkMailApp) => {
    if (onOpenMail) return onOpenMail(app, value)
    const url = app === 'gmail' ? `https://mail.google.com/mail/u/0/#search/from%3A${encodeURIComponent(sender)}` : /@(outlook|hotmail|live|msn)\./i.test(value) ? 'https://outlook.live.com/mail/' : 'https://outlook.office.com/mail/'
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const back = () => {
    ctl.current?.abort()
    setBusy('')
    setStep('email')
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void send()
  }
  const sentStep = step === 'sent'
  const anyBusy = busy !== ''

  return (
    <div className={cx(s.root, className)}>
      <section className={s.card} aria-labelledby={titleId}>
        <div className={s.steps}>
          <div className={s.step} data-active={!sentStep || undefined} inert={sentStep} aria-hidden={sentStep || undefined}>
            <header className={s.head}>
              <h3 id={titleId} className={s.title}>Sign in to {appName}</h3>
              <p className={s.sub}>Get a sign-in link by email.</p>
            </header>
            {providers.length > 0 && (
              <>
                <div className={s.providers} data-count={providers.length}>
                  {providers.map((p) => (
                    <Button key={p} type="button" variant="secondary" className={s.provider} loading={busy === p} disabled={anyBusy && busy !== p} onClick={() => void provider(p)}>
                      <ProviderGlyph provider={p} />
                      {providerLabel[p]}
                    </Button>
                  ))}
                </div>
                <div className={s.or} role="separator" aria-label="or"><span>or</span></div>
              </>
            )}
            <form className={s.form} onSubmit={submit} noValidate>
              <label className={s.label} htmlFor={fieldId}>{emailLabel}</label>
              <input
                ref={input}
                id={fieldId}
                className={s.input}
                type="email"
                name="email"
                autoComplete="email"
                inputMode="email"
                placeholder="you@company.com"
                value={email}
                aria-invalid={error ? true : undefined}
                aria-describedby={hintId}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError('')
                }}
              />
              <div className={s.message} id={hintId}>
                {error ? (
                  <span key="error" className={cx(s.note, s.noteError)} role="alert"><AlertTriangle size={14} aria-hidden="true" />{error}</span>
                ) : showFix ? (
                  <button key="fix" type="button" className={cx(s.note, s.fix)} onClick={() => { setEmail(fix); setWarned('') }}>
                    Did you mean <strong>{fix}</strong>?
                  </button>
                ) : null}
              </div>
              <Button type="submit" className={s.send} loading={busy === 'send'} disabled={anyBusy && busy !== 'send'}>Send magic link</Button>
            </form>
          </div>

          <div className={s.step} data-active={sentStep || undefined} inert={!sentStep} aria-hidden={!sentStep || undefined}>
            <div className={s.sentHead}>
              <Envelope key={sends} />
              <h3 ref={heading} tabIndex={-1} className={s.title}>Check your inbox</h3>
              <p className={s.sub}>
                We sent a sign-in link to <strong className={s.address} title={value}>{value}</strong> from {sender}. It expires in {expiresInMinutes} minutes.
              </p>
            </div>
            {mailApps.length > 0 && (
              <div className={s.providers} data-count={mailApps.length}>
                {mailApps.map((app) => (
                  <Button key={app} type="button" variant="secondary" className={s.provider} onClick={() => openMail(app)}>
                    <Mail size={16} aria-hidden="true" />
                    Open {mailLabel[app]}
                    <ExternalLink size={12} aria-hidden="true" />
                  </Button>
                ))}
              </div>
            )}
            <div className={s.sentActions}>
              <Button type="button" variant="ghost" onClick={back}>Use a different email</Button>
              <Button
                type="button"
                variant="secondary"
                aria-disabled={wait > 0 || busy === 'resend' || undefined}
                loading={busy === 'resend'}
                className={s.resend}
                onClick={() => {
                  if (wait > 0 || busy === 'resend') return
                  void send(true)
                }}
              >
                {wait > 0 ? <>Resend in <span className={s.count}>{wait}s</span></> : resendError ? 'Retry resend' : 'Resend link'}
              </Button>
            </div>
            <div className={s.message}>
              {resendError && <span className={cx(s.note, s.noteError)} role="alert"><AlertTriangle size={14} aria-hidden="true" />We couldn't send the link.</span>}
            </div>
          </div>
        </div>
        <footer className={s.footer}>
          By continuing, you agree to the <a href={termsHref}>Terms</a> and <a href={privacyHref}>Privacy Policy</a>.
        </footer>
        <span className={s.srOnly} role="status" aria-live="polite">{notice}</span>
      </section>
    </div>
  )
}
