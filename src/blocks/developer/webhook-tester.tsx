'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Check, CircleAlert, Eye, EyeOff, LoaderCircle, RotateCw, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { fade, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { idleDock, tallyMark } from './webhook-tester-art'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { Select } from '../../components/inputs/select/select'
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
  { type: 'load.rejected', payload: { ref: 'ev-4412', sent_at: '2026-11-17T08:41:10Z', sandbox: true, data: { load: 'LD-5026', reason: 'seal_broken', cases: 14, inspector: { badge: 'QA-07' } } } },
  { type: 'pickup.booked', payload: { ref: 'ev-4413', sent_at: '2026-11-17T08:43:55Z', sandbox: true, data: { agency: 'Eastgate Community Kitchen', slot: '2026-11-19T14:30', pallets: 4, dock: 2 } } },
  { type: 'pallet.received', payload: { ref: 'ev-4414', sent_at: '2026-11-17T08:46:02Z', sandbox: true, data: { pallet: 'PL-31590', donor: 'Alder Street Grocers', cases: 36, weight_kg: 248, chilled: true, bay: 'C-03' } } },
  { type: 'coldroom.temp_high', payload: { ref: 'ev-4415', sent_at: '2026-11-17T08:49:37Z', sandbox: true, data: { room: 'Cold room 1', celsius: 6.1, limit: 4, minutes_over: 26 } } },
  { type: 'donation.logged', payload: { ref: 'ev-4416', sent_at: '2026-11-17T08:52:20Z', sandbox: true, data: { donor: 'Birchfield Orchard Co-op', item: 'pears', weight_kg: 410, pickup: 'donor_drop' } } },
]

const SAMPLE_SECRET = 'dockkey_2Wn6RtBq9XcJ4mHy5LsE'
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
const TABS: { id: Tab; label: string }[] = [{ id: 'body', label: 'Reply' }, { id: 'headers', label: 'Reply headers' }, { id: 'request', label: 'Sent request' }]
type NodeState = 'pending' | 'active' | 'done' | 'failed'

function Node({ state }: { state: NodeState }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.node} data-state={state}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={state} style={{ display: 'grid', placeItems: 'center' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }}>
          {state === 'done' ? <Check size={iconSize.md} aria-hidden="true" /> : state === 'failed' ? <X size={iconSize.md} aria-hidden="true" /> : state === 'active' ? <LoaderCircle size={iconSize.md} className={reduced ? undefined : s.spin} aria-hidden="true" /> : <span className={s.hollow} />}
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
  /** Event types in the list, each with its starting payload. */
  events?: WebhookEvent[]
  /** Event chosen on first render. */
  defaultEvent?: string
  /** The endpoint's signing secret, shown masked. The body is signed in the browser as HMAC SHA-256. */
  secret?: string
  /** Deliveries in the log on first render, newest first. The first one is selected. */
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

const tallySource = <span className={s.mark} aria-hidden="true" dangerouslySetInnerHTML={{ __html: tallyMark }} />

