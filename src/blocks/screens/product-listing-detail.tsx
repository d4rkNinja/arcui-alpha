'use client'
import { Input } from '../../components/inputs/input/input'
import { NumberField } from '../../components/inputs/number-field/number-field'
import { Select } from '../../components/inputs/select/select'
import { Switch } from '../../components/inputs/switch/switch'
import { productArt } from './product-listing-art'
import type { ListingProduct, ProductStatus } from './product-listing-data'
import s from './product-listing.module.css'

export const photo = (p: ListingProduct) => p.image ?? productArt(p.shape ?? 'blank', p.hue ?? 160)
export const units = (p: ListingProduct) => p.stock.reduce((sum, x) => sum + x.units, 0)

/** Every editable fact about one product, saved as it changes. */
export function ProductDetail({ product, collections, channels, onChange }: {
  product: ListingProduct
  collections: string[]
  channels: string[]
  onChange: (patch: Partial<ListingProduct>) => void
}) {
  return (
    <div className={s.detail}>
      <img className={s.hero} src={photo(product)} alt={product.name} />
      <Input label="Name" value={product.name} onChange={(e) => onChange({ name: e.target.value })} />
      <NumberField label="Price" prefix="$" min={0} step={1} formatOptions={{ maximumFractionDigits: 2 }} value={product.price} onValueChange={(price) => onChange({ price })} />
      <div className={s.pair}>
        <Select label="Status" value={product.status} onValueChange={(v) => onChange({ status: v as ProductStatus })} options={['Active', 'Draft', 'Archived'].map((v) => ({ value: v, label: v }))} />
        <Select label="Collection" value={product.collection} onValueChange={(collection) => onChange({ collection })} options={collections.map((v) => ({ value: v, label: v }))} />
      </div>

      <section aria-label="Stock">
        <h4 className={s.sectionTitle}>Stock <span>{units(product)} units</span></h4>
        <div className={s.stockFields}>
          {product.stock.map((row) => (
            <NumberField key={row.size} label={row.size} min={0} max={9999} value={row.units}
              onValueChange={(next) => onChange({ stock: product.stock.map((x) => (x.size === row.size ? { ...x, units: next } : x)) })} />
          ))}
        </div>
      </section>

      <section aria-label="Sales channels">
        <h4 className={s.sectionTitle}>Sales channels <span>{product.channels.length} of {channels.length}</span></h4>
        <div className={s.switches}>
          {channels.map((channel) => (
            <Switch key={channel} label={channel} labelPosition="start" checked={product.channels.includes(channel)}
              onCheckedChange={(on) => onChange({ channels: on ? [...product.channels, channel] : product.channels.filter((c) => c !== channel) })} />
          ))}
        </div>
        {product.status !== 'Active' && <p className={s.quiet}>Shoppers see it only while the status is Active.</p>}
      </section>
    </div>
  )
}
