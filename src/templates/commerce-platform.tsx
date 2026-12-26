'use client'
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
    { id: 'shop', label: 'Shop', icon: <Store size={16} />, content: <Panel title="Sample carafe"><ProductViewer /><AddToCart product="Sample carafe" /></Panel> },
    { id: 'checkout', label: 'Checkout', icon: <ShoppingBag size={16} />, content: <OrderSummary /> },
    { id: 'orders', label: 'Orders', icon: <Truck size={16} />, content: <><DeliveryTracker /><SeatMap /></> },
  ]} />
}
