import { plates } from './gallery-layouts-art'

/** Sample catalogue for the layout morph: chandlery goods, the makers behind them and a few yard notes. */
export type MorphKind = 'piece' | 'maker' | 'note'
export interface MorphItem {
  id: string
  kind: MorphKind
  name: string
  /** Pieces: list price in dollars. */
  price?: number
  /** Pieces: the maker's name. Makers: their craft. Notes: where the note came from. */
  by: string
  rating?: number
  /** Drawn artwork for pieces that have a picture. */
  picture?: string
  /** Notes: the short text shown on the tile. */
  note?: string
}

const piece = (id: string, name: string, price: number, by: string, rating: number, picture?: string): MorphItem => ({ id, kind: 'piece', name, price, by, rating, picture })
const maker = (name: string, craft: string): MorphItem => ({ id: `maker-${name.toLowerCase().replace(/\s+/g, '-')}`, kind: 'maker', name, by: craft })
const note = (id: string, name: string, text: string, source: string): MorphItem => ({ id, kind: 'note', name, by: source, note: text })

/** In reading order: goods first, then the people who made them, then the yard notes. */
export const MORPH_ITEMS: MorphItem[] = [
  piece('lamp', 'Brass deck lamp', 94, 'Odile Marchetti', 4.8, plates.lamp),
  piece('kettle', 'Enamel galley kettle', 36, 'Wystan Adeyemi', 4.7, plates.kettle),
  piece('compass', 'Teak box compass', 118, 'Perrin Halvorsen', 4.9, plates.compass),
  piece('cleat', 'Bronze cleat pair', 41, 'Dagny Whitlock', 4.6, plates.cleat),
  piece('flags', 'Signal flag set', 29, 'Saskia Oduya', 4.7, plates.flags),
  piece('tube', 'Chart tube', 24, 'Caspian Roux', 4.5, plates.tube),
  piece('bag', 'Canvas sail bag', 62, 'Ingrid Basu', 4.8),
  piece('fenders', 'Knotted fender pair', 55, 'Ingrid Basu', 4.9),
  piece('twine', 'Whipping twine set', 14, 'Caspian Roux', 4.6),
  piece('cap', 'Oilskin cap', 33, 'Saskia Oduya', 4.7),
  maker('Odile Marchetti', 'Brass and lamps'),
  maker('Wystan Adeyemi', 'Enamel ware'),
  maker('Perrin Halvorsen', 'Instruments'),
  maker('Dagny Whitlock', 'Bronze casting'),
  maker('Ingrid Basu', 'Canvas and rope'),
  note('note-soak', 'Soak new rope', 'Soak new rope overnight before you whip the ends. It sits tighter once it dries.', 'Yard book, page 12'),
  note('note-wick', 'Trim the wick', 'A flat wick burns clean. Trim it square before every night passage.', 'Lamp room card'),
  note('note-tide', 'Check the tide table', 'Pin the tide table inside the chart tube lid so it is always to hand.', 'Harbour notice'),
  note('note-salt', 'Rinse brass', 'Rinse brass with fresh water after a wet trip and wipe it dry.', 'Refit checklist'),
]
