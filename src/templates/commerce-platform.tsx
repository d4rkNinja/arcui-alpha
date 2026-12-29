'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { Store, ShoppingBag, Truck } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { ProductViewer } from '../components/special/product-viewer/product-viewer'
import { RecordTable, type Column } from '../components/data-display/record-table/record-table'
import { OrderSummary } from '../blocks/billing/order-summary'
import { DeliveryTracker } from '../blocks/ecommerce/delivery-tracker'
import styles from './template-shell.module.css'

const orders = [{ id: '4821', order: 'Order 4821', status: 'Out for delivery', total: '$216.00' }, { id: '4788', order: 'Order 4788', status: 'Delivered', total: '$129.00' }, { id: '4702', order: 'Order 4702', status: 'Delivered', total: '$58.00' }, { id: '4655', order: 'Order 4655', status: 'Returned', total: '$84.00' }]
const columns: Column<(typeof orders)[number]>[] = [{ key: 'order', label: 'Order' }, { key: 'status', label: 'Status' }, { key: 'total', label: 'Total' }]

export function CommercePlatform({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Northwind Supply', accent: 'coral', ...brand }} pages={[
    { id: 'shop', label: 'Shop', description: 'Lighting for the desk and the living room.', icon: <Store size={iconSize.md} />, content: <ProductViewer /> },
    { id: 'checkout', label: 'Checkout', description: 'Review your bag and pay.', icon: <ShoppingBag size={iconSize.md} />, content: <div className={styles.narrow}><OrderSummary item={{ name: 'Dome table lamp', description: 'Pine, medium', price: 129 }} adjustments={[{ id: 'delivery', label: 'Delivery', amount: 8 }]} /></div> },
    { id: 'orders', label: 'Orders', description: 'Where your parcel is, and what you bought before.', icon: <Truck size={iconSize.md} />, content: <><DeliveryTracker /><RecordTable label="Order history" rows={orders} columns={columns} empty="No order matches that search." /></> },
  ]} />
}
