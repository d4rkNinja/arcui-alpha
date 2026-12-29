/** Card materials: brushed metal, matte graphite, frosted pale pine and a tinted enamel. Colors are literal because this is artwork. */

export type CardMaterial = 'metal' | 'black' | 'glass' | 'color'

export type CardFinish = {
  /** Base paint of the card. */
  paint: string
  /** Surface texture drawn over the paint. */
  texture: string
  /** Main text color on the card. */
  ink: string
  /** Quieter text color on the card. */
  inkSoft: string
}

const brushed = (alpha: number) => `repeating-linear-gradient(90deg, rgba(255,255,255,${alpha}) 0 1px, rgba(0,0,0,${alpha / 3}) 1px 2px, transparent 2px 3px)`
const rings = (color: string) => `repeating-radial-gradient(circle at 108% -12%, transparent 0 22px, ${color} 22px 23px)`

const finishes: Record<Exclude<CardMaterial, 'color'>, CardFinish> = {
  metal: {
    paint: 'linear-gradient(135deg, #f4f5f6 0%, #cfd3d8 38%, #eef0f2 58%, #c3c8ce 100%)',
    texture: brushed(0.22),
    ink: '#16191d',
    inkSoft: '#3d434b',
  },
  black: {
    paint: 'linear-gradient(150deg, #2a2e34, #101215)',
    texture: rings('rgba(255,255,255,0.07)'),
    ink: '#f5f6f7',
    inkSoft: '#b9bfc7',
  },
  glass: {
    paint: 'linear-gradient(140deg, #e6f4f0, #b4dcd2)',
    texture: rings('rgba(255,255,255,0.7)'),
    ink: '#0d2f2a',
    inkSoft: '#2d5850',
  },
}

/** Finish for a card material. The color material mixes the given tint, any CSS color, into an enamel. */
export function cardFinish(material: CardMaterial, tint?: string): CardFinish {
  if (material !== 'color') return finishes[material]
  const base = tint ?? '#00695f'
  return {
    paint: `linear-gradient(145deg, color-mix(in oklab, ${base} 84%, white), color-mix(in oklab, ${base} 70%, black))`,
    texture: rings('rgba(255,255,255,0.1)'),
    ink: '#ffffff',
    inkSoft: 'rgba(255, 255, 255, 0.86)',
  }
}

/** Soft highlight that follows the pointer. */
export const cardSheen = 'radial-gradient(circle at 50% 50%, rgba(255, 255, 255, 0.55), rgba(255, 255, 255, 0) 55%)'

/** The gold of the contact chip and its contact lines. */
export const chipColors = { plate: '#d9b66a', line: '#8a6a2c' }
