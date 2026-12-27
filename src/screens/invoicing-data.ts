/** Sample ledger for the fictional Tallow Lane Books, a second hand bookshop with a cellar. Replace with your own records. */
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
  /** Invoice number, such as TL-2210. */
  id: string
  /** Name of the customer it is billed to. */
  client: string
  /** Draft, sent or paid. A sent invoice past its due day reads as late. */
  status: InvoiceStatus
  /** Issue day as YYYY-MM-DD. */
  issued: string
  /** Payment terms in days. */
  terms: number
  /** Tax as a fraction, such as 0.0625. */
  tax: number
  /** Lines of work. */
  lines: StudioLine[]
  /** Note printed under the lines. */
  notes: string
  /** Day it was paid as YYYY-MM-DD, when paid. */
  paidOn?: string
}

export interface InvoiceClient {
  /** Customer name. */
  name: string
  /** Person who receives invoices. */
  contact: string
  /** Street line. */
  street: string
  /** Town line. */
  city: string
  /** Email of the contact. */
  email: string
}

export interface InvoiceStudioInfo {
  /** Shop name printed on the page. */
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
  name: 'Tallow Lane Books',
  address: '9 Tallow Lane, Marlow Down, MD2 4RT',
  payLink: 'pay.tallowlane.example/tl-',
  bank: 'Marlow Savings Co-op, sort code 40-11-09, account ending 0417',
  email: 'ledger@tallowlane.example',
}

export const invoiceClients: InvoiceClient[] = [
  { name: 'Marlow Library Friends', contact: 'Wilhelmina Aldous', street: '3 Chapel Steps', city: 'Marlow Down, MD1 2AB', email: 'accounts@marlowfriends.example' },
  { name: 'Pennywhistle Cafe', contact: 'Tobias Oyelaran', street: '12 Cobb Alley', city: 'Marlow Down, MD1 5QN', email: 'tobias@pennywhistle.example' },
  { name: 'Holloway Primary School', contact: 'Marguerite Dunmore', street: '1 School Walk', city: 'Holloway Green, HG4 8LT', email: 'office@hollowayprimary.example' },
  { name: 'Greywether Theatre', contact: 'Cosmo Ashgrove', street: 'Stage Door Lane', city: 'Greywether, GW3 1PD', email: 'props@greywether.example' },
  { name: 'Orchard and Vine Hotel', contact: 'Perpetua Vane', street: '40 Orchard Row', city: 'Tilbury Fen, TF7 6EH', email: 'manager@orchardvine.example' },
  { name: 'Loomis Collection', contact: 'Ignatius Loomis', street: 'The Old Rectory', city: 'Saltmarsh, SM2 9XA', email: 'ignatius@loomis.example' },
  { name: 'Teague and Daughter Bindery', contact: 'Bryony Teague', street: '5 Glue Pot Yard', city: 'Marlow Down, MD3 7JU', email: 'bryony@teaguebindery.example' },
]

const line = (id: string, what: string, qty: number, rate: number): StudioLine => ({ id, what, qty, rate })

export const studioInvoices: StudioInvoice[] = [
  {
    id: 'TL-2210', client: 'Orchard and Vine Hotel', status: 'draft', issued: '2026-11-12', terms: 30, tax: 0.0625, notes: 'Reading room wall, first fit. Cellar stock list attached.',
    lines: [line('2210a', 'Library wall dressing, per metre', 14, 85), line('2210b', 'Leather spine sets, hand sorted', 6, 120), line('2210c', 'Cellar pick and shelving, hours', 5, 48), line('2210d', 'Bookplate stamping, per plate', 40, 2.5)],
  },
  {
    id: 'TL-2209', client: 'Greywether Theatre', status: 'draft', issued: '2026-11-11', terms: 14, tax: 0.0625, notes: 'Props for the winter run.',
    lines: [line('2209a', 'Period prop books, box lot', 3, 210), line('2209b', 'Dummy spine hire, per week', 4, 65)],
  },
  {
    id: 'TL-2208', client: 'Marlow Library Friends', status: 'sent', issued: '2026-09-28', terms: 30, tax: 0.0625, notes: 'Thank you for supporting the shop.',
    lines: [line('2208a', 'Donated lot appraisal', 1, 540), line('2208b', 'Cellar sort, hours', 18, 42)],
  },
  {
    id: 'TL-2207', client: 'Pennywhistle Cafe', status: 'sent', issued: '2026-10-05', terms: 30, tax: 0.0625, notes: 'Thank you for supporting the shop.',
    lines: [line('2207a', 'Shelf dressing, per metre', 6, 85), line('2207b', 'Reading lamp restoration', 2, 64)],
  },
  {
    id: 'TL-2206', client: 'Holloway Primary School', status: 'sent', issued: '2026-11-05', terms: 30, tax: 0, notes: 'Class sets for the spring term.',
    lines: [line('2206a', 'Class set, junior fiction', 4, 160), line('2206b', 'Spine labelling, per book', 120, 0.9)],
  },
  {
    id: 'TL-2205', client: 'Loomis Collection', status: 'sent', issued: '2026-11-03', terms: 30, tax: 0.0625, notes: 'First editions from cellar rack C.',
    lines: [line('2205a', 'First edition, boxed', 1, 1450), line('2205b', 'Archival wrap', 3, 38)],
  },
  { id: 'TL-2204', client: 'Teague and Daughter Bindery', status: 'paid', issued: '2026-10-20', terms: 14, tax: 0.0625, notes: 'Paid, thank you.', paidOn: '2026-11-09', lines: [line('2204a', 'Marbled endpaper stock', 8, 36)] },
  { id: 'TL-2203', client: 'Teague and Daughter Bindery', status: 'paid', issued: '2026-10-12', terms: 14, tax: 0.0625, notes: 'Paid, thank you.', paidOn: '2026-11-02', lines: [line('2203a', 'Calf offcuts, bundle', 5, 52)] },
  { id: 'TL-2202', client: 'Marlow Library Friends', status: 'paid', issued: '2026-10-15', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-11-06', lines: [line('2202a', 'Book sale table hire', 3, 75)] },
  { id: 'TL-2201', client: 'Greywether Theatre', status: 'paid', issued: '2026-10-01', terms: 14, tax: 0.0625, notes: 'Paid, thank you.', paidOn: '2026-10-20', lines: [line('2201a', 'Gothic novel set', 1, 380)] },
  { id: 'TL-2200', client: 'Pennywhistle Cafe', status: 'paid', issued: '2026-09-25', terms: 14, tax: 0.0625, notes: 'Paid, thank you.', paidOn: '2026-10-14', lines: [line('2200a', 'Menu board frames', 4, 55)] },
  { id: 'TL-2199', client: 'Holloway Primary School', status: 'paid', issued: '2026-09-18', terms: 14, tax: 0, notes: 'Paid, thank you.', paidOn: '2026-10-03', lines: [line('2199a', 'Reading corner starter lot', 1, 295)] },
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
