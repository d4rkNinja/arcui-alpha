/** Sample data for the fictional Northstar Studio. Replace with your own records. */
export type InvoiceStatus = 'draft' | 'sent' | 'paid'

export interface InvoiceLine {
  /** Line description. */
  description: string
  /** Whole quantity from 0 to 999. */
  quantity: number
  /** Unit rate in USD. */
  rate: number
}

export interface StudioLine {
  /** Stable key for reordering. */
  id: string
  /** Line description. */
  what: string
  /** Quantity. */
  qty: number
  /** Unit rate in USD. */
  rate: number
}

export interface StudioInvoice {
  /** Invoice number, such as NS-1049. */
  id: string
  /** Name of the client it is billed to. */
  client: string
  /** Draft, sent or paid. A sent invoice past its due day reads as overdue. */
  status: InvoiceStatus
  /** Issue day as YYYY-MM-DD. */
  issued: string
  /** Payment terms in days. */
  terms: number
  /** Sales tax as a fraction, such as 0.08875. */
  tax: number
  /** Lines of work. */
  lines: StudioLine[]
  /** Note printed under the lines. */
  notes: string
  /** Day it was paid as YYYY-MM-DD, when paid. */
  paidOn?: string
}

export interface InvoiceClient {
  /** Company name. */
  name: string
  /** Person who receives invoices. */
  contact: string
  /** Street line. */
  street: string
  /** City line. */
  city: string
  /** Email of the contact. */
  email: string
}

export interface InvoiceStudioInfo {
  /** Studio name printed on the page. */
  name: string
  /** One line address. */
  address: string
  /** Payment page address, without the invoice number. */
  payLink: string
  /** Bank transfer instructions. */
  bank: string
  /** Billing email. */
  email: string
}

/** The sample date: Thursday 12 November 2026. */
export const studioToday = '2026-11-12'

export const studioInfo: InvoiceStudioInfo = {
  name: 'Northstar Studio',
  address: '44 Hudson Street, New York, NY 10013',
  payLink: 'pay.northstar.studio/ns-',
  bank: 'Chase, routing 021000021, account ending 4821',
  email: 'billing@northstar.studio',
}

export const invoiceClients: InvoiceClient[] = [
  { name: 'Parallax Robotics', contact: 'Ryan Sullivan', street: '18 Foundry Row', city: 'Boston, MA 02210', email: 'ap@parallax.example' },
  { name: 'Sable Audio', contact: 'Hannah Walsh', street: '902 Mercer Street', city: 'Seattle, WA 98109', email: 'finance@sable.example' },
  { name: 'Kestrel Analytics', contact: 'Daniel Kim', street: '7 Canal Quay', city: 'Austin, TX 78701', email: 'ap@kestrel.example' },
  { name: 'Harbor & Pine', contact: 'Chloe Nguyen', street: '31 Pier Road', city: 'Portland, ME 04101', email: 'books@harborpine.example' },
  { name: 'Arbor Pediatrics', contact: 'Ava Mitchell', street: '4 Linden Court', city: 'Madison, WI 53703', email: 'office@arbor.example' },
  { name: 'Cinder Labs', contact: 'Jordan Reyes', street: '220 Kiln Avenue', city: 'Denver, CO 80202', email: 'ap@cinder.example' },
  { name: 'Lumen Optics', contact: 'Olivia Bennett', street: '220 Kent Avenue', city: 'Brooklyn, NY 11249', email: 'ap@lumen.example' },
]

const line = (id: string, what: string, qty: number, rate: number): StudioLine => ({ id, what, qty, rate })

export const studioInvoices: StudioInvoice[] = [
  {
    id: 'NS-1049', client: 'Lumen Optics', status: 'draft', issued: '2026-11-12', terms: 30, tax: 0.08875, notes: 'Brand identity work for October.',
    lines: [line('1049a', 'Brand strategy workshop', 1, 3200), line('1049b', 'Identity system', 1, 6800), line('1049c', 'Packaging templates', 4, 450), line('1049d', 'Production support, hours', 12, 165)],
  },
  {
    id: 'NS-1048', client: 'Cinder Labs', status: 'draft', issued: '2026-11-11', terms: 14, tax: 0.08875, notes: 'Illustration set for the product site.',
    lines: [line('1048a', 'Product illustration set', 1, 2400), line('1048b', 'Icon pack', 1, 1800)],
  },
  {
    id: 'NS-1047', client: 'Parallax Robotics', status: 'sent', issued: '2026-09-28', terms: 30, tax: 0.08875, notes: 'Thank you for your business.',
    lines: [line('1047a', 'Design system audit', 1, 7200), line('1047b', 'Component library', 1, 4374)],
  },
  {
    id: 'NS-1046', client: 'Sable Audio', status: 'sent', issued: '2026-10-05', terms: 30, tax: 0.08875, notes: 'Thank you for your business.',
    lines: [line('1046a', 'Packaging concept', 1, 3510), line('1046b', 'Print files', 1, 2000)],
  },
  {
    id: 'NS-1045', client: 'Kestrel Analytics', status: 'sent', issued: '2026-11-05', terms: 30, tax: 0.08875, notes: 'Dashboard visual design.',
    lines: [line('1045a', 'Dashboard design', 1, 9000), line('1045b', 'Chart style guide', 1, 3676)],
  },
  {
    id: 'NS-1044', client: 'Harbor & Pine', status: 'sent', issued: '2026-11-03', terms: 30, tax: 0.08875, notes: 'Seasonal campaign.',
    lines: [line('1044a', 'Campaign art direction', 1, 3510), line('1044b', 'Social templates', 1, 2000)],
  },
  { id: 'NS-1043', client: 'Arbor Pediatrics', status: 'paid', issued: '2026-10-20', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-11-09', lines: [line('1043a', 'Waiting room signage', 1, 4200)] },
  { id: 'NS-1042', client: 'Arbor Pediatrics', status: 'paid', issued: '2026-10-12', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-11-02', lines: [line('1042a', 'Patient leaflet', 1, 3059)] },
  { id: 'NS-1041', client: 'Parallax Robotics', status: 'paid', issued: '2026-10-15', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-11-06', lines: [line('1041a', 'Pitch deck', 1, 4500)] },
  { id: 'NS-1040', client: 'Kestrel Analytics', status: 'paid', issued: '2026-10-01', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-10-20', lines: [line('1040a', 'Report template', 1, 3800)] },
  { id: 'NS-1039', client: 'Harbor & Pine', status: 'paid', issued: '2026-09-25', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-10-14', lines: [line('1039a', 'Menu redesign', 1, 2900)] },
  { id: 'NS-1038', client: 'Arbor Pediatrics', status: 'paid', issued: '2026-09-18', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-10-03', lines: [line('1038a', 'Brand colours', 1, 2100)] },
]

const dayMs = 86_400_000
const parse = (iso: string) => Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)))

/** Adds days to an ISO day. */
export function addDays(iso: string, days: number): string {
  return new Date(parse(iso) + days * dayMs).toISOString().slice(0, 10)
}

/** Whole days from one ISO day to another. */
export function daysBetween(from: string, to: string): number {
  return Math.round((parse(to) - parse(from)) / dayMs)
}

/** Formats an ISO day as Nov 12, 2026. */
export function formatDay(iso: string, withYear = true): string {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(new Date(parse(iso)))
}
