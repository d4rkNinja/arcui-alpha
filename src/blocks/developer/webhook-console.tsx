'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Plus, RotateCw, Send } from 'lucide-react'
import { Fragment, useId, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge } from '../../components/data-display/badge/badge'
import { CodeBlock } from '../../components/data-display/code-block/code-block'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Input } from '../../components/inputs/input/input'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { duration, iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { ENDPOINTS, STATUS_TEXT, fakeId, formatMs, headersFor, payloadFor, responseBody, type Delivery, type Endpoint } from './webhook-console-data'
import s from './webhook-console.module.css'

const WAIT = Math.round(duration.considered * 1000 * 3)
const HOURS = 24
const hourLabel = (h: number) => `${String((18 + h) % 24).padStart(2, '0')}:00`
const failingOf = (e: Endpoint) => e.deliveries.filter((d) => d.code >= 400).length
const rateOf = (e: Endpoint) => (e.events === 0 ? null : Math.floor(((e.events - failingOf(e)) / e.events) * 1000) / 10)

/** Retry reports its own outcome: spinner, then a drawn tick, or a shake when the attempt fails again. */
function Retry({ delivery, onRetry }: { delivery: Delivery; onRetry: () => void }) {
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const done = delivery.resolved
  return (
    <Button
      type="button"
      size="sm"
      variant="secondary"
      status={done ? 'success' : status}
      successLabel="Delivered"
      errorLabel="Failed"
      aria-label={done || status !== 'idle' ? undefined : `Retry ${delivery.type} delivery`}
      onClick={() => {
        if (done || status !== 'idle') return
        setStatus('loading')
        later(() => {
          // A timed out delivery fails once more before it clears, so the failure path is visible.
          const fails = delivery.code === 408 && delivery.attempt < 2
          onRetry()
          setStatus(fails ? 'error' : 'idle')
          if (fails) later(() => setStatus('idle'), WAIT * 2)
        }, WAIT)
      }}
    >
      <RotateCw size={iconSize.sm} aria-hidden="true" />
      Retry
    </Button>
  )
}

/** Events per hour for the last day. Reads as one slider, so the arrow keys step through the hours. */
function Histogram({ endpoint }: { endpoint: Endpoint }) {
  const [active, setActive] = useState<number | null>(null)
  const hours = Array.from({ length: HOURS }, (_, h) => ({
    events: (endpoint.bars[h * 2] ?? 0) + (endpoint.bars[h * 2 + 1] ?? 0),
    fails: endpoint.deliveries.filter((d) => d.code >= 400 && Math.floor(d.bar / 2) === h).length,
  }))
  const max = Math.max(1, ...hours.map((h) => h.events))
  const at = active ?? HOURS - 1
  const describe = (i: number) => `${hourLabel(i)}: ${hours[i].events} events${hours[i].fails ? `, ${hours[i].fails} failed` : ''}`
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') return setActive(null)
    const next = ({ ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: HOURS - 1 } as Record<string, number>)[e.key]
    if (next === undefined) return
    e.preventDefault()
    setActive(Math.max(0, Math.min(HOURS - 1, next)))
  }
  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    setActive(Math.max(0, Math.min(HOURS - 1, Math.floor(((e.clientX - box.left) / box.width) * HOURS))))
  }
  const failed = failingOf(endpoint)
  return (
    <div className={s.histogram}>
      <p className={s.histogramHead}>
        {active === null ? (
          <>
            <span><strong>{endpoint.events.toLocaleString('en-US')}</strong> events in 24 hours</span>
            {failed > 0 && <span className={s.failed}>{failed} failed</span>}
          </>
        ) : (
          <span>{describe(active)}</span>
        )}
      </p>
      <div
        className={s.bars}
        role="slider"
        tabIndex={0}
        aria-label={`${endpoint.name} events by hour`}
        aria-valuemin={1}
        aria-valuemax={HOURS}
        aria-valuenow={at + 1}
        aria-valuetext={describe(at)}
        onKeyDown={keys}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
      >
        {hours.map((h, i) => (
          <span key={i} className={s.slot} data-active={active === i || undefined} data-fail={h.fails > 0 || undefined} aria-hidden="true">
            <span className={s.column} style={{ height: `${h.events ? 10 + (h.events / max) * 90 : 4}%` }} />
          </span>
        ))}
      </div>
      <p className={s.axis} aria-hidden="true">
        <span>18:00</span>
        <span>00:00</span>
        <span>06:00</span>
        <span>12:00</span>
        <span>Now</span>
      </p>
    </div>
  )
}

export interface WebhookConsoleProps {
  /** Heading at the top of the console. */
  title?: string
  /** One line under the heading. */
  description?: string
  /** Sample endpoints, each with its delivery history. */
  endpoints?: Endpoint[]
  /** Called when a retry is requested. The sample simulates the response. */
  onRetry?: (endpointId: string, deliveryId: string) => void
}

/** Lets an address or event name wrap between its parts instead of mid-word. */
const breakable = (text: string) => text.split(/(?=[@._])|(?<=\/)/).map((part, i) => <Fragment key={i}>{i > 0 && <wbr />}{part}</Fragment>)