/** Rehearse a stock event against your own endpoint. Pick an event from the dropdown, edit its JSON, fire it signed from the header, follow it on the status banner, then read the reply through a side index. Failed rows in the log can be sent again. Simulated unless onSend is passed. */
export function WebhookTester({ defaultEndpoint = 'https://intake.northquay-foodbank.example/hooks/dock', onEndpointChange, events = sampleEvents, defaultEvent, secret = SAMPLE_SECRET, defaultDeliveries, onSend, onRetry, source = { name: 'Tallyhouse', mark: tallySource }, signatureHeader = 'x-tally-signature', autoPlay, className }: WebhookTesterProps) {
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
          sampleDelivery('d4', 'pickup.booked', '09:03:51', { status: 201, durationMs: 73, headers: { 'content-type': 'application/json', 'x-request-id': 'req_Lm4xPw' }, body: '{\n  "stored": true\n}' }, signatureHeader, defaultEndpoint),
          sampleDelivery('d3', 'coldroom.temp_high', '08:47:28', { status: 0, durationMs: 8000, error: 'No reply after 8 s', timedOut: true }, signatureHeader, defaultEndpoint),
          sampleDelivery('d2', 'load.rejected', '08:12:05', { status: 503, durationMs: 418, headers: { 'content-type': 'application/json' }, body: '{\n  "error": "queue_full"\n}' }, signatureHeader, defaultEndpoint),
          sampleDelivery('d1', 'donation.logged', '07:39:33', { status: 202, durationMs: 129, headers: { 'content-type': 'application/json', 'x-request-id': 'req_Vd7hQs' }, body: '{\n  "stored": true\n}' }, signatureHeader, defaultEndpoint),
        ]
      : []),
  )
  const [selectedId, setSelectedId] = useState<string | null>(() => defaultDeliveries?.[0]?.id ?? (sampleEvents === events ? 'd4' : null))
  const [phase, setPhase] = useState<RunPhase>('idle')
  const [live, setLive] = useState<WebhookDelivery | null>(null)
  const [retrying, setRetrying] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('body')
  const [mod, setMod] = useState('Control')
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
  const masked = `${secret.startsWith('dockkey_') ? 'dockkey_' : ''}${'•'.repeat(20)}`

  const finish = useCallback(
    (delivery: WebhookDelivery, replaceId?: string) => {
      setDeliveries((list) => (replaceId ? list.map((d) => (d.id === replaceId ? delivery : d)) : [delivery, ...list]))
      setSelectedId(delivery.id)
      setLive(delivery)
      setPhase('done')
      setTab('body')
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
        setLive(null)
        setNote(`Signing ${source_.event}`)
      } else {
        setRetrying(mode.retry.id)
        setNote(`Sending ${source_.event} again`)
      }
      try {
        const hex = await sign(secret, timestamp, source_.body)
        const signature = `t=${timestamp},v1=${hex}`
        const request: WebhookTestRequest = { url: source_.url, event: source_.event, body: source_.body, timestamp, signature, headers: { 'content-type': 'application/json', [signatureHeader]: signature } }
        if (mode === 'send') {
          await wait(signal, reduced ? 0 : 450)
          setPhase('sending')
          setNote('On its way, waiting for the reply')
        }
        let response: WebhookTestResponse
        try {
          if (mode !== 'send' && onRetry) response = await onRetry(mode.retry, signal)
          else if (onSend) response = await onSend(request, signal)
          else {
            await wait(signal, reduced ? 0 : 900)
            response = { status: 202, durationMs: mode === 'send' ? 97 : 118, headers: { 'content-type': 'application/json', 'x-request-id': 'req_Qa2nTz' }, body: '{\n  "stored": true\n}' }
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
    setNote('Payload reformatted')
  }
  const pickEvent = (type: string) => {
    interacted.current = true
    setEventType(type)
    setBody(payloadText(events.find((e) => e.type === type)))
  }
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex((t) => t.id === tab)
    const down = e.key === 'ArrowDown' || e.key === 'ArrowRight'
    const up = e.key === 'ArrowUp' || e.key === 'ArrowLeft'
    const next = down ? (i + 1) % TABS.length : up ? (i + TABS.length - 1) % TABS.length : e.key === 'Home' ? 0 : e.key === 'End' ? TABS.length - 1 : -1
    if (next < 0) return
    e.preventDefault()
    setTab(TABS[next].id)
    window.requestAnimationFrame(() => document.getElementById(`${baseId}-tab-${TABS[next].id}`)?.focus())
  }

  // Status banner: live run while sending, otherwise the selected delivery.
  const shown = busy ? null : phase === 'done' && live ? live : selected
  const resp = shown?.response
  const bannerState: NodeState = busy ? 'active' : shown ? (ok(shown.response.status) ? 'done' : 'failed') : 'pending'
  const banner = busy
    ? phase === 'signing' ? { title: 'Signing the payload', sub: 'HMAC SHA-256 with your key' } : { title: 'Waiting for a reply', sub: 'The event has left for the target URL' }
    : resp
      ? resp.status
        ? { title: `${resp.status} ${statusText[resp.status] ?? ''}`.trim(), sub: `${shown?.event ?? ''} answered in ${resp.durationMs} ms` }
        : { title: resp.timedOut ? 'Gave up waiting' : 'No reply', sub: resp.error ?? '' }
      : { title: 'Nothing sent yet', sub: 'Fire an event to read the reply here' }
  const barScale = busy ? (phase === 'signing' ? 0.3 : 0.7) : shown ? 1 : 0

  const panelText = !shown
    ? ''
    : tab === 'body' ? (shown.response.body ? pretty(shown.response.body) : shown.response.error ?? '')
    : tab === 'headers' ? Object.entries(shown.response.headers ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n')
    : `POST ${shown.request.url}\n${Object.entries(shown.request.headers).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${shown.request.body}`
  const tabLabel = TABS.find((t) => t.id === tab)?.label ?? ''

  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-label="Dock event rehearsal" onPointerDownCapture={() => { interacted.current = true }} onKeyDownCapture={() => { interacted.current = true }}>
      <header className={s.header}>
        <div className={s.headText}>
          <h3 className={s.title}>Rehearse a stock event</h3>
          <p className={s.sub}>Signed test events from {source.mark}{source.name}</p>
        </div>
        <Button disabled={!canSend && !busy} loading={busy} onClick={send}>Fire signed event</Button>
      </header>

      <div className={s.cols}>
        <div className={s.compose}>
          <dl className={s.fields}>
            <div className={s.field}>
              <dt><label className={s.fieldLabel} htmlFor={`${baseId}-url`}>Target URL</label></dt>
              <dd className={s.fieldBody}>
                <span className={s.method}>Push to</span>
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
              </dd>
            </div>
            <div className={s.field}>
              <dt><span className={s.fieldLabel} id={`${baseId}-secret-label`}>Signing key</span></dt>
              <dd className={s.fieldBody}>
                <span className={cx(s.secret, s.mono)} aria-labelledby={`${baseId}-secret-label`}>
                  {revealed ? secret : <><span aria-hidden="true">{masked}</span><span className={s.srOnly}>Signing key hidden</span></>}
                </span>
                <Button type="button" variant="ghost" size="sm" iconOnly className={s.iconBtn} aria-pressed={revealed} aria-label={revealed ? 'Hide signing key' : 'Show signing key'} onClick={() => setRevealed((v) => !v)}>
                  {revealed ? <EyeOff size={iconSize.md} aria-hidden="true" /> : <Eye size={iconSize.md} aria-hidden="true" />}
                </Button>
                <CopyButton value={secret} iconOnly variant="plain" label="Copy signing key" onCopied={() => { setSecretCopied(true); copyT(() => setSecretCopied(false), 1600) }} />
                <span className={s.srOnly} role="status">{secretCopied ? 'Signing key copied' : ''}</span>
              </dd>
            </div>
          </dl>

          <div className={s.events}>
            <Select id={`${baseId}-event`} label="Stock event" className={s.mono} value={eventType} onValueChange={(next) => pickEvent(next as typeof eventType)} options={events.map((e) => ({ value: e.type, label: e.type }))} />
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
                  <motion.span key={error ? 'bad' : 'ok'} className={s.validIn} {...fade} transition={reduced ? transitions.instant : fade.transition}>
                    {error ? <><CircleAlert size={iconSize.sm} aria-hidden="true" />Line {error} does not parse</> : <><Check size={iconSize.sm} aria-hidden="true" />Payload parses cleanly ({bytes(body)} bytes)</>}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className={s.hintKeys}>
                Fire with <kbd className={s.kbd}>{mod}</kbd><kbd className={s.kbd}>Return</kbd>
              </span>
              <Button type="button" variant="ghost" size="xs" className={s.format} disabled={Boolean(error)} onClick={format}>Reformat</Button>
            </div>
          </div>
          <p className={s.srOnly} id={`${baseId}-status`} role="status" aria-live="polite">{!urlOk ? 'The endpoint must be https, or http on localhost.' : note}</p>
          {!urlOk && <p className={s.urlHint}>Use an https address, or http on localhost.</p>}
        </div>

        <div className={s.result}>
          <div className={s.banner} data-state={bannerState} role="group" aria-label="Delivery status">
            <Node state={bannerState} />
            <span className={s.bannerText}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={banner.title} className={s.bannerTitle} {...fade} transition={reduced ? transitions.instant : fade.transition}>{banner.title}</motion.span>
              </AnimatePresence>
              <span className={s.bannerSub}>{banner.sub || '\u00a0'}</span>
            </span>
            <span className={s.bar} aria-hidden="true">
              <motion.span className={s.barFill} initial={false} animate={{ scaleX: barScale }} transition={reduced ? transitions.instant : { duration: duration.considered, ease: easing.enter }} />
            </span>
          </div>

          <div className={s.viewer}>
            <div role="tablist" aria-label="Reply details" aria-orientation="vertical" className={s.index}>
              <ElasticIndicator selector='[aria-selected="true"]' className={s.ink} />
              {TABS.map((t) => (
                <button key={t.id} id={`${baseId}-tab-${t.id}`} type="button" role="tab" aria-selected={tab === t.id} aria-controls={`${baseId}-panel`} tabIndex={tab === t.id ? 0 : -1} className={s.tab} onClick={() => setTab(t.id)} onKeyDown={onTabKey}>
                  {t.label}
                </button>
              ))}
            </div>
            <div id={`${baseId}-panel`} role="tabpanel" aria-labelledby={`${baseId}-tab-${tab}`} tabIndex={0} className={s.panelBody}>
              <span className={s.copy}><CopyButton value={panelText} iconOnly variant="plain" label={`Copy ${tabLabel.toLowerCase()}`} disabled={!panelText} /></span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.pre key={`${shown?.id ?? 'none'}-${tab}`} className={cx(s.out, s.mono)} {...fade} transition={reduced ? transitions.instant : fade.transition}>
                  {panelText ? (tab === 'body' ? <Tint text={panelText} /> : panelText) : (
                    <span className={s.empty}>
                      <span className={s.idle} aria-hidden="true" dangerouslySetInnerHTML={{ __html: idleDock }} />
                      {busy ? 'Waiting for the reply' : 'Send an event to see the reply'}
                    </span>
                  )}
                </motion.pre>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>

      <div className={s.log}>
        <div className={s.logHead}>
          <h4 className={s.logTitle}>Delivery log</h4>
          {failed > 0 && <span className={s.failed}>{failed} did not go through</span>}
        </div>
        <table className={s.table}>
          <caption className={s.srOnly}>Latest dispatches</caption>
          <thead>
            <tr>
              <th scope="col" className={s.colStatus}>Result</th>
              <th scope="col">Event</th>
              <th scope="col" className={s.colTime}>Time</th>
              <th scope="col" className={s.colMs}>Took</th>
              <th scope="col" className={s.colAct}><span className={s.srOnly}>Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <AnimatePresence initial={false}>
              {deliveries.map((d) => {
                const good = ok(d.response.status)
                const label = d.response.status ? String(d.response.status) : d.response.timedOut ? 'No answer' : 'Error'
                return (
                  <motion.tr key={d.id} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.layout} className={s.del} data-selected={d.id === selectedId} data-failed={!good}>
                    <td>
                      <span className={s.chip} data-ok={good}>
                        {good ? <Check size={iconSize.xs} aria-hidden="true" /> : <X size={iconSize.xs} aria-hidden="true" />}
                        {label}
                      </span>
                    </td>
                    <td className={s.cellEvent}>
                      <button type="button" className={cx(s.delBtn, s.mono)} aria-current={d.id === selectedId || undefined} onClick={() => { interacted.current = true; setSelectedId(d.id); setLive(null); if (phase === 'done') setPhase('idle') }}>{d.event}</button>
                    </td>
                    <td className={cx(s.num, s.colTime)}>{d.time}</td>
                    <td className={cx(s.num, s.colMs)}>{good ? `${d.response.durationMs} ms` : ''}</td>
                    <td className={s.colAct}>
                      {!good && (
                        <Button type="button" variant="secondary" size="xs" className={s.retry} disabled={retrying === d.id || busy} aria-label={`Retry ${d.event} from ${d.time}`} onClick={() => { interacted.current = true; void run({ event: d.event, body: d.request.body, url: d.request.url }, { retry: d }) }}>
                          {retrying === d.id ? <LoaderCircle size={iconSize.sm} className={reduced ? undefined : s.spin} aria-hidden="true" /> : <RotateCw size={iconSize.sm} aria-hidden="true" />}
                          Retry
                        </Button>
                      )}
                    </td>
                  </motion.tr>
                )
              })}
            </AnimatePresence>
          </tbody>
        </table>
        {deliveries.length === 0 && <p className={s.noRows}>Nothing has been sent yet.</p>}
      </div>
    </section>
  )
}
