import { seeded } from '../../../utilities/cx'

/**
 * Drawn scenes for the Korvane aerial tramway demo: stations, pylons and cabins on a cable, as small SVG pictures with no remote images.
 * Colors are written as literals because this is artwork.
 */
type Palette = { skyTop: string; skyBottom: string; light: string; far: string; near: string; ground: string; steel: string; cabin: string; trim: string }
type Kind = 'depot' | 'pylon' | 'cloud' | 'glacier' | 'saddle' | 'summit' | 'night' | 'shed'

const uri = (body: string) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="500" viewBox="0 0 400 500" preserveAspectRatio="xMidYMid slice">${body}</svg>`)}`

const ridge = (rand: () => number, base: number, top: number, count: number) => {
  const step = 440 / count
  const pts = [`-20 500`, `-20 ${base}`]
  for (let i = 0; i <= count; i += 1) {
    const x = -20 + i * step
    pts.push(`${Math.round(x)} ${Math.round(top + rand() * (base - top))}`)
    pts.push(`${Math.round(x + step / 2)} ${Math.round(base - rand() * (base - top) * 0.25)}`)
  }
  pts.push('420 500')
  return pts.join(' ')
}

/** A hanging cable as a quadratic curve plus a function that finds a point on it. */
const cable = (x1: number, y1: number, x2: number, y2: number, sag: number, color: string) => {
  const cx = (x1 + x2) / 2
  const cy = (y1 + y2) / 2 + sag
  const at = (t: number) => ({
    x: (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2,
    y: (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2,
  })
  return { svg: `<path d="M${x1} ${y1}Q${cx} ${cy} ${x2} ${y2}" fill="none" stroke="${color}" stroke-width="2.5"/>`, at }
}

const cabin = (x: number, y: number, s: number, p: Palette, lit = false) =>
  `<g transform="translate(${Math.round(x)} ${Math.round(y)}) scale(${s})">` +
  `<path d="M0 0V16" stroke="${p.steel}" stroke-width="2.5"/>` +
  `<rect x="-5" y="-2" width="10" height="5" rx="1.5" fill="${p.steel}"/>` +
  `<path d="M-19 16H19L16 40H-16z" fill="${p.cabin}"/>` +
  `<path d="M-19 16H19V22H-19z" fill="${p.trim}"/>` +
  `<rect x="-13" y="24" width="10" height="9" fill="${lit ? '#ffd27a' : '#cfe6f5'}"/>` +
  `<rect x="3" y="24" width="10" height="9" fill="${lit ? '#ffd27a' : '#cfe6f5'}"/></g>`

const pylon = (x: number, base: number, h: number, p: Palette) => {
  const top = base - h
  const w = h * 0.1
  let s = `<path d="M${x - w} ${base}L${x - 4} ${top}M${x + w} ${base}L${x + 4} ${top}" stroke="${p.steel}" stroke-width="4" fill="none"/>`
  for (let i = 0; i < 5; i += 1) {
    const ya = base - (h * i) / 5
    const yb = base - (h * (i + 1)) / 5
    const wa = w - ((w - 4) * i) / 5
    const wb = w - ((w - 4) * (i + 1)) / 5
    s += `<path d="M${x - wa} ${ya}L${x + wb} ${yb}M${x + wa} ${ya}L${x - wb} ${yb}M${x - wb} ${yb}H${x + wb}" stroke="${p.steel}" stroke-width="2" fill="none"/>`
  }
  s += `<rect x="${x - 22}" y="${top - 6}" width="44" height="7" fill="${p.steel}"/>`
  s += `<circle cx="${x - 16}" cy="${top - 10}" r="4" fill="${p.trim}"/><circle cx="${x + 16}" cy="${top - 10}" r="4" fill="${p.trim}"/>`
  return s
}

const wheel = (x: number, y: number, r: number, p: Palette) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${p.steel}" stroke-width="5"/>` +
  `<path d="M${x - r} ${y}H${x + r}M${x} ${y - r}V${y + r}M${x - r * 0.7} ${y - r * 0.7}L${x + r * 0.7} ${y + r * 0.7}M${x + r * 0.7} ${y - r * 0.7}L${x - r * 0.7} ${y + r * 0.7}" stroke="${p.steel}" stroke-width="2"/>` +
  `<circle cx="${x}" cy="${y}" r="5" fill="${p.trim}"/>`

const building = (x: number, y: number, w: number, h: number, p: Palette) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${p.cabin}"/>` +
  `<path d="M${x - 10} ${y}L${x + w / 2} ${y - 26}L${x + w + 10} ${y}z" fill="${p.trim}"/>` +
  `<rect x="${x + 12}" y="${y + 14}" width="${w * 0.28}" height="${h * 0.34}" fill="#cfe6f5"/>` +
  `<rect x="${x + w - 36}" y="${y + h - 44}" width="24" height="44" fill="${p.steel}"/>`

const scene = (seed: number, kind: Kind, p: Palette) => {
  const rand = seeded(seed)
  const night = kind === 'night'
  const stars = night
    ? Array.from({ length: 26 }, () => `<circle cx="${Math.round(rand() * 400)}" cy="${Math.round(rand() * 220)}" r="${(0.8 + rand() * 1.1).toFixed(1)}" fill="white" opacity=".85"/>`).join('')
    : ''
  let body =
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.skyTop}"/><stop offset="1" stop-color="${p.skyBottom}"/></linearGradient></defs>` +
    `<rect width="400" height="500" fill="url(#s)"/>${stars}` +
    `<circle cx="${90 + Math.round(rand() * 220)}" cy="${night ? 90 : 120}" r="${night ? 26 : 44}" fill="${p.light}" opacity="${night ? 0.9 : 0.55}"/>` +
    `<polygon points="${ridge(rand, 330, 170, 5)}" fill="${p.far}" opacity=".75"/>` +
    `<polygon points="${ridge(rand, 390, 250, 4)}" fill="${p.near}"/>`
  if (kind === 'cloud') {
    body += `<ellipse cx="90" cy="300" rx="200" ry="22" fill="white" opacity=".6"/><ellipse cx="330" cy="360" rx="190" ry="26" fill="white" opacity=".55"/>`
  }
  if (kind === 'glacier') {
    body += `<path d="M120 500L170 330L250 300L300 360L400 330V500z" fill="white" opacity=".85"/><path d="M200 500L220 380L260 360" stroke="${p.far}" stroke-width="3" fill="none" opacity=".5"/>`
  }
  body += `<path d="M0 500V440C90 420 170 436 240 452C310 430 360 436 400 450V500z" fill="${p.ground}"/>`

  if (kind === 'depot') {
    const c = cable(150, 400, 420, 150, 36, p.steel)
    const pt = c.at(0.55)
    body += c.svg + building(30, 390, 130, 70, p) + wheel(150, 400, 20, p) + cabin(pt.x, pt.y, 1, p)
  } else if (kind === 'pylon') {
    const left = cable(-20, 250, 200, 140, 40, p.steel)
    const right = cable(200, 140, 420, 230, 50, p.steel)
    const pt = right.at(0.55)
    body += left.svg + right.svg + pylon(200, 470, 330, p) + cabin(pt.x, pt.y, 0.9, p)
  } else if (kind === 'cloud') {
    const c = cable(-20, 190, 420, 250, 70, p.steel)
    const a = c.at(0.3)
    const b = c.at(0.75)
    body += c.svg + cabin(a.x, a.y, 1.1, p) + cabin(b.x, b.y, 1.1, p)
  } else if (kind === 'glacier') {
    const c = cable(-20, 120, 420, 340, 30, p.steel)
    const a = c.at(0.5)
    body += c.svg + pylon(70, 330, 150, p) + cabin(a.x, a.y, 1.2, p)
  } else if (kind === 'saddle') {
    const c = cable(-20, 260, 420, 250, 60, p.steel)
    const a = c.at(0.5)
    body += c.svg + pylon(60, 380, 130, p) + pylon(340, 390, 140, p) + cabin(a.x, a.y, 1.4, p)
  } else if (kind === 'summit') {
    const c = cable(-20, 420, 250, 170, 30, p.steel)
    const a = c.at(0.45)
    body += `<polygon points="150 330 250 170 360 330" fill="${p.near}"/>` + c.svg + building(222, 150, 60, 36, p) + `<path d="M300 150V100" stroke="${p.steel}" stroke-width="3"/><path d="M300 100H330L318 112L330 124H300z" fill="${p.trim}"/>` + wheel(250, 170, 12, p) + cabin(a.x, a.y, 0.95, p)
  } else if (kind === 'night') {
    const c = cable(-20, 200, 420, 300, 60, p.steel)
    const a = c.at(0.35)
    const b = c.at(0.8)
    body += c.svg + cabin(a.x, a.y, 1.2, p, true) + cabin(b.x, b.y, 0.9, p, true)
  } else {
    body += building(70, 330, 220, 120, p) + `<rect x="110" y="380" width="140" height="70" fill="${p.steel}"/>` + cabin(180, 372, 1.3, p) + `<path d="M0 452H400" stroke="${p.steel}" stroke-width="5"/>` + wheel(330, 330, 22, p)
  }
  return uri(body)
}

export const stationArt = [
  scene(11, 'depot', { skyTop: '#4f86c6', skyBottom: '#cfe6f5', light: '#ffffff', far: '#8aa1b8', near: '#4d6b4f', ground: '#6a8a4a', steel: '#33404d', cabin: '#c8402f', trim: '#f2b134' }),
  scene(23, 'pylon', { skyTop: '#3f74b5', skyBottom: '#e6efe3', light: '#fff6d6', far: '#7f9bb0', near: '#3f5f4a', ground: '#8aa65a', steel: '#2f3b46', cabin: '#d9a21b', trim: '#c8402f' }),
  scene(37, 'cloud', { skyTop: '#27466e', skyBottom: '#a9c4dc', light: '#ffffff', far: '#6f88a2', near: '#3b556d', ground: '#55704a', steel: '#26323d', cabin: '#e3e8ee', trim: '#2d7fb8' }),
  scene(41, 'glacier', { skyTop: '#5aa0d4', skyBottom: '#e8f4fb', light: '#ffffff', far: '#9db6c9', near: '#6b8294', ground: '#9aa7ae', steel: '#2b3640', cabin: '#2d7fb8', trim: '#f4f7fa' }),
  scene(53, 'saddle', { skyTop: '#7b8fa3', skyBottom: '#e1e6ea', light: '#f8f8f4', far: '#8f9fae', near: '#5b6b66', ground: '#7b8a55', steel: '#2b3640', cabin: '#b63a2a', trim: '#e5e0d2' }),
  scene(67, 'summit', { skyTop: '#2e3f78', skyBottom: '#f0b48a', light: '#ffe2a6', far: '#6d6fa0', near: '#4a4f7a', ground: '#3c4466', steel: '#22283d', cabin: '#d9692f', trim: '#f7d36b' }),
  scene(71, 'night', { skyTop: '#0e1a33', skyBottom: '#34476e', light: '#f5f1d8', far: '#27385d', near: '#1b2745', ground: '#141d36', steel: '#8d9ab3', cabin: '#c8402f', trim: '#f2b134' }),
  scene(83, 'shed', { skyTop: '#6a5f8c', skyBottom: '#f0c8a0', light: '#fff0c2', far: '#8c7c98', near: '#5d5472', ground: '#4a4a52', steel: '#2d313b', cabin: '#8e9aa6', trim: '#c8402f' }),
]
