'use client'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import { Alert } from '../../components/feedback/alert/alert'
import { motion } from 'motion/react'
import { ArrowLeft, Banknote, BellRing, Copy, Download, FileText, Plus, Send, SlidersHorizontal, Trash2, Undo2, Users } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Badge } from '../../components/data-display/badge/badge'
import { SortableDataTable, type DataColumn } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { SaveStatus, type SaveState } from '../../components/feedback/save-status/save-status'
import Toast from '../../components/feedback/toast/toast'
import { DatePicker } from '../../components/inputs/date-picker/date-picker'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { Switch } from '../../components/inputs/switch/switch'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { enter } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useTimeout } from '../../hooks/use-timers'
import { AppShell, type NavItem } from '../navigation/app-shell'
import {
  dateLabel, money, monthStart, sampleClients, sampleInvoices, sampleSender, statusMeta, statusOf, toDate, toDay, totals,
  type Invoice, type InvoiceClient, type InvoiceLine, type InvoiceSender, type InvoiceStatus,
} from './invoice-studio-data'
import { PaymentDialog, SendDialog } from './invoice-studio-dialogs'
import { InvoiceList } from './invoice-studio-list'
import { Sheet } from './invoice-studio-sheet'
import css from './invoice-studio.module.css'

export type { Invoice, InvoiceClient, InvoiceLine, InvoiceSender }

export type InvoiceStudioProps = {
  /** Workspace name shown above the sidebar. */
  brand?: string
  /** Invoices to work on. Edits are kept in local state. */
  invoices?: Invoice[]
  /** People you bill. */
  clients?: InvoiceClient[]
  /** Who the invoices are from. */
  sender?: InvoiceSender
  /** The invoice open at first. */
  defaultInvoiceId?: string
  /** The page shown first. */
  defaultPage?: 'invoices' | 'clients'
  /** Called a moment after an invoice stops changing. */
  onSave?: (invoice: Invoice) => void
  /** Called when an invoice is sent. */
  onSend?: (invoice: Invoice, message: { to: string; message: string }) => void
  /** Called when money is recorded against an invoice. */
  onRecordPayment?: (invoice: Invoice, amount: number) => void
  /** `loading` shows a placeholder and `error` offers a retry while the invoices is fetched. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when the person asks to load again after an error. */
  onRetry?: () => void
}

type Filter = 'all' | InvoiceStatus
type Notice = { open: boolean; title: string; description?: string; undo?: boolean }

