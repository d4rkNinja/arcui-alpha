/** Original sample artwork for the card scene: a checkout design shown as two floating screens. */
const font = `font-family="Inter,'Segoe UI',Helvetica,Arial,sans-serif"`
const box = (x: number, y: number, w: number, h: number, r: number, fill: string, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`
const text = (x: number, y: number, value: string, size: number, fill = '#14211f', weight = 500, extra = '') =>
  `<text x="${x}" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}" ${font} ${extra}>${value}</text>`
const field = (x: number, y: number, w: number, label: string, value: string, focus = false) =>
  text(x, y, label, 9, '#5b6b68', 400) +
  box(x, y + 6, w, 26, 7, '#fff', `stroke="${focus ? '#0f766e' : '#dbe3e1'}" stroke-width="${focus ? 1.6 : 1}"`) +
  text(x + 9, y + 23, value, 10, '#14211f', 400)

const form =
  box(62, 58, 298, 330, 18, '#fbfcfc') +
  text(84, 92, 'Checkout', 17) +
  box(84, 106, 70, 4, 2, '#0f766e') + box(158, 106, 70, 4, 2, '#0f766e') + box(232, 106, 70, 4, 2, '#dbe3e1') +
  field(84, 134, 254, 'Full name', 'Priya Nair') +
  field(84, 186, 254, 'Street address', '18 Harbor Street, Unit 4', true) +
  field(84, 238, 122, 'City', 'Portland') + field(216, 238, 122, 'Postcode', '97209') +
  box(84, 292, 254, 40, 9, '#eef6f4') +
  `<circle cx="102" cy="312" r="7" fill="#0f766e"/><path d="M99 312l2 2 4-4" stroke="#fff" stroke-width="1.6" fill="none"/>` +
  text(116, 316, 'Use saved card ending 4242', 10) +
  box(84, 344, 254, 30, 8, '#0f766e') + text(211, 363, 'Pay $148.00', 11, '#fff', 500, 'text-anchor="middle"')

const line = (y: number, name: string, price: string, swatch: string) =>
  box(400, y, 34, 34, 8, swatch) + text(444, y + 15, name, 10) + text(444, y + 29, 'Qty 1', 9, '#6b7a77', 400) + text(566, y + 15, price, 10, '#14211f', 500, 'text-anchor="end"')

const summary =
  box(382, 104, 204, 236, 18, '#fbfcfc') +
  text(400, 134, 'Order summary', 12) +
  line(150, 'Team plan', '$96.00', '#cfe7e1') +
  line(194, 'Extra seats', '$40.00', '#f3dfc2') +
  `<path d="M400 244h168" stroke="#dbe3e1"/>` +
  text(400, 266, 'Tax', 10, '#6b7a77', 400) + text(568, 266, '$12.00', 10, '#6b7a77', 400, 'text-anchor="end"') +
  text(400, 292, 'Total', 11) + text(568, 298, '$148.00', 20, '#14211f', 500, 'text-anchor="end"') +
  box(400, 310, 168, 16, 8, '#eef6f4') + text(484, 321, 'Taxes included for Oregon', 8.5, '#0f5f58', 500, 'text-anchor="middle"')

export const checkoutCover = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="800" viewBox="0 0 640 400" preserveAspectRatio="xMidYMid slice">` +
    `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0b3b36"/><stop offset=".55" stop-color="#14665a"/><stop offset="1" stop-color="#8fbfa6"/></linearGradient>` +
    `<radialGradient id="glow" cx=".78" cy=".12" r=".7"><stop offset="0" stop-color="#f6e7c4" stop-opacity=".75"/><stop offset="1" stop-color="#f6e7c4" stop-opacity="0"/></radialGradient>` +
    `<filter id="lift" x="-30%" y="-30%" width="160%" height="170%"><feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#03201c" flood-opacity=".38"/></filter></defs>` +
    `<rect width="640" height="400" fill="url(#bg)"/><rect width="640" height="400" fill="url(#glow)"/>` +
    `<circle cx="600" cy="390" r="150" fill="none" stroke="#fff" stroke-opacity=".12" stroke-width="28"/>` +
    `<g filter="url(#lift)" transform="rotate(-4 210 220)">${form}</g>` +
    `<g filter="url(#lift)" transform="rotate(3 484 222)">${summary}</g>` +
    `</svg>`,
)}`
