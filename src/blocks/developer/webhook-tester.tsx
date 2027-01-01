'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, CircleAlert, Eye, EyeOff, LoaderCircle, RotateCw, Send, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Badge } from '../../components/data-display/badge/badge'
import { CodeBlock } from '../../components/data-display/code-block/code-block'
import { Kbd } from '../../components/data-display/kbd/kbd'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { Select } from '../../components/inputs/select/select'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { sourceMark } from './webhook-tester-art'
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
  { type: 'invoice.paid', payload: { id: 'evt_8QhT2sKZ3v', type: 'invoice.paid', livemode: false, data: { invoice: 'INV-26-2204', customer: 'cus_Rk4b7Tz', amount_cents: 4800, currency: 'usd' } } },
  { type: 'payment.failed', payload: { id: 'evt_8QhT3mWq1x', type: 'payment.failed', livemode: false, data: { invoice: 'INV-26-2205', customer: 'cus_Rk4b7Tz', attempt: 2, reason: 'card_declined' } } },
  { type: 'customer.created', payload: { id: 'evt_8QhT4cVn7d', type: 'customer.created', livemode: false, data: { customer: 'cus_P2mZr6L', email: 'priya@northwind.example', plan: 'team' } } },
  { type: 'subscription.canceled', payload: { id: 'evt_8QhT5pLs2f', type: 'subscription.canceled', livemode: false, data: { subscription: 'sub_71Hq', customer: 'cus_P2mZr6L', ends_on: '2026-11-30' } } },
  { type: 'member.invited', payload: { id: 'evt_8QhT6dXa9k', type: 'member.invited', livemode: false, data: { email: 'jonas@northwind.example', role: 'editor', seats_used: 9 } } },
]

const SAMPLE_SECRET = 'whsec_2Wn6RtBq9XcJ4mHy5LsE'
const statusText: Record<number, string> = { 200: 'OK', 201: 'Created', 202: 'Accepted', 204: 'No Content', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 429: 'Too Many Requests', 500: 'Server Error', 502: 'Bad Gateway', 503: 'Unavailable' }
const ok = (status: number) => status >= 200 && status < 300
const payloadText = (e: WebhookEvent | undefined) => (e ? (typeof e.payload === 'string' ? e.payload : JSON.stringify(e.payload, null, 2)) : '{}')
const bytes = (text: string) => new TextEncoder().encode(text).length

