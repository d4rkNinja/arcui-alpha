'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Copy, Plus, RotateCw, TriangleAlert, X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { duration, easing, stagger } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Collapse, InlineCounter, Swap } from '../../components/kit/kit'
import { ENDPOINTS, STATUS_TEXT, fakeId, formatMs, headersFor, payloadFor, responseBody, type Delivery, type Endpoint } from './webhook-console-data'
import s from './webhook-console.module.css'

const RETRY_MS = Math.round(duration.considered * 1000 * 3)
const AXIS = ['15:00', '21:00', '03:00', '09:00', 'Now']
const pad = (n: number) => String(n).padStart(2, '0')
const barTime = (i: number) => `${pad(Math.floor(15 + i / 2) % 24)}:${i % 2 ? '30' : '00'}`

const failingOf = (e: Endpoint) => e.deliveries.filter((d) => d.code >= 400).length
const rateOf = (e: Endpoint) => (e.events === 0 ? null : Math.floor(((e.events - failingOf(e)) / e.events) * 1000) / 10)

function Json({ text }: { text: string }) {
  const m = /^(\s*)("(?:[^"\\]|\\.)*": )?(.*?)(,?)$/.exec(text)
  if (!m) return <>{text}</>
  const literal = /^(-?\d+(\.\d+)?|true|false|null)$/.test(m[3])
  return <>{m[1]}{m[2]}<span className={literal ? s.tkNum : undefined}>{m[3]}</span>{m[4]}</>
}

function RetryButton({ label, onDone }: { label: string; onDone: () => void }) {
  const [pending, setPending] = useState(false)
  const later = useTimeout()
  return (
    <button
      type="button"
      className={s.btn}
      aria-label={label}
      aria-busy={pending}
      disabled={pending}
      onClick={() => {
        setPending(true)
        later(() => { setPending(false); onDone() }, RETRY_MS)
      }}
    >
      <RotateCw size={14} className={pending ? s.spin : undefined} aria-hidden="true" />
      Retry
    </button>
  )
}

export interface WebhookConsoleProps {
  /** Heading shown at the top. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Sample endpoints, each with its delivery history. */
  endpoints?: Endpoint[]
  /** Called when a retry is requested. The sample simulates the response. */
  onRetry?: (endpointId: string, deliveryId: string) => void
}

