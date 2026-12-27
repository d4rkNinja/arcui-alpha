/** Hand-drawn glass vessels for the school's team section, as SVG data URIs. Each person has a signature piece. */
export type Vessel = 'goblet' | 'flask' | 'bowl' | 'vase' | 'weight'

type Palette = { glow: [string, string]; glass: string; edge: string }

const palettes: Record<Vessel, Palette> = {
  goblet: { glow: ['#f6d8a8', '#e59a52'], glass: '#fff4e0', edge: '#8a4b1c' },
  flask: { glow: ['#bfe3ea', '#4e9db0'], glass: '#effafc', edge: '#1f5f70' },
  bowl: { glow: ['#d7d0f0', '#8b78c9'], glass: '#f6f3ff', edge: '#473a85' },
  vase: { glow: ['#cfe8c6', '#6fae6a'], glass: '#f2fbef', edge: '#2f6a2c' },
  weight: { glow: ['#f4c6c0', '#d2685c'], glass: '#fff1ef', edge: '#8c2f26' },
}

const shapes: Record<Vessel, (p: Palette) => string> = {
  goblet: (p) =>
    `<path d="M62 36h68c2 40-8 66-34 70-26-4-36-30-34-70z" fill="${p.glass}" fill-opacity=".55" stroke="${p.edge}" stroke-width="3"/>` +
    `<path d="M96 106v54" stroke="${p.edge}" stroke-width="3"/><path d="M70 176c0-10 12-16 26-16s26 6 26 16z" fill="${p.glass}" fill-opacity=".55" stroke="${p.edge}" stroke-width="3"/>` +
    `<path d="M74 48c0 22 6 38 14 46" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>`,
  flask: (p) =>
    `<path d="M84 30h24v34c0 12 38 40 38 82 0 22-16 32-50 32s-50-10-50-32c0-42 38-70 38-82z" fill="${p.glass}" fill-opacity=".55" stroke="${p.edge}" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="M62 132c14 8 54 8 68 0" stroke="${p.edge}" stroke-width="2" fill="none" opacity=".5"/>` +
    `<path d="M66 118c-6 12-6 28 0 34" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>`,
  bowl: (p) =>
    `<path d="M32 92h128c0 44-26 74-64 74s-64-30-64-74z" fill="${p.glass}" fill-opacity=".55" stroke="${p.edge}" stroke-width="3" stroke-linejoin="round"/>` +
    `<ellipse cx="96" cy="92" rx="64" ry="9" fill="none" stroke="${p.edge}" stroke-width="3"/>` +
    `<path d="M50 112c4 20 16 32 30 38" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>`,
  vase: (p) =>
    `<path d="M80 26h32l-4 34c26 18 38 38 38 66 0 28-20 44-50 44s-50-16-50-44c0-28 12-48 38-66z" fill="${p.glass}" fill-opacity=".55" stroke="${p.edge}" stroke-width="3" stroke-linejoin="round"/>` +
    `<path d="M70 96c-10 12-14 28-12 40" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>` +
    `<path d="M70 150c16 8 36 8 52 0" stroke="${p.edge}" stroke-width="2" fill="none" opacity=".5"/>`,
  weight: (p) =>
    `<path d="M34 150c0-56 26-96 62-96s62 40 62 96z" fill="${p.glass}" fill-opacity=".55" stroke="${p.edge}" stroke-width="3" stroke-linejoin="round"/>` +
    `<circle cx="96" cy="118" r="18" fill="${p.edge}" fill-opacity=".35"/><circle cx="96" cy="118" r="9" fill="${p.edge}" fill-opacity=".55"/>` +
    `<path d="M56 112c4-22 14-36 28-42" stroke="#fff" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>`,
}

/** A square drawing of one vessel on a warm furnace glow. */
export function vesselArt(kind: Vessel): string {
  const p = palettes[kind]
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192">` +
    `<defs><radialGradient id="g" cx=".5" cy=".62" r=".7"><stop offset="0" stop-color="${p.glow[0]}"/><stop offset="1" stop-color="${p.glow[1]}" stop-opacity=".55"/></radialGradient></defs>` +
    `<rect width="192" height="192" fill="url(#g)"/>` +
    `<path d="M20 178h152" stroke="${p.edge}" stroke-width="2" opacity=".35"/>` +
    shapes[kind](p) +
    `</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
