/** Sample studio, clients and invoices for InvoiceStudio. Every name, number and account is made up. */

export type InvoiceLine = { id: string; description: string; quantity: number; rate: number }
export type InvoiceEvent = { id: string; text: string; day: number }

export type Invoice = {
  id: string
  number: string
  clientId: string
  state: 'draft' | 'sent' | 'paid'
  /** Days from today. */
  issued: number
  /** Days after the issue date. */
  terms: number
  /** Percent. */
  tax: number
  lines: InvoiceLine[]
  note: string
  /** Amount received so far. */
  paid: number
  /** When it was paid in full, in days from today. */
  paidOn?: number
  bank: boolean
  card: boolean
  reminders: boolean
  history: InvoiceEvent[]
}

export type InvoiceClient = { id: string; name: string; contact: string; email: string; address: string }

export type InvoiceSender = { name: string; address: string; account: string }

export const sampleSender: InvoiceSender = {
  name: 'Northline Studio',
  address: '18 Curtain Road, London EC2A 3NZ',
  account: 'Sort code 04-00-04, account 2231 8907',
}

export const sampleClients: InvoiceClient[] = [
  { id: 'fernway', name: 'Fernway Health', contact: 'Ines Duarte', email: 'accounts@fernway.example', address: '4 Station Approach, Bristol BS1 6QF' },
  { id: 'brightwell', name: 'Brightwell Logistics', contact: 'Peter Osei', email: 'payables@brightwell.example', address: '210 Dock Road, Liverpool L3 4AR' },
  { id: 'oakline', name: 'Oakline Bank', contact: 'Sara Whitfield', email: 'invoices@oakline.example', address: '1 King Street, Leeds LS1 2HH' },
  { id: 'summit', name: 'Summit Learning', contact: 'Arjun Mehta', email: 'finance@summit.example', address: '52 Queen Square, Glasgow G1 3DN' },
  { id: 'harbor', name: 'Harbor Foods', contact: 'Lea Martin', email: 'billing@harbor.example', address: '9 Mill Lane, Norwich NR1 1QL' },
]

/** The fixed day the sample data is read on: Tue 10 Nov 2026. */
const today = Date.UTC(2026, 10, 10)
const long = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
export const dateLabel = (day: number) => long.format(today + day * 86_400_000)
export const toDate = (day: number) => new Date(2026, 10, 10 + day)
export const toDay = (date: Date) => Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - today) / 86_400_000)
/** The first of the sample month, in days from today. */
export const monthStart = -9

const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' })
export const money = (value: number) => pounds.format(value)
const round = (value: number) => Math.round(value * 100) / 100

export function totals(invoice: Invoice) {
  const subtotal = round(invoice.lines.reduce((sum, l) => sum + l.quantity * l.rate, 0))
  const tax = round((subtotal * invoice.tax) / 100)
  const total = round(subtotal + tax)
  return { subtotal, tax, total, balance: round(total - invoice.paid) }
}

export type InvoiceStatus = 'overdue' | 'draft' | 'open' | 'paid'
export const statusOf = (invoice: Invoice): InvoiceStatus =>
  invoice.state === 'draft' ? 'draft' : invoice.state === 'paid' ? 'paid' : invoice.issued + invoice.terms < 0 ? 'overdue' : 'open'

export const statusMeta: Record<InvoiceStatus, { label: string; tone: 'danger' | 'neutral' | 'info' | 'success' }> = {
  overdue: { label: 'Overdue', tone: 'danger' },
  draft: { label: 'Draft', tone: 'neutral' },
  open: { label: 'Awaiting payment', tone: 'info' },
  paid: { label: 'Paid', tone: 'success' },
}

type Row = [number: number, clientId: string, state: Invoice['state'], issued: number, terms: number, lines: [string, number, number][], note?: string]

const build = ([number, clientId, state, issued, terms, lines, note = '']: Row): Invoice => {
  const invoice: Invoice = {
    id: `inv-${number}`, number: `NL-${number}`, clientId, state, issued, terms, tax: 20, note, paid: 0, bank: true, card: state !== 'draft', reminders: true,
    lines: lines.map(([description, quantity, rate], i) => ({ id: `${number}-${i}`, description, quantity, rate })),
    history: [{ id: 'created', text: 'Created', day: issued }],
  }
  if (state !== 'draft') invoice.history.unshift({ id: 'sent', text: 'Sent to client', day: issued })
  if (state === 'paid') {
    invoice.paid = totals(invoice).total
    invoice.paidOn = Math.min(-1, issued + 12)
    invoice.history.unshift({ id: 'paid', text: 'Paid in full', day: invoice.paidOn })
  }
  return invoice
}

export const sampleInvoices: Invoice[] = ([
  [2051, 'oakline', 'draft', 0, 30, [['Design system audit', 1, 4800], ['Component library sprint', 2, 3600], ['Accessibility review', 12, 95]], 'Work delivered between 19 October and 6 November.'],
  [2050, 'harbor', 'draft', -1, 14, [['Ordering app prototype', 1, 3200]]],
  [2048, 'brightwell', 'sent', -41, 30, [['Driver app research', 1, 2900], ['Workshop facilitation', 2, 850]], 'Purchase order BW-7730.'],
  [2046, 'summit', 'sent', -24, 14, [['Course player redesign', 1, 5400]]],
  [2049, 'fernway', 'sent', -6, 30, [['Patient portal design, sprint 4', 1, 6200], ['Usability sessions', 6, 240]], 'Purchase order FW-1182.'],
  [2047, 'oakline', 'sent', -12, 30, [['Onboarding flow copy', 18, 90], ['Legal review support', 4, 140]]],
  [2045, 'harbor', 'paid', -15, 14, [['Brand refresh, phase two', 1, 2750]]],
  [2044, 'fernway', 'paid', -20, 30, [['Patient portal design, sprint 3', 1, 6200]]],
  [2043, 'summit', 'paid', -38, 14, [['Discovery workshop', 1, 1800]]],
] as Row[]).map(build)
