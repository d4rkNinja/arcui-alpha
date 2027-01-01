'use client'
import { useState } from 'react'
import { iconSize } from '../design-system/tokens/tokens'
import { Store, ShoppingBag, Truck } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { ProductViewer } from '../components/special/product-viewer/product-viewer'
import { RecordTable, type Column } from '../components/data-display/record-table/record-table'
import { OrderSummary } from '../blocks/billing/order-summary'
import { DeliveryTracker } from '../blocks/ecommerce/delivery-tracker'
import { Button } from '../components/actions/button/button'
import styles from './template-shell.module.css'

const orders = [{ id: '4821', order: 'Order 4821', status: 'Out for delivery', total: '$216.00' }, { id: '4788', order: 'Order 4788', status: 'Delivered', total: '$129.00' }, { id: '4702', order: 'Order 4702', status: 'Delivered', total: '$58.00' }, { id: '4655', order: 'Order 4655', status: 'Returned', total: '$84.00' }]
const columns: Column<(typeof orders)[number]>[] = [{ key: 'order', label: 'Order' }, { key: 'status', label: 'Status' }, { key: 'total', label: 'Total' }]

// Prices of the viewer's sample sizes, so the checkout charges for what was added.
const prices: Record<string, number> = { small: 89, medium: 129, large: 169, floor: 249 }
const cap = (word: string) => word.charAt(0).toUpperCase() + word.slice(1)

export function CommercePlatform({ brand }: TemplateProps) {
  const [added, setAdded] = useState<{ color: string; size: string } | null>(null)
  const item = added ?? { color: 'pine', size: 'medium' }
  return <TemplateShell brand={{ name: 'Northwind Supply', accent: 'coral', ...brand }} pages={[
    { id: 'shop', label: 'Shop', description: 'Lighting for the desk and the living room.', icon: <Store size={iconSize.md} />, content: (go) => <>
      <ProductViewer onAdd={setAdded} />
      {added && <div className={styles.bagRow}><span>{cap(added.color)}, {added.size} is in your bag.</span><Button onClick={() => go('checkout')}>Check out</Button></div>}
    </> },
    { id: 'checkout', label: 'Checkout', description: 'Review your bag and pay.', icon: <ShoppingBag size={iconSize.md} />, content: <div className={styles.narrow}><OrderSummary key={`${item.color}-${item.size}`} item={{ name: 'Dome table lamp', description: `${cap(item.color)}, ${item.size}`, price: prices[item.size] ?? prices.medium! }} adjustments={[{ id: 'delivery', label: 'Delivery', amount: 8 }]} /></div> },
    { id: 'orders', label: 'Orders', description: 'Where your parcel is, and what you bought before.', icon: <Truck size={iconSize.md} />, content: <><DeliveryTracker /><RecordTable label="Order history" rows={orders} columns={columns} empty="No order matches that search." /></> },
  ]} />
}
