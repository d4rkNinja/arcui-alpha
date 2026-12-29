'use client'
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react'
import { GripVertical, Plus, Trash2 } from 'lucide-react'
import { useState, type KeyboardEvent } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Select } from '../../components/inputs/select/select'
import { collapse, dragging, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { dateLabel, money, totals, type Invoice, type InvoiceClient, type InvoiceLine, type InvoiceSender } from './invoice-studio-data'
import css from './invoice-studio.module.css'

/** A rolling figure that takes the type of the text around it. */
const Amount = ({ value }: { value: number }) => <span className={css.inherit}><AnimatedCounter value={value} prefix="£" decimals={2} locale="en-GB" /></span>

/** A figure typed straight onto the page. It keeps what is being typed and formats on leaving. */
function Figure({ label, value, onChange, decimals, onKeyDown }: { label: string; value: number; onChange: (value: number) => void; decimals: number; onKeyDown: (event: KeyboardEvent) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    // reuse-ok: a figure typed straight onto the invoice; a labelled Input field would break the table of lines
    <input
      className={`${css.cell} ${css.figure}`}
      aria-label={label}
      inputMode="decimal"
      value={draft ?? value.toLocaleString('en-GB', { minimumFractionDigits: decimals, maximumFractionDigits: 2 })}
      onFocus={(e) => e.currentTarget.select()}
      // Keeps the selection that focus made, so the first keystroke replaces the figure.
      onMouseUp={(e) => e.preventDefault()}
      onBlur={() => setDraft(null)}
      onKeyDown={onKeyDown}
      onChange={(e) => {
        const text = e.target.value.replace(/[^0-9.]/g, '')
        setDraft(text)
        const next = Number(text)
        if (Number.isFinite(next)) onChange(Math.min(next, 1_000_000))
      }}
    />
  )
}

type LineProps = {
  line: InvoiceLine
  at: number
  locked: boolean
  onEdit: (patch: Partial<InvoiceLine>, field: string) => void
  onRemove: () => void
  onMove: (direction: -1 | 1) => void
}

function Line({ line, at, locked, onEdit, onRemove, onMove }: LineProps) {
  const controls = useDragControls()
  const name = line.description || `line ${at + 1}`
  const keys = (event: KeyboardEvent) => {
    if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
    event.preventDefault()
    onMove(event.key === 'ArrowUp' ? -1 : 1)
  }
  return (
    <Reorder.Item value={line} as="li" className={css.lineItem} dragListener={false} dragControls={controls} whileDrag={dragging} transition={transitions.layout}>
      <motion.div className={css.clip} {...collapse}>
        <div className={css.line} data-locked={locked || undefined}>
          {!locked && (
            <span className={css.handle}>
              <Button
                iconOnly
                variant="ghost"
                size="xs"
                aria-label={`Move ${name}. Use the arrow keys.`}
                onPointerDown={(e) => { e.preventDefault(); controls.start(e) }}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  onMove(e.key === 'ArrowUp' ? -1 : 1)
                }}
              >
                <GripVertical size={iconSize.sm} aria-hidden="true" />
              </Button>
            </span>
          )}
          {locked ? <span className={css.what}>{line.description}</span> : (
            // reuse-ok: the description is edited in its cell on the invoice, named by aria-label
            <input className={`${css.cell} ${css.what}`} aria-label={`Description, line ${at + 1}`} placeholder="Describe the work" value={line.description} onChange={(e) => onEdit({ description: e.target.value }, 'description')} onKeyDown={keys} />
          )}
          <span className={css.quantity}>
            <span className={css.small}>Qty</span>
            {locked ? <span className={css.figure}>{line.quantity}</span> : <Figure label={`Quantity, ${name}`} value={line.quantity} decimals={0} onChange={(quantity) => onEdit({ quantity }, 'quantity')} onKeyDown={keys} />}
          </span>
          <span className={css.rate}>
            <span className={css.small}>Rate</span>
            {locked ? <span className={css.figure}>{money(line.rate)}</span> : <Figure label={`Rate in pounds, ${name}`} value={line.rate} decimals={2} onChange={(rate) => onEdit({ rate }, 'rate')} onKeyDown={keys} />}
          </span>
          <span className={css.lineAmount}><Amount value={line.quantity * line.rate} /></span>
          {!locked && (
            <span className={css.drop}>
              <Button iconOnly variant="ghost" size="xs" aria-label={`Remove ${name}`} onClick={onRemove}><Trash2 size={iconSize.sm} aria-hidden="true" /></Button>
            </span>
          )}
        </div>
      </motion.div>
    </Reorder.Item>
  )
}

export type SheetProps = {
  invoice: Invoice
  sender: InvoiceSender
  clients: InvoiceClient[]
  /** A sent invoice can be read but not rewritten. */
  locked: boolean
  /** `key` groups a run of typing into one undo step. */
  onChange: (patch: Partial<Invoice>, key?: string) => void
  onAnnounce: (text: string) => void
}