/** Endpoints with delivery volume, a delivery history, retries and a payload and headers inspector. Deliveries and retries are simulated. */
export function WebhookConsole({ title = 'Webhooks', description = 'Where Halden sends events as they happen', endpoints = ENDPOINTS, onRetry }: WebhookConsoleProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const settle = useTimeout()
  const [eps, setEps] = useState<Endpoint[]>(endpoints)
  const [epId, setEpId] = useState(endpoints[0]?.id ?? '')
  const [picked, setPicked] = useState<Record<string, string>>({ [endpoints[0]?.id ?? '']: endpoints[0]?.deliveries[1]?.id ?? endpoints[0]?.deliveries[0]?.id ?? '' })
  const [tab, setTab] = useState<'payload' | 'headers'>('payload')
  const [formOpen, setFormOpen] = useState(false)
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)
  const [note, setNote] = useState('')
  const [hover, setHover] = useState<number | null>(null)
  const [tests, setTests] = useState(0)
  const epRefs = useRef<Array<HTMLButtonElement | null>>([])
  const dRefs = useRef<Array<HTMLButtonElement | null>>([])
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])
  const addRef = useRef<HTMLButtonElement>(null)

  const ep = eps.find((e) => e.id === epId) ?? eps[0]
  const pickedId = ep ? picked[ep.id] : undefined
  const sel = ep ? ep.deliveries.find((d) => d.id === pickedId) ?? ep.deliveries[0] : undefined
  const selIndex = ep && sel ? ep.deliveries.indexOf(sel) : -1
  const detailId = `${uid}-detail`
  const inspId = `${uid}-inspector`

  const patch = (id: string, fn: (e: Endpoint) => Endpoint) => setEps((list) => list.map((e) => (e.id === id ? fn(e) : e)))

  const moveFocus = <T extends HTMLElement>(refs: Array<T | null>, current: number, count: number, e: KeyboardEvent, pick: (i: number) => void) => {
    const k = e.key
    const target = k === 'ArrowDown' ? current + 1 : k === 'ArrowUp' ? current - 1 : k === 'Home' ? 0 : k === 'End' ? count - 1 : null
    if (target === null || target < 0 || target >= count) return
    e.preventDefault()
    pick(target)
    refs[target]?.focus()
  }

  const retry = (endpointId: string, d: Delivery) => {
    onRetry?.(endpointId, d.id)
    // A gateway timeout fails once more before it clears, so the failure path is visible.
    const clears = !(d.code === 504 && d.attempt < 2)
    patch(endpointId, (e) => ({
      ...e,
      deliveries: e.deliveries.map((x) => (x.id === d.id ? (clears ? { ...x, code: 200, ms: 138, attempt: x.attempt + 1, resolved: true } : { ...x, attempt: x.attempt + 1, ms: x.ms + 120 }) : x)),
    }))
    setNote(clears ? `Retry of ${d.type} succeeded.` : `Retry of ${d.type} failed again.`)
  }

  const sendTest = () => {
    if (!ep) return
    const n = tests + 1
    setTests(n)
    const fresh: Delivery = { id: fakeId(200 + n), type: 'test.event', code: 200, ms: 84 + n * 7, time: `14:${pad(32 + n)}:${pad((n * 17) % 60)}`, attempt: 1, bar: 47, fresh: true }
    patch(ep.id, (e) => ({ ...e, events: e.events + 1, bars: e.bars.map((v, i) => (i === 47 ? v + 1 : v)), deliveries: [fresh, ...e.deliveries] }))
    setPicked((p) => ({ ...p, [ep.id]: fresh.id }))
    setNote('Test event delivered.')
    settle(() => patch(ep.id, (e) => ({ ...e, deliveries: e.deliveries.map((x) => (x.id === fresh.id ? { ...x, fresh: false } : x)) })), 2400)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return setError('Enter a name for this endpoint.')
    if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(url.trim())) return setError('Enter an https URL, like https://hooks.example.com/halden.')
    const id = `custom-${eps.length}`
    const next: Endpoint = { id, name: name.trim(), url: url.trim().replace(/^https:\/\//, ''), events: 0, addedBy: 'You', addedOn: 'Sep 22, 2026', secret: `whsec_••••${fakeId(eps.length, '').slice(0, 4)}`, api: '2026-08-01', bars: Array.from({ length: 48 }, () => 0), deliveries: [] }
    setEps((list) => [...list, next])
    setEpId(id)
    setName('')
    setUrl('')
    setError('')
    setFormOpen(false)
    setNote(`${next.name} added.`)
    addRef.current?.focus()
  }

  const closeForm = () => {
    setFormOpen(false)
    setError('')
    addRef.current?.focus()
  }

  if (!ep) return null

  const bars = ep.bars
  const max = Math.max(1, ...bars)
  const failedBars = new Set(ep.deliveries.filter((d) => d.code >= 400).map((d) => d.bar))
  const hoverText = hover === null ? null : `${bars[hover]} events at ${barTime(hover)}`
  const payload = sel ? JSON.stringify(payloadFor(sel, selIndex), null, 2).split('\n') : []
  const headers = sel ? headersFor(sel).map(([k, v]) => `${k}: ${v}`) : []
  const lines = tab === 'payload' ? payload : headers
  const spring = reduced ? { duration: 0 } : transitions.layout
  const copy = () => {
    void navigator.clipboard?.writeText(lines.join('\n'))?.catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1600)
  }
  const tabKey = (e: KeyboardEvent, i: number) => {
    const k = e.key
    const next = k === 'ArrowRight' ? (i + 1) % 2 : k === 'ArrowLeft' ? (i + 1) % 2 : k === 'Home' ? 0 : k === 'End' ? 1 : null
    if (next === null) return
    e.preventDefault()
    setTab(next === 0 ? 'payload' : 'headers')
    tabRefs.current[next]?.focus()
  }

  return (
    <section className={s.root} aria-label={title}>
      <header className={s.head}>
        <div>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}>{description}</p>
        </div>
        <button ref={addRef} type="button" className={`${s.btn} ${s.btnSolid}`} aria-expanded={formOpen} aria-controls={`${uid}-form`} onClick={() => (formOpen ? closeForm() : setFormOpen(true))}>
          {formOpen ? <X size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
          {formOpen ? 'Cancel' : 'Add endpoint'}
        </button>
      </header>

      <Collapse open={formOpen} id={`${uid}-form`}>
        <form className={s.form} onSubmit={submit} noValidate onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeForm() } }}>
          <label className={s.field}>Name<input className={s.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Billing events" autoFocus aria-invalid={!!error && !name.trim()} /></label>
          <label className={s.field}>Endpoint URL<input className={s.input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://hooks.example.com/halden" inputMode="url" aria-invalid={!!error && !!name.trim()} /></label>
          <div className={s.formActions}>
            <button type="submit" className={`${s.btn} ${s.btnSolid}`}>Add endpoint</button>
            {error && <p className={s.error} role="alert">{error}</p>}
          </div>
        </form>
      </Collapse>

      <ul className={s.list} aria-label="Endpoints">
        {eps.map((e, i) => {
          const f = failingOf(e)
          const r = rateOf(e)
          const active = e.id === ep.id
          return (
            <li key={e.id}>
              <button
                ref={(node) => { epRefs.current[i] = node }}
                type="button"
                className={s.ep}
                aria-current={active ? 'true' : undefined}
                aria-controls={detailId}
                tabIndex={active ? 0 : -1}
                onClick={() => setEpId(e.id)}
                onKeyDown={(ev) => moveFocus(epRefs.current, i, eps.length, ev, (t) => setEpId(eps[t].id))}
              >
                {active && <motion.span layoutId={`${uid}-ep`} className={s.sel} transition={spring} aria-hidden="true" />}
                <span className={s.epMain}>
                  <span className={s.epName}>{e.name}</span>
                  <span className={s.url}>{e.url}</span>
                </span>
                <span className={s.epSide}>
                  <span className={s.rate}>{r === null ? 'No events' : <InlineCounter value={r} decimals={1} suffix="%" />}</span>
                  <Swap id={f > 0 ? `f${f}` : r === null ? 'new' : 'ok'}>
                    {f > 0 ? <span className={s.status} data-tone="warning"><TriangleAlert size={12} aria-hidden="true" />{f} failing</span>
                      : r === null ? <span className={s.status}>Waiting</span>
                        : <span className={s.status} data-tone="success"><Check size={12} aria-hidden="true" />Healthy</span>}
                  </Swap>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <motion.div key={ep.id} id={detailId} className={s.body} role="region" aria-label={`${ep.name} details`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? { duration: 0 } : { duration: duration.standard, ease: easing.enter }}>
        <div className={s.detailHead}>
          <div className={s.detailTop}>
            <h4 className={s.detailName}>{ep.name}</h4>
            <button type="button" className={s.btn} onClick={sendTest}>Send test event</button>
          </div>
          <p className={s.meta}>
            <img src={v2Avatar(ep.addedBy)} alt="" />
            <span>Added by {ep.addedBy} on {ep.addedOn}</span>
            <span className={s.sep} aria-hidden="true">·</span>
            <span>{ep.secret}</span>
            <span className={s.sep} aria-hidden="true">·</span>
            <span>API {ep.api}</span>
          </p>
        </div>

        <div className={s.volume}>
          <p className={s.summary}>
            <Swap id={hoverText ?? `${ep.events}-${failedBars.size}`}>
              {hoverText ?? <>{ep.events.toLocaleString('en-US')} events{failedBars.size > 0 && <> <span className={s.failDot} aria-hidden="true" /> {failedBars.size} failed</>}</>}
            </Swap>
          </p>
          <div className={s.bars} aria-hidden="true" onPointerLeave={() => setHover(null)}>
            {bars.map((v, i) => {
              const cap = failedBars.has(i)
              return (
                <motion.div key={i} className={s.barCol} data-hover={hover === i || undefined} onPointerEnter={() => setHover(i)} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={reduced ? { duration: 0 } : { ...transitions.spring, delay: i * (stagger.char / 2) }}>
                  <AnimatePresence initial={false}>{cap && <motion.div key="cap" className={s.barFail} exit={{ opacity: 0 }} transition={{ duration: duration.exit }} />}</AnimatePresence>
                  <div className={s.barFill} style={{ height: v === 0 ? '1px' : `calc(${(v / max) * 100}% - ${cap ? 4 : 0}px)` }} />
                </motion.div>
              )
            })}
          </div>
          <div className={s.axisRow} aria-hidden="true">{AXIS.map((a) => <span key={a}>{a}</span>)}</div>
        </div>

        <div className={s.split}>
          <div className={s.deliveries}>
            <h4 className={s.deliveriesTitle}>Recent deliveries</h4>
            {ep.deliveries.length === 0 ? (
              <p className={s.empty}>No deliveries yet. Send a test event to see one here.</p>
            ) : (
              <ul className={s.rows} aria-label="Recent deliveries">
                <AnimatePresence initial={false}>
                  {ep.deliveries.map((d, i) => (
                    <motion.li key={d.id} className={s.dRow} layout={reduced ? false : 'position'} initial={d.fresh && !reduced ? { height: 0, opacity: 0 } : false} animate={{ height: 'auto', opacity: 1 }} transition={reduced ? { duration: 0 } : transitions.collapse}>
                      {d.fresh && !reduced && <motion.span className={s.flash} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: duration.considered * 4, ease: easing.standard }} aria-hidden="true" />}
                      <button
                        ref={(node) => { dRefs.current[i] = node }}
                        type="button"
                        className={s.dBtn}
                        aria-current={sel?.id === d.id ? 'true' : undefined}
                        aria-controls={inspId}
                        tabIndex={sel?.id === d.id ? 0 : -1}
                        onClick={() => setPicked((p) => ({ ...p, [ep.id]: d.id }))}
                        onKeyDown={(ev) => moveFocus(dRefs.current, i, ep.deliveries.length, ev, (t) => setPicked((p) => ({ ...p, [ep.id]: ep.deliveries[t].id })))}
                      >
                        {sel?.id === d.id && <motion.span layoutId={`${uid}-d`} className={s.dSel} transition={spring} aria-hidden="true" />}
                        <span className={s.code} data-fail={d.code >= 400 || undefined}>{d.code}</span>
                        <span className={s.type}>{d.type}</span>
                        <span className={s.dur}>{formatMs(d.ms)}</span>
                        <span className={s.time}>{d.time}</span>
                      </button>
                      <span className={s.retryWrap}>
                        {d.code >= 400 ? <RetryButton label={`Retry ${d.type} delivery`} onDone={() => retry(ep.id, d)} />
                          : d.resolved ? <span className={s.status} data-tone="success"><Check size={12} aria-hidden="true" />Resolved</span> : null}
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            )}
          </div>

          {sel && (
            <div id={inspId} className={s.inspector} role="region" aria-label="Delivery inspector">
              <div className={s.inspTop}>
                <div>
                  <p className={s.inspType}>{sel.type}</p>
                  <p className={s.inspId}>{sel.id}, attempt {sel.attempt}</p>
                </div>
                <button type="button" className={s.btn} onClick={copy}>
                  <Swap id={copied ? 'copied' : 'copy'}>{copied ? <><Check size={14} aria-hidden="true" /> Copied</> : <><Copy size={14} aria-hidden="true" /> Copy</>}</Swap>
                </button>
              </div>
              <p className={s.response}>
                <span>Response</span>
                <span className={s.code} data-fail={sel.code >= 400 || undefined}>{sel.code}</span>
                <span>{STATUS_TEXT[sel.code] ?? 'Response'} in {formatMs(sel.ms)}</span>
              </p>
              <p className={s.body500}>{responseBody(sel.code)}</p>
              <div className={s.tabs} role="tablist" aria-label="Delivery details">
                {(['payload', 'headers'] as const).map((t, i) => (
                  <button key={t} ref={(node) => { tabRefs.current[i] = node }} id={`${uid}-tab-${t}`} type="button" role="tab" className={s.tab} aria-selected={tab === t} aria-controls={`${uid}-panel`} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)} onKeyDown={(e) => tabKey(e, i)}>
                    {tab === t && <motion.span layoutId={`${uid}-tab`} className={s.tabPill} transition={spring} aria-hidden="true" />}
                    <span className={s.tabLabel}>{t === 'payload' ? 'Payload' : 'Headers'}</span>
                  </button>
                ))}
              </div>
              <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${tab}`} tabIndex={0} className={s.codeBlock}>
                {lines.map((line, i) => (
                  <div key={`${tab}-${i}`} className={s.line}><span className={s.ln} aria-hidden="true">{i + 1}</span><span>{tab === 'payload' ? <Json text={line} /> : line}</span></div>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
      <span className={s.sr} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
