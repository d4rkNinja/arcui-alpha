/** Card finishes for the seed library wallet: kraft paper, dark soil, pale sage and a tinted leaf green. Colors are literal because this is artwork. */

export type CardMaterial = 'metal' | 'black' | 'glass' | 'color'

export type CardFinish = {
  /** Base paint of the card. */
  paint: string
  /** Seed pattern drawn over the paint. */
  texture: string
  /** Main text color on the card. */
  ink: string
  /** Quieter text color on the card. */
  inkSoft: string
}

const uri = (body: string, size: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`)}")`

/** A tile of scattered seeds and small leaves. */
const seedTile = (fill: string) =>
  uri(
    `<g fill="${fill}">` +
      '<ellipse cx="9" cy="11" rx="4.2" ry="2.3" transform="rotate(-28 9 11)"/>' +
      '<ellipse cx="38" cy="19" rx="4.2" ry="2.3" transform="rotate(35 38 19)"/>' +
      '<ellipse cx="22" cy="42" rx="4.2" ry="2.3" transform="rotate(-70 22 42)"/>' +
      '<ellipse cx="50" cy="48" rx="3.6" ry="2" transform="rotate(12 50 48)"/>' +
      '<path d="M26 24c0-5 3-8 8-9-.4 5-3 8-8 9z"/>' +
      '<path d="M2 36c0-4 2-6 6-7-.3 4-2 6-6 7z"/>' +
      '</g>',
    56,
  )

const finishes: Record<Exclude<CardMaterial, 'color'>, CardFinish> = {
  metal: {
    paint: 'linear-gradient(160deg, #eadfc6, #d6c4a0)',
    texture: seedTile('rgba(90, 70, 40, 0.16)'),
    ink: '#2f2516',
    inkSoft: '#54452c',
  },
  black: {
    paint: 'linear-gradient(155deg, #2b2218, #17120c)',
    texture: seedTile('rgba(255, 238, 205, 0.09)'),
    ink: '#f7f0e3',
    inkSoft: '#d9cdb8',
  },
  glass: {
    paint: 'linear-gradient(140deg, #d3e8d6, #a8d1b3)',
    texture: seedTile('rgba(20, 70, 40, 0.13)'),
    ink: '#10301b',
    inkSoft: '#2b5738',
  },
}

/** Finish for a card material. The color material mixes the given tint, any CSS color, with a dark leaf shade. */
export function cardFinish(material: CardMaterial, tint?: string): CardFinish {
  if (material !== 'color') return finishes[material]
  const base = tint ?? '#1f5b4e'
  return {
    paint: `linear-gradient(160deg, color-mix(in oklab, ${base} 86%, white), color-mix(in oklab, ${base} 78%, black))`,
    texture: seedTile('rgba(255, 255, 255, 0.12)'),
    ink: '#ffffff',
    inkSoft: 'rgba(255, 255, 255, 0.86)',
  }
}

/** Soft highlight that follows the pointer. */
export const cardSheen = 'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0) 55%)'
