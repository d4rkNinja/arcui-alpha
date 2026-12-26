/** Sample data for the webhook console. Every name, id and payload is made up. */

export interface Delivery {
  id: string
  type: string
  code: number
  /** Response time in milliseconds. */
  ms: number
  /** Wall clock time of the attempt, HH:MM:SS. */
  time: string
  attempt: number
  /** Index of the half hour bar this delivery falls in, 0 to 47. */
  bar: number
  resolved?: boolean
  fresh?: boolean
}

export interface Endpoint {
  id: string
  name: string
  url: string
  events: number
  addedBy: string
  addedOn: string
  secret: string
  api: string
  /** Events per half hour for the last 24 hours, oldest first. */
  bars: number[]
  deliveries: Delivery[]
}

const BAR_COUNT = 48

/** Spreads `total` events over 48 half hours following a daily curve, so the bars always add up. */
export function buildBars(total: number, peaks: number[]): number[] {
  const weights = Array.from({ length: BAR_COUNT }, (_, i) => {
    const hour = (15 + i / 2) % 24
    const day = 0.55 + 0.45 * Math.sin(((hour - 6) / 24) * Math.PI * 2 - 0.4)
    const bump = peaks.reduce((n, p) => n + Math.exp(-(((i - p) / 3) ** 2)) * 0.7, 0)
    const wobble = 1 + 0.18 * Math.sin(i * 2.3) + 0.12 * Math.cos(i * 1.1)
    return Math.max(0.04, (day + bump) * wobble)
  })
  const sum = weights.reduce((a, b) => a + b, 0)
  const raw = weights.map((w) => (w / sum) * total)
  const bars = raw.map(Math.floor)
  let left = total - bars.reduce((a, b) => a + b, 0)
  raw
    .map((v, i) => ({ i, r: v - Math.floor(v) }))
    .sort((a, b) => b.r - a.r)
    .forEach(({ i }) => {
      if (left > 0) {
        bars[i] += 1
        left -= 1
      }
    })
  return bars
}

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
/** Stable fake id for a delivery. */
export function fakeId(seed: number, prefix = 'evt_'): string {
  let s = (seed * 7919 + 104729) % 2147483647
  let out = prefix
  for (let i = 0; i < 10; i++) {
    s = (s * 16807) % 2147483647
    out += ALPHABET[s % ALPHABET.length]
  }
  return out
}

const delivery = (id: string, type: string, code: number, ms: number, time: string, bar: number): Delivery => ({ id, type, code, ms, time, attempt: 1, bar })

