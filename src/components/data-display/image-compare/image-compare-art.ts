/** Original sample artwork for the comparison scene: one billing page before and after a redesign. */
const font = `font-family="Inter,'Segoe UI',Helvetica,Arial,sans-serif"`
const box = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`
const text = (x: number, y: number, value: string, size: number, fill = '#17201f', weight = 500, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${font} ${extra}>${value}</text>`
const end = 'text-anchor="end"'
const page = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">${body}</svg>`,
  )}`

const invoices = [
  ['INV-2041', 'Mar 1, 2026', '$1,740.00', 'Due'],
  ['INV-1987', 'Feb 1, 2026', '$1,740.00', 'Paid'],
  ['INV-1932', 'Jan 1, 2026', '$1,620.00', 'Paid'],
  ['INV-1874', 'Dec 1, 2025', '$1,620.00', 'Paid'],
]

/* Before: boxed panels, grey bands, tiny type and four buttons that all look alike. */
const oldRows = [...invoices, ...invoices]
  .map(([id, date, total, state], i) => {
    const y = 214 + i * 19
    return (
      box(20, y - 13, 560, 19, 0, i % 2 ? '#e4e4e4' : '#f4f4f4', 'stroke="#b9b9b9" stroke-width=".7"') +
      [id, date, 'Team plan (monthly)', total, state].map((v, c) => text([28, 128, 248, 408, 490][c], y, v, 9, '#333', 400)).join('') +
      text(550, y, 'View', 9, '#2a4fb0', 400, 'text-decoration="underline"')
    )
  })
  .join('')
export const billingBefore = page(
  box(0, 0, 600, 400, 0, '#d9d9d9') +
    box(0, 0, 600, 34, 0, '#5a6270') + text(12, 22, 'ACCOUNT ADMINISTRATION &gt; BILLING &gt; OVERVIEW', 10, '#fff', 700) +
    box(12, 42, 576, 348, 0, '#fff', 'stroke="#a8a8a8"') +
    [['PLAN INFORMATION', 'Plan: TEAM_M_12', 'Seats: 12/15', 'Status: ACTIVE'], ['PAYMENT INFORMATION', 'Card: **** 4242', 'Exp: 08/27', 'Auto: YES'], ['BALANCE INFORMATION', 'Amount: $1,740.00', 'Due: 03/14/26', 'Currency: USD']]
      .map(([title, ...lines], i) => box(20 + i * 188, 50, 184, 96, 0, '#f4f4f4', 'stroke="#a8a8a8"') + box(20 + i * 188, 50, 184, 18, 0, '#c9ced8', 'stroke="#a8a8a8"') + text(26 + i * 188, 63, title, 9, '#1d2430', 700) + lines.map((l, j) => text(26 + i * 188, 84 + j * 18, l, 9, '#333', 400)).join(''))
      .join('') +
    ['Update Card', 'Change Plan', 'Download All', 'Pay Balance'].map((label, i) => box(20 + i * 92, 154, 86, 20, 2, '#e8e8e8', 'stroke="#8d8d8d"') + text(63 + i * 92, 168, label, 9, '#222', 400, 'text-anchor="middle"')).join('') +
    box(20, 182, 560, 19, 0, '#c9ced8', 'stroke="#a8a8a8"') + ['REF NO.', 'DATE ISSUED', 'DESCRIPTION', 'AMOUNT (USD)', 'STATUS'].map((v, c) => text([28, 128, 248, 408, 490][c], 195, v, 8.5, '#1d2430', 700)).join('') +
    oldRows,
)

/* After: the amount due leads, one primary action, and invoices read as a calm list. */
export const billingAfter = page(
  box(0, 0, 600, 400, 0, '#f4f7f6') +
    text(32, 46, 'Billing', 21) + text(32, 66, 'Team plan, 12 of 15 seats', 11, '#63716e', 400) +
    box(32, 84, 190, 118, 14, '#fff', 'stroke="#e0e8e6"') +
    text(52, 112, 'Payment method', 11, '#63716e', 400) +
    box(52, 126, 40, 26, 5, '#1f3f8a') + `<circle cx="65" cy="139" r="6" fill="#f4b740"/><circle cx="75" cy="139" r="6" fill="#e2573f" opacity=".85"/>` +
    text(102, 137, 'Card 4242', 11) + text(102, 151, 'Expires 08/27', 10, '#63716e', 400) +
    text(52, 184, 'Update card', 11, '#0f766e') +
    box(234, 84, 334, 118, 14, '#0f3f39') +
    text(316, 112, 'Due March 14', 11, '#b9d8d1', 400) + text(316, 148, '$1,740.00', 32, '#fff') +
    box(316, 164, 92, 26, 8, '#fff') + text(362, 181, 'Pay now', 11, '#0f3f39', 500, 'text-anchor="middle"') +
    text(422, 181, 'Change plan', 11, '#d5ebe6') +
    box(32, 218, 536, 168, 14, '#fff', 'stroke="#e0e8e6"') +
    invoices
      .map(([id, date, total, state], i) => {
        const y = 244 + i * 40
        const due = state === 'Due'
        return (
          (i ? `<path d="M52 ${y - 18}H548" stroke="#edf2f1"/>` : '') +
          text(52, y + 6, id, 12) + text(150, y + 6, date, 11, '#63716e', 400) +
          box(328, y - 8, 48, 20, 10, due ? '#fdf0d8' : '#e2f1ee') + text(352, y + 6, state, 10, due ? '#8a5a0b' : '#0f5f58', 500, 'text-anchor="middle"') +
          text(492, y + 6, total, 12, '#17201f', 500, end) + text(548, y + 6, 'PDF', 11, '#0f766e', 500, end)
        )
      })
      .join(''),
)
