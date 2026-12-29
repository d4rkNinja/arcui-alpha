import { cover, type CoverKind } from './gallery-layouts-art'

/** Sample catalogue for the layout morph: product templates and the people who made them. All names and figures are fictional. */
export type MorphKind = 'piece' | 'maker' | 'note'
export interface MorphItem {
  id: string
  kind: MorphKind
  name: string
  /** Pieces: list price in dollars. */
  price?: number
  /** Pieces: the author's name. Makers: their role. Notes: where the note came from. */
  by: string
  rating?: number
  /** Cover artwork. Makers without one show a generated avatar. */
  picture?: string
  /** Notes: the short text shown on the tile. */
  note?: string
  /** Height divided by width in the masonry layout. */
  ratio?: number
}

const raw: [string, CoverKind, number, string, number, number][] = [
  ['Billing console', 'dashboard', 49, 'Priya Raman', 4.8, 1],
  ['Mobile onboarding', 'phone', 29, 'Mateo Alvarez', 4.7, 1.4],
  ['Revenue report', 'chart', 39, 'Hana Kobayashi', 4.9, 0.8],
  ['Type specimen', 'type', 19, 'Sofia Lindqvist', 4.6, 1.2],
  ['Roadmap board', 'board', 35, 'Daniel Okafor', 4.8, 0.8],
  ['Member directory', 'table', 25, 'Owen Marsh', 4.5, 1],
  ['Team calendar', 'calendar', 32, 'Priya Raman', 4.7, 1.2],
  ['Support inbox', 'chat', 45, 'Daniel Okafor', 4.9, 1.4],
  ['Usage analytics', 'chart', 42, 'Mateo Alvarez', 4.6, 1],
  ['Admin home', 'dashboard', 55, 'Hana Kobayashi', 4.8, 1.2],
  ['Checkout flow', 'phone', 34, 'Sofia Lindqvist', 4.7, 1.2],
  ['Invoice list', 'table', 22, 'Priya Raman', 4.6, 0.8],
  ['Brand guide', 'type', 28, 'Owen Marsh', 4.5, 0.8],
  ['Sprint planner', 'board', 38, 'Hana Kobayashi', 4.9, 1.2],
  ['Booking page', 'calendar', 27, 'Mateo Alvarez', 4.7, 1],
  ['Help assistant', 'chat', 48, 'Sofia Lindqvist', 4.8, 1],
  ['Sales pipeline', 'board', 44, 'Owen Marsh', 4.6, 1],
  ['Status page', 'table', 18, 'Daniel Okafor', 4.7, 1.4],
  ['Fitness tracker', 'phone', 31, 'Priya Raman', 4.5, 1.4],
  ['Forecast model', 'chart', 52, 'Daniel Okafor', 4.8, 1.2],
  ['Release notes', 'type', 15, 'Hana Kobayashi', 4.6, 1],
  ['Ops overview', 'dashboard', 59, 'Sofia Lindqvist', 4.9, 0.8],
  ['Event schedule', 'calendar', 24, 'Owen Marsh', 4.5, 0.8],
  ['Team messages', 'chat', 36, 'Mateo Alvarez', 4.7, 1.2],
]

/** Twenty four sample templates, each with its own cover. */
export const MORPH_ITEMS: MorphItem[] = raw.map(([name, art, price, by, rating, ratio], i) => ({
  id: name.toLowerCase().replace(/\s+/g, '-'),
  kind: 'piece',
  name,
  price,
  by,
  rating,
  ratio,
  // Stepping the palette by five keeps neighbours apart in every column count.
  picture: cover(art, i * 5 + Math.floor(i / 6)),
}))
