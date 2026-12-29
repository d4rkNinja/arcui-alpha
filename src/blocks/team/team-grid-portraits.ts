/** Generated portrait artwork for sample people: a studio backdrop, shoulders, head and hair as an SVG data URI. No photos. */
type Look = { bg: [number, number]; skin: string; hair: string; top: string; style: 'short' | 'long' | 'curly' | 'bun' | 'bald' }

const looks: Look[] = [
  { bg: [38, 28], skin: '#e8b898', hair: '#4a3022', top: '#2f4fc4', style: 'short' },
  { bg: [208, 222], skin: '#8a5a3c', hair: '#1e1612', top: '#2a2a33', style: 'curly' },
  { bg: [18, 10], skin: '#efc9a8', hair: '#1b1412', top: '#f3efe8', style: 'long' },
  { bg: [212, 200], skin: '#74492f', hair: '#1c130f', top: '#efc85a', style: 'curly' },
  { bg: [34, 24], skin: '#d99d78', hair: '#2a1b14', top: '#1d1d1f', style: 'bun' },
  { bg: [160, 176], skin: '#c58b66', hair: '#241812', top: '#4b7f6f', style: 'bald' },
  { bg: [280, 262], skin: '#e9bf9f', hair: '#6a4630', top: '#9a4a6a', style: 'long' },
  { bg: [100, 120], skin: '#9a6644', hair: '#17110d', top: '#3d5a8c', style: 'short' },
]

const hairShape = (style: Look['style'], hair: string) => {
  switch (style) {
    case 'long':
      return `<path d="M60 112c-6-48 18-70 36-70s42 22 36 70c2 40 8 70 8 70H52s6-30 8-70z" fill="${hair}"/>`
    case 'curly':
      return `<g fill="${hair}"><circle cx="96" cy="64" r="34"/><circle cx="68" cy="82" r="18"/><circle cx="124" cy="82" r="18"/><circle cx="80" cy="50" r="18"/><circle cx="112" cy="50" r="18"/></g>`
    case 'bun':
      return `<g fill="${hair}"><circle cx="96" cy="36" r="14"/><path d="M64 96c-4-34 14-52 32-52s36 18 32 52c-8-18-20-26-32-26s-24 8-32 26z"/></g>`
    case 'bald':
      return ''
    default:
      return `<path d="M64 92c-6-36 14-52 32-52s38 16 32 52c-6-14-18-22-32-22s-26 8-32 22z" fill="${hair}"/>`
  }
}

/** A portrait data URI. `index` picks a look, so the same person always gets the same face. */
export function portrait(seed: string | number): string {
  let index = 0
  if (typeof seed === 'number') index = Math.abs(Math.trunc(seed))
  else for (const char of seed) index = (Math.imul(index, 31) + char.charCodeAt(0)) >>> 0
  const look = looks[index % looks.length]
  const [h1, h2] = look.bg
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="384" height="240" viewBox="-96 0 384 240" preserveAspectRatio="xMidYMax slice">` +
    `<defs><linearGradient id="b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h1} 62% 66%)"/><stop offset="1" stop-color="hsl(${h2} 58% 42%)"/></linearGradient></defs>` +
    `<rect x="-96" width="384" height="240" fill="url(#b)"/><path d="M-96 0h166L20 240H-96z" fill="#fff" opacity=".14"/>` +
    hairShape(look.style, look.hair) +
    `<path d="M20 240c0-44 30-62 76-62s76 18 76 62z" fill="${look.top}"/>` +
    `<rect x="82" y="140" width="28" height="44" rx="12" fill="${look.skin}"/>` +
    `<ellipse cx="96" cy="104" rx="34" ry="42" fill="${look.skin}"/>` +
    (look.style === 'short' || look.style === 'bun' ? `<path d="M62 98c-2-30 14-48 34-48s36 18 34 48c-6-14-18-24-34-24s-28 10-34 24z" fill="${look.hair}"/>` : '') +
    (look.style === 'curly' ? `<path d="M64 92c4-26 20-36 32-36s28 10 32 36c-8-12-18-18-32-18s-24 6-32 18z" fill="${look.hair}"/>` : '') +
    (look.style === 'long' ? `<path d="M62 100c0-34 14-52 34-52s34 18 34 52c-6-18-16-28-34-28s-28 10-34 28z" fill="${look.hair}"/>` : '') +
    `<circle cx="84" cy="106" r="2.6" fill="#2a1b14"/><circle cx="108" cy="106" r="2.6" fill="#2a1b14"/>` +
    `<path d="M84 124c6 6 18 6 24 0" stroke="#7a3b2c" stroke-width="3" fill="none" stroke-linecap="round"/>` +
    `</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
