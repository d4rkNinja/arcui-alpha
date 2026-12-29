'use client'
import { motion } from 'motion/react'
import type { KeyboardEvent } from 'react'
import { ElasticIndicator, GlideHighlight } from '../../design-system/motion/indicator'
import { transitions } from '../../design-system/motion/presets'
import { dateLabel, money, statusMeta, statusOf, totals, type Invoice, type InvoiceClient, type InvoiceStatus } from './invoice-studio-data'
import css from './invoice-studio.module.css'

const order: InvoiceStatus[] = ['overdue', 'draft', 'open', 'paid']

export type InvoiceListProps = {
  invoices: Invoice[]
  clients: InvoiceClient[]
  selected: string | null
  /** `open` is true for a click or Enter, false while arrowing through. */
  onSelect: (id: string, open: boolean) => void
}

/** Invoices grouped by status, with one tab stop. Arrows move the selection. */
export function InvoiceList({ invoices, clients, selected, onSelect }: InvoiceListProps) {
  const groups = order.map((status) => ({ status, rows: invoices.filter((i) => statusOf(i) === status) })).filter((g) => g.rows.length)
  const flat = groups.flatMap((g) => g.rows)
  const stop = flat.some((i) => i.id === selected) ? selected : flat[0]?.id

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = flat.findIndex((i) => i.id === (event.target as HTMLElement).dataset.invoice)
    if (at < 0) return
    const to = event.key === 'ArrowDown' ? at + 1 : event.key === 'ArrowUp' ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? flat.length - 1 : null
    if (to === null) return
    event.preventDefault()
    const next = flat[Math.max(0, Math.min(flat.length - 1, to))]
    onSelect(next.id, false)
    event.currentTarget.querySelector<HTMLElement>(`[data-invoice="${next.id}"]`)?.focus()
  }

  return (
    <div className={css.rows} onKeyDown={onKeyDown}>
      <GlideHighlight hover="[data-invoice]" className={css.glide} />
      <ElasticIndicator selector='[aria-current="true"]' className={css.mark} />
      {groups.map(({ status, rows }) => (
        <motion.section key={status} layout="position" transition={transitions.layout} aria-label={statusMeta[status].label}>
          <h3 className={css.groupHead} data-status={status}>
            {statusMeta[status].label}
            <span>{money(rows.reduce((sum, i) => sum + (status === 'paid' ? totals(i).total : totals(i).balance), 0))}</span>
          </h3>
          <ul>
            {rows.map((invoice) => {
              const client = clients.find((c) => c.id === invoice.clientId)
              const due = invoice.issued + invoice.terms
              const when = status === 'paid' ? `paid ${dateLabel(invoice.paidOn ?? 0)}` : status === 'draft' ? 'not sent' : status === 'overdue' ? `${-due} days late` : `due ${dateLabel(due)}`
              return (
                <motion.li key={invoice.id} layout="position" transition={transitions.layout}>
                  {/* reuse-ok: an invoice row is one hit area with two lines and an amount */}
                  <button type="button" className={css.invoiceRow} data-invoice={invoice.id} tabIndex={invoice.id === stop ? 0 : -1} aria-current={invoice.id === selected ? 'true' : undefined} onClick={() => onSelect(invoice.id, true)}>
                    <span className={css.rowClient}>{client?.name}</span>
                    <span className={css.rowAmount}>{money(totals(invoice).total)}</span>
                    <span className={css.rowMeta}>{invoice.number}</span>
                    <span className={css.rowWhen} data-status={status}>{when}</span>
                  </button>
                </motion.li>
              )
            })}
          </ul>
        </motion.section>
      ))}
    </div>
  )
}
