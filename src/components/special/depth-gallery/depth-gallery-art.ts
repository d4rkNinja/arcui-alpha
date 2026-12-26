import { seeded } from '../../../utilities/cx'

/** Generated sample landscapes for the cover flow demo: small SVG scenes, no remote images. Colors are named SVG colors. */
type Palette = { skyTop: string; skyBottom: string; sun: string; far: string; near: string; snow: string; lake: string; ground: string; tree: string }

const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const peaks = (rand: () => number, base: number, top: number, count: number) => {
  const step = 440 / count
  const points = [`-20 ${base}`]
  for (let i = 0; i <= count; i += 1) {
    const x = -20 + i * step
    points.push(`${Math.round(x + (rand() - 0.5) * step * 0.3)} ${Math.round(top + rand() * (base - top) * 0.55)}`)
    points.push(`${Math.round(x + step / 2)} ${Math.round(top + (base - top) * (0.7 + rand() * 0.2))}`)
  }
  points.push(`420 ${base}`)
  return points.join(' ')
}

const trees = (rand: () => number, y: number, count: number, fill: string) =>
  Array.from({ length: count }, () => {
    const x = Math.round(rand() * 400)
    const h = 26 + Math.round(rand() * 34)
    return `<path d="M${x} ${y - h}L${x + 9} ${y}H${x - 9}z" fill="${fill}"/>`
  }).join('')

const landscape = (seed: number, p: Palette) => {
  const rand = seeded(seed)
  const mountain = peaks(rand, 330, 110, 4)
  return uri(
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.skyTop}"/><stop offset="1" stop-color="${p.skyBottom}"/></linearGradient>` +
      `<linearGradient id="l" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.lake}"/><stop offset="1" stop-color="${p.tree}"/></linearGradient></defs>` +
      `<rect width="400" height="500" fill="url(#s)"/><circle cx="${120 + Math.round(rand() * 160)}" cy="130" r="54" fill="${p.sun}" opacity=".55"/>` +
      `<polygon points="${peaks(rand, 330, 150, 6)}" fill="${p.far}" opacity=".7"/>` +
      `<polygon points="${mountain}" fill="${p.near}"/>` +
      `<polygon points="${mountain}" fill="${p.snow}" opacity=".18" transform="translate(14 0)"/>` +
      `<rect y="330" width="400" height="170" fill="url(#l)"/>` +
      `<polygon points="${mountain}" fill="${p.near}" opacity=".35" transform="translate(0 660) scale(1 -1)"/>` +
      `<path d="M0 500V430C70 405 150 420 210 445C280 410 350 415 400 440V500z" fill="${p.ground}"/>` +
      trees(rand, 440, 9, p.tree),
  )
}

export const hikeArt = [
  landscape(11, { skyTop: 'steelblue', skyBottom: 'lightskyblue', sun: 'white', far: 'slategray', near: 'darkolivegreen', snow: 'white', lake: 'teal', ground: 'olive', tree: 'darkgreen' }),
  landscape(23, { skyTop: 'midnightblue', skyBottom: 'lightsteelblue', sun: 'white', far: 'lightslategray', near: 'dimgray', snow: 'white', lake: 'darkcyan', ground: 'goldenrod', tree: 'darkslategray' }),
  landscape(37, { skyTop: 'royalblue', skyBottom: 'darkorange', sun: 'gold', far: 'sienna', near: 'chocolate', snow: 'peachpuff', lake: 'darkslateblue', ground: 'saddlebrown', tree: 'maroon' }),
  landscape(41, { skyTop: 'cornflowerblue', skyBottom: 'paleturquoise', sun: 'white', far: 'cadetblue', near: 'slategray', snow: 'white', lake: 'steelblue', ground: 'forestgreen', tree: 'darkgreen' }),
  landscape(53, { skyTop: 'lightslategray', skyBottom: 'gainsboro', sun: 'white', far: 'darkgray', near: 'dimgray', snow: 'white', lake: 'slategray', ground: 'darkseagreen', tree: 'darkslategray' }),
  landscape(67, { skyTop: 'indigo', skyBottom: 'lightcoral', sun: 'khaki', far: 'rebeccapurple', near: 'darkslateblue', snow: 'pink', lake: 'mediumpurple', ground: 'midnightblue', tree: 'black' }),
  landscape(71, { skyTop: 'deepskyblue', skyBottom: 'moccasin', sun: 'gold', far: 'peru', near: 'sienna', snow: 'wheat', lake: 'cadetblue', ground: 'darkgoldenrod', tree: 'darkgreen' }),
  landscape(83, { skyTop: 'darkslategray', skyBottom: 'darkseagreen', sun: 'honeydew', far: 'seagreen', near: 'darkgreen', snow: 'white', lake: 'darkcyan', ground: 'darkolivegreen', tree: 'black' }),
]
