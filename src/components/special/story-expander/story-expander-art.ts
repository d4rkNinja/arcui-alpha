import { seeded } from '../../../utilities/cx'

/** Four small observatory scenes for the field notes list, drawn as inline SVG at 4:3. Colours are literals because they are artwork. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const sky = (id: string, top: string, bottom: string) =>
  `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="400" height="300" fill="url(#${id})"/>`

const stars = (seed: number, count: number, maxY = 300) => {
  const rand = seeded(seed)
  return Array.from({ length: count }, () =>
    `<circle cx="${Math.round(rand() * 400)}" cy="${Math.round(rand() * maxY)}" r="${(0.5 + rand() * 1.2).toFixed(1)}" fill="white" opacity="${(0.4 + rand() * 0.55).toFixed(2)}"/>`).join('')
}

const hills = (fill: string, y: number) => `<path d="M0 300V${y}C80 ${y - 28} 160 ${y + 6} 240 ${y - 14}C310 ${y - 30} 360 ${y - 4} 400 ${y - 18}V300z" fill="${fill}"/>`

/** The dome with its slit open at dusk. */
const dome = uri(
  sky('a', '#18264a', '#e0975a') + stars(31, 26, 140) + hills('#1a1f2b', 250) +
    '<path d="M110 262V196C110 150 150 120 200 120C250 120 290 150 290 196V262z" fill="#0f131d"/>' +
    '<path d="M192 120L196 262H208L212 120z" fill="#f0d29a" opacity=".85"/><rect x="96" y="256" width="208" height="44" fill="#0a0c13"/>',
)

/** A comet low over the ridge before dawn. */
const comet = uri(
  '<defs><linearGradient id="t" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#d4f1ff"/><stop offset="1" stop-color="#d4f1ff" stop-opacity="0"/></linearGradient></defs>' +
    sky('b', '#07121f', '#2c4a63') + stars(37, 40, 170) +
    '<polygon points="270,92 70,200 82,216 286,106" fill="url(#t)" opacity=".85"/><circle cx="278" cy="98" r="11" fill="#f6fcff"/>' + hills('#0c1520', 258),
)

/** A glass plate negative: pale stars on a dark film with a ruled border and a ringed label. */
const plates = uri(
  '<rect width="400" height="300" fill="#12151c"/><rect x="24" y="24" width="352" height="252" fill="#d6d3c8" opacity=".12"/>' +
    '<g stroke="#9aa0ad" stroke-width="1" opacity=".35">' + Array.from({ length: 8 }, (_, i) => `<line x1="${24 + (i + 1) * 39}" y1="24" x2="${24 + (i + 1) * 39}" y2="276"/>`).join('') + Array.from({ length: 5 }, (_, i) => `<line x1="24" y1="${24 + (i + 1) * 42}" x2="376" y2="${24 + (i + 1) * 42}"/>`).join('') + '</g>' +
    stars(41, 90).replace(/fill="white"/g, 'fill="#e9e6da"') +
    '<circle cx="250" cy="130" r="22" fill="none" stroke="#e8b27a" stroke-width="2"/>',
)

/** Long exposure star trails curving around a fixed point above the horizon. */
const trails = (() => {
  const arcs = [40, 70, 100, 130, 160, 190].map((r, i) => `<path d="M${200 - r} 150A${r} ${r} 0 0 1 ${200 + r * 0.9} ${150 - r * 0.45}" stroke="#cfe0ff" stroke-width="${1 + (i % 2)}" fill="none" opacity="${(0.35 + i * 0.09).toFixed(2)}"/>`).join('')
  return uri(sky('c', '#050a18', '#14223f') + stars(43, 24) + arcs + '<circle cx="200" cy="150" r="3" fill="#fff6d8"/>' + hills('#0a0e17', 262))
})()

export const noteArt = { dome, comet, plates, trails }