/** The invoice as the client sees it, edited in place while it is a draft. */
export function Sheet({ invoice, sender, clients, locked, onChange, onAnnounce }: SheetProps) {
  const client = clients.find((c) => c.id === invoice.clientId) ?? clients[0]
  const sum = totals(invoice)
  const added = invoice.lines.length
  const setLines = (lines: InvoiceLine[], key?: string) => onChange({ lines }, key)

  const addLine = () => {
    let n = added
    while (invoice.lines.some((l) => l.id === `${invoice.id}-l${n}`)) n++
    setLines([...invoice.lines, { id: `${invoice.id}-l${n}`, description: '', quantity: 1, rate: 0 }])
  }

  const move = (id: string, direction: -1 | 1) => {
    const at = invoice.lines.findIndex((l) => l.id === id)
    const to = at + direction
    if (to < 0 || to >= invoice.lines.length) return
    const lines = [...invoice.lines]
    lines.splice(to, 0, ...lines.splice(at, 1))
    setLines(lines)
    onAnnounce(`Line moved to position ${to + 1} of ${lines.length}`)
    const focused = document.activeElement as HTMLElement | null
    requestAnimationFrame(() => focused?.focus())
  }

  return (
    <article className={css.paper} aria-label={`Invoice ${invoice.number}`}>
      <header className={css.paperHead}>
        <div>
          <p className={css.strong}>{sender.name}</p>
          <p className={css.muted}>{sender.address}</p>
        </div>
        <p className={css.number}>Invoice {invoice.number}</p>
      </header>

      <div className={css.parties}>
        <div className={css.billed}>
          <p className={css.muted}>Billed to</p>
          {locked ? <p className={css.strong}>{client.name}</p> : (
            <Select label="Client" variant="inline" value={client.id} onValueChange={(clientId) => onChange({ clientId })} options={clients.map((c) => ({ value: c.id, label: c.name, description: c.contact }))} />
          )}
          <p>{client.contact}</p>
          <p className={css.muted}>{client.address}</p>
        </div>
        <dl className={css.dates}>
          <div><dt>Issued</dt><dd>{dateLabel(invoice.issued)}</dd></div>
          <div><dt>Due</dt><dd>{dateLabel(invoice.issued + invoice.terms)}</dd></div>
        </dl>
        <div className={css.due}>
          <p className={css.muted}>{invoice.state === 'paid' ? 'Paid in full' : 'Amount due'}</p>
          <p className={css.big}><Amount value={invoice.state === 'paid' ? sum.total : sum.balance} /></p>
        </div>
      </div>

      <div className={css.lines}>
        <div className={css.lineHead} data-locked={locked || undefined} aria-hidden="true">
          <span className={css.what}>Description</span>
          <span className={css.quantity}>Qty</span>
          <span className={css.rate}>Rate</span>
          <span className={css.lineAmount}>Amount</span>
        </div>
        <Reorder.Group axis="y" as="ul" values={invoice.lines} onReorder={(lines: InvoiceLine[]) => setLines(lines, 'reorder')} aria-label="Line items">
          <AnimatePresence initial={false}>
            {invoice.lines.map((line, at) => (
              <Line
                key={line.id}
                line={line}
                at={at}
                locked={locked}
                onEdit={(patch, field) => setLines(invoice.lines.map((l) => (l.id === line.id ? { ...l, ...patch } : l)), `${line.id}-${field}`)}
                onRemove={() => { setLines(invoice.lines.filter((l) => l.id !== line.id)); onAnnounce('Line removed. Undo is available.') }}
                onMove={(direction) => move(line.id, direction)}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
        {invoice.lines.length === 0 && <p className={css.noLines}>No lines yet. Add one before sending.</p>}
        {!locked && (
          <div className={css.addLine}>
            <Button variant="ghost" size="sm" onClick={addLine}><Plus size={iconSize.md} aria-hidden="true" /> Add line</Button>
          </div>
        )}
      </div>

      <div className={css.foot}>
        <div className={css.note}>
          <label className={css.muted} htmlFor={`note-${invoice.id}`}>Note to client</label>
          {locked ? <p>{invoice.note || 'No note.'}</p> : (
            // reuse-ok: the note is written on the invoice itself, with its own visible label
            <textarea id={`note-${invoice.id}`} className={`${css.cell} ${css.noteField}`} rows={3} placeholder="Purchase order, period covered, thanks" value={invoice.note} onChange={(e) => onChange({ note: e.target.value }, 'note')} />
          )}
        </div>
        <dl className={css.totals}>
          <div><dt>Subtotal</dt><dd><Amount value={sum.subtotal} /></dd></div>
          <div><dt>VAT {invoice.tax}%</dt><dd><Amount value={sum.tax} /></dd></div>
          {invoice.paid > 0 && <div><dt>Received</dt><dd><Amount value={invoice.paid} /></dd></div>}
          <div className={css.total}><dt>{invoice.paid > 0 ? 'Balance' : 'Total'}</dt><dd><Amount value={invoice.paid > 0 ? sum.balance : sum.total} /></dd></div>
        </dl>
      </div>

      <footer className={css.payment}>
        {invoice.bank && <p><span className={css.muted}>Bank transfer</span> {sender.account}</p>}
        {invoice.card && <p><span className={css.muted}>Pay by card</span> pay.northline.example/{invoice.number.toLowerCase()}</p>}
        {!invoice.bank && !invoice.card && <p className={css.warn}>No payment method is shown on this invoice.</p>}
      </footer>
    </article>
  )
}
