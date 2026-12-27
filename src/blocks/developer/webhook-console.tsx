'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Copy, Plus, RotateCw, TriangleAlert, X } from 'lucide-react'
import { useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { iconSize, duration, easing, stagger } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { Collapse, InlineCounter, Swap } from '../../components/kit/kit'
import { ENDPOINTS, STATUS_TEXT, fakeId, formatMs, headersFor, payloadFor, responseBody, type Delivery, type Endpoint } from './webhook-console-data'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { Button } from '../../components/actions/button/button'
import s from './webhook-console.module.css'

const RETRY_MS = Math.round(duration.considered * 1000 * 3)
const AXIS = ['18:00', '00:00', '06:00', '12:00', 'Now']
const HOURS = 24
const pad = (n: number) => String(n).padStart(2, '0')
const hourLabel = (h: number) => `${pad((18 + h) % 24)}:00`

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
    <Button type="button" variant="secondary" size="sm"
      className={s.btn}
      aria-label={label}
      aria-busy={pending}
      disabled={pending}
      onClick={() => {
        setPending(true)
        later(() => { setPending(false); onDone() }, RETRY_MS)
      }}
    >
      <RotateCw size={iconSize.sm} className={pending ? s.spin : undefined} aria-hidden="true" />
      Retry
    </Button>
  )
}

export interface WebhookConsoleProps {
  /** Heading shown in the header band. */
  title?: string
  /** Line under the heading. */
  description?: string
  /** Sample endpoints, each with its delivery history. */
  endpoints?: Endpoint[]
  /** Called when a retry is requested. The sample simulates the response. */
  onRetry?: (endpointId: string, deliveryId: string) => void
}

