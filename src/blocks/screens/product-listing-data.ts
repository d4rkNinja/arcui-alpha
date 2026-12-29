import type { ProductShape } from './product-listing-art'

export type ProductStatus = 'Active' | 'Draft' | 'Archived'
export type ListingProduct = {
  id: string
  name: string
  sku: string
  price: number
  status: ProductStatus
  collection: string
  /** Units on hand for each size. */
  stock: { size: string; units: number }[]
  /** Channel names the product is listed on. */
  channels: string[]
  /** Photo URL. Without one, a local illustration is drawn from `shape` and `hue`. */
  image?: string
  shape?: ProductShape
  hue?: number
}

export const sampleCollections = ['Apparel', 'Desk', 'Bags', 'Drinkware']
export const sampleChannels = ['Online store', 'Marketplace', 'Retail counter']

const apparel = (s: number, m: number, l: number, xl: number) => [{ size: 'S', units: s }, { size: 'M', units: m }, { size: 'L', units: l }, { size: 'XL', units: xl }]
const one = (units: number) => [{ size: 'One size', units }]
const item = (id: number, name: string, sku: string, price: number, status: ProductStatus, collection: string, stock: ListingProduct['stock'], channels: number, shape: ProductShape, hue: number): ListingProduct =>
  ({ id: `p${id}`, name, sku, price, status, collection, stock, channels: sampleChannels.slice(0, channels), shape, hue })

export const sampleProducts: ListingProduct[] = [
  item(1, 'Canvas backpack', 'BAG-101', 96, 'Active', 'Bags', one(42), 3, 'backpack', 150),
  item(2, 'Steel water bottle', 'DRK-201', 28, 'Active', 'Drinkware', one(118), 2, 'bottle', 205),
  item(3, 'Ceramic mug', 'DRK-202', 18, 'Active', 'Drinkware', one(7), 2, 'mug', 18),
  item(4, 'Crew sweatshirt', 'APP-301', 64, 'Active', 'Apparel', apparel(9, 24, 18, 4), 2, 'sweatshirt', 232),
  item(5, 'Dot grid notebook', 'DSK-401', 14, 'Active', 'Desk', one(203), 3, 'notebook', 42),
  item(6, 'Desk lamp', 'DSK-402', 72, 'Active', 'Desk', one(0), 1, 'lamp', 172),
  item(7, 'Cotton t-shirt', 'APP-302', 26, 'Active', 'Apparel', apparel(31, 48, 40, 22), 3, 'tee', 345),
  item(8, 'Knit beanie', 'APP-303', 22, 'Draft', 'Apparel', one(60), 0, 'beanie', 265),
  item(9, 'Market tote', 'BAG-102', 24, 'Active', 'Bags', one(85), 3, 'tote', 90),
  item(10, 'Wireless charger', 'DSK-403', 38, 'Draft', 'Desk', one(25), 0, 'charger', 218),
  item(11, 'Aluminium pen', 'DSK-404', 16, 'Archived', 'Desk', one(3), 0, 'pen', 4),
]
