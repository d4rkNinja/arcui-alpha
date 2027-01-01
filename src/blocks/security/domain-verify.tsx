'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, CircleDashed, Clock, Globe, LoaderCircle, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { Input } from '../../components/inputs/input/input'
import { cascade, collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { DNS_HOST_MARK } from './domain-verify-art'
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
      ? { id: 'a', type: 'A', name: '@', value: '203.0.113.21', purpose: 'Points visitors at your workspace' }
      : { id: 'cname', type: 'CNAME', name: host, value: 'edge.northline.example', purpose: 'Points visitors at your workspace' },
    { id: 'txt', type: 'TXT', name: `_northline.${apex ? labels[0] : host}`, value: `northline-verify=${hash(domain)}${hash(domain.split('').reverse().join(''))}`, purpose: 'Shows the domain is yours' },
    { id: 'caa', type: 'CAA', name: host, value: '0 issue "certs.northline.example"', purpose: 'Allows the certificate to be issued' },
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
    if (main) return { id, status: 'invalid', found: '198.51.100.7', fix: `Turn off the proxy for ${record?.name ?? 'this record'} at your DNS host, then check again.` }
    return { id, status: 'valid' }
  }
  const out = records.map((r) => result(r.id))
  const done = run > 1 ? 12 : attempt === 1 ? 4 : 9
  return { records: out, regions: { propagated: done, total: 12 } }
}

const statusLabel: Record<RowStatus, string> = { idle: 'Not checked', checking: 'Checking', valid: 'Valid', missing: 'Not found yet', invalid: 'Misconfigured' }

