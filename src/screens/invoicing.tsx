'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import { ArrowLeft, Copy, Download, GripVertical, Link2, Plus, Search, Send, Trash2, X } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { InlineCounter } from '../components/kit/kit'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { collapse, transitions } from '../design-system/motion/presets'
import { money } from '../utilities/cx'
import { addDays, daysBetween, formatDay, invoiceClients, studioInfo, studioInvoices, studioToday } from './invoicing-data'
import type { InvoiceClient, InvoiceLine, InvoiceStudioInfo, StudioInvoice, StudioLine } from './invoicing-data'
import { cellarDoor, shopMark } from './invoicing-art'
import styles from './invoicing.module.css'

export type { InvoiceLine, StudioInvoice, InvoiceClient, InvoiceStudioInfo }

/** Total of the lines plus tax. The default tax is 10%. */
export const invoiceTotal = (lines: { qty: number; rate: number }[], tax = 0.1) => lines.reduce((a, l) => a + l.qty * l.rate, 0) * (1 + tax)

const cents = (n: number) => Math.round(n * 100 + 1e-6) / 100

/** Rate input: shows $3,200.00 at rest and the plain number while editing. */
function RateField({ value, label, className, onChange }: { value: number; label: string; className: string; onChange: (rate: number) => void }) {
  const [editing, setEditing] = useState(false)
  return (
    <input
      className={className}
      type={editing ? 'number' : 'text'}
      min={0}
      step="0.01"
      inputMode="decimal"
      aria-label={label}
      value={editing ? value : `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
      onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)}
      onChange={(e) => onChange(cents(Math.max(0, Number(e.target.value) || 0)))}
    />
  )
}
const subtotalOf = (inv: StudioInvoice) => cents(inv.lines.reduce((a, l) => a + l.qty * l.rate, 0))
const taxOf = (inv: StudioInvoice) => cents(subtotalOf(inv) * inv.tax)
const totalOf = (inv: StudioInvoice) => cents(subtotalOf(inv) + taxOf(inv))
const dueOf = (inv: StudioInvoice) => addDays(inv.issued, inv.terms)
const overdueOf = (inv: StudioInvoice) => inv.status === 'sent' && dueOf(inv) < studioToday
type Kind = 'draft' | 'open' | 'overdue' | 'paid'
const kindOf = (inv: StudioInvoice): Kind => (inv.status === 'draft' ? 'draft' : inv.status === 'paid' ? 'paid' : overdueOf(inv) ? 'overdue' : 'open')
const kindLabel: Record<Kind, string> = { draft: 'Draft', open: 'Sent', overdue: 'Late', paid: 'Settled' }
const kindPlural: Record<Kind, string> = { draft: 'Drafts', open: 'Sent', overdue: 'Late', paid: 'Settled' }
const kindOrder: Kind[] = ['draft', 'overdue', 'open', 'paid']

function dueText(inv: StudioInvoice): string {
  if (inv.status === 'draft') return 'Not sent yet'
  if (inv.status === 'paid') return `Settled ${formatDay(inv.paidOn ?? inv.issued, false)}`
  const left = daysBetween(studioToday, dueOf(inv))
  return left < 0 ? `${-left} days late` : left === 0 ? 'Due today' : `Due in ${left} days`
}

export interface InvoicingProps {
  /** Every invoice. A sent invoice past its due day reads as late. */
  invoices?: StudioInvoice[]
  /** Customers, with the contact and address printed on the page. */
  clients?: InvoiceClient[]
  /** The sender printed on the page. */
  studio?: InvoiceStudioInfo
  /** Invoice that opens first. */
  defaultInvoiceId?: string
  /** Called with the draft's lines 700 ms after an edit, once every line has a description. */
  onSave?: (lines: InvoiceLine[]) => void | Promise<void>
  /** Called from the send form. Awaited; a thrown error keeps the form open. */
  onSend?: (invoice: StudioInvoice, details: { to: string; message: string; attachPdf: boolean; copyMe: boolean }) => void | Promise<void>
  /** Called when a payment is recorded on a sent or late invoice. */
  onRecordPayment?: (invoice: StudioInvoice) => void
}

function LineRow({ line, editable, onChange, onRemove, onNudge }: {
  line: StudioLine
  editable: boolean
  onChange: (patch: Partial<StudioLine>) => void
  onRemove: () => void
  onNudge: (dir: -1 | 1) => void
}) {
  const controls = useDragControls()
  const body = (
    <>
      {editable ? (
        <span className={styles.grip} onPointerDown={(e) => controls.start(e)} aria-hidden="true"><GripVertical size={14} /></span>
      ) : <span aria-hidden="true" />}
      {editable ? (
        <input
          className={`${styles.cell} ${styles.what}`} aria-label="Description" value={line.what}
          onChange={(e) => onChange({ what: e.target.value })}
          onKeyDown={(e) => { if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); onNudge(e.key === 'ArrowUp' ? -1 : 1) } }}
        />
      ) : <span className={styles.what}>{line.what}</span>}
      {editable ? (
        <input className={`${styles.cell} ${styles.num}`} type="number" min={0} max={999} inputMode="numeric" aria-label={`Quantity for ${line.what}`} value={line.qty} onChange={(e) => onChange({ qty: Math.min(999, Math.max(0, Math.round(Number(e.target.value) || 0))) })} />
      ) : <span className={styles.num}>{line.qty}</span>}
      {editable ? (
        <RateField className={`${styles.cell} ${styles.num}`} label={`Rate for ${line.what}`} value={line.rate} onChange={(rate) => onChange({ rate })} />
      ) : <span className={styles.num}>{money(line.rate, 'USD', 2)}</span>}
      <span className={`${styles.num} ${styles.amount}`}>{money(cents(line.qty * line.rate), 'USD', 2)}</span>
      {editable ? <button type="button" className={styles.remove} aria-label={`Remove ${line.what || 'line'}`} onClick={onRemove}><X size={12} aria-hidden="true" /></button> : <span aria-hidden="true" />}
    </>
  )
  return editable ? (
    <Reorder.Item as="li" value={line.id} className={styles.line} dragListener={false} dragControls={controls} transition={transitions.layout}>{body}</Reorder.Item>
  ) : <li className={styles.line}>{body}</li>
}

/** A bookshop ledger: the invoice index stays beside the open invoice. Edit lines in place, reorder them, send from an inline form, remind, record payments and undo. */
export function Invoicing({
  invoices: seed = studioInvoices,
  clients = invoiceClients,
  studio = studioInfo,
  defaultInvoiceId = 'TL-2210',
  onSave,
  onSend,
  onRecordPayment,
}: InvoicingProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const laterSend = useTimeout()
  const sequence = useRef(2220)
  const sendButton = useRef<HTMLButtonElement>(null)
  const title = useRef<HTMLHeadingElement>(null)
  const [invoices, setInvoices] = useState(seed)
  const [selectedId, setSelectedId] = useState(defaultInvoiceId)
  const [view, setView] = useState<'list' | 'invoice'>('invoice')
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [clientFilter, setClientFilter] = useState('')
  const [query, setQuery] = useState('')
  const [history, setHistory] = useState<{ label: string; invoices: StudioInvoice[] }[]>([])
  const [saving, setSaving] = useState<'saved' | 'saving' | 'error' | 'invalid'>('saved')
  const [notice, setNotice] = useState('')
  const [sendOpen, setSendOpen] = useState(false)
  const [sendState, setSendState] = useState<'idle' | 'sending' | 'error'>('idle')
  const [mail, setMail] = useState({ to: '', message: '', attachPdf: true, copyMe: false })

  const clientOf = (name: string) => clients.find((c) => c.name === name)
  const selected = invoices.find((i) => i.id === selectedId) ?? invoices[0]
  const selectedClient = selected ? clientOf(selected.client) : undefined
  const selectedKind: Kind = selected ? kindOf(selected) : 'draft'
  const editable = selected?.status === 'draft'
  const counts = { all: invoices.length, draft: 0, open: 0, overdue: 0, paid: 0 }
  for (const i of invoices) counts[kindOf(i)] += 1
  const sumOf = (list: StudioInvoice[]) => list.reduce((a, i) => a + totalOf(i), 0)
  const outstanding = sumOf(invoices.filter((i) => i.status === 'sent'))
  const late = sumOf(invoices.filter(overdueOf))
  const collected = sumOf(invoices.filter((i) => i.status === 'paid' && (i.paidOn ?? '').startsWith('2026-11')))

  useEffect(() => {
    if (!sendOpen) return
    const node = document.getElementById(`${uid}-to`)
    node?.focus()
  }, [sendOpen, uid])

  const remember = (label: string) => setHistory((now) => [...now.slice(-9), { label, invoices }])
  const undo = () => {
    const last = history[history.length - 1]
    if (!last) return
    setInvoices(last.invoices)
    setHistory((now) => now.slice(0, -1))
    setNotice(`Undid ${last.label}.`)
  }

  if (!selected) {
    return (
      <div className={styles.root} data-house role="region" aria-label="Invoice ledger">
        <p className={styles.empty}>No invoices yet.</p>
      </div>
    )
  }

  const edit = (patch: Partial<StudioInvoice>) => {
    setInvoices((now) => now.map((i) => (i.id === selected.id ? { ...i, ...patch } : i)))
    setSaving('saving')
    later(async () => {
      const lines = patch.lines ?? selected.lines
      if (lines.some((l) => !l.what.trim())) { setSaving('invalid'); return }
      try {
        await onSave?.(lines.map((l) => ({ description: l.what.trim(), quantity: l.qty, rate: l.rate })))
        setSaving('saved')
      } catch {
        setSaving('error')
      }
    }, 700)
  }
  const editLine = (id: string, patch: Partial<StudioLine>) => edit({ lines: selected.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) })
  const reorder = (ids: string[]) => edit({ lines: ids.flatMap((id) => selected.lines.filter((l) => l.id === id)) })
  const nudge = (id: string, dir: -1 | 1) => {
    const ids = selected.lines.map((l) => l.id)
    const i = ids.indexOf(id)
    const j = i + dir
    if (j < 0 || j >= ids.length) return
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorder(ids)
    setNotice(`Line moved to position ${j + 1} of ${ids.length}.`)
  }
  const addLine = () => edit({ lines: [...selected.lines, { id: `l${selected.lines.length}-${selected.id}-${sequence.current++}`, what: 'New item', qty: 1, rate: 0 }] })

  const open = (id: string) => { setSelectedId(id); setView('invoice'); setSendOpen(false) }

  const create = () => {
    remember('new invoice')
    const first = clients[0]
    sequence.current += 1
    const id = `TL-${sequence.current}`
    setInvoices((now) => [{ id, client: first?.name ?? '', status: 'draft', issued: studioToday, terms: 30, tax: 0.0625, notes: '', lines: [{ id: `${id}-1`, what: 'New item', qty: 1, rate: 0 }] }, ...now])
    open(id)
    setNotice(`Created draft ${id}.`)
  }
  const duplicate = () => {
    remember('duplicate')
    sequence.current += 1
    const id = `TL-${sequence.current}`
    setInvoices((now) => [{ ...selected, id, status: 'draft', issued: studioToday, paidOn: undefined, lines: selected.lines.map((l, k) => ({ ...l, id: `${id}-${k}` })) }, ...now])
    open(id)
    setNotice(`Duplicated as draft ${id}.`)
  }
  const remove = () => {
    remember('delete')
    setInvoices((now) => now.filter((i) => i.id !== selected.id))
    const next = invoices.find((i) => i.id !== selected.id)
    if (next) setSelectedId(next.id)
    setView('list')
    setSendOpen(false)
    setNotice(`Deleted draft ${selected.id}.`)
  }
  const payUrl = `${studio.payLink}${selected.id.slice(3)}`
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`https://${payUrl}`)
      setNotice('Payment link copied. Sample link.')
    } catch {
      setNotice('The browser refused the copy. Select the link on the page and copy it by hand.')
    }
  }
  const record = () => {
    remember('payment')
    const paid = { ...selected, status: 'paid' as const, paidOn: studioToday }
    setInvoices((now) => now.map((i) => (i.id === selected.id ? paid : i)))
    onRecordPayment?.(paid)
    setNotice(`Recorded payment of ${money(totalOf(selected), 'USD', 2)} for ${selected.id}.`)
  }
  const remind = () => setNotice(`Reminder queued for ${selected.client}. Sample only: nothing was sent.`)

  const exportCsv = () => {
    const rows = [['Invoice', 'Customer', 'Status', 'Due', 'Total'], ...invoices.map((i) => [i.id, i.client, kindLabel[kindOf(i)], dueOf(i), totalOf(i).toFixed(2)])]
    const text = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'tallow-lane-invoices.csv'
    a.click()
    URL.revokeObjectURL(url)
    setNotice(`Exported ${invoices.length} invoices.`)
  }

  const openSend = () => {
    setMail({ to: selectedClient?.email ?? '', message: `Dear ${selectedClient?.contact.split(' ')[0] ?? 'friend'}, invoice ${selected.id} is attached. Thank you for your custom.`, attachPdf: true, copyMe: false })
    setSendState('idle')
    setSendOpen(true)
  }
  const closeSend = () => { setSendOpen(false); window.requestAnimationFrame(() => sendButton.current?.focus()) }
  const send = async () => {
    setSendState('sending')
    try {
      if (onSend) await onSend(selected, mail)
      else await new Promise<void>((resolve) => laterSend(resolve, 600))
      remember('send')
      setInvoices((now) => now.map((i) => (i.id === selected.id ? { ...i, status: 'sent' } : i)))
      setSendOpen(false)
      setSendState('idle')
      setNotice(`Sent ${selected.id} to ${mail.to}${onSend ? '' : '. Sample only: nothing was emailed'}.`)
      window.requestAnimationFrame(() => title.current?.focus())
    } catch {
      setSendState('error')
    }
  }

  const shown = invoices.filter((i) =>
    (kind === 'all' || kindOf(i) === kind) && (!clientFilter || i.client === clientFilter) &&
    `${i.id} ${i.client}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const groups = kindOrder.map((k) => ({ k, rows: shown.filter((i) => kindOf(i) === k) })).filter((g) => g.rows.length)
  const savingText = saving === 'saving' ? 'Saving' : saving === 'error' ? 'Could not save' : saving === 'invalid' ? 'Add a description to save' : 'Saved'
  const filters: { id: Kind | 'all'; label: string }[] = [{ id: 'all', label: 'All' }, { id: 'draft', label: 'Drafts' }, { id: 'open', label: 'Sent' }, { id: 'overdue', label: 'Late' }, { id: 'paid', label: 'Settled' }]
  const fade = reduced ? transitions.instant : transitions.enter
  const last = history[history.length - 1]

  return (
    <div className={styles.root} data-house role="region" aria-label="Invoice ledger">
      <header className={styles.top}>
        <img className={styles.mark} src={shopMark} alt="" width={32} height={32} />
        <div className={styles.topTitle}>
          <h1 className={styles.h1}>{studio.name} invoices</h1>
          <p className={styles.small}>Sample ledger. Sending and payment links are simulated.</p>
        </div>
        <div className={styles.topActions}>
          <Button size="sm" variant="ghost" onClick={exportCsv}><Download size={14} aria-hidden="true" /><span className={styles.hideNarrow}>Export CSV</span></Button>
          <Button size="sm" variant="secondary" onClick={create}><Plus size={14} aria-hidden="true" /><span className={styles.hideNarrow}>New invoice</span></Button>
        </div>
      </header>

      <dl className={styles.summary}>
        <div><dt>Waiting to be paid</dt><dd><InlineCounter value={outstanding} prefix="$" decimals={2} /></dd></div>
        <div><dt>Of which late</dt><dd className={late > 0 ? styles.lateText : undefined}><InlineCounter value={late} prefix="$" decimals={2} /></dd></div>
        <div><dt>Settled in November</dt><dd><InlineCounter value={collected} prefix="$" decimals={2} /></dd></div>
      </dl>

      <div className={styles.panes} data-pane={view}>
        <section className={styles.index} aria-label="Invoice index">
          <div className={styles.indexTools}>
            <label className={styles.search}>
              <Search size={14} aria-hidden="true" />
              <input type="search" aria-label="Search invoices" placeholder="Search by number or customer" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <select className={styles.select} aria-label="Customer" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
              <option value="">All customers</option>
              {clients.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
            </select>
            <div className={styles.filters} role="group" aria-label="Filter by status">
              {filters.map((f) => (
                <button key={f.id} type="button" className={styles.filter} aria-pressed={kind === f.id} onClick={() => setKind(f.id)}>
                  {f.label}<span className={styles.count}>{counts[f.id]}</span>
                </button>
              ))}
            </div>
          </div>
          {groups.length === 0 ? (
            <div className={styles.none} role="status">
              <img src={cellarDoor} alt="" width={96} height={77} />
              <p>No invoices match. Clear the search or choose another status.</p>
            </div>
          ) : groups.map((g) => (
            <div key={g.k} className={styles.group} role="group" aria-label={kindPlural[g.k]}>
              <h2 className={styles.groupTitle}>{kindPlural[g.k]}<span className={styles.count}>{g.rows.length}</span></h2>
              <ul className={styles.rows}>
                <AnimatePresence initial={false}>
                  {g.rows.map((i) => (
                    <motion.li key={i.id} layout={reduced ? false : 'position'} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.layout}>
                      <button type="button" className={styles.row} aria-current={i.id === selected.id ? 'true' : undefined} onClick={() => open(i.id)}>
                        <span className={styles.rowClient}>{i.client}</span>
                        <span className={styles.rowTotal}>{money(totalOf(i), 'USD', 2)}</span>
                        <span className={g.k === 'overdue' ? `${styles.rowMeta} ${styles.lateText}` : styles.rowMeta}>{i.id} · {dueText(i)}</span>
                      </button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          ))}
        </section>

        <article className={styles.doc} aria-label={`Invoice ${selected.id}`}>
          <header className={styles.band}>
            <button type="button" className={styles.back} onClick={() => setView('list')}><ArrowLeft size={14} aria-hidden="true" />All invoices</button>
            <h2 className={styles.docTitle} ref={title} tabIndex={-1}>Invoice {selected.id}</h2>
            <span className={`${styles.badge} ${styles[selectedKind]}`}>{kindLabel[selectedKind]}</span>
            {editable ? <span className={saving === 'error' || saving === 'invalid' ? `${styles.saveState} ${styles.lateText}` : styles.saveState} role="status">{savingText}</span> : null}
            <span className={styles.grow} />
            {last ? <Button size="sm" variant="ghost" onClick={undo}>Undo {last.label}</Button> : null}
            <button type="button" className={styles.barIcon} aria-label="Copy payment link" onClick={copyLink}><Link2 size={14} aria-hidden="true" /></button>
            <button type="button" className={styles.barIcon} aria-label="Duplicate invoice" onClick={duplicate}><Copy size={14} aria-hidden="true" /></button>
            {editable ? <button type="button" className={styles.barIcon} aria-label="Delete draft" onClick={remove}><Trash2 size={14} aria-hidden="true" /></button> : null}
            {editable ? <Button ref={sendButton} size="sm" onClick={openSend} disabled={selected.lines.length === 0} aria-expanded={sendOpen} aria-controls={`${uid}-send`}><Send size={14} aria-hidden="true" />Send invoice</Button> : null}
            {selected.status === 'sent' ? (
              <>
                <Button size="sm" variant="secondary" onClick={remind}>Send reminder</Button>
                <Button size="sm" onClick={record}>Record payment</Button>
              </>
            ) : null}
          </header>

          <AnimatePresence initial={false}>
            {sendOpen ? (
              <motion.div key="send" id={`${uid}-send`} className={styles.sendWrap} {...(reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: transitions.instant } : collapse)}>
                <form className={styles.sendForm} aria-label={`Send ${selected.id}`} onSubmit={(e) => { e.preventDefault(); void send() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); closeSend() } }}>
                  <p className={styles.small}>{onSend ? `To ${selected.client}.` : `To ${selected.client}. Sample only: nothing is emailed.`}</p>
                  <label className={styles.formField}>To<input id={`${uid}-to`} className={styles.field} type="email" required value={mail.to} onChange={(e) => setMail({ ...mail, to: e.target.value })} /></label>
                  <label className={styles.formField}>Message<textarea className={styles.field} rows={3} value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} /></label>
                  <div className={styles.checks}>
                    <Checkbox label="Attach PDF" checked={mail.attachPdf} onCheckedChange={(v) => setMail({ ...mail, attachPdf: v === true })} />
                    <Checkbox label="Send me a copy" checked={mail.copyMe} onCheckedChange={(v) => setMail({ ...mail, copyMe: v === true })} />
                  </div>
                  {sendState === 'error' ? <p role="alert" className={styles.lateText}>The invoice did not go out. Check the address and try again.</p> : null}
                  <div className={styles.formRow}>
                    <Button type="submit" size="sm" loading={sendState === 'sending'}>Send now</Button>
                    <Button type="button" size="sm" variant="ghost" onClick={closeSend}>Cancel</Button>
                  </div>
                </form>
              </motion.div>
            ) : null}
          </AnimatePresence>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selected.id}
              className={styles.sheet}
              initial={reduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }}
              transition={fade}
            >
              <div className={styles.margin}>
                <div className={styles.fact}>
                  <p className={styles.label}>{selected.status === 'paid' ? 'Amount settled' : 'Amount due'}</p>
                  <p className={styles.bigTotal}><AnimatedCounter value={totalOf(selected)} prefix="$" decimals={2} /></p>
                </div>
                <div className={styles.fact}>
                  <p className={styles.label}>From</p>
                  <p className={styles.strong}>{studio.name}</p>
                  <p className={styles.addr}>{studio.address}</p>
                </div>
                <div className={styles.fact}>
                  <p className={styles.label}>Billed to</p>
                  {editable ? (
                    <select className={`${styles.plain} ${styles.strong}`} aria-label="Client" value={selected.client} onChange={(e) => edit({ client: e.target.value })}>
                      {clients.map((c) => <option key={c.name}>{c.name}</option>)}
                    </select>
                  ) : <p className={styles.strong}>{selected.client}</p>}
                  <p className={styles.addr}>{selectedClient?.contact}<br />{selectedClient?.street}<br />{selectedClient?.city}</p>
                </div>
                <div className={styles.fact}>
                  <p className={styles.label}>Issued</p>
                  <p className={styles.strong}>{formatDay(selected.issued)}</p>
                </div>
                <div className={styles.fact}>
                  <p className={styles.label}>Due</p>
                  <p className={styles.strong}>{formatDay(dueOf(selected))}</p>
                  {editable ? (
                    <select className={styles.plain} aria-label="Payment terms" value={selected.terms} onChange={(e) => edit({ terms: Number(e.target.value) })}>
                      {[14, 30, 45].map((t) => <option key={t} value={t}>Net {t}</option>)}
                    </select>
                  ) : <p className={styles.addr}>Net {selected.terms}</p>}
                </div>
                <div className={styles.fact}>
                  <p className={styles.label}>Pay online</p>
                  <p className={styles.payLink}>{payUrl}</p>
                  <p className={styles.addr}>{studio.bank}</p>
                </div>
              </div>

              <div className={styles.main}>
                <div className={styles.headRow} aria-hidden="true"><span /><span className={styles.what}>Description</span><span className={styles.num}>Qty</span><span className={styles.num}>Rate</span><span className={`${styles.num} ${styles.amount}`}>Amount</span><span /></div>
                {editable ? (
                  <Reorder.Group as="ul" axis="y" values={selected.lines.map((l) => l.id)} onReorder={reorder} className={styles.lines} aria-label="Invoice lines">
                    {selected.lines.map((l) => <LineRow key={l.id} line={l} editable onChange={(p) => editLine(l.id, p)} onRemove={() => edit({ lines: selected.lines.filter((x) => x.id !== l.id) })} onNudge={(d) => nudge(l.id, d)} />)}
                  </Reorder.Group>
                ) : (
                  <ul className={styles.lines} aria-label="Invoice lines">
                    {selected.lines.map((l) => <LineRow key={l.id} line={l} editable={false} onChange={() => undefined} onRemove={() => undefined} onNudge={() => undefined} />)}
                  </ul>
                )}
                {editable ? (
                  <div className={styles.addRow}>
                    <button type="button" className={styles.addLine} onClick={addLine}><Plus size={14} aria-hidden="true" />Add line</button>
                    <span className={styles.small}>Drag the handle, or press Alt with the up or down arrow in a description, to move a line.</span>
                  </div>
                ) : null}

                <dl className={styles.sums}>
                  <dt>Subtotal</dt><dd>{money(subtotalOf(selected), 'USD', 2)}</dd>
                  <dt>Tax {+(selected.tax * 100).toFixed(3)}%</dt><dd>{money(taxOf(selected), 'USD', 2)}</dd>
                  <dt className={styles.total}>Total</dt><dd className={styles.total}>{money(totalOf(selected), 'USD', 2)}</dd>
                </dl>

                <div className={styles.notes}>
                  <p className={styles.label}><label htmlFor={`${uid}-notes`}>Notes</label></p>
                  {editable ? <textarea id={`${uid}-notes`} className={`${styles.field} ${styles.noteField}`} rows={2} value={selected.notes} onChange={(e) => edit({ notes: e.target.value })} /> : <p id={`${uid}-notes`} className={styles.addr}>{selected.notes}</p>}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </article>
      </div>
      <p className={styles.srOnly} role="status">{notice}</p>
    </div>
  )
}
