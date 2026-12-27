import { seeded } from '../../../utilities/cx'

/** Nine small night sky plates drawn as inline SVG for the observatory trail demo. Colours are literals because they are artwork. */
const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const sky = (top: string, bottom: string) =>
  `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="400" height="500" fill="url(#g)"/>`

const stars = (seed: number, count: number, tint = 'white') => {
  const rand = seeded(seed)
  return Array.from({ length: count }, () => {
    const r = (0.5 + rand() * 1.4).toFixed(1)
    return `<circle cx="${Math.round(rand() * 400)}" cy="${Math.round(rand() * 500)}" r="${r}" fill="${tint}" opacity="${(0.35 + rand() * 0.6).toFixed(2)}"/>`
  }).join('')
}

const moon = uri(
  sky('#0b1020', '#1b2640') + stars(3, 40) +
    '<circle cx="200" cy="240" r="120" fill="#d9d6cc"/>' +
    '<circle cx="160" cy="200" r="26" fill="#b9b5a8"/><circle cx="238" cy="268" r="34" fill="#c4c0b3"/><circle cx="214" cy="180" r="14" fill="#b2aea1"/><circle cx="150" cy="290" r="18" fill="#bdb9ac"/>' +
    '<circle cx="250" cy="220" r="120" fill="#0b1020" opacity=".55"/>',
)

const ringed = uri(
  sky('#1a1230', '#2d1f4a') + stars(5, 50) +
    '<ellipse cx="200" cy="250" rx="170" ry="40" fill="none" stroke="#e8c68f" stroke-width="14" opacity=".55" transform="rotate(-18 200 250)"/>' +
    '<circle cx="200" cy="250" r="88" fill="#d79a5b"/><path d="M118 232C170 214 230 222 288 244" stroke="#b97a3f" stroke-width="10" fill="none"/><path d="M114 270C176 252 236 262 286 282" stroke="#e8b27a" stroke-width="8" fill="none"/>' +
    '<path d="M60 296C120 316 280 316 340 218" stroke="#e8c68f" stroke-width="14" fill="none" opacity=".9" transform="rotate(-18 200 250)"/>',
)

const nebula = uri(
  '<defs><radialGradient id="a" cx=".35" cy=".4" r=".6"><stop offset="0" stop-color="#e0558c" stop-opacity=".9"/><stop offset="1" stop-color="#e0558c" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="b" cx=".7" cy=".65" r=".55"><stop offset="0" stop-color="#3f7be0" stop-opacity=".85"/><stop offset="1" stop-color="#3f7be0" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="c" cx=".5" cy=".5" r=".4"><stop offset="0" stop-color="#f4c86a" stop-opacity=".6"/><stop offset="1" stop-color="#f4c86a" stop-opacity="0"/></radialGradient></defs>' +
    '<rect width="400" height="500" fill="#0a0814"/><rect width="400" height="500" fill="url(#a)"/><rect width="400" height="500" fill="url(#b)"/><rect width="400" height="500" fill="url(#c)"/>' +
    stars(8, 70),
)

const constellation = (() => {
  const pts: Array<[number, number]> = [[90, 130], [170, 90], [250, 170], [210, 260], [300, 330], [150, 360]]
  const lines = pts.slice(1).map((p, i) => `<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${p[0]}" y2="${p[1]}" stroke="#8fb4e8" stroke-width="1.5" opacity=".7"/>`).join('')
  const dots = pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${4 + (i % 3)}" fill="#fff6d8"/>`).join('')
  return uri(sky('#07101f', '#12253f') + stars(11, 60, '#cfe0ff') + lines + dots)
})()

const galaxy = uri(
  '<defs><radialGradient id="h" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2c8"/><stop offset=".25" stop-color="#e9b86a" stop-opacity=".9"/><stop offset="1" stop-color="#6b4fb0" stop-opacity="0"/></radialGradient></defs>' +
    '<rect width="400" height="500" fill="#090712"/>' + stars(13, 60) +
    '<g transform="translate(200 250) rotate(-28)"><ellipse rx="190" ry="62" fill="url(#h)"/><ellipse rx="150" ry="34" fill="none" stroke="#a98be0" stroke-width="3" opacity=".5"/><ellipse rx="110" ry="20" fill="none" stroke="#f0cf8f" stroke-width="3" opacity=".5"/></g>',
)

const comet = uri(
  '<defs><linearGradient id="t" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#bfe9ff"/><stop offset="1" stop-color="#bfe9ff" stop-opacity="0"/></linearGradient></defs>' +
    sky('#06121c', '#0f2b3a') + stars(17, 45) +
    '<polygon points="300,160 40,420 70,450 330,190" fill="url(#t)" opacity=".85"/><polygon points="305,150 90,340 110,370 330,185" fill="url(#t)" opacity=".5"/><circle cx="312" cy="170" r="22" fill="#f4fbff"/>',
)

const dome = uri(
  sky('#14213d', '#e7a35a') + stars(19, 24) +
    '<path d="M60 500V330C60 250 120 200 200 200C280 200 340 250 340 330V500z" fill="#10141f"/>' +
    '<path d="M180 200L190 500H210L220 200z" fill="#e7c98f" opacity=".85"/><rect x="40" y="440" width="320" height="60" fill="#0a0d15"/>' +
    '<circle cx="320" cy="90" r="22" fill="#fff4d6" opacity=".9"/>',
)

const eclipse = uri(
  sky('#05060d', '#0d1226') + stars(23, 30) +
    '<circle cx="200" cy="250" r="130" fill="#f6e6b0" opacity=".25"/><circle cx="200" cy="250" r="104" fill="#f6e6b0" opacity=".45"/><circle cx="200" cy="250" r="86" fill="#050509"/>' +
    '<circle cx="200" cy="250" r="90" fill="none" stroke="#fff3c8" stroke-width="4"/>',
)

const scope = uri(
  sky('#0e1a33', '#2a2748') + stars(29, 70) +
    '<g transform="translate(200 280) rotate(-35)"><rect x="-26" y="-130" width="52" height="210" rx="6" fill="#2b2f3d"/><rect x="-32" y="-150" width="64" height="26" rx="4" fill="#1b1e29"/><rect x="-18" y="70" width="36" height="22" fill="#1b1e29"/></g>' +
    '<path d="M200 330L140 480M200 330L260 480M200 330V480" stroke="#1b1e29" stroke-width="8" fill="none"/>',
)

export const plateArt = { moon, ringed, nebula, constellation, galaxy, comet, dome, eclipse, scope }
