import { seeded } from '../../../utilities/cx'

/** A drawn sky chart with small printed labels, so the lens has fine detail to enlarge. Colours are literals because they are artwork. */
type Star = { x: number; y: number; r: number; name: string }

const named: Star[] = [
  { x: 120, y: 110, r: 5, name: 'Kestrel' },
  { x: 205, y: 80, r: 4, name: 'Marrow' },
  { x: 290, y: 140, r: 3.5, name: 'Tern' },
  { x: 250, y: 235, r: 4.5, name: 'Ovel' },
  { x: 355, y: 290, r: 3.5, name: 'Sable' },
  { x: 175, y: 300, r: 3, name: 'Pim' },
  { x: 440, y: 120, r: 5, name: 'Halden' },
  { x: 500, y: 220, r: 3.5, name: 'Wick' },
  { x: 410, y: 235, r: 3, name: 'Lark' },
]

const links: Array<[number, number]> = [[0, 1], [1, 2], [2, 3], [3, 4], [3, 5], [6, 7], [6, 8], [8, 3]]

const grid = () => {
  const v = Array.from({ length: 7 }, (_, i) => `<line x1="${(i + 1) * 75}" y1="0" x2="${(i + 1) * 75}" y2="400"/>`).join('')
  const h = Array.from({ length: 4 }, (_, i) => `<line x1="0" y1="${(i + 1) * 66}" x2="600" y2="${(i + 1) * 66}"/>`).join('')
  return `<g stroke="#46618f" stroke-width="0.6" opacity=".55">${v}${h}</g>`
}

const faint = () => {
  const rand = seeded(57)
  return Array.from({ length: 140 }, () => `<circle cx="${Math.round(rand() * 600)}" cy="${Math.round(rand() * 400)}" r="${(0.4 + rand() * 0.9).toFixed(1)}" fill="#dfe8ff" opacity="${(0.3 + rand() * 0.5).toFixed(2)}"/>`).join('')
}

const body =
  '<rect width="600" height="400" fill="#0c1730"/>' + grid() + faint() +
  `<g stroke="#8fb4e8" stroke-width="1" opacity=".75">${links.map(([a, b]) => `<line x1="${named[a].x}" y1="${named[a].y}" x2="${named[b].x}" y2="${named[b].y}"/>`).join('')}</g>` +
  named.map((s) => `<circle cx="${s.x}" cy="${s.y}" r="${s.r}" fill="#fff3cf"/><text x="${s.x + s.r + 4}" y="${s.y + 3}" font-family="sans-serif" font-size="9" fill="#cfe0ff">${s.name}</text>`).join('') +
  '<text x="150" y="180" font-family="sans-serif" font-size="8" fill="#8fb4e8" letter-spacing="1.5">THE LANTERN</text>' +
  '<text x="430" y="170" font-family="sans-serif" font-size="8" fill="#8fb4e8" letter-spacing="1.5">THE HERON</text>' +
  '<text x="10" y="392" font-family="sans-serif" font-size="7" fill="#8fb4e8">Limiting magnitude 6.0, epoch 2026</text>'

export const skyChart = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">${body}</svg>`)}`