/** A creamery's event hooks, led by the ledger of recent attempts with an hourly bar chart above it. The destinations and the chosen destination's details sit in a side panel. Attempts open in place to show the body and header lines. Deliveries and retries are simulated. */
export function WebhookConsole({ title = 'Tallowfield event hooks', description = 'Where the dairy floor sends cabinet, order and van news as it happens', endpoints = ENDPOINTS, onRetry }: WebhookConsoleProps) {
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
  const totalFailing = eps.reduce((n, e) => n + failingOf(e), 0)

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
    // A timed out delivery fails once more before it clears, so the failure path is visible.
    const clears = !(d.code === 408 && d.attempt < 2)
    patch(endpointId, (e) => ({
      ...e,
      deliveries: e.deliveries.map((x) => (x.id === d.id ? (clears ? { ...x, code: 200, ms: 96, attempt: x.attempt + 1, resolved: true } : { ...x, attempt: x.attempt + 1, ms: x.ms + 90 }) : x)),
    }))
    setNote(clears ? `The ${d.type} attempt went through on retry.` : `The ${d.type} attempt failed again.`)
  }

  const sendTest = () => {
    if (!ep) return
    const n = tests + 1
    setTests(n)
    const fresh: Delivery = { id: fakeId(300 + n), type: 'test.event', code: 200, ms: 72 + n * 9, time: `17:${pad(44 + (n % 15))}:${pad((n * 13) % 60)}`, attempt: 1, bar: 47, fresh: true }
    patch(ep.id, (e) => ({ ...e, events: e.events + 1, bars: e.bars.map((v, i) => (i === 47 ? v + 1 : v)), deliveries: [fresh, ...e.deliveries] }))
    setPicked((p) => ({ ...p, [ep.id]: fresh.id }))
    setNote('The test event was accepted.')
    settle(() => patch(ep.id, (e) => ({ ...e, deliveries: e.deliveries.map((x) => (x.id === fresh.id ? { ...x, fresh: false } : x)) })), 2400)
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!name.trim()) return setError('Give the destination a name so you can find it later.')
    if (!/^https:\/\/[^\s/]+\.[^\s/]+/.test(url.trim())) return setError('Use an https address, like https://hooks.example.com/tallow.')
    const id = `custom-${eps.length}`
    const next: Endpoint = { id, name: name.trim(), url: url.trim().replace(/^https:\/\//, ''), events: 0, addedBy: 'You', addedOn: 'Oct 14, 2026', secret: `whk_••••${fakeId(eps.length, '').slice(0, 4)}`, api: '2026-09-15', bars: Array.from({ length: 48 }, () => 0), deliveries: [] }
    setEps((list) => [...list, next])
    setEpId(id)
    setName('')
    setUrl('')
    setError('')
    setFormOpen(false)
    setNote(`${next.name} is now listed.`)
    addRef.current?.focus()
  }

  const closeForm = () => {
    setFormOpen(false)
    setError('')
    addRef.current?.focus()
  }

  if (!ep) return null

  const hourly = Array.from({ length: HOURS }, (_, h) => ({ events: (ep.bars[h * 2] ?? 0) + (ep.bars[h * 2 + 1] ?? 0), fails: ep.deliveries.filter((d) => d.code >= 400 && Math.floor(d.bar / 2) === h).length }))
  const max = Math.max(1, ...hourly.map((h) => h.events))
  const failedHours = hourly.filter((h) => h.fails > 0).length
  const hoverText = hover === null ? null : `${hourly[hover].events} events from ${hourLabel(hover)}${hourly[hover].fails ? `, ${hourly[hover].fails} failed` : ''}`
  const payload = sel ? JSON.stringify(payloadFor(sel, selIndex), null, 2).split('\n') : []
  const headers = sel ? headersFor(sel).map(([k, v]) => `${k}: ${v}`) : []
  const lines = tab === 'payload' ? payload : headers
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
  const onHoursKey = (e: KeyboardEvent) => {
    const at = hover ?? HOURS - 1
    const map: Record<string, number> = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: HOURS - 1 }
    if (e.key === 'Escape') { setHover(null); return }
    if (!(e.key in map)) return
    e.preventDefault()
    const n = Math.max(0, Math.min(HOURS - 1, map[e.key]))
    setHover(n)
    setNote(`${hourly[n].events} events from ${hourLabel(n)}${hourly[n].fails ? `, ${hourly[n].fails} failed` : ''}.`)
  }

  return (
    <section className={s.root} data-house aria-label={title}>
      <header className={s.head}>
        <div className={s.headText}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.sub}>{description}</p>
        </div>
        <p className={s.headNote}>
          <Swap id={totalFailing > 0 ? `f${totalFailing}` : 'ok'}>
            {totalFailing > 0 ? <span className={s.status} data-tone="warning"><TriangleAlert size={iconSize.xs} aria-hidden="true" />{totalFailing} attempts need a look</span> : <span className={s.status} data-tone="success"><Check size={iconSize.xs} aria-hidden="true" />Every attempt got through</span>}
          </Swap>
        </p>
      </header>

      <div className={s.layout}>
        <motion.div key={ep.id} id={detailId} className={s.pane} role="region" aria-label={`${ep.name} attempts`} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : { duration: duration.standard, ease: easing.enter }}>
          <div className={s.paneHead}>
            <h4 className={s.detailName}>{ep.name}</h4>
            <Button type="button" variant="secondary" size="sm" className={s.btn} onClick={sendTest}>Send test event</Button>
          </div>

          <div className={s.pulse}>
            <p className={s.summary}>
              <Swap id={hoverText ?? `${ep.events}-${failedHours}`}>
                {hoverText ?? <>{ep.events.toLocaleString('en-US')} events since yesterday evening{failedHours > 0 && <> <span className={s.failDot} aria-hidden="true" /> {failedHours} {failedHours === 1 ? 'hour' : 'hours'} with a failure</>}</>}
              </Swap>
            </p>
            <div className={s.hours} role="group" tabIndex={0} aria-label="Events per hour for the last day. Left and right arrows read each hour." onKeyDown={onHoursKey} onPointerLeave={() => setHover(null)} onBlur={() => setHover(null)}>
              {hourly.map((h, i) => {
                const lvl = h.events === 0 ? 0 : 8 + Math.round((h.events / max) * 92)
                return (
                  <div key={i} className={s.slot} data-hover={hover === i || undefined} aria-hidden="true" onPointerEnter={() => setHover(i)}>
                    <motion.div className={s.col} data-fail={h.fails > 0 || undefined} style={{ '--lvl': `${lvl}%`, transformOrigin: 'bottom' } as CSSProperties} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: i * stagger.char }} />
                  </div>
                )
              })}
            </div>
            <div className={s.axisRow} aria-hidden="true">{AXIS.map((a) => <span key={a}>{a}</span>)}</div>
          </div>

          <div className={s.deliveries}>
            <h4 className={s.deliveriesTitle}>Recent attempts</h4>
            {ep.deliveries.length === 0 ? (
              <p className={s.empty}>Nothing has been sent here yet. Send a test event and it will appear in this list.</p>
            ) : (
              <>
                <div className={s.colHead} aria-hidden="true"><span>At</span><span>Event</span><span>Reply</span><span>Took</span></div>
                <ul className={s.rows} aria-label="Recent attempts">
                  <AnimatePresence initial={false}>
                    {ep.deliveries.map((d, i) => {
                      const isSel = sel?.id === d.id
                      return (
                        <motion.li key={d.id} className={s.dRow} data-selected={isSel || undefined} layout={reduced ? false : 'position'} initial={d.fresh && !reduced ? { height: 0, opacity: 0 } : false} animate={{ height: 'auto', opacity: 1 }} transition={reduced ? transitions.instant : transitions.collapse}>
                          {d.fresh && !reduced && <motion.span className={s.flash} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: duration.considered * 4, ease: easing.standard }} aria-hidden="true" />}
                          <div className={s.dLine}>
                            <button
                              ref={(node) => { dRefs.current[i] = node }}
                              type="button"
                              className={s.dBtn}
                              aria-current={isSel ? 'true' : undefined}
                              aria-controls={isSel ? inspId : undefined}
                              aria-expanded={isSel}
                              tabIndex={isSel ? 0 : -1}
                              onClick={() => setPicked((p) => ({ ...p, [ep.id]: d.id }))}
                              onKeyDown={(ev) => moveFocus(dRefs.current, i, ep.deliveries.length, ev, (t) => setPicked((p) => ({ ...p, [ep.id]: ep.deliveries[t].id })))}
                            >
                              <span className={s.time}>{d.time}</span>
                              <span className={s.type}>{d.type}</span>
                              <span className={s.code} data-fail={d.code >= 400 || undefined}>{d.code}</span>
                              <span className={s.dur}>{formatMs(d.ms)}</span>
                            </button>
                            <span className={s.retryWrap}>
                              {d.code >= 400 ? <RetryButton label={`Retry ${d.type} delivery`} onDone={() => retry(ep.id, d)} />
                                : d.resolved ? <span className={s.status} data-tone="success"><Check size={iconSize.xs} aria-hidden="true" />Cleared</span> : null}
                            </span>
                          </div>
                          {isSel && sel && (
                            <motion.div key={sel.id} id={inspId} className={s.inspector} role="region" aria-label="Attempt inspector" initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} transition={reduced ? transitions.instant : transitions.collapse}>
                              <div className={s.inspBody}>
                                <div className={s.inspTop}>
                                  <div>
                                    <p className={s.inspType}>{sel.type}</p>
                                    <p className={s.inspId}>{sel.id}, try {sel.attempt}</p>
                                  </div>
                                  <Button type="button" variant="secondary" size="sm" className={s.btn} onClick={copy}>
                                    <Swap id={copied ? 'copied' : 'copy'}>{copied ? <><Check size={iconSize.sm} aria-hidden="true" /> Copied</> : <><Copy size={iconSize.sm} aria-hidden="true" /> Copy</>}</Swap>
                                  </Button>
                                </div>
                                <p className={s.response}>
                                  <span>Reply</span>
                                  <span className={s.code} data-fail={sel.code >= 400 || undefined}>{sel.code}</span>
                                  <span>{STATUS_TEXT[sel.code] ?? 'Reply'} after {formatMs(sel.ms)}</span>
                                </p>
                                <p className={s.replyBody}>{responseBody(sel.code)}</p>
                                <div className={s.tabs} role="tablist" aria-label="Attempt details">
                                  <ElasticIndicator selector='[aria-selected="true"]' className={s.tabLine} />
                                  {(['payload', 'headers'] as const).map((t, ti) => (
                                    <button key={t} ref={(node) => { tabRefs.current[ti] = node }} id={`${uid}-tab-${t}`} type="button" role="tab" className={s.tab} aria-selected={tab === t} aria-controls={`${uid}-panel`} tabIndex={tab === t ? 0 : -1} onClick={() => setTab(t)} onKeyDown={(e) => tabKey(e, ti)}>
                                      <span className={s.tabLabel}>{t === 'payload' ? 'Body' : 'Header lines'}</span>
                                    </button>
                                  ))}
                                </div>
                                <div id={`${uid}-panel`} role="tabpanel" aria-labelledby={`${uid}-tab-${tab}`} tabIndex={0} className={s.codeBlock}>
                                  {lines.map((line, li) => (
                                    <div key={`${tab}-${li}`} className={s.line}><span className={s.ln} aria-hidden="true">{li + 1}</span><span>{tab === 'payload' ? <Json text={line} /> : line}</span></div>
                                  ))}
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </motion.li>
                      )
                    })}
                  </AnimatePresence>
                </ul>
              </>
            )}
          </div>
        </motion.div>

        <aside className={s.side} aria-label="Destinations and details">
          <h4 className={s.sideTitle}>Destinations</h4>
          <ul className={s.list} aria-label="Destinations">
            <ElasticIndicator selector='[aria-current="true"]' className={s.sel} />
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
                    <span className={s.epName}>{e.name}</span>
                    <span className={s.url}>{e.url}</span>
                    <span className={s.epMeta}>
                      <span className={s.rate}>{r === null ? 'No events yet' : <><InlineCounter value={r} decimals={1} suffix="%" />&nbsp;got through</>}</span>
                      <Swap id={f > 0 ? `f${f}` : r === null ? 'new' : 'ok'}>
                        {f > 0 ? <span className={s.status} data-tone="warning"><TriangleAlert size={iconSize.xs} aria-hidden="true" />{f} failed</span>
                          : r === null ? <span className={s.status}>Quiet</span>
                            : <span className={s.status} data-tone="success"><Check size={iconSize.xs} aria-hidden="true" />Healthy</span>}
                      </Swap>
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>

          <h4 className={s.sideTitle}>About {ep.name}</h4>
          <dl className={s.meta}>
            <div><dt>Owner</dt><dd><img src={v2Avatar(ep.addedBy)} alt="" />{ep.addedBy}</dd></div>
            <div><dt>Created</dt><dd>{ep.addedOn}</dd></div>
            <div><dt>Secret hint</dt><dd className={s.mono}>{ep.secret}</dd></div>
            <div><dt>Payload version</dt><dd className={s.mono}>{ep.api}</dd></div>
          </dl>

          <div className={s.railFoot}>
            <Button variant="secondary" size="sm" ref={addRef} type="button" className={s.btnWide} aria-expanded={formOpen} aria-controls={`${uid}-form`} onClick={() => (formOpen ? closeForm() : setFormOpen(true))}>
              {formOpen ? <X size={iconSize.sm} aria-hidden="true" /> : <Plus size={iconSize.sm} aria-hidden="true" />}
              {formOpen ? 'Cancel' : 'Register endpoint'}
            </Button>
            <Collapse open={formOpen} id={`${uid}-form`}>
              <form className={s.form} onSubmit={submit} noValidate onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeForm() } }}>
                <label className={s.field}>Name<input className={s.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Cabinet alarms" autoFocus aria-invalid={!!error && !name.trim()} /></label>
                <label className={s.field}>Endpoint URL<input className={s.input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://hooks.example.com/tallow" inputMode="url" aria-invalid={!!error && !!name.trim()} /></label>
                {error && <p className={s.error} role="alert">{error}</p>}
                <Button size="sm" type="submit">Register endpoint</Button>
              </form>
            </Collapse>
          </div>
        </aside>
      </div>
      <span className={s.sr} role="status" aria-live="polite">{note}</span>
    </section>
  )
}
