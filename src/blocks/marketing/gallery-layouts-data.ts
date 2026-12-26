import { art } from '../../utilities/art'

/** Sample catalogue for the layout morph: pieces to browse and the makers behind them. */
export type MorphKind = 'piece' | 'maker'
export interface MorphItem {
  id: string
  kind: MorphKind
  name: string
  /** Pieces: list price in dollars. */
  price?: number
  /** Pieces: the maker's name. Makers: their craft. */
  by: string
  rating?: number
  /** Generated artwork for pieces that have a picture. */
  picture?: string
}

const piece = (id: string, name: string, price: number, by: string, rating: number, picture?: string): MorphItem => ({ id, kind: 'piece', name, price, by, rating, picture })
const maker = (name: string, craft: string): MorphItem => ({ id: `maker-${name.toLowerCase().replace(/\s+/g, '-')}`, kind: 'maker', name, by: craft })

/** In reading order: the first row is tray, maker, lamp, maker, mug pair, maker. */
export const MORPH_ITEMS: MorphItem[] = [
  piece('tray', 'Travertine tray', 96, 'Ana Ruiz', 4.9),
  maker('Ana Ruiz', 'Stone and clay'),
  piece('lamp', 'Mushroom table lamp', 148, 'Marc Bell', 4.7, art.lamp),
  maker('Marc Bell', 'Glass and light'),
  piece('mug', 'Stoneware mug pair', 58, 'Ines Okafor', 4.8),
  maker('Ines Okafor', 'Stoneware'),
  piece('cushion', 'Wool floor cushion', 134, 'Leo Marsh', 5.0),
  piece('throw', 'Merino throw', 168, 'Priya Nair', 4.6, art.throw),
  maker('Priya Nair', 'Weaving'),
  piece('board', 'Oak serving board', 72, 'Tomas Berg', 4.8),
  maker('Tomas Berg', 'Woodwork'),
  piece('chair', 'Linen lounge chair', 540, 'Hana Sato', 4.9, art.chair),
  maker('Leo Marsh', 'Textiles'),
  piece('taper', 'Beeswax taper pair', 24, 'Omar Haddad', 4.7),
  maker('Hana Sato', 'Upholstery'),
  piece('napkin', 'Linen napkin set', 42, 'Julia Weiss', 4.8),
  piece('carafe', 'Ribbed glass carafe', 96, 'Marc Bell', 4.9, art.vase),
  maker('Omar Haddad', 'Candles'),
  piece('bookends', 'Brass bookends', 110, 'Kofi Mensah', 4.8),
  maker('Julia Weiss', 'Linen'),
  piece('stool', 'Walnut stool', 390, 'Tomas Berg', 4.7),
  piece('harbour', 'Harbour print', 65, 'Sara Lindqvist', 4.8, art.mountains),
  maker('Kofi Mensah', 'Metalwork'),
  piece('vase', 'Ash glaze vase', 84, 'Ines Okafor', 4.9),
]