export const ENDPOINTS: Endpoint[] = [
  {
    id: 'ledger',
    name: 'Ledger sync',
    url: 'ledger.fernway.example/v1/halden/events',
    events: 297,
    addedBy: 'Emma Collins',
    addedOn: 'Mar 4, 2026',
    secret: 'whsec_••••7f3a',
    api: '2026-08-01',
    bars: buildBars(297, [38, 42, 5]),
    deliveries: [
      delivery(fakeId(1), 'invoice.paid', 200, 142, '14:31:08', 46),
      delivery('evt_GAYU3UijOD', 'invoice.payment_failed', 500, 2318, '14:12:44', 46),
      delivery(fakeId(3), 'payout.paid', 200, 98, '13:47:02', 45),
      delivery(fakeId(4), 'invoice.paid', 504, 30000, '11:05:19', 38),
      delivery(fakeId(5), 'refund.created', 200, 121, '10:22:51', 36),
      delivery(fakeId(6), 'invoice.paid', 500, 1904, '09:14:36', 36),
      delivery(fakeId(7), 'customer.updated', 200, 87, '08:51:20', 34),
      delivery(fakeId(8), 'invoice.finalized', 200, 133, '07:30:14', 32),
    ],
  },
  {
    id: 'orders',
    name: 'Order fulfilment',
    url: 'api.fernway.example/webhooks/halden',
    events: 842,
    addedBy: 'Marcus Johnson',
    addedOn: 'Feb 12, 2026',
    secret: 'whsec_••••c91d',
    api: '2026-08-01',
    bars: buildBars(842, [40, 44, 8]),
    deliveries: [
      delivery(fakeId(11), 'order.created', 200, 76, '14:29:41', 46),
      delivery(fakeId(12), 'order.paid', 200, 92, '14:02:10', 45),
      delivery(fakeId(13), 'order.shipped', 200, 110, '13:15:57', 44),
      delivery(fakeId(14), 'order.created', 200, 81, '12:48:03', 42),
      delivery(fakeId(15), 'order.refunded', 200, 104, '11:37:26', 40),
    ],
  },
  {
    id: 'ops',
    name: 'Ops alerts',
    url: 'hooks.fernway.example/ops/halden',
    events: 126,
    addedBy: 'Jasmine Brooks',
    addedOn: 'Jan 20, 2026',
    secret: 'whsec_••••2be8',
    api: '2026-05-14',
    bars: buildBars(126, [30, 46]),
    deliveries: [
      delivery(fakeId(21), 'alert.opened', 200, 64, '13:58:19', 45),
      delivery(fakeId(22), 'alert.resolved', 200, 71, '12:11:45', 41),
      delivery(fakeId(23), 'alert.opened', 200, 59, '09:40:02', 34),
    ],
  },
]

export const STATUS_TEXT: Record<number, string> = { 200: 'OK', 500: 'Internal Server Error', 504: 'Gateway Timeout' }

export function responseBody(code: number): string {
  if (code === 500) return '{"error":"ledger_write_failed","message":"connection pool exhausted"}'
  if (code === 504) return '{"error":"upstream_timeout","message":"no response within 30s"}'
  return '{"received":true}'
}

const OBJECTS: Record<string, { object: string; prefix: string }> = {
  invoice: { object: 'invoice', prefix: 'in_' },
  payout: { object: 'payout', prefix: 'po_' },
  refund: { object: 'refund', prefix: 're_' },
  customer: { object: 'customer', prefix: 'cus_' },
  order: { object: 'order', prefix: 'ord_' },
  alert: { object: 'alert', prefix: 'alr_' },
}

export function payloadFor(d: Delivery, index: number): Record<string, unknown> {
  const kind = d.type.split('.')[0]
  const meta = OBJECTS[kind] ?? { object: kind, prefix: 'obj_' }
  const object: Record<string, unknown> = {
    id: fakeId(index + 40, meta.prefix),
    object: meta.object,
  }
  if (kind === 'invoice') {
    object.number = `FW-2026-${1179 + index}`
    object.customer = fakeId(index + 60, 'cus_')
    object.amount_due = 48200 + index * 1300
    object.currency = 'usd'
    object.status = d.code < 300 ? 'paid' : 'open'
  } else {
    object.amount = 12500 + index * 900
    object.currency = 'usd'
    object.status = d.code < 300 ? 'succeeded' : 'pending'
  }
  return {
    id: d.id,
    type: d.type,
    created: 1790086364 - index * 3600,
    api_version: '2026-08-01',
    livemode: true,
    data: { object },
    request: { id: fakeId(index + 80, 'req_'), idempotency_key: null },
  }
}

export function headersFor(d: Delivery): Array<[string, string]> {
  return [
    ['Content-Type', 'application/json'],
    ['User-Agent', 'Halden-Webhooks/2026-08'],
    ['X-Halden-Event-Id', d.id],
    ['X-Halden-Delivery-Attempt', String(d.attempt)],
    ['X-Halden-Signature', 't=1790086364,v1=••••••••'],
    ['Content-Length', '612'],
  ]
}

export function formatMs(ms: number): string {
  return ms >= 10000 ? `${(ms / 1000).toFixed(1)} s` : `${ms.toLocaleString('en-US')} ms`
}