/** A webhooks console on one surface: endpoints with their success rate, an hourly event chart, recent deliveries with retry, and a payload and headers inspector. Deliveries and retries are simulated. */
export function WebhookConsole({ title = 'Webhooks', description = 'Sample endpoints. Deliveries and retries are simulated.', endpoints = ENDPOINTS, onRetry }: WebhookConsoleProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [list, setList] = useState<Endpoint[]>(endpoints)
  const [endpointId, setEndpointId] = useState(endpoints[0]?.id ?? '')
  const [picked, setPicked] = useState<Record<string, string>>(() => {
    const first = endpoints[0]
    return first ? { [first.id]: (first.deliveries.find((d) => d.code >= 400) ?? first.deliveries[0])?.id ?? '' } : {}
  })
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [errors, setErrors] = useState<{ name?: string; url?: string }>({})
  const [sending, setSending] = useState<ButtonStatus>('idle')
  const [note, setNote] = useState('')
  const tests = useRef(0)
  const rows = useRef<Array<HTMLButtonElement | null>>([])
  const addButton = useRef<HTMLButtonElement>(null)

  const endpoint = list.find((e) => e.id === endpointId) ?? list[0]
  const selected = endpoint?.deliveries.find((d) => d.id === picked[endpoint.id]) ?? endpoint?.deliveries[0]
  const selectedIndex = endpoint && selected ? endpoint.deliveries.indexOf(selected) : -1

  const patch = (id: string, fn: (e: Endpoint) => Endpoint) => setList((all) => all.map((e) => (e.id === id ? fn(e) : e)))
  const pick = (deliveryId: string) => setPicked((p) => ({ ...p, [endpoint.id]: deliveryId }))

  const retry = (id: string, d: Delivery) => {
    onRetry?.(id, d.id)
    const clears = !(d.code === 408 && d.attempt < 2)
    patch(id, (e) => ({
      ...e,
      deliveries: e.deliveries.map((x) => (x.id !== d.id ? x : clears ? { ...x, code: 200, ms: 96, attempt: x.attempt + 1, resolved: true } : { ...x, attempt: x.attempt + 1 })),
    }))
    setNote(clears ? `${d.type} was delivered on retry.` : `${d.type} failed again.`)
  }

  const sendTest = () => {
    if (sending !== 'idle') return
    const id = endpoint.id
    setSending('loading')
    later(() => {
      const n = ++tests.current
      const fresh: Delivery = { id: fakeId(300 + n), type: 'test.ping', code: 200, ms: 72 + n * 9, time: `17:${44 + (n % 15)}:0${n % 10}`, attempt: 1, bar: 47, fresh: true }
      patch(id, (e) => ({ ...e, events: e.events + 1, bars: e.bars.map((v, i) => (i === 47 ? v + 1 : v)), deliveries: [fresh, ...e.deliveries] }))
      setPicked((p) => ({ ...p, [id]: fresh.id }))
      setSending('success')
      setNote('Test event delivered.')
      later(() => setSending('idle'), WAIT * 2)
    }, WAIT)
  }

  const closeForm = () => {
    setAdding(false)
    setErrors({})
    addButton.current?.focus()
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Give the endpoint a name.'
    if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(url.trim())) next.url = 'Enter an https URL, such as https://example.com/hooks.'
    setErrors(next)
    if (next.name || next.url) return
    const id = `custom-${list.length}`
    const added: Endpoint = { id, name: name.trim(), url: url.trim().replace(/^https:\/\//, ''), events: 0, addedBy: 'you', addedOn: 'today', secret: `whsec_••••${fakeId(list.length, '').slice(0, 4)}`, api: '2026-09-15', bars: Array.from({ length: 48 }, () => 0), deliveries: [] }
    setList((all) => [...all, added])
    setEndpointId(id)
    setName('')
    setUrl('')
    setAdding(false)
    setNote(`${added.name} added.`)
    addButton.current?.focus()
  }

  const move = (e: KeyboardEvent, index: number) => {
    const count = endpoint.deliveries.length
    const next = ({ ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: count - 1 } as Record<string, number>)[e.key]
    if (next === undefined || next < 0 || next >= count) return
    e.preventDefault()
    pick(endpoint.deliveries[next].id)
    rows.current[next]?.focus()
  }

  if (!endpoint) return null

  return (
    <section className={s.page} data-house="" aria-label={title}>
      <header className={s.head}>
        <div className={s.headText}>
          <h2 className={s.title}>{title}</h2>
          <p className={s.sub}>{description}</p>
        </div>
        <Button ref={addButton} type="button" size="sm" aria-expanded={adding} aria-controls={`${uid}-form`} onClick={() => (adding ? closeForm() : setAdding(true))}>
          <Plus size={iconSize.sm} aria-hidden="true" /> Add endpoint
        </Button>
      </header>

      <div id={`${uid}-form`}>
        <AnimatePresence initial={false}>
          {adding && (
            <motion.div key="form" className={s.clip} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
              <form className={s.form} onSubmit={submit} noValidate aria-label="New endpoint" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeForm() } }}>
                <Input label="Name" value={name} autoFocus placeholder="Data warehouse" error={errors.name} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: undefined })) }} />
                <Input label="Endpoint URL" value={url} inputMode="url" placeholder="https://example.com/hooks" error={errors.url} onChange={(e) => { setUrl(e.target.value); setErrors((x) => ({ ...x, url: undefined })) }} />
                <div className={s.formActions}>
                  <Button type="button" size="sm" variant="ghost" onClick={closeForm}>Cancel</Button>
                  <Button type="submit" size="sm" variant="soft">Save endpoint</Button>
                </div>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ul className={s.endpoints} aria-label="Endpoints">
        <ElasticIndicator selector="[data-selected]" className={s.selection} />
        {list.map((e) => {
          const failing = failingOf(e)
          const rate = rateOf(e)
          return (
            <li key={e.id} data-selected={e.id === endpoint.id || undefined}>
              {/* reuse-ok: name, address, rate and health are one hit area under the travelling selection pill */}
              <button type="button" className={s.endpoint} aria-pressed={e.id === endpoint.id} onClick={() => setEndpointId(e.id)}>
                <span className={s.endpointText}>
                  <span className={s.name}>{e.name}</span>
                  <span className={s.url}>{breakable(e.url)}</span>
                </span>
                <span className={s.health}>
                  {rate !== null && (
                    <span className={s.rate}>
                      <AnimatedCounter value={rate} decimals={1} suffix="%" />
                      <span className={s.sr}> delivered</span>
                    </span>
                  )}
                  <Badge size="sm" tone={failing ? 'warning' : rate === null ? 'neutral' : 'success'} dot>
                    {failing ? `${failing} failing` : rate === null ? 'No events' : 'Healthy'}
                  </Badge>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <motion.div key={endpoint.id} className={s.detail} {...fade} initial={reduced ? false : fade.initial}>
        <div className={s.detailHead}>
          <div className={s.headText}>
            <h3 className={s.heading}>{endpoint.name}</h3>
            <p className={s.sub}>Added by {endpoint.addedBy} on {endpoint.addedOn}. Secret {endpoint.secret}, API {endpoint.api}.</p>
          </div>
          <Button type="button" size="sm" variant="secondary" status={sending} successLabel="Delivered" onClick={sendTest}>
            <Send size={iconSize.sm} aria-hidden="true" /> Send test event
          </Button>
        </div>

        <Histogram endpoint={endpoint} />

        {!selected ? (
          <EmptyState size="compact" title="No deliveries yet" description="Send a test event and it will be listed here." />
        ) : (
          <div className={s.split}>
            <div className={s.column1}>
              <h4 className={s.label}>Recent deliveries</h4>
              <ul className={s.deliveries} aria-label="Recent deliveries">
                <GlideHighlight hover="li" className={s.glide} />
                <ElasticIndicator selector="[data-selected]" className={s.picked} />
                <AnimatePresence initial={false}>
                  {endpoint.deliveries.map((d, i) => (
                    <motion.li key={d.id} className={s.delivery} data-selected={d.id === selected.id || undefined} {...collapse} transition={reduced ? transitions.instant : transitions.collapse}>
                      {/* reuse-ok: status, event, time and latency are one row hit area */}
                      <button ref={(node) => { rows.current[i] = node }} type="button" className={s.row} aria-pressed={d.id === selected.id} onClick={() => pick(d.id)} onKeyDown={(e) => move(e, i)}>
                        <Badge size="sm" tone={d.code >= 400 ? 'danger' : 'success'}>{d.code}</Badge>
                        <span className={s.event}>
                          <span className={s.type}>{breakable(d.type)}</span>
                          <span className={s.meta}>{d.time} · {formatMs(d.ms)}</span>
                        </span>
                      </button>
                      {(d.code >= 400 || d.resolved) && <Retry delivery={d} onRetry={() => retry(endpoint.id, d)} />}
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>

            <div className={s.inspector} role="region" aria-label="Delivery inspector">
              <h4 className={s.type}>{breakable(selected.type)}</h4>
              <p className={s.meta}>{selected.id}, attempt {selected.attempt}</p>
              <p className={s.response}>
                <Badge size="sm" tone={selected.code >= 400 ? 'danger' : 'success'}>{selected.code}</Badge>
                <span>{STATUS_TEXT[selected.code] ?? 'Response'} in {formatMs(selected.ms)}</span>
              </p>
              <p className={s.reply}>{responseBody(selected.code)}</p>
              <CodeBlock
                lineNumbers
                maxLines={12}
                tabs={[
                  { label: 'Payload', language: 'json', code: JSON.stringify(payloadFor(selected, selectedIndex), null, 2) },
                  { label: 'Headers', language: 'http', code: headersFor(selected).map(([k, v]) => `${k}: ${v}`).join('\n') },
                ]}
              />
            </div>
          </div>
        )}
      </motion.div>
      <span className={s.sr} role="status">{note}</span>
    </section>
  )
}
