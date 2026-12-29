import { seeded } from '../../../utilities/cx'

/** Four drawn scenes for the sample journal, as inline SVG at 4:3. Colours are literals because they are artwork. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const sky = (id: string, ...stops: string[]) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">${stops.map((c, i) => `<stop offset="${(i / (stops.length - 1)).toFixed(2)}" stop-color="${c}"/>`).join('')}</linearGradient></defs><rect width="400" height="300" fill="url(#${id})"/>`

const ridge = (fill: string, y: number, seed: number) => {
  const rand = seeded(seed)
  let d = `M0 300V${y}`
  for (let x = 100; x <= 400; x += 100) d += `Q${x - 50} ${Math.round(y - 48 + rand() * 40)} ${x} ${Math.round(y - 8 + rand() * 18)}`
  return `<path d="${d}V300z" fill="${fill}"/>`
}

/** Layered hills at sunset. */
const ridges = uri(
  sky('a', '#f08a5d', '#f6b183', '#f9d9b0') + '<circle cx="290" cy="96" r="30" fill="#ffe9c2"/>' +
    ridge('#a97a9b', 150, 3) + ridge('#76618f', 182, 5) + ridge('#4b4a78', 214, 9) + ridge('#2a2f55', 250, 11),
)

/** A waterfront street of painted houses. */
const harbour = (() => {
  const colours = ['#e9a23b', '#d9604c', '#f0d9a8', '#6fa8a0', '#c96f87', '#e8c15a', '#8f9ec9']
  const rand = seeded(17)
  const houses = colours.map((fill, i) => {
    const x = i * 58 - 6
    const top = Math.round(92 + rand() * 50)
    const windows = [0, 1, 2].map((row) => [0, 1].map((col) => `<rect x="${x + 11 + col * 22}" y="${top + 14 + row * 26}" width="11" height="15" rx="2" fill="#2f3b52" opacity=".75"/>`).join('')).join('')
    return `<path d="M${x} ${top}l27 -20 27 20z" fill="#8c4a3c"/><rect x="${x}" y="${top}" width="54" height="${210 - top}" fill="${fill}"/>${windows}`
  }).join('')
  const ripples = Array.from({ length: 26 }, () => `<rect x="${Math.round(rand() * 380)}" y="${Math.round(218 + rand() * 76)}" width="${Math.round(14 + rand() * 34)}" height="2.5" rx="1" fill="#cdeaf0" opacity="${(0.25 + rand() * 0.4).toFixed(2)}"/>`).join('')
  return uri(sky('b', '#5aa9d6', '#bfe3ee') + houses + '<rect y="206" width="400" height="10" fill="#5b4a45"/><rect y="216" width="400" height="84" fill="#2e7391"/>' + ripples)
})()

/** A desk by a window with a screen, a lamp and a plant. */
const desk = uri(
  sky('c', '#2f4a48', '#3f625c') +
    '<rect x="36" y="28" width="128" height="118" rx="6" fill="#f3c98b"/><path d="M100 28v118M36 87h128" stroke="#2f4a48" stroke-width="6"/>' +
    '<rect y="216" width="400" height="84" fill="#a8714c"/><rect y="216" width="400" height="8" fill="#c08a62"/>' +
    '<rect x="132" y="104" width="158" height="96" rx="8" fill="#141b22"/><rect x="140" y="112" width="142" height="80" rx="3" fill="#dce9e6"/>' +
    '<rect x="150" y="122" width="54" height="8" rx="4" fill="#2f6f63"/><rect x="150" y="138" width="120" height="5" rx="2" fill="#9db8b2"/><rect x="150" y="150" width="96" height="5" rx="2" fill="#9db8b2"/><rect x="150" y="166" width="36" height="16" rx="4" fill="#e9a23b"/>' +
    '<path d="M199 200h24l6 18h-36z" fill="#2b333c"/>' +
    '<path d="M330 216v-44" stroke="#2b333c" stroke-width="5"/><path d="M308 150h44l10 24h-64z" fill="#e9a23b"/>' +
    '<path d="M62 196c-30-8-30-44 0-30-6-34 30-34 22-2 24-22 42 8 8 30z" fill="#7fbf8f"/><path d="M56 190h46l-7 34H63z" fill="#d9604c"/>',
)

/** A city at night with lit windows. */
const city = (() => {
  const rand = seeded(29)
  const towers = [[0, 140], [46, 96], [98, 168], [142, 62], [196, 124], [244, 88], [300, 150], [344, 106]].map(([x, y], i) => {
    const w = 46 + (i % 3) * 4
    let windows = ''
    for (let row = y + 12; row < 280; row += 18) for (let col = x + 8; col < x + w - 10; col += 13) if (rand() > 0.5) windows += `<rect x="${col}" y="${row}" width="6" height="8" rx="1" fill="#ffd98a" opacity="${(0.45 + rand() * 0.55).toFixed(2)}"/>`
    return `<rect x="${x}" y="${y}" width="${w}" height="${300 - y}" fill="${i % 2 ? '#1b2444' : '#232f55'}"/>${windows}`
  }).join('')
  return uri(sky('d', '#111a36', '#3b4a7c', '#8a6f9e') + '<circle cx="338" cy="52" r="18" fill="#f4efe0"/>' + towers)
})()

export const articleArt = { ridges, harbour, desk, city }
