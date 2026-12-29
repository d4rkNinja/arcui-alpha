/** Sample data for the webhook console. Every endpoint, id and payload is made up. */

export interface Delivery {
  id: string
  type: string
  code: number
  /** Response time in milliseconds. */
  ms: number
  /** Wall clock time of the attempt, HH:MM:SS. */
  time: string
  attempt: number
  /** Index of the half hour slot this delivery falls in, 0 to 47. */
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

/** Spreads `total` events over 48 half hours following a daily curve, so the slots always add up. The first slot starts at 18:00. */
export function buildBars(total: number, peaks: number[]): number[] {
  const weights = Array.from({ length: BAR_COUNT }, (_, i) => {
    const hour = (18 + i / 2) % 24
    const day = 0.5 + 0.5 * Math.sin(((hour - 7) / 24) * Math.PI * 2 - 0.2)
    const bump = peaks.reduce((n, p) => n + Math.exp(-(((i - p) / 2.5) ** 2)) * 0.8, 0)
    const wobble = 1 + 0.2 * Math.sin(i * 1.7) + 0.1 * Math.cos(i * 2.9)
    return Math.max(0.03, (day + bump) * wobble)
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
  let s = (seed * 6203 + 90007) % 2147483647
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
    id: 'billing',
    name: 'Accounting sync',
    url: 'books.northwind.example/hooks/billing',
    events: 461,
    addedBy: 'Amara Okafor',
    addedOn: 'Mar 3, 2026',
    secret: 'whsec_••••4d2e',
    api: '2026-09-15',
    bars: buildBars(461, [41, 33, 10]),
    deliveries: [
      delivery(fakeId(101), 'invoice.paid', 200, 118, '17:41:26', 47),
      delivery(fakeId(102), 'invoice.payment_failed', 429, 74, '17:18:09', 46),
      delivery(fakeId(103), 'subscription.updated', 200, 163, '16:02:51', 44),
      delivery(fakeId(104), 'invoice.finalized', 408, 20000, '14:35:40', 41),
      delivery(fakeId(105), 'invoice.paid', 200, 109, '12:20:07', 36),
      delivery(fakeId(106), 'refund.created', 502, 912, '10:48:33', 33),
      delivery(fakeId(107), 'subscription.created', 200, 95, '09:15:18', 30),
    ],
  },
  {
    id: 'crm',
    name: 'CRM updates',
    url: 'crm.northwind.example/inbound/accounts',
    events: 1096,
    addedBy: 'Daniel Ferreira',
    addedOn: 'Nov 28, 2025',
    secret: 'whsec_••••a07b',
    api: '2026-09-15',
    bars: buildBars(1096, [43, 36, 14]),
    deliveries: [
      delivery(fakeId(111), 'member.invited', 200, 58, '17:36:12', 47),
      delivery(fakeId(112), 'subscription.created', 200, 87, '17:02:45', 46),
      delivery(fakeId(113), 'project.created', 200, 131, '16:19:30', 44),
      delivery(fakeId(114), 'member.removed', 200, 69, '15:48:21', 43),
      delivery(fakeId(115), 'member.invited', 200, 102, '14:10:59', 40),
    ],
  },
  {
    id: 'deploys',
    name: 'Deploy notifier',
    url: 'ops.northwind.example/hooks/deploys',
    events: 173,
    addedBy: 'Lena Hoffmann',
    addedOn: 'Aug 9, 2025',
    secret: 'whsec_••••91cc',
    api: '2026-04-02',
    bars: buildBars(173, [34, 44]),
    deliveries: [
      delivery(fakeId(121), 'deployment.succeeded', 200, 52, '17:05:37', 46),
      delivery(fakeId(122), 'deployment.started', 200, 66, '15:33:08', 43),
      delivery(fakeId(123), 'deployment.succeeded', 200, 49, '11:28:51', 34),
    ],
  },
]

export const STATUS_TEXT: Record<number, string> = { 200: 'OK', 408: 'Request timeout', 429: 'Too many requests', 502: 'Bad gateway' }

export function responseBody(code: number): string {
  if (code === 429) return '{"error":"rate_limited","retry_after":30}'
  if (code === 502) return '{"error":"upstream_down","message":"Ledger service did not answer"}'
  if (code === 408) return '{"error":"no_reply","message":"No response within 20s"}'
  return '{"received":true}'
}

const PLANS = ['Team', 'Business', 'Starter']
const PEOPLE = ['priya@northwind.example', 'jonas@northwind.example', 'mei@northwind.example']

export function payloadFor(d: Delivery, index: number): Record<string, unknown> {
  const kind = d.type.split('.')[0]
  const object: Record<string, unknown> = { id: fakeId(index + 140, `${kind.slice(0, 3)}_`), object: kind }
  if (kind === 'invoice' || kind === 'refund') {
    object.number = `INV-26-${2204 + index}`
    object.amount_cents = 4800 * (1 + (index % 4))
    object.currency = 'usd'
    object.status = d.code < 300 ? 'settled' : 'open'
  } else if (kind === 'subscription') {
    object.plan = PLANS[index % PLANS.length]
    object.seats = 5 + (index % 4) * 3
    object.status = 'active'
  } else if (kind === 'member') {
    object.email = PEOPLE[index % PEOPLE.length]
    object.role = 'editor'
  } else if (kind === 'deployment') {
    object.service = 'billing-api'
    object.commit = 'a41f9c2'
    object.environment = 'production'
  } else {
    object.name = 'Sample record'
  }
  return { id: d.id, type: d.type, created: 1792412000 - index * 5400, api_version: '2026-09-15', livemode: false, data: { object } }
}

export function headersFor(d: Delivery): Array<[string, string]> {
  return [
    ['Content-Type', 'application/json'],
    ['User-Agent', 'Northwind-Webhooks/1.0'],
    ['Webhook-Id', d.id],
    ['Webhook-Attempt', String(d.attempt)],
    ['Webhook-Signature', 't=1792412000,v1=5f2b…c91a'],
  ]
}

export function formatMs(ms: number): string {
  return ms >= 10000 ? `${(ms / 1000).toFixed(1)} s` : `${ms.toLocaleString('en-US')} ms`
}
