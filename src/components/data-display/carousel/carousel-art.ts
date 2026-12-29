/** Original sample artwork for the carousel scene: five workspace templates drawn as screens on tinted backdrops. */
const font = `font-family="Inter,'Segoe UI',Helvetica,Arial,sans-serif"`
const box = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`
const text = (x: number, y: number, value: string, size: number, fill = '#17201f', weight = 500, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${font} ${extra}>${value}</text>`
const end = 'text-anchor="end"'
const muted = '#71807d'
const rule = (y: number, x1 = 116, x2 = 524) => `<path d="M${x1} ${y}H${x2}" stroke="#e6ecea"/>`
const pill = (x: number, y: number, w: number, label: string, fill: string, ink: string) =>
  box(x, y, w, 20, 10, fill) + text(x + w / 2, y + 14, label, 10, ink, 500, 'text-anchor="middle"')

/** A backdrop with one window that runs off the bottom edge, so the screen reads large. */
const scene = (from: string, to: string, body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="960" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice">` +
      `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient>` +
      `<filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="20" stdDeviation="22" flood-color="#0b1514" flood-opacity=".3"/></filter></defs>` +
      `<rect width="640" height="480" fill="url(#bg)"/><circle cx="560" cy="60" r="140" fill="#fff" opacity=".12"/>` +
      `<g filter="url(#lift)">${box(88, 62, 464, 460, 18, '#fdfefe')}</g>${body}</svg>`,
  )}`

const invoice = scene(
  '#e9b872',
  '#b9643f',
  text(116, 108, 'Invoice 2041', 22) + text(116, 128, 'Northwind Labs, due March 14', 11, muted, 400) +
    pill(456, 90, 68, 'Unpaid', '#fdf0d8', '#8a5a0b') +
    text(116, 172, 'Item', 10, muted, 400) + text(524, 172, 'Amount', 10, muted, 400, end) + rule(182) +
    [['Team plan, 12 seats', '$1,440.00'], ['Priority support', '$240.00'], ['Extra storage, 500 GB', '$60.00']]
      .map(([name, price], i) => text(116, 210 + i * 38, name, 12, '#17201f', 400) + text(524, 210 + i * 38, price, 12, '#17201f', 500, end) + rule(224 + i * 38))
      .join('') +
    text(116, 346, 'Total', 13) + text(524, 350, '$1,740.00', 26, '#17201f', 500, end) +
    box(116, 376, 408, 38, 10, '#0f766e') + text(320, 400, 'Send invoice', 13, '#fff', 500, 'text-anchor="middle"'),
)

const analytics = scene(
  '#1d5c54',
  '#0a2b2a',
  text(116, 108, 'Product analytics', 20) + text(116, 128, 'Last 30 days', 11, muted, 400) +
    [['Signups', '2,318'], ['Activated', '1,402'], ['Paid', '386']]
      .map(([label, value], i) => box(116 + i * 140, 146, 128, 62, 12, '#f1f5f4') + text(128 + i * 140, 168, label, 10, muted, 400) + text(128 + i * 140, 196, value, 22))
      .join('') +
    [0, 1, 2, 3].map((i) => rule(248 + i * 48)).join('') +
    `<path d="M116 372C160 360 180 318 220 326s58 40 98 14 54-78 98-66 62 8 108-44V392H116z" fill="#0f766e" opacity=".12"/>` +
    `<path d="M116 372C160 360 180 318 220 326s58 40 98 14 54-78 98-66 62 8 108-44" fill="none" stroke="#0f766e" stroke-width="3.5" stroke-linecap="round"/>` +
    `<circle cx="524" cy="230" r="6" fill="#0f766e" stroke="#fff" stroke-width="3"/>`,
)

const inbox = scene(
  '#8d86d8',
  '#3c3673',
  text(116, 108, 'Support inbox', 20) + text(116, 128, '4 open, 1 waiting on you', 11, muted, 400) +
    [
      ['#f0a878', 'Dana Ortiz', 'Charged twice for March', 'Urgent', '#fde6e4', '#a3302a'],
      ['#7cc6b4', 'Ben Carter', 'Can we export audit logs?', 'Open', '#e2f1ee', '#0f5f58'],
      ['#a9a3e8', 'Mei Tanaka', 'SSO setup for Okta', 'Waiting', '#fdf0d8', '#8a5a0b'],
      ['#e4a3c0', 'Luis Romero', 'Invite link expired', 'Open', '#e2f1ee', '#0f5f58'],
    ]
      .map(([face, who, what, state, fill, ink], i) => {
        const y = 150 + i * 62
        return rule(y) + `<circle cx="134" cy="${y + 31}" r="17" fill="${face}"/>` + text(162, y + 27, who, 12) + text(162, y + 45, what, 11, muted, 400) + pill(462, y + 21, 62, state, fill, ink)
      })
      .join(''),
)

const roadmap = scene(
  '#9cc7e4',
  '#3d6f9e',
  text(116, 108, 'Roadmap', 20) + text(116, 128, 'Second quarter', 11, muted, 400) +
    ['April', 'May', 'June'].map((m, i) => text(212 + i * 108, 164, m, 11, muted, 400) + `<path d="M${204 + i * 108} 176V420" stroke="#e6ecea"/>`).join('') +
    [
      ['Billing', 204, 150, '#0f766e'],
      ['SSO', 270, 122, '#5a63c4'],
      ['Audit log', 312, 164, '#b9643f'],
      ['Mobile', 366, 158, '#3d6f9e'],
      ['API v2', 232, 208, '#7a8c89'],
    ]
      .map(([name, x, w, fill], i) => text(116, 206 + i * 46, `${name}`, 12, '#17201f', 400) + box(x as number, 190 + i * 46, w as number, 24, 12, `${fill}`))
      .join(''),
)

const deploys = scene(
  '#3b4750',
  '#12181d',
  text(116, 108, 'Deploys', 20) + text(116, 128, 'atlas-web, production', 11, muted, 400) +
    [
      ['Retry declined card payments', '4f2c91a, 2 min ago', 'Building', '#e4ecfb', '#2b56a8'],
      ['Add invoice export to CSV', 'b81d07e, 1 h ago', 'Ready', '#e2f1ee', '#0f5f58'],
      ['Raise API rate limit', '09ac3f2, 4 h ago', 'Ready', '#e2f1ee', '#0f5f58'],
      ['Tighten session expiry', '7d11e80, yesterday', 'Failed', '#fde6e4', '#a3302a'],
    ]
      .map(([title, meta, state, fill, ink], i) => {
        const y = 150 + i * 62
        return rule(y) + text(116, y + 27, title, 12) + text(116, y + 45, meta, 11, muted, 400) + pill(462, y + 21, 62, state, fill, ink)
      })
      .join(''),
)

export const templates = [
  { name: 'Invoices', meta: 'Billing', note: 'Line items, totals and a send step', art: invoice },
  { name: 'Product analytics', meta: 'Growth', note: 'Funnel numbers over a trend line', art: analytics },
  { name: 'Support inbox', meta: 'Support', note: 'Open tickets with priority and owner', art: inbox },
  { name: 'Roadmap', meta: 'Planning', note: 'A quarter of work on one timeline', art: roadmap },
  { name: 'Deploy log', meta: 'Engineering', note: 'Builds, commits and their status', art: deploys },
]
