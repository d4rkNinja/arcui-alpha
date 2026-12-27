'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AlertTriangle, Check, ChevronRight, ExternalLink, Mail } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { InputGroup, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { coopGlyph, crateStack, harvestGlyph, tagArt } from './magic-link-art'
import s from './magic-link.module.css'

export type MagicLinkProvider = 'google' | 'github'
export type MagicLinkMailApp = 'gmail' | 'outlook'

/** Misspelled domains of the two sample mail hosts, mapped to the right one. */
const typos: Record<string, string> = {
  'larderlne.org': 'larderlane.org', 'larderlan.org': 'larderlane.org', 'lardrlane.org': 'larderlane.org', 'larderlane.ogr': 'larderlane.org', 'larderlane.or': 'larderlane.org',
  'harvestmial.net': 'harvestmail.net', 'harvstmail.net': 'harvestmail.net', 'harvestmail.nte': 'harvestmail.net', 'harvestmai.net': 'harvestmail.net',
}
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const providerLabel: Record<MagicLinkProvider, string> = { google: 'Harvest ID', github: 'Co-op ID' }
const providerGlyph: Record<MagicLinkProvider, string> = { google: harvestGlyph, github: coopGlyph }
const mailLabel: Record<MagicLinkMailApp, string> = { gmail: 'Larder Mail', outlook: 'Bushel Mail' }
const PROGRESS = ['Enter your email', 'Open the link we send']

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

function Art({ svg, className }: { svg: string; className?: string }) {
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}

