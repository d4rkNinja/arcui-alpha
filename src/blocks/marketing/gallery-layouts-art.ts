/** Original cover artwork for the sample templates: small product screens drawn as inline SVG. Colour literals live here on purpose. */
export type CoverKind = 'dashboard' | 'chart' | 'phone' | 'type' | 'board' | 'table' | 'calendar' | 'chat'

const PALETTES = [
  { bg: '#dfeae6', ink: '#1f3d36', mid: '#8fb5aa', accent: '#1d7a63' },
  { bg: '#e6e4f4', ink: '#2d2950', mid: '#aca6d8', accent: '#5b4fc4' },
  { bg: '#f4e6df', ink: '#4a2c22', mid: '#dbab97', accent: '#c4603a' },
  { bg: '#deebf5', ink: '#1d3550', mid: '#9dbcda', accent: '#2368b0' },
  { bg: '#f3ecd9', ink: '#45391a', mid: '#d4bf83', accent: '#a57d14' },
  { bg: '#232a31', ink: '#eef2f5', mid: '#56646f', accent: '#59c4a4' },
]

type Palette = (typeof PALETTES)[number]

const rect = (x: number, y: number, w: number, h: number, fill: string, r = 4, opacity = 1) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" opacity="${opacity}"/>`

const DRAW: Record<CoverKind, (p: Palette, card: string) => string> = {
  dashboard: (p, card) =>
    rect(30, 42, 140, 116, card, 10) + rect(42, 54, 40, 7, p.ink) +
    [0, 1, 2].map((i) => rect(42 + i * 40, 70, 34, 26, p.mid, 5, 0.45) + rect(48 + i * 40, 84, 18, 5, p.ink)).join('') +
    [18, 30, 24, 40, 33, 46].map((h, i) => rect(44 + i * 20, 146 - h, 12, h, i === 5 ? p.accent : p.mid, 3)).join(''),
  chart: (p, card) =>
    rect(30, 42, 140, 116, card, 10) + rect(42, 54, 54, 12, p.ink) + rect(42, 72, 30, 5, p.mid) +
    `<path d="M42 138 C62 134 70 106 90 112 S118 128 134 100 S152 92 158 84 L158 146 L42 146Z" fill="${p.accent}" opacity=".18"/>` +
    `<path d="M42 138 C62 134 70 106 90 112 S118 128 134 100 S152 92 158 84" fill="none" stroke="${p.accent}" stroke-width="4" stroke-linecap="round"/>` +
    `<circle cx="158" cy="84" r="5" fill="${p.accent}"/>`,
  phone: (p, card) =>
    rect(66, 28, 68, 144, p.ink, 16) + rect(70, 32, 60, 136, card, 12) + rect(90, 37, 20, 6, p.ink, 3) +
    rect(78, 52, 34, 7, p.ink) + rect(78, 66, 44, 40, p.accent, 8) + [0, 1].map((i) => rect(78, 114 + i * 16, 44, 11, p.mid, 4, 0.6)).join('') +
    rect(78, 150, 44, 12, p.accent, 6),
  type: (p, card) =>
    rect(30, 42, 140, 116, card, 10) +
    `<text x="44" y="108" font-family="Georgia,serif" font-size="58" fill="${p.ink}">Aa</text>` +
    rect(44, 122, 112, 6, p.mid) + rect(44, 134, 80, 6, p.mid) + [p.accent, p.mid, p.ink].map((c, i) => `<circle cx="${124 + i * 14}" cy="62" r="7" fill="${c}"/>`).join(''),
  board: (p, card) =>
    [0, 1, 2].map((c) => rect(28 + c * 50, 46, 44, 112, card, 8, 0.6) + rect(34 + c * 50, 54, 22, 5, p.ink) +
      Array.from({ length: 3 - c }, (_, i) => rect(33 + c * 50, 66 + i * 29, 34, 24, card, 5) + rect(38 + c * 50, 72 + i * 29, 20, 4, c === 1 ? p.accent : p.mid) + rect(38 + c * 50, 80 + i * 29, 14, 4, p.mid, 2, 0.6)).join('')).join(''),
  table: (p, card) =>
    rect(26, 44, 148, 112, card, 10) + rect(38, 56, 46, 7, p.ink) +
    [0, 1, 2, 3].map((i) => rect(38, 74 + i * 20, 10, 10, p.mid, 5) + rect(54, 76 + i * 20, 52, 5, p.ink, 2, 0.7) + rect(132, 74 + i * 20, 30, 10, i === 1 ? p.accent : p.mid, 5, i === 1 ? 1 : 0.5)).join(''),
  calendar: (p, card) =>
    rect(34, 40, 132, 120, card, 10) + rect(46, 52, 44, 7, p.ink) +
    Array.from({ length: 20 }, (_, i) => rect(46 + (i % 5) * 22, 70 + Math.floor(i / 5) * 21, 18, 16, i === 7 ? p.accent : p.mid, 4, i === 7 ? 1 : i % 3 === 0 ? 0.6 : 0.25)).join(''),
  chat: (p, card) =>
    rect(36, 50, 96, 30, card, 14) + rect(48, 62, 62, 5, p.ink, 2, 0.7) + rect(68, 88, 96, 36, p.accent, 14) + rect(80, 99, 70, 5, card, 2) + rect(80, 110, 44, 5, card, 2) +
    rect(36, 132, 68, 26, card, 13) + [0, 1, 2].map((i) => `<circle cx="${58 + i * 12}" cy="145" r="3.500" fill="${p.mid}"/>`).join(''),
}

/** A square cover. It is cropped to whatever shape the layout gives the card. */
export function cover(kind: CoverKind, palette: number) {
  const p = PALETTES[palette % PALETTES.length]
  const card = palette % PALETTES.length === 5 ? '#2f3841' : '#ffffff'
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice"><rect width="200" height="200" fill="${p.bg}"/>${DRAW[kind](p, card)}</svg>`)}`
}
