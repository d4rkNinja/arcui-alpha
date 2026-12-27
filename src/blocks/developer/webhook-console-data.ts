/** Sample data for the webhook console. Every name, id and payload belongs to an invented creamery. */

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
    id: 'freezers',
    name: 'Cabinet probes',
    url: 'probe.tallowfield.example/v2/readings',
    events: 461,
    addedBy: 'Ysolde Brennan',
    addedOn: 'Mar 3, 2026',
    secret: 'whk_••••4d2e',
    api: '2026-09-15',
    bars: buildBars(461, [41, 33, 10]),
    deliveries: [
      delivery(fakeId(101), 'cabinet.reading', 200, 118, '17:41:26', 47),
      delivery(fakeId(102), 'cabinet.warm_alarm', 429, 74, '17:18:09', 46),
      delivery(fakeId(103), 'batch.hardened', 200, 163, '16:02:51', 44),
      delivery(fakeId(104), 'cabinet.door_ajar', 408, 20000, '14:35:40', 41),
      delivery(fakeId(105), 'cabinet.reading', 200, 109, '12:20:07', 36),
      delivery(fakeId(106), 'cabinet.warm_alarm', 502, 912, '10:48:33', 33),
      delivery(fakeId(107), 'batch.hardened', 200, 95, '09:15:18', 30),
      delivery(fakeId(108), 'cabinet.reading', 200, 127, '07:52:44', 27),
    ],
  },
  {
    id: 'preorders',
    name: 'Pre-order desk',
    url: 'desk.tallowfield.example/inbound/tallow',
    events: 1096,
    addedBy: 'Casimir Oyelaran',
    addedOn: 'Nov 28, 2025',
    secret: 'whk_••••a07b',
    api: '2026-09-15',
    bars: buildBars(1096, [43, 36, 14]),
    deliveries: [
      delivery(fakeId(111), 'preorder.placed', 200, 58, '17:36:12', 47),
      delivery(fakeId(112), 'preorder.paid', 200, 87, '17:02:45', 46),
      delivery(fakeId(113), 'flavour.sold_out', 200, 131, '16:19:30', 44),
      delivery(fakeId(114), 'preorder.placed', 200, 69, '15:48:21', 43),
      delivery(fakeId(115), 'preorder.collected', 200, 102, '14:10:59', 40),
      delivery(fakeId(116), 'preorder.refunded', 200, 144, '12:55:03', 37),
    ],
  },
  {
    id: 'vans',
    name: 'Van tracker',
    url: 'fleet.tallowfield.example/hooks/vans',
    events: 173,
    addedBy: 'Perpetua Lindqvist',
    addedOn: 'Aug 9, 2025',
    secret: 'whk_••••91cc',
    api: '2026-04-02',
    bars: buildBars(173, [34, 44]),
    deliveries: [
      delivery(fakeId(121), 'van.loaded', 200, 52, '17:05:37', 46),
      delivery(fakeId(122), 'van.arrived', 200, 66, '15:33:08', 43),
      delivery(fakeId(123), 'van.departed', 200, 49, '11:28:51', 34),
    ],
  },
]

export const STATUS_TEXT: Record<number, string> = { 200: 'Accepted', 408: 'Timed out', 429: 'Slow down', 502: 'Bad gateway' }

export function responseBody(code: number): string {
  if (code === 429) return '{"error":"rate_limited","retry_after":30}'
  if (code === 502) return '{"error":"upstream_down","message":"probe gateway did not answer"}'
  if (code === 408) return '{"error":"no_reply","message":"nothing came back within 20s"}'
  return '{"received":true}'
}

const FLAVOURS = ['Burnt honey and fig', 'Salted rhubarb ripple', 'Chestnut and rum', 'Blackcurrant leaf']
const CABINETS = ['Cabinet A', 'Cabinet B', 'Cabinet C']
const ROUTES = ['Canal towpath', 'Chapel hill', 'Dock market']

const OBJECTS: Record<string, { object: string; prefix: string }> = {
  cabinet: { object: 'cabinet', prefix: 'cab_' },
  batch: { object: 'batch', prefix: 'bch_' },
  preorder: { object: 'preorder', prefix: 'ord_' },
  flavour: { object: 'flavour', prefix: 'fla_' },
  van: { object: 'van', prefix: 'vn_' },
}

export function payloadFor(d: Delivery, index: number): Record<string, unknown> {
  const kind = d.type.split('.')[0]
  const meta = OBJECTS[kind] ?? { object: kind, prefix: 'obj_' }
  const ok = d.code < 300
  const object: Record<string, unknown> = {
    id: fakeId(index + 140, meta.prefix),
    object: meta.object,
  }
  if (kind === 'cabinet') {
    object.unit = CABINETS[index % CABINETS.length]
    object.temp_c = ok ? -19.1 + (index % 3) * 0.3 : -7.4 + (index % 2)
    object.state = ok ? 'holding' : 'drifting'
  } else if (kind === 'batch') {
    object.flavour = FLAVOURS[index % FLAVOURS.length]
    object.litres = 32 + (index % 4) * 6
    object.state = ok ? 'set' : 'churning'
  } else if (kind === 'preorder') {
    object.number = `TF-26-${2204 + index}`
    object.flavour = FLAVOURS[index % FLAVOURS.length]
    object.tubs = 1 + (index % 4)
    object.total_pence = 1180 * (1 + (index % 4))
    object.state = ok ? 'booked' : 'waiting'
  } else if (kind === 'flavour') {
    object.name = FLAVOURS[index % FLAVOURS.length]
    object.tubs_left = 0
  } else if (kind === 'van') {
    object.route = ROUTES[index % ROUTES.length]
    object.stops = 4 + (index % 5)
    object.state = ok ? 'on_time' : 'late'
  } else {
    object.note = 'Sample event from the console'
  }
  return {
    id: d.id,
    event: d.type,
    sent_at: 1792412000 - index * 5400,
    api_version: '2026-09-15',
    live: true,
    payload: { object },
    meta: { request: fakeId(index + 180, 'req_'), replay_of: null },
  }
}

export function headersFor(d: Delivery): Array<[string, string]> {
  return [
    ['Content-Type', 'application/json'],
    ['User-Agent', 'Tallow-Hooks/2026-09'],
    ['X-Tallow-Event', d.id],
    ['X-Tallow-Try', String(d.attempt)],
    ['X-Tallow-Signature', 't=1792412000,v1=••••••••'],
    ['Content-Length', '534'],
  ]
}

export function formatMs(ms: number): string {
  return ms >= 10000 ? `${(ms / 1000).toFixed(1)} s` : `${ms.toLocaleString('en-US')} ms`
}
