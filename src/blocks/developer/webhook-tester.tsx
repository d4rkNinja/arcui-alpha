'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, ChevronDown, CircleAlert, Eye, EyeOff, LoaderCircle, X, Zap } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { fade, transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import s from './webhook-tester.module.css'

export interface WebhookTestRequest {
  url: string
  event: string
  body: string
  headers: Record<string, string>
  timestamp: number
  signature: string
}
export interface WebhookTestResponse {
  /** HTTP status, or 0 when nothing came back. */
  status: number
  durationMs: number
  headers?: Record<string, string>
  body?: string
  error?: string
  timedOut?: boolean
}
export interface WebhookDelivery {
  id: string
  event: string
  /** Clock time, already formatted. */
  time: string
  request: WebhookTestRequest
  response: WebhookTestResponse
}
export interface WebhookEvent {
  type: string
  payload: unknown
}

const sampleEvents: WebhookEvent[] = [
  { type: 'invoice.paid', payload: { id: 'evt_1QhT8sKZ3v2Lw9Xc', type: 'invoice.paid', created: 1793111528, livemode: false, data: { object: { id: 'in_1QhT8rKZ3v2Lw9Xc', customer: 'cus_RkN4b7TzqP1m', amount_paid: 4900, currency: 'usd', status: 'paid' } } } },
  { type: 'customer.created', payload: { id: 'evt_1QhT9aKZ3v2Lw9Xd', type: 'customer.created', created: 1793111602, livemode: false, data: { object: { id: 'cus_RkN4b7TzqP1m', email: 'dana@acme.com', name: 'Dana Whitfield' } } } },
  { type: 'customer.subscription.updated', payload: { id: 'evt_1QhTAcKZ3v2Lw9Xe', type: 'customer.subscription.updated', created: 1793111688, livemode: false, data: { object: { id: 'sub_1QhT7pKZ3v2Lw9Xf', status: 'active', quantity: 12, plan: 'team' } } } },
  { type: 'checkout.session.completed', payload: { id: 'evt_1QhTBdKZ3v2Lw9Xg', type: 'checkout.session.completed', created: 1793111742, livemode: false, data: { object: { id: 'cs_test_a1B2c3', amount_total: 9800, currency: 'usd', payment_status: 'paid' } } } },
  { type: 'payment_intent.payment_failed', payload: { id: 'evt_1QhTCeKZ3v2Lw9Xh', type: 'payment_intent.payment_failed', created: 1793111801, livemode: false, data: { object: { id: 'pi_3QhT6qKZ3v2Lw9Xi', amount: 4900, last_payment_error: { code: 'card_declined' } } } } },
]

const SAMPLE_SECRET = 'whsec_8f3kQ2mZp0Vx7LrT1aYb'
const statusText: Record<number, string> = { 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 429: 'Too Many Requests', 500: 'Server Error', 502: 'Bad Gateway', 503: 'Unavailable' }
const ok = (status: number) => status >= 200 && status < 300
const payloadText = (e: WebhookEvent | undefined) => (e ? (typeof e.payload === 'string' ? e.payload : JSON.stringify(e.payload, null, 2)) : '{}')
const bytes = (text: string) => new TextEncoder().encode(text).length

function sampleDelivery(id: string, event: string, time: string, response: WebhookTestResponse, signatureHeader: string, url: string): WebhookDelivery {
  const found = sampleEvents.find((e) => e.type === event)
  const timestamp = 1793111528
  const body = payloadText(found)
  const signature = `t=${timestamp},v1=5c1e0f9a7b24d6e83a0f4c91b7d2e5a6c83f19d04b7a62e1f5c9d08a3b64e7f2`
  return { id, event, time, request: { url, event, body, timestamp, signature, headers: { 'content-type': 'application/json', [signatureHeader]: signature } }, response }
}

async function sign(secret: string, timestamp: number, body: string) {
  const subtle = typeof crypto !== 'undefined' ? crypto.subtle : undefined
  if (!subtle) return 'unavailable_in_insecure_context'
  const enc = new TextEncoder()
  const key = await subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await subtle.sign('HMAC', key, enc.encode(`${timestamp}.${body}`)))
  return Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
}

