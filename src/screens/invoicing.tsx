'use client'
import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Download,
  FileText,
  GripVertical,
  Link2,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react'
import { Button } from '../components/actions/button/button'
import { Checkbox } from '../components/inputs/checkbox/checkbox'
import { AnimatedCounter } from '../components/data-display/animated-counter/animated-counter'
import { InlineCounter } from '../components/kit/kit'
import { Dialog, DialogClose, DialogContent } from '../components/overlays/dialog/dialog'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { transitions } from '../design-system/motion/presets'
import { money } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { AppFrame, FrameMark } from './team-directory-shell'
import type { FrameItem, FrameSection } from './team-directory-shell'
import { addDays, daysBetween, formatDay, invoiceClients, studioInfo, studioInvoices, studioToday } from './invoicing-data'
import type { InvoiceClient, InvoiceLine, InvoiceStudioInfo, StudioInvoice, StudioLine } from './invoicing-data'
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
const kindLabel: Record<Kind, string> = { draft: 'Draft', open: 'Open', overdue: 'Overdue', paid: 'Paid' }
const kindPlural: Record<Kind, string> = { draft: 'Drafts', open: 'Open', overdue: 'Overdue', paid: 'Paid' }

/** $12.6k style short amount. */
const short = (n: number) => (n >= 1000 ? `$${(Math.round(n / 100) / 10).toString()}k` : money(n, 'USD', 0))

function dueText(inv: StudioInvoice): string {
  if (inv.status === 'draft') return 'Draft'
  if (inv.status === 'paid') return `Paid ${formatDay(inv.paidOn ?? inv.issued, false)}`
  const left = daysBetween(studioToday, dueOf(inv))
  return left < 0 ? `${-left} days overdue` : left === 0 ? 'Due today' : `Due in ${left} days`
}

export interface InvoicingProps {
  /** Every invoice. A sent invoice past its due day reads as overdue. */
  invoices?: StudioInvoice[]
  /** Clients, with the contact and address printed on the page. */
  clients?: InvoiceClient[]
  /** The sender printed on the page. */
  studio?: InvoiceStudioInfo
  /** Invoice that opens first. */
  defaultInvoiceId?: string
  /** Called with the draft's lines 700 ms after an edit, once every line has a description. */
  onSave?: (lines: InvoiceLine[]) => void | Promise<void>
  /** Called from the send dialog. Awaited; a thrown error keeps the dialog open. */
  onSend?: (invoice: StudioInvoice, details: { to: string; message: string; attachPdf: boolean; copyMe: boolean }) => void | Promise<void>
  /** Called when a payment is recorded on an open or overdue invoice. */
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
      ) : null}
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
      {editable ? <button type="button" className={styles.remove} aria-label={`Remove ${line.what || 'line'}`} onClick={onRemove}><X size={12} aria-hidden="true" /></button> : null}
    </>
  )
  return editable ? (
    <Reorder.Item as="li" value={line.id} className={styles.line} dragListener={false} dragControls={controls} transition={transitions.layout}>{body}</Reorder.Item>
  ) : <li className={styles.line}>{body}</li>
}