/** Volunteer sign in without a password. A left margin tracks the two steps. The email field and its send button share one row, other accounts sit below as a list, and the second step is a ledger with a draining bar for the resend wait. */
export function MagicLink({
  appName = 'Larder Lane',
  sender = 'shifts@larderlane.org',
  defaultEmail = '',
  emailLabel = 'Volunteer email',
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
  /** The warehouse or program name shown in the heading and the card's accessible name. */
  appName?: string
  /** The address the link is sent from. */
  sender?: string
  /** Fills the email field when the card first shows. */
  defaultEmail?: string
  /** Label for the email field. */
  emailLabel?: string
  /** Other accounts people can use, listed in order. An empty array hides the list. */
  providers?: MagicLinkProvider[]
  /** Inbox shortcuts on the second step. An empty array hides them. */
  mailApps?: MagicLinkMailApp[]
  /** Seconds a person waits before asking for another link. */
  resendAfter?: number
  /** Minutes the link stays valid. Shown only. */
  expiresInMinutes?: number
  /** Sends the link, for the first send and every resend. Throw to show the error. Simulated when omitted. */
  onSendLink?: (email: string, signal: AbortSignal) => Promise<void> | void
  /** Starts sign in with another account. Throw to show an inline error. Simulated when omitted. */
  onProviderSignIn?: (provider: MagicLinkProvider, signal: AbortSignal) => Promise<void> | void
  /** Opens the chosen inbox. Without it the shortcut only announces that it is simulated. */
  onOpenMail?: (app: MagicLinkMailApp, email: string) => void
  /** Extra check after the format check. Return the message to show, or nothing to accept. */
  validateEmail?: (email: string) => string | null | undefined
  /** Where the volunteer terms link goes. */
  termsHref?: string
  /** Where the privacy notice link goes. */
  privacyHref?: string
  /** Extra class on the root. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const sentTitleId = useId()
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
      const message = !emailPattern.test(value) ? 'Enter an email address like name@larderlane.org.' : validateEmail?.(value) || ''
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
      setNotice(onSendLink ? `Sign-in link sent to ${value}.` : 'Simulated. No link was sent.')
    } catch {
      if (controller.signal.aborted) return
      setBusy('')
      if (resend) setResendError(true)
      else setError('The link did not go out. Check the address and send it again.')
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
      setNotice(onProviderSignIn ? `Signing in with ${providerLabel[name]}.` : 'Simulated. No account was contacted.')
    } catch {
      if (controller.signal.aborted) return
      setBusy('')
      setError(`${providerLabel[name]} did not answer. Try again in a moment.`)
    }
  }

  const openMail = (app: MagicLinkMailApp) => {
    if (onOpenMail) return onOpenMail(app, value)
    setNotice(`Simulated. ${mailLabel[app]} was not opened.`)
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
  const current = sentStep ? 1 : 0
  const anyBusy = busy !== ''

  return (
    <div className={cx(s.root, className)} data-house="">
      <section className={s.card} aria-labelledby={sentStep ? sentTitleId : titleId}>
        <aside className={s.aside}>
          <Art svg={crateStack} className={s.crates} />
          <ol className={s.progress} aria-label="Sign in progress">
            {PROGRESS.map((label, i) => (
              <li key={label} className={s.stage} data-state={i < current ? 'done' : i === current ? 'current' : 'todo'} aria-current={i === current ? 'step' : undefined}>
                <span className={s.index}>{i < current ? <Check size={iconSize.xs} aria-hidden="true" /> : i + 1}</span>
                <span>{label}</span>
              </li>
            ))}
          </ol>
        </aside>

        <div className={s.steps}>
          <div className={s.step} data-active={!sentStep || undefined} inert={sentStep} aria-hidden={sentStep || undefined}>
            <header className={s.band}>
              <h3 id={titleId} className={s.title}>Welcome to {appName}</h3>
            </header>
            <div className={s.body}>
              <p className={s.lead}>Enter the email on your volunteer card and we will send a one-time link for your next shift.</p>
              <form className={s.form} onSubmit={submit} noValidate>
                <label className={s.label} htmlFor={fieldId}>{emailLabel}</label>
                <div className={s.row}>
                  <InputGroup className={s.field}>
                    <InputGroupInput
                      ref={input}
                      id={fieldId}
                      type="email"
                      name="email"
                      autoComplete="email"
                      inputMode="email"
                      placeholder="name@larderlane.org"
                      value={email}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={hintId}
                      onChange={(e) => {
                        setEmail(e.target.value)
                        setError('')
                      }}
                    />
                  </InputGroup>
                  <Button type="submit" className={s.send} loading={busy === 'send'} disabled={anyBusy && busy !== 'send'}>Email me a link</Button>
                </div>
                <div className={s.message} id={hintId}>
                  {error ? (
                    <span key="error" className={cx(s.note, s.noteError)} role="alert"><AlertTriangle size={iconSize.sm} aria-hidden="true" />{error}</span>
                  ) : showFix ? (
                    // reuse-ok: sentence-shaped correction that wraps with a long address; Button labels never wrap
                    <button key="fix" type="button" className={cx(s.note, s.fix)} onClick={() => { setEmail(fix); setWarned('') }}>
                      Did you mean <strong>{fix}</strong>?
                    </button>
                  ) : null}
                </div>
              </form>
              {providers.length > 0 && (
                <div className={s.others}>
                  <p className={s.othersHead}>Or use another account</p>
                  <ul className={s.list}>
                    {providers.map((p) => (
                      <li key={p}>
                        {/* reuse-ok: the whole row is one hit area */}
                        <button type="button" className={s.rowBtn} aria-busy={busy === p || undefined} disabled={anyBusy && busy !== p} onClick={() => void provider(p)}>
                          <Art svg={providerGlyph[p]} className={s.glyph} />
                          <span className={s.rowLabel}>{providerLabel[p]}</span>
                          <span className={s.rowEnd}>{busy === p ? 'Opening' : <ChevronRight size={iconSize.md} aria-hidden="true" />}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>

          <div className={s.step} data-active={sentStep || undefined} inert={!sentStep} aria-hidden={!sentStep || undefined}>
            <header className={s.band}>
              <h3 id={sentTitleId} ref={heading} tabIndex={-1} className={s.title}>Look for our email</h3>
            </header>
            <div className={s.body}>
              <div className={s.receipt}>
                <Art key={sends} svg={tagArt} className={s.tag} />
                <dl className={s.ledger}>
                  <div><dt>Sent to</dt><dd className={s.address} title={value}>{value}</dd></div>
                  <div><dt>Sent by</dt><dd>{sender}</dd></div>
                  <div><dt>Link works for</dt><dd>{expiresInMinutes} minutes</dd></div>
                </dl>
              </div>
              {mailApps.length > 0 && (
                <ul className={s.list} aria-label="Open your inbox">
                  {mailApps.map((app) => (
                    <li key={app}>
                      {/* reuse-ok: the whole row is one hit area */}
                      <button type="button" className={s.rowBtn} onClick={() => openMail(app)}>
                        <Mail size={iconSize.md} aria-hidden="true" />
                        <span className={s.rowLabel}>Open {mailLabel[app]}</span>
                        <span className={s.rowEnd}><ExternalLink size={iconSize.sm} aria-hidden="true" /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className={s.wait}>
                <span className={s.track} aria-hidden="true"><span className={s.fill} style={{ transform: `scaleX(${wait / Math.max(1, resendAfter)})` }} /></span>
                <div className={s.waitRow}>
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
                    {wait > 0 ? <>Another link in <span className={s.count}>{wait}s</span></>  : resendError ? 'Retry sending' : 'Send another link'}
                  </Button>
                </div>
                <div className={s.message}>
                  {resendError && <span className={cx(s.note, s.noteError)} role="alert"><AlertTriangle size={iconSize.sm} aria-hidden="true" />The new link did not go out.</span>}
                </div>
              </div>
            </div>
          </div>
          <footer className={s.footer}>
            Signing in means you accept the <a href={termsHref}>volunteer terms</a> and the <a href={privacyHref}>privacy notice</a>.
          </footer>
        </div>
        <span className={s.srOnly} role="status" aria-live="polite">{notice}</span>
      </section>
    </div>
  )
}
