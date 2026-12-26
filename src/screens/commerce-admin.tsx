'use client'
import { Package, ShoppingCart, ChartColumn } from 'lucide-react'
import { useState } from 'react'
import { LayoutGroup, motion } from 'motion/react'
import { Screen, nav } from './screen-kit'
import { transitions } from '../design-system/motion/presets'
import { money } from '../utilities/cx'
import { kit, Panel, Pill, Row } from '../components/kit/kit'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { QuantityStepper } from '../components/inputs/quantity-stepper/quantity-stepper'
import { Drawer, DrawerContent } from '../components/overlays/drawer/drawer'
import { RecordTable } from '../components/data-display/record-table/record-table'
import { DeliveryTracker } from '../blocks/ecommerce/delivery-tracker'
import { StatRow } from '../blocks/dashboards/stat-row'
import { StackedBarChart } from '../components/charts/stacked-bar-chart/stacked-bar-chart'

const catalogue = [{ id: 'p1', name: 'Desk lamp', price: 64, stock: 12, status: 'Active' }, { id: 'p2', name: 'Notebook set', price: 18, stock: 0, status: 'Active' }, { id: 'p3', name: 'Ceramic mug', price: 24, stock: 40, status: 'Draft' }]

function Products() {
  const [items, setItems] = useState(catalogue)
  const [status, setStatus] = useState('All')
  const [view, setView] = useState('grid')
  const [open, setOpen] = useState('')
  const shown = items.filter((p) => status === 'All' || p.status === status)
  const current = items.find((p) => p.id === open)
  return (
    <Panel title="Products">
      <Row wrap><SegmentedControl label="Status" value={status} onValueChange={setStatus} options={['All', 'Active', 'Draft'].map((v) => ({ value: v, label: v }))} /><SegmentedControl label="View" value={view} onValueChange={setView} options={[{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]} /></Row>
      <LayoutGroup>
        <div className={view === 'grid' ? kit.grid : kit.stack}>
          {shown.map((p, i) => (
            <motion.button layout key={p.id} transition={transitions.layout} type="button" className={kit.choice} onClick={() => setOpen(p.id)} style={view === 'grid' ? { flexDirection: 'column', alignItems: 'stretch' } : undefined}>
              <span aria-hidden="true" style={{ height: view === 'grid' ? '6rem' : 'var(--space-10)', width: view === 'grid' ? '100%' : 'var(--space-10)', flex: 'none', borderRadius: 'var(--radius-control)', background: `color-mix(in oklab, var(--series-${i + 1}) 30%, var(--surface))` }} />
              <span className={kit.grow}>{p.name}</span><span className={kit.num}>{money(p.price)}</span>
              <Pill tone={p.stock ? 'success' : 'danger'}>{p.stock ? `${p.stock} in stock` : 'Sold out'}</Pill>
            </motion.button>
          ))}
        </div>
      </LayoutGroup>
      <Drawer open={!!current} onOpenChange={(o) => !o && setOpen('')}>
        <DrawerContent title={current?.name ?? 'Product'}>
          <p>Price {money(current?.price ?? 0)}</p><p>Stock</p>
          <QuantityStepper label="unit" max={99} value={current?.stock ?? 0} onChange={(stock) => setItems(items.map((p) => (p.id === open ? { ...p, stock } : p)))} />
        </DrawerContent>
      </Drawer>
    </Panel>
  )
}

/** Products, orders and sales for a store. */
export function CommerceAdmin() {
  return <Screen brand="Storefront" items={[
    nav('products', 'Products', <Package size={16} />, <Products />),
    nav('orders', 'Orders', <ShoppingCart size={16} />, <><Panel title="Orders"><RecordTable label="Orders" rows={[{ id: '1048', customer: 'Dana Li', total: '$82', state: 'Paid' }, { id: '1047', customer: 'Omar Haddad', total: '$24', state: 'Refunded' }]} columns={[{ key: 'id', label: 'Order' }, { key: 'customer', label: 'Customer' }, { key: 'total', label: 'Total' }, { key: 'state', label: 'State' }]} /></Panel><DeliveryTracker /></>),
    nav('sales', 'Sales', <ChartColumn size={16} />, <><StatRow /><Panel title="Orders by channel"><StackedBarChart /></Panel></>),
  ]} />
}