function Status({ status }: { status: RowStatus }) {
  const reduced = useReducedMotion()
  const icon: ReactNode =
    status === 'checking' ? <LoaderCircle size={iconSize.sm} className={s.spinner} aria-hidden="true" />
    : status === 'valid' ? <Check size={iconSize.sm} aria-hidden="true" />
    : status === 'missing' ? <Clock size={iconSize.sm} aria-hidden="true" />
    : status === 'invalid' ? <TriangleAlert size={iconSize.sm} aria-hidden="true" />
    : <CircleDashed size={iconSize.sm} aria-hidden="true" />
  return (
    <span className={s.status} data-status={status}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={status} className={s.statusInner} {...fade} transition={reduced ? transitions.instant : fade.transition}>
          {icon}
          {statusLabel[status]}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

export interface DomainVerifyProps {
  /** Prefilled domain. Protocols, paths, ports and trailing dots are stripped before validation. */
  defaultDomain?: string
  /** Card title. */
  title?: string
  /** One muted line under the title. */
  description?: string
  /** Detected DNS host, shown as "DNS hosted at name". Pass null to hide it. */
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
  /** Start with the default domain already added: records listed and not yet checked. */
  defaultAdded?: boolean
  /** Extra class on the root. */
  className?: string
}

const sampleProvider = { name: 'Example DNS' }

/** Custom domain setup: add a domain, copy the DNS records, check each one, then the certificate is issued. Checks are simulated unless handlers are passed. */
export function DomainVerify({ defaultDomain = 'app.northline.example', title = 'Custom domain', description = 'Connect a domain to your workspace.', provider = sampleProvider, getRecords, verify, issueCertificate, pollInterval, autoPlay, onPhaseChange, onVerified, onRemove, defaultAdded = false, className }: DomainVerifyProps) {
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

  const added = play || defaultAdded
  const seed = added ? defaultRecords(normalize(defaultDomain)) : []
  const [phase, setPhase] = useState<DomainPhase>(play ? 'checking' : defaultAdded ? 'records' : 'enter')
  const [draft, setDraft] = useState(defaultDomain)
  const [domain, setDomain] = useState(added ? normalize(defaultDomain) : '')
  const [records, setRecords] = useState<DnsRecord[]>(seed)
  const [rows, setRows] = useState<Record<string, RowView>>(() => Object.fromEntries(seed.map((r) => [r.id, { status: play ? (r.id === 'txt' ? 'valid' : 'checking') : 'idle' } as RowView])))
  const [regions, setRegions] = useState<{ propagated: number; total: number } | null>(null)
  const [cert, setCert] = useState<Certificate | null>(null)
  const [issuing, setIssuing] = useState(false)
  const [touchedInput, setTouchedInput] = useState(false)
  const [note, setNote] = useState('')
  const [fetchError, setFetchError] = useState(false)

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
          const issued = issueCertificate ? await issueCertificate(dom, signal) : await wait(signal, 900).then(() => ({ issuer: 'Sample CA', renews: 'in 90 days' }))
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
    setFetchError(false)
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
      // The field is gone, so focus moves to the next action once it is on screen.
      later(() => cardRef.current?.querySelector<HTMLButtonElement>(`.${s.action}`)?.focus({ preventScroll: true }), 60)
      setNote(`${recs.length} DNS records to create. ${simulated ? 'Simulated, no DNS was queried.' : ''}`)
      if (play) later(() => void checkRef.current(dom, recs, 1, 1), 700)
    } catch {
      if (signal.aborted) return
      setPhase('enter')
      setFetchError(true)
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
    window.requestAnimationFrame(() => document.getElementById(inputId)?.focus({ preventScroll: true }))
  }

  const verifyNow = () => {
    touched.current = true
    void checkRef.current(domain, records, 1, 1)
  }
  const again = () => {
    touched.current = true
    void checkRef.current(domain, records, 2, 1)
  }

  const busy = phase === 'adding' || phase === 'checking'
  const host = provider ? provider.name : 'your DNS host'
  const invalidCount = records.filter((r) => rows[r.id]?.status === 'invalid').length
  const statusText =
    phase === 'enter' ? 'Enter the address people will open'
    : phase === 'adding' ? 'Looking up the records'
    : phase === 'records' ? `Add ${records.length} records at ${host}`
    : phase === 'checking' ? (issuing ? 'Issuing the certificate' : regions ? `Seen by ${regions.propagated} of ${regions.total} resolvers` : 'Checking DNS')
    : phase === 'invalid' ? (invalidCount ? `${invalidCount} ${invalidCount === 1 ? 'record needs' : 'records need'} a fix` : 'The certificate was not issued')
    : 'Domain verified'
  const action =
    phase === 'enter' || phase === 'adding' ? { label: 'Add domain', run: () => void add(), disabled: phase === 'enter' && !valid }
    : phase === 'records' || phase === 'checking' ? { label: 'Verify DNS', run: verifyNow, disabled: false }
    : phase === 'invalid' ? { label: 'Check again', run: again, disabled: false }
    : { label: 'Add another', run: () => remove(true), disabled: false }
  const instant = reduced ? transitions.instant : undefined
  const swap = { ...fade, transition: instant ?? fade.transition }

  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-label={title} onPointerDownCapture={() => (touched.current = true)} onKeyDownCapture={() => (touched.current = true)}>
      <header>
        <h3 className={s.title}>{title}</h3>
        <p className={s.desc}>{description}</p>
      </header>

      <div className={s.domainSlot}>
        <AnimatePresence mode="popLayout" initial={false}>
          {phase === 'enter' || phase === 'adding' ? (
            <motion.form key="form" className={s.domainForm} onSubmit={add} noValidate {...swap}>
              <Input
                id={inputId}
                label="Domain"
                leading={<Globe size={iconSize.md} aria-hidden="true" />}
                error={showInvalid ? 'Enter a domain like app.yourcompany.com.' : fetchError ? 'Could not fetch the DNS records. Try again.' : undefined}
                placeholder="app.yourcompany.com"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                readOnly={phase === 'adding'}
                value={draft}
                onChange={(e) => { setDraft(e.target.value); setFetchError(false) }}
                onBlur={() => setTouchedInput(true)}
              />
            </motion.form>
          ) : (
            <motion.div key="added" className={s.domainBox} data-verified={phase === 'verified' || undefined} {...swap}>
              <Globe size={iconSize.lg} className={s.globe} aria-hidden="true" />
              <div className={s.domainText}>
                <span className={s.domainName}>{domain}</span>
                {phase === 'verified' ? (
                  <span className={s.domainMeta}>
                    <ShieldCheck size={iconSize.sm} className={s.secure} aria-hidden="true" />
                    <span>Certificate by {cert?.issuer}, renews {cert?.renews}</span>
                  </span>
                ) : provider ? (
                  <span className={s.domainMeta}>
                    {provider.mark ?? <svg className={s.hostMark} viewBox="0 0 24 24" aria-hidden="true">{DNS_HOST_MARK.map((d) => <path key={d} d={d} />)}</svg>}
                    <span>DNS hosted at {provider.name}</span>
                  </span>
                ) : null}
              </div>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Remove domain" onClick={() => remove(false)}>
                <X size={iconSize.md} aria-hidden="true" />
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
        {records.length > 0 && (
          <motion.div key="records" className={s.clip} {...collapse} transition={instant ?? transitions.collapse}>
            <div className={s.columns} aria-hidden="true">
              <span>Type</span><span>Name</span><span>Value</span><span>Status</span>
            </div>
            <ul className={s.records} aria-label="Records to publish">
              {records.map((r, i) => {
                const row = rows[r.id] ?? { status: 'idle' as const }
                return (
                  <motion.li key={r.id} className={s.record} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={reduced ? transitions.instant : cascade(i)}>
                    <div className={s.row}>
                      <span className={s.type}>{r.type}</span>
                      <span className={s.name}>{r.name}</span>
                      <span className={s.valueCell}>
                        <span className={s.value}>{r.value}</span>
                        <CopyButton value={r.value} iconOnly variant="plain" size="sm" label={`Copy ${r.type} record value`} />
                      </span>
                      <Status status={row.status} />
                    </div>
                    <AnimatePresence initial={false}>
                      {row.status === 'invalid' && (row.found || row.fix) && (
                        <motion.div className={s.clip} {...collapse} transition={instant ?? transitions.collapse}>
                          <p className={s.fix}>
                            {row.found && <span>Found <span className={s.found}>{row.found}</span>. </span>}
                            {row.fix}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.li>
                )
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>

      <footer className={s.foot}>
        <p className={s.summary}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={statusText} className={s.summaryText} data-tone={phase === 'invalid' ? 'danger' : phase === 'verified' ? 'success' : undefined} {...swap}>
              {statusText}
            </motion.span>
          </AnimatePresence>
        </p>
        <Button className={s.action} variant={phase === 'verified' ? 'secondary' : 'primary'} loading={busy} disabled={action.disabled} onClick={action.run}>
          {action.label}
        </Button>
      </footer>
      <span className={s.srOnly} role="status" aria-live="polite">{note}</span>
    </section>
  )
}

/** Preview starts with a domain added and waits for Verify DNS. */
export function DomainVerifyDemo() {
  return <DomainVerify autoPlay={false} defaultAdded />
}