/** An invoicing workspace: invoices by status beside the invoice itself, with sending, payments, reminders and undo. */
export function InvoiceStudio({
  brand = 'Northline', invoices: initialInvoices = sampleInvoices, clients = sampleClients, sender = sampleSender,
  defaultInvoiceId, defaultPage = 'invoices', onSave, onSend, onRecordPayment, status: feed = 'ready', onRetry,
}: InvoiceStudioProps) {
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : feed
  const [invoices, setInvoices] = useState(initialInvoices)
  const [history, setHistory] = useState<Invoice[][]>([])
  const [selected, setSelected] = useState<string | null>(defaultInvoiceId ?? initialInvoices.find((i) => i.state === 'draft')?.id ?? initialInvoices[0]?.id ?? null)
  const [page, setPage] = useState<string>(defaultPage)
  const [filter, setFilter] = useState<Filter>('all')
  const [clientFilter, setClientFilter] = useState('all')
  const [query, setQuery] = useState('')
  /** On a narrow frame the list and the invoice take turns. */
  const [reading, setReading] = useState(false)
  const [details, setDetails] = useState(false)
  const [sending, setSending] = useState(false)
  const [paying, setPaying] = useState(false)
  const [reminder, setReminder] = useState<ButtonStatus>('idle')
  const [save, setSave] = useState<SaveState>('saved')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [announce, setAnnounce] = useState('')
  const searchRef = useRef<HTMLInputElement>(null)
  const lastKey = useRef<string | null>(null)
  const counter = useRef(0)
  const saveLater = useTimeout()
  const remindLater = useTimeout()

  const invoice = invoices.find((i) => i.id === selected)
  const client = clients.find((c) => c.id === invoice?.clientId) ?? clients[0]
  const status = invoice && statusOf(invoice)
  const say = (title: string, description?: string, undo = true) => setNotice({ open: true, title, description, undo })
  const hideNotice = () => setNotice((n) => n && { ...n, open: false })

  useEffect(() => setReminder('idle'), [selected])

  const touch = (next?: Invoice) => {
    setSave('saving')
    saveLater(() => { setSave('saved'); if (next) onSave?.(next) }, 700)
  }
  /** Every change goes through here, so it can be undone. A shared key folds a run of typing into one step. */
  const commit = (next: Invoice[], key?: string) => {
    if (!key || key !== lastKey.current) setHistory((all) => [...all.slice(-49), invoices])
    lastKey.current = key ?? null
    setInvoices(next)
    touch(next.find((i) => i.id === selected))
  }
  const update = (patch: Partial<Invoice>, key?: string, event?: string) => {
    if (!invoice) return
    const entry = event ? { id: `e${++counter.current}`, text: event, day: 0 } : null
    commit(invoices.map((i) => (i.id === invoice.id ? { ...i, ...patch, history: entry ? [entry, ...i.history] : i.history } : i)), key && `${invoice.id}:${key}`)
  }
  const undo = () => {
    const previous = history[history.length - 1]
    if (!previous) return
    setHistory((all) => all.slice(0, -1))
    lastKey.current = null
    setInvoices(previous)
    if (!previous.some((i) => i.id === selected)) setSelected(previous[0]?.id ?? null)
    touch(previous.find((i) => i.id === selected))
    hideNotice()
    setAnnounce('Last change undone')
  }

  const open = (id: string, show: boolean) => { setSelected(id); lastKey.current = null; if (show) setReading(true) }
  const nextNumber = () => Math.max(2040, ...invoices.map((i) => Number(i.number.split('-')[1]) || 0)) + 1
  const add = (source?: Invoice) => {
    const number = nextNumber()
    const fresh: Invoice = {
      id: `inv-${number}-${++counter.current}`, number: `NL-${number}`, clientId: source?.clientId ?? (clientFilter === 'all' ? clients[0].id : clientFilter), state: 'draft', issued: 0, terms: source?.terms ?? 30, tax: source?.tax ?? 20,
      lines: source?.lines.map((l) => ({ ...l, id: `${l.id}-c${counter.current}` })) ?? [{ id: `n${number}-0`, description: '', quantity: 1, rate: 0 }],
      note: source?.note ?? '', paid: 0, bank: true, card: false, reminders: true, history: [{ id: 'created', text: source ? `Copied from ${source.number}` : 'Created', day: 0 }],
    }
    commit([fresh, ...invoices])
    setSelected(fresh.id); setReading(true); setFilter('all'); setQuery(''); setPage('invoices')
    say(source ? `${source.number} duplicated` : `${fresh.number} created`, 'Saved as a draft.')
  }
  const remove = () => {
    if (!invoice) return
    const rest = invoices.filter((i) => i.id !== invoice.id)
    commit(rest)
    setSelected(rest[0]?.id ?? null); setReading(false); setDetails(false)
    say(`${invoice.number} deleted`, 'The draft is gone.')
    // The focused button is gone, so focus moves to the invoice now open, or to the search on a narrow page.
    requestAnimationFrame(() => (document.querySelector<HTMLElement>(`[data-invoice="${rest[0]?.id}"]`) ?? searchRef.current)?.focus())
  }
  const send = (message: { to: string; message: string }) => {
    if (!invoice) return
    update({ state: 'sent', issued: 0, card: invoice.card || !invoice.bank }, undefined, `Sent to ${message.to}`)
    onSend?.({ ...invoice, state: 'sent', issued: 0 }, message)
    say(`${invoice.number} marked as sent`, `Demo: no email went to ${message.to}.`)
  }
  const record = (amount: number) => {
    if (!invoice) return
    const { total } = totals(invoice)
    const paid = Math.round((invoice.paid + amount) * 100) / 100
    const full = paid >= total
    update({ paid, state: full ? 'paid' : invoice.state, paidOn: full ? 0 : undefined }, undefined, full ? 'Paid in full' : `${money(amount)} received`)
    onRecordPayment?.(invoice, amount)
    say(`${money(amount)} recorded`, full ? `${invoice.number} is paid.` : `${money(total - paid)} still owed.`)
  }
  const remind = () => {
    if (!invoice || reminder !== 'idle') return
    setReminder('loading')
    remindLater(() => {
      setReminder('success')
      update({}, undefined, 'Reminder sent')
      say('Reminder recorded', `Demo: no email went to ${client.email}.`, false)
      remindLater(() => setReminder('idle'), 2000)
    }, 800)
  }
  const exportCsv = () => {
    const quote = (v: string | number) => `"${String(v).replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`
    const rows = [['Number', 'Client', 'Status', 'Issued', 'Due', 'Total', 'Balance'], ...invoices.map((i) => [i.number, clients.find((c) => c.id === i.clientId)?.name ?? '', statusMeta[statusOf(i)].label, dateLabel(i.issued), dateLabel(i.issued + i.terms), totals(i).total.toFixed(2), totals(i).balance.toFixed(2)])]
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(quote).join(',')).join('\n')], { type: 'text/csv' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'invoices.csv'
    link.click()
    URL.revokeObjectURL(url)
    say('Export ready', `${count(invoices.length)} in invoices.csv.`, false)
  }

  const sumOf = (list: Invoice[], key: 'total' | 'balance') => list.reduce((sum, i) => sum + totals(i)[key], 0)
  const byStatus = (s: InvoiceStatus) => invoices.filter((i) => statusOf(i) === s)
  const count = (n: number) => `${n} ${n === 1 ? 'invoice' : 'invoices'}`
  const tiles: { id: Filter; label: string; value: number; detail: string }[] = [
    { id: 'all', label: 'Outstanding', value: sumOf([...byStatus('open'), ...byStatus('overdue')], 'balance'), detail: count(byStatus('open').length + byStatus('overdue').length) },
    { id: 'overdue', label: 'Overdue', value: sumOf(byStatus('overdue'), 'balance'), detail: count(byStatus('overdue').length) },
    { id: 'draft', label: 'Drafts', value: sumOf(byStatus('draft'), 'total'), detail: `${byStatus('draft').length} to send` },
    { id: 'paid', label: 'Collected in November', value: invoices.reduce((sum, i) => sum + (i.state === 'paid' ? ((i.paidOn ?? -99) >= monthStart ? i.paid : 0) : i.paid), 0), detail: `${byStatus('paid').length} paid overall` },
  ]

  const term = query.trim().toLowerCase()
  const shown = invoices.filter((i) =>
    (filter === 'all' || statusOf(i) === filter)
    && (clientFilter === 'all' || i.clientId === clientFilter)
    && (!term || `${i.number} ${clients.find((c) => c.id === i.clientId)?.name} ${i.lines.map((l) => l.description).join(' ')}`.toLowerCase().includes(term)))
  const clear = () => { setFilter('all'); setClientFilter('all'); setQuery('') }

  const locked = invoice?.state !== 'draft'
  const ready = Boolean(invoice && invoice.lines.length && totals(invoice).total > 0 && invoice.lines.every((l) => l.description.trim()))

  const workspace = (
    <div className={css.workspace} data-reading={reading || undefined} data-panel={details ? '' : undefined}>
      <div className={css.summary} role="group" aria-label="Filter invoices">
        <ElasticIndicator selector='[aria-pressed="true"]' className={css.tileMark} />
        {tiles.map((t) => (
          // reuse-ok: a summary figure that filters the list; SegmentedControl holds one label
          <button key={t.id} type="button" className={css.tile} data-tone={t.id === 'overdue' && t.value > 0 ? 'danger' : undefined} aria-pressed={filter === t.id} onClick={() => { setFilter(t.id); setReading(false) }}>
            <span className={css.tileLabel}>{t.label}</span>
            <span className={`${css.tileValue} ${css.inherit}`}><AnimatedCounter value={t.value} prefix="£" decimals={0} locale="en-GB" /></span>
            <span className={css.muted}>{t.detail}</span>
          </button>
        ))}
      </div>
      <div className={css.split}>
        <div className={css.list}>
          <div className={css.listHead}>
            <SearchField ref={searchRef} label="Search invoices" placeholder="Client, number or line" value={query} onValueChange={setQuery} shortcut="/" resultCount={shown.length} />
            <Select label="Client filter" variant="inline" value={clientFilter} onValueChange={setClientFilter} options={[{ value: 'all', label: 'All clients' }, ...clients.map((c) => ({ value: c.id, label: c.name }))]} />
          </div>
          {shown.length === 0 ? (
            <EmptyState size="compact" title="No invoices here" description="Change the filters, or start a new invoice." action={<Button variant="secondary" size="sm" onClick={clear}>Clear filters</Button>} />
          ) : <InvoiceList invoices={shown} clients={clients} selected={selected} onSelect={open} />}
        </div>

        <div className={css.document}>
          {!invoice ? (
            <EmptyState icon={<FileText size={iconSize.lg} />} title="No invoice open" description="Pick one from the list or start a new one." action={<Button size="sm" onClick={() => add()}>New invoice</Button>} />
          ) : (
            <>
              <div className={css.scroll}>
                <div className={css.back}><Button variant="ghost" size="sm" onClick={() => setReading(false)}><ArrowLeft size={iconSize.md} aria-hidden="true" /> All invoices</Button></div>
                <motion.div key={invoice.id} {...enter}>
                  <Sheet invoice={invoice} sender={sender} clients={clients} locked={locked} onChange={update} onAnnounce={setAnnounce} />
                </motion.div>
              </div>
              <div className={css.bar} role="toolbar" aria-label={`Actions for ${invoice.number}`}>
                <div className={css.state}>
                  <Badge tone={statusMeta[status!].tone}>{statusMeta[status!].label}</Badge>
                  <SaveStatus status={save} />
                </div>
                <div className={css.actions}>
                  <Tooltip content="Undo" shortcut="mod+z"><Button iconOnly variant="ghost" size="sm" aria-label="Undo" disabled={!history.length} onClick={undo}><Undo2 size={iconSize.md} aria-hidden="true" /></Button></Tooltip>
                  <Tooltip content="Duplicate"><Button iconOnly variant="ghost" size="sm" aria-label="Duplicate invoice" onClick={() => add(invoice)}><Copy size={iconSize.md} aria-hidden="true" /></Button></Tooltip>
                  {!locked && <Tooltip content="Delete draft"><Button iconOnly variant="ghost" size="sm" aria-label="Delete draft" onClick={remove}><Trash2 size={iconSize.md} aria-hidden="true" /></Button></Tooltip>}
                  <Button variant="secondary" size="sm" aria-expanded={details} onClick={() => setDetails((v) => !v)}><SlidersHorizontal size={iconSize.sm} aria-hidden="true" /> Details</Button>
                  {status === 'overdue' && <Button variant="secondary" size="sm" status={reminder} successLabel="Reminded" onClick={remind}><BellRing size={iconSize.sm} aria-hidden="true" /> Remind</Button>}
                  {!locked && <Button size="sm" disabled={!ready} title={ready ? undefined : 'Every line needs a description, and the total must be above zero.'} onClick={() => setSending(true)}><Send size={iconSize.sm} aria-hidden="true" /> Send</Button>}
                  {locked && status !== 'paid' && <Button size="sm" onClick={() => setPaying(true)}><Banknote size={iconSize.sm} aria-hidden="true" /> Record payment</Button>}
                </div>
                {!locked && !ready && <p className={css.why}>To send, give every line a description and a total above zero.</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )

  type Row = Record<string, unknown> & { id: string; name: string; contact: string; count: number; outstanding: number; overdue: number }
  const columns: DataColumn<Row>[] = [
    {
      key: 'name', label: 'Client', sortable: true,
      render: (_, row) => <Button variant="ghost" size="sm" className={css.clientOpen} onClick={() => { clear(); setClientFilter(row.id); setPage('invoices'); setReading(false) }}>{row.name}</Button>,
    },
    { key: 'contact', label: 'Contact', sortable: true },
    { key: 'count', label: 'Invoices', sortable: true, numeric: true },
    { key: 'outstanding', label: 'Outstanding', sortable: true, numeric: true, render: (v) => money(v as number) },
    { key: 'overdue', label: 'Overdue', sortable: true, numeric: true, render: (v) => ((v as number) > 0 ? <Badge tone="danger">{money(v as number)}</Badge> : 'None') },
  ]

  const newButton = <Button size="sm" variant="soft" onClick={() => add()}><Plus size={iconSize.md} aria-hidden="true" /> New invoice</Button>
  const items: NavItem[] = [
    {
      id: 'invoices', label: 'Invoices', icon: <FileText size={iconSize.md} />, badge: invoices.length, flush: true, content: workspace,
      actions: <>{newButton}<Button size="sm" variant="ghost" onClick={exportCsv}><Download size={iconSize.md} aria-hidden="true" /> Export</Button></>,
    },
    {
      id: 'clients', label: 'Clients', icon: <Users size={iconSize.md} />, description: 'What each client owes. Choose one to see their invoices.', actions: newButton,
      content: (
        <SortableDataTable<Row>
          caption="Client balances"
          rowKey="id"
          columns={columns}
          defaultSort={{ key: 'outstanding', direction: 'desc' }}
          rows={clients.map((c) => {
            const theirs = invoices.filter((i) => i.clientId === c.id)
            return { id: c.id, name: c.name, contact: c.contact, count: theirs.length, outstanding: sumOf(theirs.filter((i) => i.state === 'sent'), 'balance'), overdue: sumOf(theirs.filter((i) => statusOf(i) === 'overdue'), 'balance') }
          })}
        />
      ),
    },
  ]

  const panel = details && invoice && page === 'invoices' ? {
    id: invoice.id,
    title: 'Invoice details',
    description: `${invoice.number}, ${client.name}`,
    content: (
      <div className={css.details}>
        {locked && <p className={css.muted}>Terms and dates are fixed once an invoice is sent.</p>}
        <DatePicker label="Issue date" value={toDate(invoice.issued)} disabled={locked} onChange={(date) => date && update({ issued: toDay(date) })} />
        <div className={css.field}>
          <span>Payment terms</span>
          {locked ? <p className={css.strong}>{invoice.terms} days</p> : (
            <SegmentedControl label="Payment terms" fullWidth value={String(invoice.terms)} onValueChange={(v) => update({ terms: Number(v) })} options={[{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }, { value: '30', label: '30 days' }]} />
          )}
        </div>
        <Select label="VAT rate" value={String(invoice.tax)} disabled={locked} onValueChange={(v) => update({ tax: Number(v) })} options={[{ value: '0', label: '0% exempt' }, { value: '5', label: '5% reduced' }, { value: '20', label: '20% standard' }]} />
        <div className={css.switches}>
          <Switch label="Bank transfer" checked={invoice.bank} onCheckedChange={(bank) => update({ bank })} />
          <Switch label="Card payments" checked={invoice.card} onCheckedChange={(card) => update({ card })} />
          <Switch label="Automatic reminders" description="3 days before and after the due date" checked={invoice.reminders} onCheckedChange={(reminders) => update({ reminders })} />
        </div>
        <CopyButton value={`https://pay.northline.example/${invoice.number.toLowerCase()}`} label="Copy payment link" />
        <section aria-label="History">
          <h4 className={css.historyHead}>History</h4>
          <ol className={css.history}>
            {invoice.history.map((e) => (
              <li key={e.id}><span>{e.text}</span><span className={css.muted}>{e.day === 0 ? 'Today' : dateLabel(e.day)}</span></li>
            ))}
          </ol>
        </section>
      </div>
    ),
  } : null

  const onKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    // reuse-ok: this only reads the dialog role to ignore shortcuts typed inside one
    if (target.closest('input, textarea, [role="dialog"], [role="listbox"]')) return
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) { event.preventDefault(); return undo() }
    if (event.metaKey || event.ctrlKey || event.altKey) return
    if (event.key === '/' && searchRef.current) { event.preventDefault(); searchRef.current.focus() }
    if (event.key.toLowerCase() === 'n') { event.preventDefault(); add() }
  }

  const placeholder = load === 'loading' ? <Skeleton label="Loading invoices" variant="rows" lines={8} />
    : (
      <Alert tone="danger" title="Your invoices did not load" action={<Button variant="secondary" size="sm" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>}>
        Check your connection and load it again.
      </Alert>
    )
  const loaded = (items: NavItem[]) => (load === 'ready' ? items : items.map((item) => ({ ...item, content: placeholder, actions: undefined, tabs: undefined, flush: false })))

  return (
    <div className={css.root} onKeyDown={onKeyDown}>
      <AppShell
        brand={brand}
        height="full"
        items={loaded(items)}
        page={page}
        onPageChange={(next) => { setPage(next); setDetails(false) }}
        footer={<div className={css.account}><span className={css.strong}>{sender.name}</span><span className={css.muted}>Sample data</span></div>}
        panel={panel}
        onPanelClose={() => setDetails(false)}
      />
      {invoice && (
        <>
          <SendDialog open={sending} onOpenChange={setSending} invoice={invoice} client={client} sender={sender.name} onSend={send} />
          <PaymentDialog open={paying} onOpenChange={setPaying} invoice={invoice} onRecord={record} />
        </>
      )}
      <p className={css.srOnly} role="status">{announce}</p>
      <div className={css.toastSlot}>
        {notice && (
          <Toast
            open={notice.open}
            title={notice.title}
            description={notice.description}
            duration={6000}
            onOpenChange={(next) => !next && hideNotice()}
            action={notice.undo ? { label: 'Undo', onClick: undo } : undefined}
          />
        )}
      </div>
    </div>
  )
}