/** Invoices by status beside the invoice page itself: edit lines in place, reorder, send, remind, record payments and undo. */
export function Invoicing({
  invoices: seed = studioInvoices,
  clients = invoiceClients,
  studio = studioInfo,
  defaultInvoiceId = 'NS-1049',
  onSave,
  onSend,
  onRecordPayment,
}: InvoicingProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const laterSend = useTimeout()
  const sequence = useRef(1060)
  const [invoices, setInvoices] = useState(seed)
  const [selectedId, setSelectedId] = useState(defaultInvoiceId)
  const [view, setView] = useState<'list' | 'invoice'>('invoice')
  const [kind, setKind] = useState<Kind | 'all'>('all')
  const [clientFilter, setClientFilter] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [history, setHistory] = useState<{ label: string; invoices: StudioInvoice[] }[]>([])
  const [saving, setSaving] = useState<'saved' | 'saving' | 'error' | 'invalid'>('saved')
  const [notice, setNotice] = useState('')
  const [sendOpen, setSendOpen] = useState(false)
  const [sendState, setSendState] = useState<'idle' | 'sending' | 'error'>('idle')
  const [mail, setMail] = useState({ to: '', message: '', attachPdf: true, copyMe: false })

  const clientOf = (name: string) => clients.find((c) => c.name === name)
  const selected = invoices.find((i) => i.id === selectedId) ?? invoices[0]
  const selectedClient = clientOf(selected.client)
  const selectedKind = kindOf(selected)
  const editable = selected.status === 'draft'
  const counts = { all: invoices.length, draft: 0, open: 0, overdue: 0, paid: 0 }
  for (const i of invoices) counts[kindOf(i)] += 1
  const collected = invoices.filter((i) => i.status === 'paid' && (i.paidOn ?? '').startsWith('2026-11')).reduce((a, i) => a + totalOf(i), 0)

  const remember = (label: string) => setHistory((now) => [...now.slice(-9), { label, invoices }])
  const undo = () => {
    const last = history[history.length - 1]
    if (!last) return
    setInvoices(last.invoices)
    setHistory((now) => now.slice(0, -1))
    setNotice(`Undid ${last.label}.`)
  }

  const edit = (patch: Partial<StudioInvoice>) => {
    setInvoices((now) => now.map((i) => (i.id === selected.id ? { ...i, ...patch } : i)))
    setSaving('saving')
    later(async () => {
      const lines = (patch.lines ?? selected.lines)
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

  const open = (id: string) => { setSelectedId(id); setView('invoice') }
  const pick = (k: Kind | 'all', client: string | null = null) => { setKind(k); setClientFilter(client); setQuery(''); setView('list') }

  const create = () => {
    remember('new invoice')
    const first = clients[0]
    sequence.current += 1
    const id = `NS-${sequence.current}`
    setInvoices((now) => [{ id, client: first.name, status: 'draft', issued: studioToday, terms: 30, tax: 0.08875, notes: '', lines: [{ id: `${id}-1`, what: 'New item', qty: 1, rate: 0 }] }, ...now])
    open(id)
    setNotice(`Created draft ${id}.`)
  }
  const duplicate = () => {
    remember('duplicate')
    sequence.current += 1
    const id = `NS-${sequence.current}`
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
    setNotice(`Deleted draft ${selected.id}.`)
  }
  const copyLink = () => {
    void navigator.clipboard?.writeText(`https://${studio.payLink}${selected.id.slice(3)}`).catch(() => undefined)
    setNotice('Payment link copied. Demo link.')
  }
  const record = () => {
    remember('payment')
    const paid = { ...selected, status: 'paid' as const, paidOn: studioToday }
    setInvoices((now) => now.map((i) => (i.id === selected.id ? paid : i)))
    onRecordPayment?.(paid)
    setNotice(`Recorded payment of ${money(totalOf(selected), 'USD', 2)} for ${selected.id}.`)
  }
  const remind = () => setNotice(`Reminder queued for ${selected.client}. Demo: nothing was sent.`)

  const exportCsv = () => {
    const rows = [['Invoice', 'Client', 'Status', 'Due', 'Total'], ...invoices.map((i) => [i.id, i.client, kindLabel[kindOf(i)], dueOf(i), totalOf(i).toFixed(2)])]
    const text = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'invoices.csv'
    a.click()
    URL.revokeObjectURL(url)
    setNotice(`Exported ${invoices.length} invoices.`)
  }

  const openSend = () => {
    setMail({ to: selectedClient?.email ?? '', message: `Hi ${selectedClient?.contact.split(' ')[0] ?? 'there'}, invoice ${selected.id} is attached. Thank you.`, attachPdf: true, copyMe: false })
    setSendState('idle')
    setSendOpen(true)
  }
  const send = async () => {
    setSendState('sending')
    try {
      if (onSend) await onSend(selected, mail)
      else await new Promise<void>((resolve) => laterSend(resolve, 600))
      remember('send')
      setInvoices((now) => now.map((i) => (i.id === selected.id ? { ...i, status: 'sent' } : i)))
      setSendOpen(false)
      setSendState('idle')
      setNotice(`Sent ${selected.id} to ${mail.to}${onSend ? '' : '. Demo: nothing was emailed'}.`)
    } catch {
      setSendState('error')
    }
  }

  const nav = (id: string, label: string, icon: ReactNode, k: Kind | 'all'): FrameItem => ({
    id, label, icon, trailing: counts[k], active: view === 'list' && kind === k && !clientFilter, onSelect: () => pick(k),
  })
  const balance = (name: string) => invoices.filter((i) => i.client === name && i.status === 'sent')
  const sections: FrameSection[] = [
    {
      id: 'status',
      items: [
        nav('all', 'All invoices', <FileText size={14} />, 'all'),
        nav('draft', 'Drafts', <FileText size={14} />, 'draft'),
        nav('open', 'Open', <Clock size={14} />, 'open'),
        nav('overdue', 'Overdue', <AlertCircle size={14} />, 'overdue'),
        nav('paid', 'Paid', <CheckCircle2 size={14} />, 'paid'),
      ],
    },
    {
      id: 'clients',
      label: 'Clients',
      icon: <Users size={12} />,
      items: clients.map((c) => {
        const owed = balance(c.name)
        const sum = owed.reduce((a, i) => a + totalOf(i), 0)
        const late = owed.some(overdueOf)
        const drafts = invoices.filter((i) => i.client === c.name && i.status === 'draft').length
        return {
          id: c.name,
          label: c.name,
          icon: <span className={styles.logo} aria-hidden="true">{c.name[0]}</span>,
          active: view === 'list' && clientFilter === c.name,
          trailing: owed.length ? <span className={late ? styles.late : undefined}>{late ? <AlertCircle size={10} aria-hidden="true" /> : null} {short(sum)}</span> : drafts ? `${drafts} draft${drafts === 1 ? '' : 's'}` : 'Settled',
          onSelect: () => pick('all', c.name),
        }
      }),
    },
  ]

  const shown = invoices.filter((i) =>
    (kind === 'all' || kindOf(i) === kind) && (!clientFilter || i.client === clientFilter) &&
    `${i.id} ${i.client}`.toLowerCase().includes(query.trim().toLowerCase()),
  )
  const groups = (['draft', 'overdue', 'open', 'paid'] as Kind[]).map((k) => ({ k, rows: shown.filter((i) => kindOf(i) === k) })).filter((g) => g.rows.length)

  const savingText = saving === 'saving' ? 'Saving' : saving === 'error' ? 'Could not save' : saving === 'invalid' ? 'Add a description to save' : 'Saved'
  const fade = reduced ? { duration: 0 } : transitions.enter

  return (
    <AppFrame
      workspace={studio.name}
      mark={<FrameMark />}
      label="Invoices"
      sections={sections}
      sidebarFooter={
        <div className={styles.collected}>
          <span>Nov collected</span>
          <strong className={styles.collectedValue}><InlineCounter value={collected} prefix="$" /></strong>
        </div>
      }
      user={{ name: 'Emma Collins', email: 'emma@northstar.studio', avatar: v2Avatar('Emma Collins') }}
      header={
        <>
          <nav aria-label="Breadcrumb" className={styles.crumbs}>
            <button type="button" className={styles.crumb} aria-current={view === 'list' ? 'page' : undefined} onClick={() => pick('all')}>Invoices</button>
            {view === 'invoice' ? (
              <>
                <ChevronRight size={12} aria-hidden="true" className={styles.sep} />
                <span className={styles.crumbHere} aria-current="page">{selected.client}</span>
              </>
            ) : null}
          </nav>
          <span className={styles.grow} />
          <Button size="sm" variant="ghost" onClick={exportCsv}><Download size={14} aria-hidden="true" /><span className={styles.hideNarrow}>Export</span></Button>
          <Button size="sm" variant="ghost" onClick={create}><Plus size={14} aria-hidden="true" /><span className={styles.hideNarrow}>New invoice</span></Button>
        </>
      }
    >
      <div className={styles.stage}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={view === 'list' ? 'list' : selected.id}
            className={styles.view}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: transitions.exit }}
            transition={fade}
          >
            {view === 'list' ? (
              <div className={styles.listWrap}>
                <h1 className={styles.listTitle}>{clientFilter ?? (kind === 'all' ? 'All invoices' : kindPlural[kind])}</h1>
                <label className={styles.search}>
                  <Search size={14} aria-hidden="true" />
                  <input type="search" aria-label="Search invoices" placeholder="Search invoices" value={query} onChange={(e) => setQuery(e.target.value)} />
                </label>
                {groups.length === 0 ? <p className={styles.empty}>No invoices match.</p> : groups.map((g) => (
                  <section key={g.k} className={styles.group} aria-label={kindPlural[g.k]}>
                    <h2 className={styles.groupTitle}>{kindPlural[g.k]}</h2>
                    <ul className={styles.rows}>
                      {g.rows.map((i) => (
                        <li key={i.id}>
                          <button type="button" className={styles.invoiceRow} onClick={() => open(i.id)}>
                            <span className={styles.rowMain}><span className={styles.rowClient}>{i.client}</span><span className={g.k === 'overdue' ? `${styles.rowMeta} ${styles.late}` : styles.rowMeta}>{i.id} · {dueText(i)}</span></span>
                            <span className={styles.rowTotal}>{money(totalOf(i), 'USD', 2)}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            ) : (
              <article className={styles.paper} aria-label={`Invoice ${selected.id}`}>
                <header className={styles.paperHead}>
                  <span className={styles.studioMark} aria-hidden="true"><FrameMark /></span>
                  <div>
                    <p className={styles.studioName}>{studio.name}</p>
                    <p className={styles.small}>{studio.address}</p>
                  </div>
                </header>
                <div className={styles.meta}>
                  <div className={styles.billed}>
                    <p className={styles.label}>Billed to</p>
                    {editable ? (
                      <select className={`${styles.plain} ${styles.strong}`} aria-label="Client" value={selected.client} onChange={(e) => edit({ client: e.target.value })}>
                        {clients.map((c) => <option key={c.name}>{c.name}</option>)}
                      </select>
                    ) : <p className={styles.strong}>{selected.client}</p>}
                    <p className={styles.addr}>{selectedClient?.contact}<br />{selectedClient?.street}<br />{selectedClient?.city}</p>
                  </div>
                  <div className={styles.dates}>
                    <div><p className={styles.label}>Issued</p><p className={styles.strong}>{formatDay(selected.issued)}</p></div>
                    <div>
                      <p className={styles.label}>Due</p>
                      <p className={styles.strong}>{formatDay(dueOf(selected))}</p>
                      {editable ? (
                        <select className={styles.plain} aria-label="Payment terms" value={selected.terms} onChange={(e) => edit({ terms: Number(e.target.value) })}>
                          {[14, 30, 45].map((t) => <option key={t} value={t}>Net {t}</option>)}
                        </select>
                      ) : <p className={styles.addr}>Net {selected.terms}</p>}
                    </div>
                  </div>
                  <div className={styles.due}>
                    <p className={styles.label}>{selected.status === 'paid' ? 'Amount paid' : 'Amount due'}</p>
                    <p className={styles.bigTotal}><AnimatedCounter value={totalOf(selected)} prefix="$" decimals={2} /></p>
                    <span className={`${styles.badge} ${styles[selectedKind]}`}>{kindLabel[selectedKind]}</span>
                  </div>
                </div>

                <div className={styles.table}>
                  <div className={styles.headRow} aria-hidden="true"><span className={styles.what}>Description</span><span className={styles.num}>Qty</span><span className={styles.num}>Rate</span><span className={`${styles.num} ${styles.amount}`}>Amount</span></div>
                  {editable ? (
                    <Reorder.Group as="ul" axis="y" values={selected.lines.map((l) => l.id)} onReorder={reorder} className={styles.lines} aria-label="Invoice lines">
                      {selected.lines.map((l) => <LineRow key={l.id} line={l} editable onChange={(p) => editLine(l.id, p)} onRemove={() => edit({ lines: selected.lines.filter((x) => x.id !== l.id) })} onNudge={(d) => nudge(l.id, d)} />)}
                    </Reorder.Group>
                  ) : (
                    <ul className={styles.lines} aria-label="Invoice lines">
                      {selected.lines.map((l) => <LineRow key={l.id} line={l} editable={false} onChange={() => undefined} onRemove={() => undefined} onNudge={() => undefined} />)}
                    </ul>
                  )}
                  {editable ? <button type="button" className={styles.addLine} onClick={addLine}><Plus size={14} aria-hidden="true" />Add line</button> : null}
                </div>

                <div className={styles.totals}>
                  <div className={styles.notes}>
                    <p className={styles.label}><label htmlFor={`${uid}-notes`}>Notes</label></p>
                    {editable ? <textarea id={`${uid}-notes`} className={`${styles.cell} ${styles.noteField}`} rows={2} value={selected.notes} onChange={(e) => edit({ notes: e.target.value })} /> : <p id={`${uid}-notes`} className={styles.addr}>{selected.notes}</p>}
                  </div>
                  <dl className={styles.sums}>
                    <dt>Subtotal</dt><dd>{money(subtotalOf(selected), 'USD', 2)}</dd>
                    <dt>Sales tax {+(selected.tax * 100).toFixed(3)}%</dt><dd>{money(taxOf(selected), 'USD', 2)}</dd>
                    <dt className={styles.total}>Total</dt><dd className={styles.total}>{money(totalOf(selected), 'USD', 2)}</dd>
                  </dl>
                </div>

                <footer className={styles.pay}>
                  <div className={styles.payRow}>
                    <span className={styles.label}>Pay online</span>
                    <span className={styles.method}><CreditCard size={12} aria-hidden="true" />Card</span>
                    <span className={styles.grow} />
                    <span className={styles.payLink}>{studio.payLink}{selected.id.slice(3)}</span>
                  </div>
                  <div className={styles.payRow}><span className={styles.label}>Bank transfer</span><span className={styles.small}>{studio.bank}</span></div>
                </footer>
              </article>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className={styles.bar}>
        <span className={styles.barId}>{selected.id}</span>
        <span className={`${styles.badge} ${styles[selectedKind]}`}>{kindLabel[selectedKind]}</span>
        {editable ? <span className={saving === 'error' || saving === 'invalid' ? `${styles.saveState} ${styles.late}` : styles.saveState} role="status">{savingText}</span> : null}
        <span className={styles.grow} />
        {history.length ? <Button size="sm" variant="ghost" onClick={undo}>Undo {history[history.length - 1].label}</Button> : null}
        <button type="button" className={styles.barIcon} aria-label="Copy payment link" onClick={copyLink}><Link2 size={14} aria-hidden="true" /></button>
        <button type="button" className={styles.barIcon} aria-label="Duplicate invoice" onClick={duplicate}><Copy size={14} aria-hidden="true" /></button>
        {editable ? <button type="button" className={styles.barIcon} aria-label="Delete draft" onClick={remove}><Trash2 size={14} aria-hidden="true" /></button> : null}
        {editable ? <Button size="sm" onClick={openSend} disabled={selected.lines.length === 0}><Send size={14} aria-hidden="true" />Send invoice</Button> : null}
        {selected.status === 'sent' ? (
          <>
            <Button size="sm" variant="secondary" onClick={remind}>Send reminder</Button>
            <Button size="sm" onClick={record}>Record payment</Button>
          </>
        ) : null}
      </div>
      <p className={styles.srOnly} role="status">{notice}</p>

      <Dialog open={sendOpen} onOpenChange={setSendOpen}>
        <DialogContent title={`Send ${selected.id}`} description={onSend ? `To ${selected.client}.` : `To ${selected.client}. Demo: nothing is emailed.`}>
          <form className={styles.sendForm} onSubmit={(e) => { e.preventDefault(); void send() }}>
            <label className={styles.formField}>To<input className={styles.cell} type="email" required value={mail.to} onChange={(e) => setMail({ ...mail, to: e.target.value })} /></label>
            <label className={styles.formField}>Message<textarea className={styles.cell} rows={3} value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} /></label>
            <Checkbox label="Attach PDF" checked={mail.attachPdf} onCheckedChange={(v) => setMail({ ...mail, attachPdf: v === true })} />
            <Checkbox label="Send me a copy" checked={mail.copyMe} onCheckedChange={(v) => setMail({ ...mail, copyMe: v === true })} />
            {sendState === 'error' ? <p role="alert" className={styles.late}>The invoice could not be sent. Try again.</p> : null}
            <div className={styles.formRow}>
              <Button type="submit" size="sm" loading={sendState === 'sending'}>Send invoice</Button>
              <DialogClose asChild><Button type="button" size="sm" variant="ghost">Cancel</Button></DialogClose>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </AppFrame>
  )
}