const wait = (signal: AbortSignal, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

const clock = () => new Date().toLocaleTimeString('en-GB', { hour12: false })
const validUrl = (url: string) => /^https:\/\/[^\s/]+/.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/.test(url)

const TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false)\b|\bnull\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g
/** One regex pass: keys, strings, numbers, booleans and null get a tint. */
function Tint({ text }: { text: string }) {
  const nodes: ReactNode[] = []
  let last = 0
  let n = 0
  for (const m of text.matchAll(TOKEN)) {
    const at = m.index ?? 0
    if (at > last) nodes.push(text.slice(last, at))
    const [whole, str, colon] = m
    const cls = str ? (colon ? s.tkKey : s.tkStr) : whole === 'null' ? s.tkNull : whole === 'true' || whole === 'false' ? s.tkBool : s.tkNum
    nodes.push(<span key={n++} className={cls}>{str && colon ? str : whole}</span>)
    if (str && colon) nodes.push(colon)
    last = at + whole.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return <>{nodes}</>
}

function jsonError(text: string) {
  try {
    JSON.parse(text)
    return null
  } catch (e) {
    const message = e instanceof Error ? e.message : ''
    const line = /line (\d+)/.exec(message)?.[1]
    if (line) return Number(line)
    const pos = /position (\d+)/.exec(message)?.[1]
    if (pos) return text.slice(0, Number(pos)).split('\n').length
    return text.split('\n').length
  }
}

function pretty(body: string | undefined) {
  if (!body) return ''
  try {
    return JSON.stringify(JSON.parse(body), null, 2)
  } catch {
    return body
  }
}

type RunPhase = 'idle' | 'signing' | 'sending' | 'done'
type Tab = 'body' | 'headers' | 'request'
const TABS: { id: Tab; label: string }[] = [{ id: 'body', label: 'Body' }, { id: 'headers', label: 'Headers' }, { id: 'request', label: 'Request' }]
type NodeState = 'pending' | 'active' | 'done' | 'failed'

function Node({ state }: { state: NodeState }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.node} data-state={state}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={state} style={{ display: 'grid', placeItems: 'center' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : { duration: duration.fast, ease: easing.standard }}>
          {state === 'done' ? <Check size={16} aria-hidden="true" /> : state === 'failed' ? <X size={16} aria-hidden="true" /> : state === 'active' ? <LoaderCircle size={16} className={reduced ? undefined : s.spin} aria-hidden="true" /> : <span className={s.hollow} />}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export interface WebhookTesterProps {
  /** Endpoint the test events go to. https is required, except http on localhost. */
  defaultEndpoint?: string
  /** Called as the endpoint field is edited. */
  onEndpointChange?: (url: string) => void
  /** Event types in the select, each with its default payload. */
  events?: WebhookEvent[]
  /** Event selected on first render. */
  defaultEvent?: string
  /** The endpoint's signing secret, shown masked. The body is signed in the browser as HMAC SHA-256. */
  secret?: string
  /** Deliveries shown on first render, newest first. The first one is selected. */
  defaultDeliveries?: WebhookDelivery[]
  /** Sends the signed test event, usually through your backend. Without it every delivery is simulated. */
  onSend?: (request: WebhookTestRequest, signal: AbortSignal) => Promise<WebhookTestResponse>
  /** Re-sends a failed delivery with a fresh timestamp and signature. Defaults to onSend. */
  onRetry?: (delivery: WebhookDelivery, signal: AbortSignal) => Promise<WebhookTestResponse>
  /** Who sends the events. */
  source?: { name: string; mark: ReactNode }
  /** Name of the header that carries t=,v1= in the request. */
  signatureHeader?: string
  /** Sends one event about a second after the card first scrolls into view. */
  autoPlay?: boolean
  /** Class on the card. */
  className?: string
}

const stripeMark = <span className={s.mark} aria-hidden="true"><Zap size={10} fill="currentColor" /></span>

/** Pick an event, edit its JSON payload and send a signed test event, then read the response and retry failed deliveries. Simulated endpoint unless onSend is passed. */
export function WebhookTester({ defaultEndpoint = 'https://api.northwind.dev/webhooks/stripe', onEndpointChange, events = sampleEvents, defaultEvent, secret = SAMPLE_SECRET, defaultDeliveries, onSend, onRetry, source = { name: 'Stripe', mark: stripeMark }, signatureHeader = 'stripe-signature', autoPlay, className }: WebhookTesterProps) {
  const reduced = useReducedMotion()
  const baseId = useId()
  const cardRef = useRef<HTMLElement>(null)
  const areaRef = useRef<HTMLTextAreaElement>(null)
  const caret = useRef<number | null>(null)
  const interacted = useRef(false)
  const aborter = useRef<AbortController | null>(null)
  const counter = useRef(0)
  const autoT = useTimeout()
  const copyT = useTimeout()
  const simulated = !onSend
  const play = autoPlay ?? simulated

  const firstEvent = events.find((e) => e.type === defaultEvent) ?? events[0]
  const [url, setUrl] = useState(defaultEndpoint)
  const [eventType, setEventType] = useState(firstEvent?.type ?? '')
  const [body, setBody] = useState(() => payloadText(firstEvent))
  const [revealed, setRevealed] = useState(false)
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>(() =>
    defaultDeliveries ?? (sampleEvents === events
      ? [
          sampleDelivery('d4', 'invoice.paid', '14:28:06', { status: 200, durationMs: 184, headers: { 'content-type': 'application/json', 'x-request-id': 'req_8Hk2nQ' }, body: '{\n  "received": true\n}' }, signatureHeader, defaultEndpoint),
          sampleDelivery('d3', 'customer.subscription.updated', '14:11:42', { status: 500, durationMs: 312, headers: { 'content-type': 'application/json' }, body: '{\n  "error": "internal_error"\n}' }, signatureHeader, defaultEndpoint),
          sampleDelivery('d2', 'customer.created', '13:57:19', { status: 200, durationMs: 96, headers: { 'content-type': 'application/json', 'x-request-id': 'req_3Tq9wL' }, body: '{\n  "received": true\n}' }, signatureHeader, defaultEndpoint),
          sampleDelivery('d1', 'payment_intent.payment_failed', '13:20:45', { status: 0, durationMs: 10000, error: 'No response after 10 s', timedOut: true }, signatureHeader, defaultEndpoint),
        ]
      : []),
  )
  const [selectedId, setSelectedId] = useState<string | null>(() => defaultDeliveries?.[0]?.id ?? (sampleEvents === events ? 'd4' : null))
  const [phase, setPhase] = useState<RunPhase>('idle')
  const [live, setLive] = useState<WebhookDelivery | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('body')
  const [mod, setMod] = useState('Ctrl')
  const [secretCopied, setSecretCopied] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    aborter.current = new AbortController()
    const current = aborter.current
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setMod('⌘')
    return () => current.abort()
  }, [])

  const error = useMemo(() => jsonError(body), [body])
  const urlOk = validUrl(url)
  const busy = phase === 'signing' || phase === 'sending'
  const canSend = !error && urlOk && !busy
  const lines = body.split('\n')
  const selected = deliveries.find((d) => d.id === selectedId) ?? null
  const failed = deliveries.filter((d) => !ok(d.response.status)).length
  const masked = `${secret.startsWith('whsec_') ? 'whsec_' : ''}${'•'.repeat(20)}`

  const finish = useCallback(
    (delivery: WebhookDelivery, replaceId?: string) => {
      setDeliveries((list) => (replaceId ? list.map((d) => (d.id === replaceId ? delivery : d)) : [delivery, ...list]))
      setSelectedId(delivery.id)
      setLive(delivery)
      setPhase('done')
      setTab('body')
      const r = delivery.response
      setNote(r.status ? `${delivery.event} returned ${r.status} in ${r.durationMs} ms${simulated ? '. Simulated, nothing was sent.' : ''}` : `${delivery.event} failed: ${r.error ?? 'no response'}`)
    },
    [simulated],
  )

  const run = useCallback(
    async (source_: { event: string; body: string; url: string }, mode: 'send' | { retry: WebhookDelivery }) => {
      const signal = (aborter.current ??= new AbortController()).signal
      const timestamp = Math.floor(Date.now() / 1000)
      if (mode === 'send') {
        setPhase('signing')
        setLive(null)
        setNote(`Signing ${source_.event}`)
      } else {
        setRetrying(mode.retry.id)
        setNote(`Retrying ${source_.event}`)
      }
      try {
        const hex = await sign(secret, timestamp, source_.body)
        const signature = `t=${timestamp},v1=${hex}`
        const request: WebhookTestRequest = { url: source_.url, event: source_.event, body: source_.body, timestamp, signature, headers: { 'content-type': 'application/json', [signatureHeader]: signature } }
        if (mode === 'send') {
          await wait(signal, reduced ? 0 : 450)
          setPhase('sending')
          setNote('Sent, waiting for the response')
        }
        let response: WebhookTestResponse
        try {
          if (mode !== 'send' && onRetry) response = await onRetry(mode.retry, signal)
          else if (onSend) response = await onSend(request, signal)
          else {
            await wait(signal, reduced ? 0 : 900)
            response = { status: 200, durationMs: mode === 'send' ? 184 : 142, headers: { 'content-type': 'application/json', 'x-request-id': 'req_9Zc4mA' }, body: '{\n  "received": true\n}' }
          }
        } catch (e) {
          if (signal.aborted) return
          response = { status: 0, durationMs: 0, error: e instanceof Error ? e.message : 'Request failed' }
        }
        if (signal.aborted) return
        counter.current += 1
        const delivery: WebhookDelivery = { id: `${baseId}-${counter.current}`, event: source_.event, time: clock(), request, response }
        setRetrying(null)
        finish(delivery, mode === 'send' ? undefined : mode.retry.id)
      } catch {
        // Aborted on unmount.
      }
    },
    [secret, signatureHeader, reduced, onRetry, onSend, baseId, finish],
  )

  const send = useCallback(() => {
    if (!canSend) return
    interacted.current = true
    void run({ event: eventType, body, url }, 'send')
  }, [canSend, run, eventType, body, url])

  // Auto play: one sample event shortly after the card first scrolls into view.
  const sendRef = useRef(send)
  useEffect(() => {
    sendRef.current = send
  })
  useEffect(() => {
    if (!play || !cardRef.current) return
    const start = () => autoT(() => {
      if (!interacted.current) sendRef.current()
    }, 1000)
    if (typeof IntersectionObserver === 'undefined') {
      start()
      return
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect()
        start()
      }
    }, { threshold: 0.4 })
    observer.observe(cardRef.current)
    return () => observer.disconnect()
    // Runs once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play])

  useEffect(() => {
    if (caret.current !== null && areaRef.current) {
      areaRef.current.selectionStart = areaRef.current.selectionEnd = caret.current
      caret.current = null
    }
  }, [body])

  const onEditorKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault()
      send()
      return
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.altKey) {
      const el = e.currentTarget
      const start = el.selectionStart
      const before = body.slice(0, start)
      const lineStart = before.lastIndexOf('\n') + 1
      const indent = /^\s*/.exec(before.slice(lineStart))?.[0] ?? ''
      const extra = /[{[]\s*$/.test(before) ? '  ' : ''
      e.preventDefault()
      const insert = `\n${indent}${extra}`
      caret.current = start + insert.length
      setBody(`${before}${insert}${body.slice(el.selectionEnd)}`)
    }
  }
  const format = () => {
    if (error) return
    const next = JSON.stringify(JSON.parse(body), null, 2)
    if (next !== body) setBody(next)
    setNote('Payload formatted')
  }
  const pickEvent = (type: string) => {
    interacted.current = true
    setEventType(type)
    setBody(payloadText(events.find((e) => e.type === type)))
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab)
    const next = e.key === 'ArrowRight' ? (i + 1) % TABS.length : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setTab(TABS[next].id)
    window.requestAnimationFrame(() => document.getElementById(`${baseId}-tab-${TABS[next].id}`)?.focus())
  }

  // Timeline: live run while sending, otherwise the selected delivery.
  const shown = busy ? null : phase === 'done' && live ? live : selected
  const nodes: NodeState[] = busy
    ? phase === 'signing' ? ['active', 'pending', 'pending'] : ['done', 'done', 'active']
    : shown ? ['done', 'done', ok(shown.response.status) ? 'done' : 'failed'] : ['pending', 'pending', 'pending']
  const resp = shown?.response
  const labels = [
    { title: 'Signed', sub: 'HMAC SHA-256' },
    { title: 'Sent', sub: 'POST' },
    busy ? { title: 'Response', sub: 'Waiting' } : resp ? (resp.status ? { title: `${resp.status} ${statusText[resp.status] ?? ''}`.trim(), sub: `${resp.durationMs} ms` } : { title: resp.timedOut ? 'Timed out' : 'No response', sub: resp.error ?? '' }) : { title: 'Response', sub: '' },
  ]

  const panelText = !shown
    ? ''
    : tab === 'body' ? (shown.response.body ? pretty(shown.response.body) : shown.response.error ?? '')
    : tab === 'headers' ? Object.entries(shown.response.headers ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n')
    : `POST ${shown.request.url}\n${Object.entries(shown.request.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${shown.request.body}`

  const dotTransition = reduced ? { duration: 0 } : { duration: duration.ambient, ease: 'linear' as const, repeat: Infinity }

  return (
    <section ref={cardRef} className={cx(s.card, className)} aria-label="Webhook tester" onPointerDownCapture={() => { interacted.current = true }} onKeyDownCapture={() => { interacted.current = true }}>
      <header className={s.header}>
        <h3 className={s.title}>Test endpoint</h3>
        <p className={s.sub}>Signed test events from {source.mark}{source.name}</p>
      </header>

      <div className={s.cols}>
        <div className={s.request}>
          <div className={s.fields}>
            <div className={s.field}>
              <label className={s.fieldLabel} htmlFor={`${baseId}-url`}>Endpoint</label>
              <span className={s.method}>POST</span>
              <input
                id={`${baseId}-url`}
                className={cx(s.input, s.mono)}
                value={url}
                inputMode="url"
                spellCheck={false}
                autoComplete="off"
                aria-invalid={!urlOk || undefined}
                aria-describedby={`${baseId}-status`}
                onChange={(e) => {
                  setUrl(e.target.value)
                  onEndpointChange?.(e.target.value)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    send()
                  }
                }}
              />
            </div>
            <div className={s.field}>
              <label className={s.fieldLabel} htmlFor={`${baseId}-event`}>Event</label>
              <span className={s.selectWrap}>
                <select id={`${baseId}-event`} className={cx(s.select, s.mono)} value={eventType} onChange={(e) => pickEvent(e.target.value)}>
                  {events.map((e) => <option key={e.type} value={e.type}>{e.type}</option>)}
                </select>
                <ChevronDown size={16} aria-hidden="true" />
              </span>
            </div>
            <div className={s.field}>
              <span className={s.fieldLabel} id={`${baseId}-secret-label`}>Secret</span>
              <span className={cx(s.secret, s.mono)} aria-labelledby={`${baseId}-secret-label`}>
                {revealed ? secret : <><span aria-hidden="true">{masked}</span><span className={s.srOnly}>Signing secret hidden</span></>}
              </span>
              <button type="button" className={s.iconBtn} aria-pressed={revealed} aria-label={revealed ? 'Hide signing secret' : 'Show signing secret'} onClick={() => setRevealed((v) => !v)}>
                {revealed ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              </button>
              <CopyButton value={secret} iconOnly variant="plain" label="Copy signing secret" onCopied={() => { setSecretCopied(true); copyT(() => setSecretCopied(false), 1600) }} />
              <span className={s.srOnly} role="status">{secretCopied ? 'Signing secret copied' : ''}</span>
            </div>
          </div>

          <div className={s.editor}>
            <div className={s.scroll}>
              <div className={s.gutter} aria-hidden="true">
                {lines.map((_, i) => <span key={i}>{i + 1}</span>)}
              </div>
              <div className={s.code}>
                <pre className={cx(s.pre, s.mono)} aria-hidden="true">
                  <Tint text={body} />
                  {'\n'}
                </pre>
                <textarea
                  ref={areaRef}
                  className={cx(s.area, s.mono)}
                  aria-label={`Payload for ${eventType}`}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={`${baseId}-json`}
                  value={body}
                  rows={lines.length}
                  wrap="off"
                  spellCheck={false}
                  autoCapitalize="none"
                  autoCorrect="off"
                  onChange={(e) => setBody(e.target.value)}
                  onKeyDown={onEditorKey}
                />
              </div>
            </div>
            <div className={s.editorFoot}>
              <span className={cx(s.valid, error ? s.invalid : false)} id={`${baseId}-json`}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={error ? 'bad' : 'ok'} className={s.validIn} {...fade} transition={reduced ? { duration: 0 } : fade.transition}>
                    {error ? <><CircleAlert size={14} aria-hidden="true" />Invalid JSON on line {error}</> : <><Check size={14} aria-hidden="true" />Valid JSON · {bytes(body)} bytes</>}
                  </motion.span>
                </AnimatePresence>
              </span>
              <button type="button" className={s.format} disabled={Boolean(error)} onClick={format}>Format</button>
            </div>
          </div>

          <div className={s.sendRow}>
            <span className={s.hintKeys}>
              <kbd className={s.kbd}>{mod}</kbd><kbd className={s.kbd}>Enter</kbd> to send
            </span>
            <Button disabled={!canSend && !busy} loading={busy} onClick={send}>Send test event</Button>
          </div>
          <p className={cx(s.srOnly)} id={`${baseId}-status`} role="status" aria-live="polite">{!urlOk ? 'Endpoint must be https, or http on localhost.' : note}</p>
          {!urlOk && <p className={s.urlHint}>Use an https endpoint, or http on localhost.</p>}
        </div>

        <div className={s.response}>
          <ol className={s.timeline} aria-label="Request timeline">
            {nodes.map((state, i) => (
              <li key={i} className={s.tl} data-state={state}>
                <span className={s.tlTop}>
                  <Node state={state} />
                  {i < 2 && (
                    <span className={s.track}>
                      <motion.span className={s.fill} initial={false} animate={{ scaleX: nodes[i + 1] === 'pending' ? 0 : 1 }} transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter }} />
                      {i === 1 && busy && phase === 'sending' && !reduced && <motion.span className={s.dot} initial={{ left: '0%' }} animate={{ left: '100%' }} transition={dotTransition} />}
                    </span>
                  )}
                </span>
                <span className={s.tlTitle}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.span key={labels[i].title} style={{ display: 'block' }} {...fade} transition={reduced ? { duration: 0 } : fade.transition}>{labels[i].title}</motion.span>
                  </AnimatePresence>
                </span>
                <span className={s.tlSub}>{labels[i].sub || '\u00a0'}</span>
              </li>
            ))}
          </ol>

          <div className={s.panel}>
            <div className={s.tabs}>
              <div role="tablist" aria-label="Response details" className={s.tablist}>
                {TABS.map((t) => (
                  <button key={t.id} id={`${baseId}-tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls={`${baseId}-panel`} tabIndex={tab === t.id ? 0 : -1} className={s.tab} onClick={() => setTab(t.id)} onKeyDown={onTabKey}>
                    {t.label}
                    {tab === t.id && <motion.span layoutId={`${baseId}-ink`} className={s.ink} transition={reduced ? { duration: 0 } : transitions.layout} />}
                  </button>
                ))}
              </div>
              <CopyButton value={panelText} iconOnly variant="plain" label={`Copy ${tab}`} disabled={!panelText} />
            </div>
            <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${tab}`} tabIndex={0} className={s.panelBody}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.pre key={`${shown?.id ?? 'none'}-${tab}`} className={cx(s.out, s.mono)} {...fade} transition={reduced ? { duration: 0 } : fade.transition}>
                  {panelText ? (tab === 'body' ? <Tint text={panelText} /> : panelText) : <span className={s.empty}>{busy ? 'Waiting for the response' : 'Send an event to see the response'}</span>}
                </motion.pre>
              </AnimatePresence>
            </div>
          </div>

          <div className={s.deliveries}>
            <div className={s.delHead}>
              <h4 className={s.delTitle}>Recent deliveries</h4>
              {failed > 0 && <span className={s.failed}>{failed} failed</span>}
            </div>
            <ul className={s.delList} aria-label="Recent deliveries">
              <AnimatePresence initial={false}>
                {deliveries.map((d) => {
                  const good = ok(d.response.status)
                  const label = d.response.status ? String(d.response.status) : d.response.timedOut ? 'Timeout' : 'Error'
                  return (
                    <motion.li key={d.id} layout={reduced ? false : 'position'} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.layout} className={s.del} data-selected={d.id === selectedId} data-failed={!good}>
                      <button type="button" className={s.delBtn} aria-current={d.id === selectedId || undefined} onClick={() => { interacted.current = true; setSelectedId(d.id); setLive(null); if (phase === 'done') setPhase('idle') }}>
                        <span className={s.chip} data-ok={good}>
                          {good ? <Check size={12} aria-hidden="true" /> : <X size={12} aria-hidden="true" />}
                          {label}
                        </span>
                        <span className={cx(s.delEvent, s.mono)}>{d.event}</span>
                        <span className={s.delTime}>{d.time}</span>
                        <span className={s.delMs}>{good ? `${d.response.durationMs} ms` : ''}</span>
                      </button>
                      {!good && (
                        <button type="button" className={s.retry} disabled={retrying === d.id || busy} aria-label={`Retry ${d.event} from ${d.time}`} onClick={() => { interacted.current = true; void run({ event: d.event, body: d.request.body, url: d.request.url }, { retry: d }) }}>
                          {retrying === d.id ? <LoaderCircle size={14} className={reduced ? undefined : s.spin} aria-hidden="true" /> : <Fragment><LoaderCircle size={14} aria-hidden="true" style={{ opacity: 0.6 }} /></Fragment>}
                          Retry
                        </button>
                      )}
                    </motion.li>
                  )
                })}
              </AnimatePresence>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
