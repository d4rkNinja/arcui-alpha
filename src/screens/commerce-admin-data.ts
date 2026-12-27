import { productArt } from './commerce-admin-art'

/** Sample catalog for the shop admin screen: objects recovered by a salvage team. All items are fictional. */
export type ListingStatus = 'active' | 'draft' | 'archived'
export type ListingChannel = 'shop' | 'auction' | 'museum' | 'dealers'
export type ListingProduct = {
  id: string
  name: string
  detail: string
  price: number
  compareAt?: number
  image: string
  alt: string
  sku: string
  category: string
  status: ListingStatus
  /** Units on hand per finish. */
  stock: Record<string, number>
  sold30: number
  sales14: number[]
  channels: ListingChannel[]
  updated: string
  /** Sort key for newest: higher is newer. */
  added: number
  /** Manual order in Featured. */
  rank: number
}

export const channelNames: Record<ListingChannel, string> = { shop: 'Harbour shop', auction: 'Quayside auctions', museum: 'Museum loans', dealers: 'Dealer network' }
export const totalStock = (p: ListingProduct) => Object.values(p.stock).reduce((n, v) => n + v, 0)
export const isLow = (p: ListingProduct) => totalStock(p) <= 4

const mk = (n: number, id: string, name: string, detail: string, price: number, category: string, units: [number, number], image: string, channels: ListingChannel[], extra: Partial<ListingProduct> = {}): ListingProduct => ({
  id, name, detail, price, category, image, channels,
  alt: name,
  sku: `KST-${100 + n}`,
  status: 'active',
  stock: { Polished: units[0], Raw: units[1] },
  sold30: 2 + ((n * 7) % 14),
  sales14: Array.from({ length: 14 }, (_, i) => ((n * 3 + i * 5) % 7) + (i % 3)),
  updated: 'Nov 6',
  added: 100 - n,
  rank: n,
  ...extra,
})

export const sampleProducts: ListingProduct[] = [
  mk(1, 'p1', 'Wreck bell, Marit Vos', 'Cast brass, clapper intact', 1240, 'Brass', [2, 1], productArt.bell, ['shop', 'auction', 'museum']),
  mk(2, 'p2', 'Porthole with deadlight', 'Bronze ring, original glass', 420, 'Brass', [6, 4], productArt.porthole, ['shop', 'dealers']),
  mk(3, 'p3', 'Gimballed ship compass', 'Binnacle mount, card still readable', 560, 'Navigation', [3, 2], productArt.compass, ['shop', 'auction'], { compareAt: 640 }),
  mk(4, 'p4', 'Brass sextant', 'Mahogany case, two filters', 880, 'Navigation', [1, 1], productArt.sextant, ['shop', 'auction', 'museum']),
  mk(5, 'p5', 'Storm lantern', 'Red lens, tin and brass', 190, 'Lighting', [14, 9], productArt.lantern, ['shop', 'dealers']),
  mk(6, 'p6', 'Masthead lamp', 'Copper housing, rewired', 260, 'Lighting', [0, 0], productArt.mast, ['shop']),
  mk(7, 'p7', 'Anchor rope, 20 metres', 'Manila, salt cured', 85, 'Rope and canvas', [30, 22], productArt.rope, ['shop', 'dealers']),
  mk(8, 'p8', 'Canvas sail bag', 'Waxed canvas, brass eyelets', 74, 'Rope and canvas', [18, 12], productArt.bag, [], { status: 'draft' }),
  mk(9, 'p9', 'Hatch cover plank', 'Teak, from the aft hold', 340, 'Timber', [5, 3], productArt.hatch, ['shop', 'museum']),
  mk(10, 'p10', 'Ship wheel, eight spokes', 'Oak and brass hub', 980, 'Timber', [2, 1], productArt.wheel, ['shop', 'auction']),
  mk(11, 'p11', 'Aneroid barometer', 'Brass bezel, cream dial', 310, 'Navigation', [4, 3], productArt.barometer, ['shop', 'dealers', 'museum']),
  mk(12, 'p12', 'Gimballed cabin lamp', 'Oil lamp with a glass chimney', 150, 'Lighting', [7, 4], productArt.cabin, ['shop', 'dealers']),
  mk(13, 'p13', 'Deck cleat, pair', 'Cast bronze', 120, 'Brass', [12, 10], productArt.cleat, ['shop', 'dealers']),
  mk(14, 'p14', 'Painted lifebuoy', 'Cork and canvas', 95, 'Rope and canvas', [3, 2], productArt.ring, ['shop', 'auction'], { status: 'archived' }),
]
