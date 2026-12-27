/**
 * Line drawings for the nursery setup tour. Each scene is a list of parts that fade in one after another.
 * Shapes carry a tone name; the stylesheet turns the tone into a token colour.
 */
export type ArtTone = 'leaf' | 'soil' | 'pot' | 'line' | 'soft' | 'stem' | 'dashed' | 'tick'

export type ArtShape =
  | { kind: 'path'; d: string; tone: ArtTone; draw?: boolean }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; r: number; tone: ArtTone }
  | { kind: 'circle'; cx: number; cy: number; r: number; tone: ArtTone }
  | { kind: 'ellipse'; cx: number; cy: number; rx: number; ry: number; tone: ArtTone }

export interface ArtPart { key: string; shapes: ArtShape[] }

export const artViewBox = '0 0 240 150'

const leaf = (x: number, y: number, flip = 1): ArtShape => ({
  kind: 'path',
  d: `M${x} ${y}c${12 * flip} -2 ${20 * flip} -10 ${22 * flip} -22c-12 0 ${-20 * flip} 8 ${-22 * flip} 22z`,
  tone: 'leaf',
})

/** A seed tray with one cell already sprouting. */
const tray: ArtPart[] = [
  { key: 'tag', shapes: [{ kind: 'rect', x: 150, y: 14, w: 52, h: 24, r: 6, tone: 'pot' }, { kind: 'path', d: 'M160 26h32', tone: 'line' }, { kind: 'circle', cx: 156, cy: 26, r: 2, tone: 'soft' }] },
  {
    key: 'tray',
    shapes: [
      { kind: 'path', d: 'M36 70h168l-12 56H48z', tone: 'pot' },
      { kind: 'path', d: 'M92 70l-4 56M148 70l4 56M40 98h160', tone: 'line' },
    ],
  },
  {
    key: 'soil',
    shapes: [
      { kind: 'ellipse', cx: 64, cy: 80, rx: 14, ry: 4, tone: 'soil' },
      { kind: 'ellipse', cx: 120, cy: 80, rx: 14, ry: 4, tone: 'soil' },
      { kind: 'ellipse', cx: 176, cy: 80, rx: 14, ry: 4, tone: 'soil' },
    ],
  },
  { key: 'sprout', shapes: [{ kind: 'path', d: 'M120 80V54', tone: 'stem' }, leaf(120, 58), leaf(120, 64, -1)] },
]

/** Three potted plants of different heights on one bench, with an add tag. */
const crew: ArtPart[] = [
  { key: 'bench', shapes: [{ kind: 'path', d: 'M24 118h192M40 118v20M200 118v20', tone: 'line' }] },
  ...[56, 120, 184].map((x, i): ArtPart => ({
    key: `pot${x}`,
    shapes: [
      { kind: 'path', d: `M${x - 18} 96h36l-5 22h-26z`, tone: 'pot' },
      { kind: 'path', d: `M${x} 96V${72 - i * 10}`, tone: 'stem' },
      leaf(x, 80 - i * 10),
      leaf(x, 88 - i * 8, -1),
    ],
  })),
  { key: 'add', shapes: [{ kind: 'circle', cx: 196, cy: 34, r: 14, tone: 'soft' }, { kind: 'path', d: 'M196 27v14M189 34h14', tone: 'line' }] },
]

/** A tap joined to a watering can by a dashed hose. */
const water: ArtPart[] = [
  { key: 'tap', shapes: [{ kind: 'rect', x: 28, y: 52, w: 52, h: 56, r: 10, tone: 'pot' }, { kind: 'path', d: 'M54 52V38h16', tone: 'line' }, { kind: 'path', d: 'M42 90h24', tone: 'line' }] },
  { key: 'can', shapes: [{ kind: 'rect', x: 160, y: 62, w: 52, h: 46, r: 10, tone: 'pot' }, { kind: 'path', d: 'M160 76l-22 -12M212 72c10 0 14 8 14 14', tone: 'line' }] },
  { key: 'hose', shapes: [{ kind: 'path', d: 'M80 80h80', tone: 'dashed' }, { kind: 'circle', cx: 120, cy: 80, r: 12, tone: 'leaf' }, { kind: 'path', d: 'm114 80 4 4 8 -8', tone: 'tick' }] },
  { key: 'drops', shapes: [{ kind: 'path', d: 'M70 122v6M54 122v6M86 122v6', tone: 'soft' }] },
]

/** A small greenhouse with three checked rows. */
const house: ArtPart[] = [
  { key: 'frame', shapes: [{ kind: 'path', d: 'M40 62L120 20l80 42v70H40z', tone: 'pot' }, { kind: 'path', d: 'M40 62h160M120 20v112', tone: 'line' }] },
  ...[78, 98, 118].map((y, i): ArtPart => ({
    key: `row${y}`,
    shapes: [
      { kind: 'circle', cx: 80, cy: y, r: 8, tone: 'leaf' },
      { kind: 'path', d: `m76 ${y} 3 3 5 -6`, tone: 'tick', draw: true },
      { kind: 'path', d: `M96 ${y}h${44 - i * 8}`, tone: 'line' },
    ],
  })),
]

export const scenes: ArtPart[][] = [tray, crew, water, house]
