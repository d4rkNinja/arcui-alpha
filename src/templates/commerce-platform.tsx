'use client'
import { iconSize } from '../design-system/tokens/tokens'
import { Store, ShoppingBag, Truck } from 'lucide-react'
import { TemplateShell, type TemplateProps } from './template-shell'
import { ProductViewer } from '../components/special/product-viewer/product-viewer'
import { AddToCart } from '../components/actions/add-to-cart/add-to-cart'
import { OrderSummary } from '../blocks/billing/order-summary'
import { DeliveryTracker } from '../blocks/ecommerce/delivery-tracker'
import { SeatMap } from '../blocks/ecommerce/seat-map'
import { Panel } from '../components/kit/kit'

export function CommercePlatform({ brand }: TemplateProps) {
  return <TemplateShell brand={{ name: 'Corner Shop', accent: 'coral', ...brand }} pages={[
    { id: 'shop', label: 'Shop', description: 'The product as a shopper sees it.', icon: <Store size={iconSize.md} />, content: <Panel title="Featured piece"><ProductViewer /><AddToCart product="Ladder back chair" /></Panel> },
    { id: 'checkout', label: 'Checkout', description: 'Items, discounts and the total to pay.', icon: <ShoppingBag size={iconSize.md} />, content: <OrderSummary /> },
    { id: 'orders', label: 'Orders', description: 'Delivery progress and seating for collection.', icon: <Truck size={iconSize.md} />, content: <><DeliveryTracker /><SeatMap /></> },
  ]} />
}