function sampleDelivery(id: string, event: string, time: string, response: WebhookTestResponse, signatureHeader: string, url: string): WebhookDelivery {
  const found = sampleEvents.find((e) => e.type === event)
  const timestamp = 1794904870
  const body = payloadText(found)
  const signature = `t=${timestamp},v1=e90b3d7c15a84f26b0c9a1d5873e4f62a7b0c8d19e53f46a2b87d0c1e9f5a374`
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
    // Some engines name no position, so no line is claimed.
    return -1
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
type StepState = 'pending' | 'active' | 'done' | 'failed'

/** Signed, sent, answered. The line into each step fills as the event gets there. */
function Trail({ steps }: { steps: { title: string; detail: string; state: StepState }[] }) {
  const reduced = useReducedMotion()
  return (
    <ol className={s.trail}>
      {steps.map((step, i) => (
        <li key={i} className={s.step} data-state={step.state}>
          <span className={s.track} aria-hidden="true">
            <span className={s.node}>
              {step.state === 'done' ? <Check size={iconSize.sm} /> : step.state === 'failed' ? <X size={iconSize.sm} /> : step.state === 'active' ? <LoaderCircle size={iconSize.sm} className={reduced ? undefined : s.spin} /> : null}
            </span>
            {i < steps.length - 1 && (
              <span className={s.line}>
                <motion.span className={s.lineFill} initial={false} animate={{ scaleX: step.state === 'done' ? 1 : 0 }} transition={reduced ? transitions.instant : transitions.spring} />
              </span>
            )}
          </span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={step.title} className={s.stepTitle} {...fade} transition={reduced ? transitions.instant : fade.transition}>{step.title}</motion.span>
          </AnimatePresence>
          <span className={s.stepDetail}>{step.detail}</span>
        </li>
      ))}
    </ol>
  )
}

export interface WebhookTesterProps {
  /** Endpoint the test events go to. https is required, except http on localhost. */
  defaultEndpoint?: string
  /** Called as the endpoint field is edited. */
  onEndpointChange?: (url: string) => void
  /** Event types in the list, each with its starting payload. */
  events?: WebhookEvent[]
  /** Event chosen on first render. */
  defaultEvent?: string
  /** The endpoint's signing secret, shown masked. The body is signed in the browser as HMAC SHA-256. */
  secret?: string
  /** Deliveries in the list on first render, newest first. The first one is selected. */
  defaultDeliveries?: WebhookDelivery[]
  /** Sends the signed test event, usually through your backend. Without it every delivery is simulated. */
  onSend?: (request: WebhookTestRequest, signal: AbortSignal) => Promise<WebhookTestResponse>
  /** Sends a failed delivery again with a fresh timestamp and signature. Defaults to onSend. */
  onRetry?: (delivery: WebhookDelivery, signal: AbortSignal) => Promise<WebhookTestResponse>
  /** Who sends the events. */
  source?: { name: string; mark: ReactNode }
  /** Name of the request header that carries t=,v1= for the signature. */
  signatureHeader?: string
  /** Sends one event about a second after the card first scrolls into view. */
  autoPlay?: boolean
  /** Extra class on the card. */
  className?: string
}

const defaultSource = <span className={s.mark} aria-hidden="true" dangerouslySetInnerHTML={{ __html: sourceMark }} />

/** Send a signed test event to an endpoint. Pick an event, edit its JSON, send it, follow it from signed to answered, read the reply and retry failures from the recent list. Simulated unless onSend is passed. */
export function WebhookTester({ defaultEndpoint = 'https://api.acme.example/webhooks', onEndpointChange, events = sampleEvents, defaultEvent, secret = SAMPLE_SECRET, defaultDeliveries, onSend, onRetry, source = { name: 'Northwind', mark: defaultSource }, signatureHeader = 'webhook-signature', autoPlay, className }: WebhookTesterProps) {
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
          sampleDelivery('d4', 'invoice.paid', '14:28:06', { status: 200, durationMs: 184, headers: { 'content-type': 'application/json', 'x-request-id': 'req_Lm4xPw' }, body: '{\n  "received": true\n}' }, signatureHeader, defaultEndpoint),
          sampleDelivery('d3', 'subscription.canceled', '14:11:42', { status: 500, durationMs: 418, headers: { 'content-type': 'application/json' }, body: '{\n  "error": "database_unavailable"\n}' }, signatureHeader, defaultEndpoint),
          sampleDelivery('d2', 'member.invited', '13:57:19', { status: 0, durationMs: 8000, error: 'No reply after 8 s', timedOut: true }, signatureHeader, defaultEndpoint),
          sampleDelivery('d1', 'customer.created', '13:40:33', { status: 200, durationMs: 96, headers: { 'content-type': 'application/json' }, body: '{\n  "received": true\n}' }, signatureHeader, defaultEndpoint),
        ]
      : []),
  )
  const [selectedId, setSelectedId] = useState<string | null>(() => defaultDeliveries?.[0]?.id ?? (sampleEvents === events ? 'd4' : null))
  const [phase, setPhase] = useState<RunPhase>('idle')
  const [retrying, setRetrying] = useState<string | null>(null)
  const [secretCopied, setSecretCopied] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    aborter.current = new AbortController()
    const current = aborter.current
    return () => current.abort()
  }, [])

  const error = useMemo(() => jsonError(body), [body])
  const urlOk = validUrl(url)
  const busy = phase === 'signing' || phase === 'sending'
  const canSend = !error && urlOk && !busy && !retrying
  const lines = body.split('\n')
  const selected = deliveries.find((d) => d.id === selectedId) ?? null
  const failed = deliveries.filter((d) => !ok(d.response.status)).length
  const masked = `${secret.startsWith('whsec_') ? 'whsec_' : ''}${'•'.repeat(16)}`

  const finish = useCallback(
    (delivery: WebhookDelivery, replaceId?: string) => {
      setDeliveries((list) => (replaceId ? list.map((d) => (d.id === replaceId ? delivery : d)) : [delivery, ...list]))
      setSelectedId(delivery.id)
      setPhase('done')
      const r = delivery.response
      setNote(r.status ? `${delivery.event} came back ${r.status} after ${r.durationMs} ms${simulated ? '. Simulated, nothing left this page.' : ''}` : `${delivery.event} failed: ${r.error ?? 'no reply'}`)
    },
    [simulated],
  )

  const run = useCallback(
    async (source_: { event: string; body: string; url: string }, mode: 'send' | { retry: WebhookDelivery }) => {
      const signal = (aborter.current ??= new AbortController()).signal
      const timestamp = Math.floor(Date.now() / 1000)
      if (mode === 'send') {
        setPhase('signing')
        setNote(`Signing ${source_.event}`)
      } else {
        setRetrying(mode.retry.id)
        setSelectedId(mode.retry.id)
        setPhase('sending')
        setNote(`Sending ${source_.event} again`)
      }
      try {
        const hex = await sign(secret, timestamp, source_.body)
        const signature = `t=${timestamp},v1=${hex}`
        const request: WebhookTestRequest = { url: source_.url, event: source_.event, body: source_.body, timestamp, signature, headers: { 'content-type': 'application/json', [signatureHeader]: signature } }
        if (mode === 'send') {
          await wait(signal, reduced ? 0 : 450)
          setPhase('sending')
          setNote('Sent, waiting for the reply')
        }
        let response: WebhookTestResponse
        try {
          if (mode !== 'send' && onRetry) response = await onRetry(mode.retry, signal)
          else if (onSend) response = await onSend(request, signal)
          else {
            await wait(signal, reduced ? 0 : 900)
            response = { status: 200, durationMs: mode === 'send' ? 184 : 132, headers: { 'content-type': 'application/json', 'x-request-id': 'req_Qa2nTz' }, body: '{\n  "received": true\n}' }
          }
        } catch (e) {
          if (signal.aborted) return
          response = { status: 0, durationMs: 0, error: e instanceof Error ? e.message : 'The request failed' }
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
  const choose = (id: string) => {
    interacted.current = true
    setSelectedId(id)
    if (phase === 'done') setPhase('idle')
  }

  const shown = busy ? null : selected
  const resp = shown?.response
  const good = resp ? ok(resp.status) : false
  const answer = !resp
    ? { title: busy ? 'Waiting' : 'Reply', detail: busy ? 'For your endpoint' : 'Not sent yet' }
    : resp.status
      ? { title: `${resp.status} ${statusText[resp.status] ?? ''}`.trim(), detail: `${resp.durationMs} ms` }
      : { title: resp.timedOut ? 'Timed out' : 'No reply', detail: resp.error ?? '' }
  const steps: { title: string; detail: string; state: StepState }[] = [
    { title: phase === 'signing' ? 'Signing' : 'Signed', detail: 'HMAC SHA-256', state: phase === 'signing' ? 'active' : busy || shown ? 'done' : 'pending' },
    { title: phase === 'sending' ? 'Sending' : 'Sent', detail: 'POST', state: phase === 'sending' ? 'active' : shown ? 'done' : 'pending' },
    { ...answer, state: shown ? (good ? 'done' : 'failed') : 'pending' },
  ]

  const replyTabs = shown
    ? [
        { label: 'Body', language: 'json', code: shown.response.body ? pretty(shown.response.body) : shown.response.error ?? '' },
        { label: 'Headers', language: 'http', code: Object.entries(shown.response.headers ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n') || 'No headers came back' },
        { label: 'Request', language: 'http', code: `POST ${shown.request.url}\n${Object.entries(shown.request.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${shown.request.body}` },
      ]
    : null

  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-label="Webhook tester" onPointerDownCapture={() => { interacted.current = true }} onKeyDownCapture={() => { interacted.current = true }}>
      <header className={s.header}>
        <h2 className={s.title}>Send a test event</h2>
        <p className={s.sub}>{source.mark}Signed by {source.name}{simulated ? '. Delivery is simulated.' : ''}</p>
      </header>

      <div className={s.compose}>
        <div className={s.field}>
          <label className={s.fieldLabel} htmlFor={`${baseId}-url`}>Endpoint URL</label>
          <InputGroup>
            <InputGroupAddon variant="segment">POST</InputGroupAddon>
            <InputGroupInput
              id={`${baseId}-url`}
              className={s.mono}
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
          </InputGroup>
          {!urlOk && <p className={s.urlHint}>Use an https address, or http on localhost.</p>}
        </div>

        <div className={s.pair}>
          <div className={s.field}>
            <Select id={`${baseId}-event`} label="Event" className={s.mono} value={eventType} onValueChange={(next) => pickEvent(next as typeof eventType)} options={events.map((e) => ({ value: e.type, label: e.type }))} />
          </div>
          <div className={s.field}>
            <span className={s.fieldLabel} id={`${baseId}-secret-label`}>Signing secret</span>
            <div className={s.secretBox}>
              <span className={cx(s.secret, s.mono)} aria-labelledby={`${baseId}-secret-label`}>
                {revealed ? secret : <><span aria-hidden="true">{masked}</span><span className={s.srOnly}>Signing secret hidden</span></>}
              </span>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-pressed={revealed} aria-label={revealed ? 'Hide signing secret' : 'Show signing secret'} onClick={() => setRevealed((v) => !v)}>
                {revealed ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}
              </Button>
              <CopyButton value={secret} iconOnly variant="plain" label="Copy signing secret" onCopied={() => { setSecretCopied(true); copyT(() => setSecretCopied(false), 1600) }} />
              <span className={s.srOnly} role="status">{secretCopied ? 'Signing secret copied' : ''}</span>
            </div>
          </div>
        </div>

        <div className={s.editor} data-invalid={error ? true : undefined}>
          <div className={s.scroll}>
            <div className={s.gutter} aria-hidden="true">
              {lines.map((_, i) => <span key={i}>{i + 1}</span>)}
            </div>
            <div className={s.code}>
              <pre className={cx(s.pre, s.mono)} aria-hidden="true">
                <Tint text={body} />
                {'\n'}
              </pre>
              {/* reuse-ok: a transparent layer over the tinted payload; CodeEditor is uncontrolled and takes no invalid state or send key */}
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
                <motion.span key={error ? 'bad' : 'ok'} className={s.validIn} {...fade} transition={reduced ? transitions.instant : fade.transition}>
                  {error ? <><CircleAlert size={iconSize.sm} aria-hidden="true" />{error > 0 ? `Line ${error} does not parse` : 'Not valid JSON'}</> : <><Check size={iconSize.sm} aria-hidden="true" />Valid JSON, {bytes(body)} bytes</>}
                </motion.span>
              </AnimatePresence>
            </span>
            <Button type="button" variant="ghost" size="xs" disabled={Boolean(error)} onClick={format}>Format</Button>
          </div>
        </div>

        <div className={s.sendRow}>
          <span className={s.hintKeys}><Kbd keys="mod+enter" size="sm" /> to send</span>
          <Button className={s.send} disabled={!canSend && !busy} loading={busy && !retrying} onClick={send}>
            <Send size={iconSize.sm} aria-hidden="true" /> Send test event
          </Button>
        </div>
        <p className={s.srOnly} id={`${baseId}-status`} role="status" aria-live="polite">{!urlOk ? 'The endpoint must be https, or http on localhost.' : note}</p>
      </div>

      <div className={s.result} role="group" aria-label="Delivery status">
        <Trail steps={steps} />
        {replyTabs ? (
          <CodeBlock key={shown?.id} maxLines={8} tabs={replyTabs} />
        ) : (
          <p className={s.empty}>{busy ? 'Waiting for the reply' : 'Send an event to read the reply here.'}</p>
        )}
      </div>

      <div className={s.log}>
        <div className={s.logHead}>
          <h3 className={s.logTitle}>Recent deliveries</h3>
          {failed > 0 && <span className={s.failed}>{failed} failed</span>}
        </div>
        {deliveries.length === 0 ? (
          <p className={s.empty}>Nothing has been sent yet.</p>
        ) : (
          <ul className={s.rows}>
            <GlideHighlight hover="li" className={s.glide} />
            <ElasticIndicator selector="[data-selected]" className={s.picked} />
            <AnimatePresence initial={false}>
              {deliveries.map((d) => (
                <motion.li key={d.id} className={s.item} data-selected={d.id === selectedId || undefined} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
                  {/* reuse-ok: status, event, time and latency are one row hit area */}
                  <button type="button" className={s.row} aria-current={d.id === selectedId || undefined} onClick={() => choose(d.id)}>
                    <span className={s.status}><Badge size="sm" tone={ok(d.response.status) ? 'success' : 'danger'}>{d.response.status || (d.response.timedOut ? 'Timeout' : 'Error')}</Badge></span>
                    <span className={s.rowText}>
                      <span className={cx(s.rowEvent, s.mono)}>{d.event}</span>
                      <span className={s.rowMeta}>{d.time}{ok(d.response.status) ? ` · ${d.response.durationMs} ms` : ''}</span>
                    </span>
                  </button>
                  {!ok(d.response.status) && (
                    <Button type="button" className={s.retry} variant="secondary" size="sm" disabled={busy || Boolean(retrying && retrying !== d.id)} loading={retrying === d.id} aria-label={`Retry ${d.event} from ${d.time}`} onClick={() => { interacted.current = true; void run({ event: d.event, body: d.request.body, url: d.request.url }, { retry: d }) }}>
                      <RotateCw size={iconSize.sm} aria-hidden="true" /> <span className={s.retryLabel}>Retry</span>
                    </Button>
                  )}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  )
}

/** Preview starts with its delivery history; sending a new event is an explicit action. */
export function WebhookTesterDemo() {
  return <WebhookTester autoPlay={false} />
}
