'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, CircleAlert, Clock, Globe, Loader, TriangleAlert, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { InputGroup, InputGroupAddon, InputGroupInput } from '../../components/inputs/input-group/input-group'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { domainEmptyArtSvg, domainHostGlyphSvg } from './domain-verify-art'
import s from './domain-verify.module.css'

export type DomainPhase = 'enter' | 'adding' | 'records' | 'checking' | 'invalid' | 'verified'
export interface DnsRecord {
  id: string
  type: string
  name: string
  value: string
  purpose?: string
}
export interface RecordCheck {
  id: string
  status: 'valid' | 'missing' | 'invalid'
  detail?: string
  /** What the resolver found, shown under an invalid record. */
  found?: string
  /** One sentence on how to fix it. */
  fix?: string
}
export interface VerifyResult {
  records: RecordCheck[]
  regions: { propagated: number; total: number }
}
export interface Certificate {
  issuer: string
  renews: string
}

type RowStatus = 'idle' | 'checking' | 'valid' | 'missing' | 'invalid'
interface RowView {
  status: RowStatus
  found?: string
  fix?: string
}
interface VerifyContext {
  signal: AbortSignal
  attempt: number
  run: number
}

/** Strips protocol, path, port and trailing dots, then lowercases. */
const normalize = (raw: string) =>
  raw
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, '')
    .replace(/[/?#].*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '')
const isDomain = (value: string) => /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(value)

function hash(text: string) {
  let h = 5381
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0
  return h.toString(16).padStart(8, '0')
}

function defaultRecords(domain: string): DnsRecord[] {
  const labels = domain.split('.')
  const apex = labels.length <= 2
  const host = apex ? '@' : labels[0]
  return [
    apex
      ? { id: 'a', type: 'A', name: '@', value: '203.0.113.21', purpose: 'Sends visitors to your sensor dashboard' }
      : { id: 'cname', type: 'CNAME', name: host, value: 'edge.rillwater.app', purpose: 'Sends visitors to your sensor dashboard' },
    { id: 'txt', type: 'TXT', name: `_rillwater.${apex ? labels[0] : host}`, value: `rillwater-verify=${hash(domain)}${hash(domain.split('').reverse().join(''))}`, purpose: 'Shows the domain is yours' },
    { id: 'caa', type: 'CAA', name: host, value: '0 issue "certs.rillwater.app"', purpose: 'Allows Rillwater to issue the certificate' },
  ]
}

const wait = (signal: AbortSignal, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

/** Simulated resolver: the first run finds the relayed address record, later runs find everything valid. */
async function simulatedVerify(records: DnsRecord[], { signal, attempt, run }: VerifyContext): Promise<VerifyResult> {
  await wait(signal, 900)
  const result = (id: string): RecordCheck => {
    const record = records.find((r) => r.id === id)
    const main = id === 'cname' || id === 'a'
    if (run > 1) return { id, status: 'valid' }
    if (id === 'txt') return { id, status: 'valid' }
    if (attempt === 1) return { id, status: 'missing' }
    if (main) return { id, status: 'invalid', found: 'Relayed by your DNS host, resolves to 198.51.100.7', fix: `Turn off the relay for ${record?.name ?? 'this record'}, then check again.` }
    return { id, status: 'valid' }
  }
  const out = records.map((r) => result(r.id))
  const done = run > 1 ? 12 : attempt === 1 ? 4 : 9
  return { records: out, regions: { propagated: done, total: 12 } }
}

function HostMark() {
  return <span className={s.hostMark} aria-hidden="true" dangerouslySetInnerHTML={{ __html: domainHostGlyphSvg }} />
}

function Status({ status }: { status: RowStatus }) {
  const reduced = useReducedMotion()
  const label = { idle: 'Not checked', checking: 'Verifying', valid: 'Matches', missing: 'Not visible yet', invalid: 'Needs a fix' }[status]
  const icon: ReactNode =
    status === 'checking' ? <Loader size={iconSize.sm} className={reduced ? undefined : s.spinner} aria-hidden="true" />
    : status === 'valid' ? <Check size={iconSize.sm} aria-hidden="true" />
    : status === 'missing' ? <Clock size={iconSize.sm} aria-hidden="true" />
    : status === 'invalid' ? <TriangleAlert size={iconSize.sm} aria-hidden="true" />
    : null
  return (
    <span className={s.statusCell} data-status={status}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={status} className={s.statusInner} {...fade} transition={reduced ? transitions.instant : fade.transition}>
          {icon}
          {label}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

type RailState = 'todo' | 'active' | 'done'
const railLabels = ['Add the domain', 'Publish the records', 'Issue the certificate']
const railStates = (phase: DomainPhase, issuing: boolean): RailState[] => {
  if (phase === 'enter' || phase === 'adding') return ['active', 'todo', 'todo']
  if (phase === 'verified') return ['done', 'done', 'done']
  return ['done', issuing ? 'done' : 'active', issuing ? 'active' : 'todo']
}

export interface DomainVerifyProps {
  /** Prefilled domain. Protocols, paths, ports and trailing dots are stripped before validation. */
  defaultDomain?: string
  /** Card title. */
  title?: string
  /** One muted line under the title. */
  description?: string
  /** Detected DNS host, shown as "Zone managed by name". Pass null to hide it. */
  provider?: { name: string; mark?: ReactNode } | null
  /** Returns the records the customer must create. Defaults to a CNAME or A record, an ownership TXT and a CAA. */
  getRecords?: (domain: string, signal: AbortSignal) => Promise<DnsRecord[]>
  /** One DNS check. The block polls while any record is missing and stops on all valid or any invalid. */
  verify?: (domain: string, records: DnsRecord[], context: { signal: AbortSignal; attempt: number; run: number }) => Promise<VerifyResult>
  /** Called once every record is valid. */
  issueCertificate?: (domain: string, signal: AbortSignal) => Promise<Certificate>
  /** Milliseconds between checks. Defaults to 800 simulated and 5000 with verify. */
  pollInterval?: number
  /** Plays add, verify, fix and verified by itself. Any pointer or key press inside hands control to the person. */
  autoPlay?: boolean
  /** Called on every phase change. */
  onPhaseChange?: (phase: DomainPhase) => void
  /** Called after the certificate is issued. */
  onVerified?: (domain: string, certificate: Certificate) => void
  /** Called when the domain is removed or Add another starts over. */
  onRemove?: (domain: string) => void
  /** Extra class on the root. */
  className?: string
}

const meadow = { name: 'Meadowdns', mark: <HostMark /> }

/** Point a farm's own address at its sensor dashboard: add a domain, copy the DNS records, watch each one match, then the certificate is issued. Simulated checks unless handlers are passed. */
export function DomainVerify({ defaultDomain = 'climate.brightfen.farm', title = 'Dashboard address', description = 'Open your greenhouse dashboard on your own domain.', provider = meadow, getRecords, verify, issueCertificate, pollInterval, autoPlay, onPhaseChange, onVerified, onRemove, className }: DomainVerifyProps) {
  const simulated = !verify
  const play = autoPlay ?? (!getRecords && !verify && !issueCertificate)
  const interval = pollInterval ?? (verify ? 5000 : 800)
  const reduced = useReducedMotion()
  const later = useTimeout()
  const inputId = useId()
  const cardRef = useRef<HTMLElement>(null)
  const touched = useRef(false)
  const ctrl = useRef<AbortController | null>(null)
  const checkRef = useRef<(domain: string, records: DnsRecord[], run: number, attempt: number) => Promise<void>>(async () => {})

  const seed = play ? defaultRecords(normalize(defaultDomain)) : []
  const [phase, setPhase] = useState<DomainPhase>(play ? 'checking' : 'enter')
  const [draft, setDraft] = useState(defaultDomain)
  const [domain, setDomain] = useState(play ? normalize(defaultDomain) : '')
  const [records, setRecords] = useState<DnsRecord[]>(seed)
  const [rows, setRows] = useState<Record<string, RowView>>(() => Object.fromEntries(seed.map((r) => [r.id, { status: r.id === 'txt' ? 'valid' : 'checking' } as RowView])))
  const [regions, setRegions] = useState<{ propagated: number; total: number } | null>(null)
  const [cert, setCert] = useState<Certificate | null>(null)
  const [issuing, setIssuing] = useState(false)
  const [touchedInput, setTouchedInput] = useState(false)
  const [note, setNote] = useState('')

  const cleanDraft = normalize(draft)
  const valid = isDomain(cleanDraft)
  const showInvalid = touchedInput && draft.trim() !== '' && !valid

  useEffect(() => {
    onPhaseChange?.(phase)
    // Report phase changes only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  useEffect(() => {
    ctrl.current = new AbortController()
    const current = ctrl.current
    return () => current.abort()
  }, [])

  const fresh = () => {
    ctrl.current?.abort()
    ctrl.current = new AbortController()
    return ctrl.current.signal
  }

  const check = useCallback(
    async (dom: string, recs: DnsRecord[], run: number, attempt: number) => {
      const signal = fresh()
      setPhase('checking')
      setRows((prev) => Object.fromEntries(recs.map((r) => [r.id, prev[r.id]?.status === 'valid' ? prev[r.id] : { status: 'checking' as const }])))
      setNote(simulated ? 'Querying records. Simulated, no DNS was queried.' : 'Querying records')
      let result: VerifyResult
      try {
        result = verify ? await verify(dom, recs, { signal, attempt, run }) : await simulatedVerify(recs, { signal, attempt, run })
      } catch {
        if (signal.aborted) return
        setRows((prev) => Object.fromEntries(recs.map((r) => [r.id, prev[r.id]?.status === 'valid' ? prev[r.id] : { status: 'missing' as const }])))
        later(() => void checkRef.current(dom, recs, run, attempt + 1), interval)
        return
      }
      if (signal.aborted) return
      const byId = new Map(result.records.map((r) => [r.id, r]))
      setRows(Object.fromEntries(recs.map((r) => {
        const got = byId.get(r.id)
        return [r.id, got ? { status: got.status, found: got.found, fix: got.fix } : { status: 'missing' }]
      })) as Record<string, RowView>)
      setRegions(result.regions)
      const statuses = recs.map((r) => byId.get(r.id)?.status ?? 'missing')
      if (statuses.includes('invalid')) {
        setPhase('invalid')
        setNote('One record needs a fix')
        if (play && simulated) {
          later(() => {
            if (!touched.current) void checkRef.current(dom, recs, run + 1, 1)
          }, 2600)
        }
        return
      }
      if (statuses.every((x) => x === 'valid')) {
        setIssuing(true)
        setNote('Every record matches. Issuing the certificate')
        try {
          const issued = issueCertificate ? await issueCertificate(dom, signal) : await wait(signal, 900).then(() => ({ issuer: 'Rillwater Certs', renews: 'in 90 days' }))
          if (signal.aborted) return
          setCert(issued)
          setIssuing(false)
          setPhase('verified')
          setNote(`${dom} is live and its certificate is issued`)
          onVerified?.(dom, issued)
        } catch {
          if (signal.aborted) return
          setIssuing(false)
          setPhase('invalid')
          setNote('The certificate could not be issued. Check again to retry.')
        }
        return
      }
      later(() => void checkRef.current(dom, recs, run, attempt + 1), interval)
    },
    // fresh() only touches refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [verify, issueCertificate, interval, play, simulated, later, onVerified],
  )
  useEffect(() => {
    checkRef.current = check
  })

  // Intro: when the block is on screen, the seeded domain starts its first check.
  useEffect(() => {
    if (!play || !cardRef.current) return
    const start = () => void checkRef.current(normalize(defaultDomain), defaultRecords(normalize(defaultDomain)), 1, 1)
    if (typeof IntersectionObserver === 'undefined') {
      start()
      return
    }
    let started = false
    const observer = new IntersectionObserver((entries) => {
      if (!started && entries.some((e) => e.isIntersecting)) {
        started = true
        observer.disconnect()
        start()
      }
    })
    observer.observe(cardRef.current)
    return () => observer.disconnect()
    // Runs once for the first domain.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play])

  const add = async (event?: FormEvent) => {
    event?.preventDefault()
    setTouchedInput(true)
    if (!valid || phase !== 'enter') return
    const dom = cleanDraft
    const signal = fresh()
    setDomain(dom)
    setPhase('adding')
    setNote(`Adding ${dom}`)
    try {
      const recs = getRecords ? await getRecords(dom, signal) : await wait(signal, 600).then(() => defaultRecords(dom))
      if (signal.aborted) return
      setRecords(recs)
      setRows(Object.fromEntries(recs.map((r) => [r.id, { status: 'idle' } as RowView])))
      setRegions(null)
      setCert(null)
      setPhase('records')
      setNote(`${recs.length} DNS records to create. ${simulated ? 'Simulated, no DNS was queried.' : ''}`)
      later(() => void checkRef.current(dom, recs, 1, 1), 700)
    } catch {
      if (signal.aborted) return
      setPhase('enter')
      setNote('Could not fetch the DNS records. Try again.')
    }
  }

  const remove = (clear: boolean) => {
    touched.current = true
    ctrl.current?.abort()
    later(() => {}, 0)
    onRemove?.(domain)
    setDraft(clear ? '' : domain)
    setTouchedInput(false)
    setDomain('')
    setRecords([])
    setRows({})
    setRegions(null)
    setCert(null)
    setIssuing(false)
    setPhase('enter')
    setNote('Domain removed')
  }

  const again = () => {
    touched.current = true
    void checkRef.current(domain, records, 2, 1)
  }

  const busy = phase === 'adding' || phase === 'checking' || phase === 'records'
  const statusText =
    phase === 'enter' ? 'Enter the address your team will open'
    : phase === 'adding' ? 'Looking up the records for this domain'
    : phase === 'records' ? 'Add these records at your DNS host'
    : phase === 'checking' ? (issuing ? 'Issuing the certificate' : regions ? `Checked from ${regions.propagated} of ${regions.total} regions` : 'Querying records')
    : phase === 'invalid' ? 'One record needs a fix'
    : `Live. Certificate by ${cert?.issuer ?? 'Rillwater Certs'}`
  const instant = reduced ? transitions.instant : undefined
  const invalidCount = records.filter((r) => rows[r.id]?.status === 'invalid').length
  const rail = railStates(phase, issuing)

  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-label={title} onPointerDownCapture={() => (touched.current = true)} onKeyDownCapture={() => (touched.current = true)}>
      <header className={s.header}>
        <div className={s.headText}>
          <h3 className={s.title}>{title}</h3>
          <p className={s.desc}>{description}</p>
        </div>
        {phase === 'verified' ? (
          <Button className={s.action} variant="secondary" onClick={() => remove(true)}>Add another</Button>
        ) : phase === 'invalid' ? (
          <Button className={s.action} onClick={again}>Check again</Button>
        ) : phase === 'enter' ? (
          <Button className={s.action} disabled={!valid} onClick={() => void add()}>Add domain</Button>
        ) : (
          <Button className={s.action} loading aria-label={invalidCount ? 'Verifying' : 'Verifying records'}>Verifying</Button>
        )}
      </header>

      <div className={s.layout}>
        <ol className={s.rail} aria-label="Setup progress">
          {railLabels.map((label, i) => (
            <li key={label} className={s.railItem} data-state={rail[i]}>
              <span className={s.railMark}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={rail[i] === 'done' ? 'done' : 'num'} className={s.railMarkInner} {...fade} transition={instant ?? fade.transition}>
                    {rail[i] === 'done' ? <Check size={iconSize.xs} aria-hidden="true" /> : i + 1}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className={s.railLabel}>{label}</span>
              <span className={s.srOnly}>{rail[i] === 'done' ? ', done' : rail[i] === 'active' ? ', in progress' : ', waiting'}</span>
              {i < railLabels.length - 1 && (
                <span className={s.railLine} aria-hidden="true">
                  <motion.span className={s.railLineFill} initial={false} animate={{ scaleY: rail[i] === 'done' ? 1 : 0 }} transition={instant ?? transitions.spring} />
                </span>
              )}
            </li>
          ))}
        </ol>

        <div className={s.main}>
          <div className={s.domainSlot}>
            <AnimatePresence mode="popLayout" initial={false}>
              {phase === 'enter' ? (
                <motion.form key="form" className={s.domainForm} onSubmit={add} noValidate {...fade} transition={instant ?? fade.transition}>
                  <InputGroup className={s.domainField}>
                    <InputGroupAddon><Globe size={iconSize.md} aria-hidden="true" /></InputGroupAddon>
                    <InputGroupInput
                      id={inputId}
                      aria-label="Domain"
                      aria-invalid={showInvalid || undefined}
                      aria-describedby={`${inputId}-status`}
                      placeholder="climate.brightfen.farm"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={() => setTouchedInput(true)}
                    />
                  </InputGroup>
                </motion.form>
              ) : (
                <motion.div key="added" className={s.domainBox} {...fade} transition={instant ?? fade.transition}>
                  <Globe size={iconSize.md} className={s.globe} aria-hidden="true" />
                  <div className={s.domainText}>
                    <span className={s.domainName} title={domain}>{domain}</span>
                    {provider && phase !== 'verified' ? (
                      <span className={s.domainMeta}>
                        {provider.mark}
                        <span className={s.metaLong}>Zone managed by {provider.name}</span>
                        <span className={s.metaShort}>Zone at {provider.name}</span>
                      </span>
                    ) : phase === 'verified' ? (
                      <span className={s.domainMeta}>
                        <Check size={iconSize.sm} aria-hidden="true" />
                        <span className={s.metaLong}>Live, certificate by {cert?.issuer}, renews {cert?.renews}</span>
                        <span className={s.metaShort}>Certificate by {cert?.issuer}</span>
                      </span>
                    ) : null}
                  </div>
                  <Button type="button" variant="ghost" size="sm" iconOnly className={s.iconBtn} aria-label="Remove domain" onClick={() => remove(false)}>
                    <X size={iconSize.md} aria-hidden="true" />
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <p className={s.statusLine} id={`${inputId}-status`}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={statusText} className={cx(s.statusSwap, busy && s.work)} data-invalid={showInvalid && phase === 'enter' ? 'true' : undefined} {...fade} transition={instant ?? fade.transition}>
                {showInvalid && phase === 'enter' ? 'Enter a domain like climate.brightfen.farm' : statusText}
              </motion.span>
            </AnimatePresence>
          </p>

          <div className={s.records}>
            {records.length === 0 ? (
              <div className={s.empty}>
                <span aria-hidden="true" dangerouslySetInnerHTML={{ __html: domainEmptyArtSvg }} />
                <p className={s.emptyText}>{phase === 'adding' ? 'Looking up the records' : 'The records to create show up here once you add a domain'}</p>
              </div>
            ) : (
              <ul className={s.recordList} aria-label="Records to publish">
                {records.map((r, i) => {
                  const row = rows[r.id] ?? { status: 'idle' as const }
                  return (
                    <motion.li key={r.id} className={s.record} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : { duration: duration.standard, ease: easing.enter, delay: i * stagger.item }}>
                      <div className={s.rowMain}>
                        <span className={cx(s.mono, s.typeCell)}>{r.type}</span>
                        <div className={s.recText}>
                          <span className={cx(s.mono, s.nameCell)} title={r.name}>{r.name}</span>
                          <span className={s.valueCell}>
                            <span className={cx(s.mono, s.valueText)} title={r.value}>{r.value}</span>
                            <CopyButton value={r.value} iconOnly variant="plain" label={`Copy ${r.type} record value`} />
                          </span>
                          {r.purpose && <span className={s.purpose}>{r.purpose}</span>}
                        </div>
                        <Status status={row.status} />
                      </div>
                      <AnimatePresence initial={false}>
                        {row.status === 'invalid' && (row.found || row.fix) && (
                          <motion.div className={s.hint} {...collapse} transition={instant ?? transitions.collapse}>
                            <p className={s.hintInner}>
                              {row.found && <span><CircleAlert size={iconSize.sm} className={s.hintIcon} aria-hidden="true" />Found: {row.found}</span>}
                              {row.fix && <strong>{row.fix}</strong>}
                            </p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.li>
                  )
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}

/** Preview waits for the Add domain action; verification motion is driven by the person using it. */
export function DomainVerifyDemo() {
  return <DomainVerify autoPlay={false} />
}
