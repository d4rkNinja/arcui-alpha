'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Mail } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { collapse, draw, success, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { GITHUB_PATH, GOOGLE_PATHS } from './magic-link-art'
import s from './magic-link.module.css'

export type MagicLinkProvider = 'google' | 'github'
export type MagicLinkMailApp = 'gmail' | 'outlook'

/** Common slips in mail domains, mapped to what was meant. */
const typos: Record<string, string> = {
  'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gamil.com': 'gmail.com',
  'outlok.com': 'outlook.com', 'outloo.com': 'outlook.com', 'hotmial.com': 'hotmail.com', 'yaho.com': 'yahoo.com',
  'northlne.example': 'northline.example', 'nothline.example': 'northline.example',
}
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const providerLabel: Record<MagicLinkProvider, string> = { google: 'Google', github: 'GitHub' }
const mailLabel: Record<MagicLinkMailApp, string> = { gmail: 'Gmail', outlook: 'Outlook' }
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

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

function ProviderMark({ provider }: { provider: MagicLinkProvider }) {
  return (
    <svg className={s.mark} viewBox="0 0 24 24" aria-hidden="true">
      {provider === 'google' ? GOOGLE_PATHS.map((path) => <path key={path.d} fill={path.fill} d={path.d} />) : <path d={GITHUB_PATH} />}
    </svg>
  )
}

