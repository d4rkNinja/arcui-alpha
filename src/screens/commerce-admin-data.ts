import { art } from '../utilities/art'
import { productArt } from './commerce-admin-art'

/** Sample catalog for the store admin screen. All products are fictional. */
export type ListingStatus = 'active' | 'draft' | 'archived'
export type ListingChannel = 'online' | 'instagram' | 'tiktok' | 'amazon'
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
  /** Units on hand per size. */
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

export const channelNames: Record<ListingChannel, string> = { online: 'Online store', instagram: 'Instagram', tiktok: 'TikTok Shop', amazon: 'Amazon' }
export const totalStock = (p: ListingProduct) => Object.values(p.stock).reduce((n, v) => n + v, 0)
export const isLow = (p: ListingProduct) => totalStock(p) <= 10

const mk = (n: number, id: string, name: string, detail: string, price: number, category: string, units: number, image: string, channels: ListingChannel[], extra: Partial<ListingProduct> = {}): ListingProduct => ({
  id, name, detail, price, category, image, channels,
  alt: name,
  sku: `OAK-${100 + n}`,
  status: 'active',
  stock: { Standard: units },
  sold30: 12 + ((n * 7) % 40),
  sales14: Array.from({ length: 14 }, (_, i) => ((n * 3 + i * 5) % 7) + (i % 3)),
  updated: 'Nov 6',
  added: 100 - n,
  rank: n,
  ...extra,
})

export const sampleProducts: ListingProduct[] = [
  mk(1, 'p1', 'Woven lounge chair', 'Rattan and oak', 340, 'Seating', 7, art.chair, ['online', 'instagram']),
  mk(2, 'p2', 'Dome table lamp', 'Opal glass and steel', 128, 'Lighting', 53, art.lamp, ['online', 'instagram', 'tiktok']),
  mk(3, 'p3', 'Fringed linen throw', 'Washed linen', 89, 'Textiles', 78, art.throw, ['online', 'instagram', 'tiktok'], { compareAt: 110 }),
  mk(4, 'p4', 'Ribbed carafe set', 'Glass, carafe and two tumblers', 64, 'Tableware', 48, productArt.carafe, ['online', 'amazon']),
  mk(5, 'p5', 'Speckled cups, pair', 'Glazed stoneware', 42, 'Tableware', 0, productArt.cups, ['online', 'instagram', 'tiktok']),
  mk(6, 'p6', 'Stacking bowls', 'Set of four', 56, 'Tableware', 31, productArt.bowls, ['online', 'instagram', 'tiktok', 'amazon']),
  mk(7, 'p7', 'Cane dining chair', 'Oak frame, cane seat', 210, 'Seating', 14, productArt.chair, ['online', 'instagram']),
  mk(8, 'p8', 'Arc floor lamp', 'Powder coated steel', 245, 'Lighting', 5, productArt.floorLamp, ['online']),
  mk(9, 'p9', 'Brass desk lamp', 'Adjustable arm', 96, 'Lighting', 22, productArt.deskLamp, ['online', 'amazon']),
  mk(10, 'p10', 'Wool cushion', 'Undyed wool', 48, 'Textiles', 40, productArt.cushion, [], { status: 'draft' }),
  mk(11, 'p11', 'Oak side table', 'Solid oak, oiled', 180, 'Furniture', 9, productArt.sideTable, ['online']),
  mk(12, 'p12', 'Walnut shelf', 'Open shelf, three tiers', 320, 'Furniture', 3, productArt.shelf, []),
  mk(13, 'p13', 'Low coffee table', 'Oak and travertine', 260, 'Furniture', 18, productArt.coffeeTable, ['online', 'instagram']),
  mk(14, 'p14', 'Stoneware plates', 'Set of four', 72, 'Tableware', 8, productArt.plates, ['online', 'tiktok', 'amazon']),
]