/** The letter drops in, the flap folds shut and a tick settles on the corner. Replays for every link sent. */
function Envelope({ still }: { still: boolean }) {
  return (
    <svg className={s.envelope} viewBox="0 0 96 72" aria-hidden="true">
      <rect className={s.envelopeBack} x="8" y="14" width="72" height="50" rx="8" />
      <motion.g initial={still ? false : { y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={transitions.page}>
        <rect className={s.letter} x="18" y="20" width="52" height="34" rx="4" />
        <path className={s.letterLine} d="M26 30h36M26 38h24" />
      </motion.g>
      <path className={s.pocket} d="M8 26l36 24 36-24v30a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" />
      <motion.path
        className={s.flap}
        d="M10 17l34 24 34-24"
        initial={still ? false : { scaleY: -0.6, opacity: 0 }}
        animate={{ scaleY: 1, opacity: 1 }}
        transition={still ? transitions.instant : { ...transitions.spring, delay: transitions.page.duration }}
        style={{ originY: 0 }}
      />
      <motion.g initial={still ? false : success.initial} animate={success.animate} transition={still ? transitions.instant : { ...success.transition, delay: transitions.page.duration * 2 }}>
        <circle className={s.badge} cx="78" cy="56" r="13" />
        <motion.path className={s.badgeTick} d="M72 56.5l4 4 8-8.5" initial={still ? false : draw.initial} animate={draw.animate} transition={still ? transitions.instant : { ...draw.transition, delay: transitions.page.duration * 2 }} />
      </motion.g>
    </svg>
  )
}

export interface MagicLinkProps {
  /** Product name shown in the heading and the card's accessible name. */
  appName?: string
  /** The address the link is sent from. */
  sender?: string
  /** Fills the email field when the card first shows. */
  defaultEmail?: string
  /** Label for the email field. */
  emailLabel?: string
  /** Other accounts people can use, listed in order. An empty array hides them. */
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
  /** Opens the chosen inbox. Without it the shortcut only says that it is simulated. */
  onOpenMail?: (app: MagicLinkMailApp, email: string) => void
  /** Extra check after the format check. Return the message to show, or nothing to accept. */
  validateEmail?: (email: string) => string | null | undefined
  /** Where the terms link goes. */
  termsHref?: string
  /** Where the privacy link goes. */
  privacyHref?: string
  /** Extra class on the root. */
  className?: string
}

/** Passwordless sign in. The card turns into a check your inbox step in place, without changing size. */
export function MagicLink({
  appName = 'Northline', sender = 'login@northline.example', defaultEmail = '', emailLabel = 'Work email',
  providers = ['google', 'github'], mailApps = ['gmail', 'outlook'], resendAfter = 30, expiresInMinutes = 15,
  onSendLink, onProviderSignIn, onOpenMail, validateEmail, termsHref = '#terms', privacyHref = '#privacy', className,
}: MagicLinkProps) {
  const reduced = useReducedMotion()
  const titleId = useId()
  const sentTitleId = useId()
  const input = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const ctl = useRef<AbortController | null>(null)
  const stepped = useRef(false)
  const [step, setStep] = useState<'email' | 'sent'>('email')
  const [email, setEmail] = useState(defaultEmail)
  const [error, setError] = useState('')
  const [warned, setWarned] = useState('')
  const [busy, setBusy] = useState<'' | 'send' | MagicLinkProvider>('')
  const [resend, setResend] = useState<ButtonStatus>('idle')
  const [wait, setWait] = useState(0)
  const [sends, setSends] = useState(0)
  const [notice, setNotice] = useState('')

  useEffect(() => () => ctl.current?.abort(), [])
  useEffect(() => {
    if (!stepped.current) { stepped.current = true; return }
    if (step === 'sent') heading.current?.focus({ preventScroll: true })
    else input.current?.focus({ preventScroll: true })
  }, [step])
  useInterval(() => setWait((w) => Math.max(0, w - 1)), wait > 0 ? 1000 : null)

  const value = email.trim()
  const at = value.lastIndexOf('@')
  const domain = at > 0 ? typos[value.slice(at + 1).toLowerCase()] : undefined
  const fix = domain ? `${value.slice(0, at)}@${domain}` : ''

  /** A placeholder "#" link would leave the page, so it says what a real one would do. */
  const openLegal = (href: string, label: string) => (event: { preventDefault: () => void }) => {
    if (!href.startsWith('#')) return
    event.preventDefault()
    setNotice(`${label} in your app.`)
  }

  const begin = () => {
    ctl.current?.abort()
    const controller = new AbortController()
    ctl.current = controller
    return controller
  }
  const deliver = (signal: AbortSignal) => (onSendLink ? onSendLink(value, signal) : pause(700, signal))

  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (busy) return
    const message = !emailPattern.test(value) ? 'Enter an email address like you@company.com.' : validateEmail?.(value) || ''
    if (message) { setError(message); input.current?.focus(); return }
    // A likely typo stops once, so the correction can be seen before the link goes to the wrong place.
    if (fix && warned !== value) { setWarned(value); return }
    const controller = begin()
    setBusy('send'); setError(''); setNotice(''); setResend('idle')
    try {
      await deliver(controller.signal)
      if (controller.signal.aborted) return
      setBusy(''); setStep('sent'); setWait(resendAfter); setSends((n) => n + 1)
    } catch {
      if (controller.signal.aborted) return
      setBusy(''); setError('The link did not go out. Try sending it again.')
    }
  }

  const again = async () => {
    if (wait > 0 || resend === 'loading') return
    const controller = begin()
    setResend('loading'); setNotice('')
    try {
      await deliver(controller.signal)
      if (controller.signal.aborted) return
      setResend('idle'); setWait(resendAfter); setSends((n) => n + 1); setNotice('A new link is on its way.')
    } catch {
      if (controller.signal.aborted) return
      setResend('error'); setNotice('The new link did not go out.')
    }
  }

  const provider = async (name: MagicLinkProvider) => {
    if (busy) return
    const controller = begin()
    setBusy(name); setError(''); setNotice('')
    try {
      if (onProviderSignIn) await onProviderSignIn(name, controller.signal)
      else await pause(700, controller.signal)
      if (controller.signal.aborted) return
      setBusy(''); setNotice(onProviderSignIn ? `Signing in with ${providerLabel[name]}.` : `Simulated. ${providerLabel[name]} was not contacted.`)
    } catch {
      if (controller.signal.aborted) return
      setBusy(''); setError(`${providerLabel[name]} did not answer. Try again in a moment.`)
    }
  }

  const openMail = (app: MagicLinkMailApp) => {
    if (onOpenMail) return onOpenMail(app, value)
    setNotice(`Simulated. ${mailLabel[app]} was not opened.`)
  }

  const back = () => { ctl.current?.abort(); setBusy(''); setResend('idle'); setNotice(''); setStep('email') }
  const sent = step === 'sent'

  return (
    <div className={cx(s.root, className)} data-house="">
      <section className={s.card} aria-labelledby={sent ? sentTitleId : titleId}>
        <div className={s.step} data-active={!sent || undefined} inert={sent}>
          <header>
            <h3 id={titleId} className={s.title}>Sign in to {appName}</h3>
            <p className={s.lead}>Get a sign in link by email.</p>
          </header>
          {providers.length > 0 && (
            <>
              <div className={s.pair}>
                {providers.map((name) => (
                  <Button key={name} type="button" variant="secondary" className={s.wide} aria-label={`Continue with ${providerLabel[name]}`} loading={busy === name} disabled={!!busy && busy !== name} onClick={() => void provider(name)}>
                    <span className={s.face}><ProviderMark provider={name} />{providerLabel[name]}</span>
                  </Button>
                ))}
              </div>
              <div className={s.or} role="separator" aria-label="or"><span>or</span></div>
            </>
          )}
          <form className={s.form} onSubmit={send} noValidate>
            <Input ref={input} label={emailLabel} type="email" name="email" autoComplete="email" placeholder="you@company.com" value={email} error={error || undefined} onChange={(event) => { setEmail(event.target.value); setError('') }} />
            <AnimatePresence initial={false}>
              {fix && !error && (
                <motion.div key="fix" className={s.clip} {...(reduced ? { ...collapse, transition: transitions.instant } : collapse)}>
                  {/* reuse-ok: a sentence that wraps with a long address; Button labels never wrap */}
                  <button type="button" className={s.fix} onClick={() => { setEmail(fix); setWarned(''); input.current?.focus() }}>
                    Did you mean <span>{fix}</span>?
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
            <Button type="submit" size="lg" className={s.wide} loading={busy === 'send'} disabled={!!busy && busy !== 'send'}>Email me a link</Button>
          </form>
          <p className={s.note} role="status">{sent ? '' : notice}</p>
          <p className={s.terms}>
            By continuing, you agree to the <a href={termsHref} onClick={openLegal(termsHref, 'Terms open')}>Terms</a> and <a href={privacyHref} onClick={openLegal(privacyHref, 'Privacy policy opens')}>Privacy Policy</a>.
          </p>
        </div>

        <div className={cx(s.step, s.sentStep)} data-active={sent || undefined} inert={!sent}>
          <div className={s.sentBody}>
            {sent ? <Envelope key={sends} still={reduced} /> : <span className={s.envelope} />}
            <h3 id={sentTitleId} ref={heading} tabIndex={-1} className={s.title}>Check your inbox</h3>
            <p className={s.lead}>
              We sent a sign in link to <span className={s.address}>{value}</span>
            </p>
            <p className={s.meta}>From {sender}, expires in {expiresInMinutes} minutes</p>
          </div>
          {mailApps.length > 0 && (
            <div className={s.pair}>
              {mailApps.map((app) => (
                <Button key={app} type="button" variant="secondary" className={s.wide} onClick={() => openMail(app)}>
                  <span className={s.face}><Mail size={iconSize.md} aria-hidden="true" />Open {mailLabel[app]}</span>
                </Button>
              ))}
            </div>
          )}
          <p className={s.note} role="status">{sent ? notice || (onSendLink ? '' : 'Simulated. No email was sent.') : ''}</p>
          <div className={s.foot}>
            <Button type="button" variant="ghost" size="sm" onClick={back}>
              <span className={s.face}><ArrowLeft size={iconSize.sm} aria-hidden="true" />Change email</span>
            </Button>
            <Button type="button" variant="ghost" size="sm" className={s.resend} status={resend === 'error' ? 'idle' : resend} aria-disabled={wait > 0 || undefined} onClick={() => void again()}>
              {wait > 0 ? `Resend in ${clock(wait)}` : resend === 'error' ? 'Try sending again' : 'Resend link'}
            </Button>
          </div>
        </div>
      </section>
    </div>
  )
}
