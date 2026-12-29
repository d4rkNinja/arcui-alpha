'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, ArrowUpDown, Boxes, CircleCheck, CircleDashed, Download, Globe, LayoutGrid, Package, PackageX, Plus, Store, Tag, Trash2, TriangleAlert, Warehouse } from 'lucide-react'
import { useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Badge } from '../../components/data-display/badge/badge'
import { FilterMenu, FilterToolbar, type FilterChip } from '../../components/data-display/filter-toolbar/filter-toolbar'
import { ReorderableList } from '../../components/data-display/reorderable-list/reorderable-list'
import { SortableDataTable } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import Toast from '../../components/feedback/toast/toast'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { Announce } from '../../components/kit/kit'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { AppShell, type NavItem } from '../navigation/app-shell'
import { SelectionToolbar } from '../navigation/selection-toolbar'
import { sampleChannels, sampleCollections, sampleProducts, type ListingProduct, type ProductStatus } from './product-listing-data'
import { photo, ProductDetail, units } from './product-listing-detail'
import s from './product-listing.module.css'

export type { ListingProduct, ProductStatus } from './product-listing-data'
export type { ProductShape } from './product-listing-art'

const money = (value: number) => `$${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
const sorts = { featured: 'Featured', name: 'Name', price: 'Price, high to low', stock: 'Stock, low to high' }
type Sort = keyof typeof sorts

export type ProductListingProps = {
  /** Store name at the top of the sidebar. */
  storeName?: string
  /** Products in storefront order. */
  defaultProducts?: ListingProduct[]
  /** Collections listed in the sidebar. */
  collections?: string[]
  /** Sales channels listed in the sidebar. */
  channels?: string[]
  /** Units at or below this count are shown as low stock. */
  lowStock?: number
  /** The signed in person shown in the sidebar. */
  currentUser?: string
  /** Shows a placeholder while products load, or a retry when loading failed. */
  status?: 'ready' | 'loading' | 'error'
  /** Called when someone asks to load again. */
  onRetry?: () => void
  /** Called with every product after a change, so the app can save it. */
  onProductsChange?: (products: ListingProduct[]) => void
}

/** A store admin products screen: collections and channels, a photo grid or sortable list, filters, drag to arrange, bulk actions with undo and an editable product panel. */
export function ProductListing({
  storeName = 'Northline Store', defaultProducts = sampleProducts, collections = sampleCollections, channels = sampleChannels, lowStock = 10,
  currentUser = 'Emma Collins', status = 'ready', onRetry, onProductsChange,
}: ProductListingProps) {
  const reduced = useReducedMotion()
  const [products, setProducts] = useState(defaultProducts)
  const [page, setPage] = useState('all')
  const [tab, setTab] = useState('All')
  const [query, setQuery] = useState('')
  const [filters, setFilters] = useState<FilterChip[]>([])
  const [sort, setSort] = useState<Sort>('featured')
  const [layout, setLayout] = useState('grid')
  const [arranging, setArranging] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [toast, setToast] = useState<{ id: number; title: string; undo?: ListingProduct[] } | null>(null)
  const [note, setNote] = useState('')
  const [retried, setRetried] = useState(false)
  const load = retried ? 'ready' : status

  const commit = (next: ListingProduct[]) => {
    setProducts(next)
    onProductsChange?.(next)
    // An older Undo would also revert this change, so it is withdrawn.
    setToast((t) => (t?.undo ? { ...t, undo: undefined } : t))
  }
  const tell = (title: string, undo?: ListingProduct[]) => { setToast((t) => ({ id: (t?.id ?? 0) + 1, title, undo })); setNote(title) }
  const patch = (id: string, change: Partial<ListingProduct>) => commit(products.map((p) => (p.id === id ? { ...p, ...change } : p)))
  const clearFilters = () => { setQuery(''); setFilters([]); setTab('All') }
  const goTo = (next: string) => { setPage(next); setSelected([]); setArranging(false); setOpenId(null) }

  const level = (p: ListingProduct) => (units(p) === 0 ? 'Out of stock' : units(p) <= lowStock ? 'Low stock' : 'In stock')
  const stockLine = (p: ListingProduct) => {
    const state = level(p)
    const Icon = state === 'Out of stock' ? PackageX : state === 'Low stock' ? TriangleAlert : Package
    return (
      <span className={s.stock} data-level={state}>
        <Icon size={iconSize.sm} aria-hidden="true" />
        {state === 'Out of stock' ? state : state === 'Low stock' ? `Low, ${units(p)} left` : `${units(p)} in stock`}
      </span>
    )
  }

  const inPage = (id: string) => products.filter((p) => {
    const [kind, name] = id.split(':')
    return kind === 'collection' ? p.collection === name : kind === 'channel' ? p.channels.includes(name!) : true
  })
  const scope = inPage(page)
  const needle = query.trim().toLowerCase()
  const matched = scope.filter((p) =>
    (!needle || `${p.name} ${p.sku}`.toLowerCase().includes(needle)) &&
    filters.every((f) => (f.id === 'stock' ? level(p) === f.value : p.channels.includes(f.value!))))
  const byTab = matched.filter((p) => tab === 'All' || p.status === tab)
  const shown = sort === 'featured' ? byTab : [...byTab].sort((a, b) =>
    sort === 'name' ? a.name.localeCompare(b.name) : sort === 'price' ? b.price - a.price : units(a) - units(b))
  const picked = selected.filter((id) => shown.some((p) => p.id === id))
  const filtering = needle !== '' || filters.length > 0 || tab !== 'All'
  // Arranging changes the storefront order, so it needs the whole list in that order.
  const canArrange = page === 'all' && !filtering && sort === 'featured' && layout === 'list'
  const open = products.find((p) => p.id === openId)

  const setStatus = (ids: string[], next: ProductStatus) => {
    commit(products.map((p) => (ids.includes(p.id) ? { ...p, status: next } : p)))
    setSelected([])
    tell(`${next === 'Active' ? 'Activated' : next === 'Draft' ? 'Moved to draft:' : 'Archived'} ${ids.length === 1 ? '1 product' : `${ids.length} products`}`, products)
  }
  const remove = (ids: string[]) => {
    commit(products.filter((p) => !ids.includes(p.id)))
    setSelected([])
    if (openId && ids.includes(openId)) setOpenId(null)
    tell(`Deleted ${ids.length === 1 ? '1 product' : `${ids.length} products`}`, products)
  }
  const add = () => {
    const id = `new-${products.reduce((n, p) => n + (p.id.startsWith('new-') ? 1 : 0), 1)}-${products.length}`
    const [kind, name] = page.split(':')
    commit([{
      id, name: 'Untitled product', sku: `NEW-${100 + products.length}`, price: 0, status: 'Draft', shape: 'blank', hue: 160,
      collection: kind === 'collection' ? name! : collections[0]!, channels: kind === 'channel' ? [name!] : [], stock: [{ size: 'One size', units: 0 }],
    }, ...products])
    if (page === 'inventory') setPage('all')
    clearFilters()
    setOpenId(id)
    tell('Draft product added')
  }
  const exportCsv = () => {
    const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`
    const list = page === 'inventory' ? products : shown
    const csv = [['SKU', 'Name', 'Price', 'Status', 'Units'], ...list.map((p) => [p.sku, p.name, p.price, p.status, units(p)])].map((r) => r.map(cell).join(',')).join('\n')
    void navigator.clipboard?.writeText(csv).catch(() => {})
    tell(`Copied ${list.length} products as CSV`)
  }
  const toggle = (id: string, on: boolean) => setSelected((list) => (on ? [...list, id] : list.filter((x) => x !== id)))

  const totals = (list: ListingProduct[]) => (
    <dl className={s.totals}>
      <div><dt>Products</dt><dd><AnimatedCounter value={list.length} /></dd></div>
      <div><dt>Units in stock</dt><dd><AnimatedCounter value={list.reduce((n, p) => n + units(p), 0)} /></dd></div>
      <div><dt>Stock value at retail</dt><dd><AnimatedCounter value={Math.round(list.reduce((n, p) => n + units(p) * p.price, 0))} prefix="$" /></dd></div>
      <div><dt>Low or out</dt><dd><AnimatedCounter value={list.filter((p) => level(p) !== 'In stock').length} /></dd></div>
    </dl>
  )

  const grid = (
    <ul className={s.grid} aria-label="Products">
      <AnimatePresence initial={false} mode="popLayout">
        {shown.map((p) => {
          const on = picked.includes(p.id)
          return (
            <motion.li key={p.id} layout={reduced ? false : true} {...fade} transition={transitions.layout} className={s.card} data-selected={on || undefined} data-open={openId === p.id || undefined}>
              {/* reuse-ok: the photo, name, price and stock are one open target */}
              <button type="button" className={s.open} onClick={() => setOpenId(p.id)}>
                <span className={s.frame}>
                  <img src={photo(p)} alt="" draggable={false} />
                  {p.status !== 'Active' && <span className={s.flag}><Badge tone={p.status === 'Draft' ? 'warning' : 'neutral'}>{p.status}</Badge></span>}
                </span>
                <span className={s.cardName}>{p.name}</span>
                <span className={s.cardFacts}><span className={s.price}>{money(p.price)}</span>{stockLine(p)}</span>
              </button>
              <span className={s.pick}><Checkbox aria-label={`Select ${p.name}`} checked={on} onCheckedChange={(v) => toggle(p.id, v === true)} /></span>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )

  type Row = { id: string; name: string; status: ProductStatus; units: number; price: number; channels: number; product: ListingProduct }
  const productCell = (p: ListingProduct, detail: string) => (
    <span className={s.line}>
      <img className={s.thumb} src={photo(p)} alt="" />
      <span className={s.lineText}>
        {/* reuse-ok: the product name is the row's open control and reads as text */}
        <button type="button" className={s.name} onClick={() => setOpenId(p.id)}>{p.name}</button>
        <small>{detail}</small>
      </span>
    </span>
  )
  const table = (
    <div className={s.table}>
      <SortableDataTable<Row>
        caption="Products"
        itemName={{ one: 'product', other: 'products' }}
        title={tab === 'All' ? 'All statuses' : tab}
        rows={shown.map((p) => ({ id: p.id, name: p.name, status: p.status, units: units(p), price: p.price, channels: p.channels.length, product: p }))}
        rowKey="id"
        selectable
        selectedKeys={picked}
        onSelectionChange={setSelected}
        columns={[
          { key: 'name', label: 'Product', width: '36%', render: (_, row) => productCell(row.product, row.product.sku) },
          { key: 'status', label: 'Status', render: (_, row) => <Badge tone={row.status === 'Active' ? 'success' : row.status === 'Draft' ? 'warning' : 'neutral'} dot>{row.status}</Badge> },
          { key: 'units', label: 'Stock', render: (_, row) => stockLine(row.product) },
          { key: 'channels', label: 'Channels', numeric: true, render: (_, row) => `${row.channels} of ${channels.length}` },
          { key: 'price', label: 'Price', numeric: true, render: (_, row) => money(row.price) },
        ]}
      />
    </div>
  )

  const arrange = (
    <div className={s.arrange}>
      <ReorderableList
        label="Storefront order"
        items={products.map((p) => ({ id: p.id, title: p.name, detail: `${money(p.price)}, ${units(p)} units`, meta: <img className={s.thumb} src={photo(p)} alt="" /> }))}
        onReorder={(next) => commit(next.map((item) => products.find((p) => p.id === item.id)!))}
      />
    </div>
  )

  const listing = (
    <div className={s.page}>
      {totals(scope)}
      <div className={s.toolbar}>
        <div className={s.search}><SearchField label="Search products" placeholder="Search name or SKU" shortcut="/" value={query} onValueChange={(v) => { setQuery(v); setArranging(false) }} /></div>
        <FilterMenu label="Filter" align="start" active={filters}
          fields={[
            { id: 'stock', label: 'Stock', options: ['In stock', 'Low stock', 'Out of stock'] },
            { id: 'channel', label: 'Channel', options: channels },
          ]}
          onSelect={(chip) => { setFilters((f) => [...f.filter((x) => x.id !== chip.id), chip]); setArranging(false) }} />
        <div className={s.view}>
          <DropdownMenu label={sorts[sort]} title="Sort by" icon={<ArrowUpDown size={iconSize.sm} />}
            items={(Object.keys(sorts) as Sort[]).map((key) => ({ label: sorts[key], checked: sort === key, onSelect: () => { setSort(key); setArranging(false) } }))} />
          <SegmentedControl label="Layout" value={layout} onValueChange={(v) => { setLayout(v); setArranging(false) }} options={[{ value: 'grid', label: 'Grid' }, { value: 'list', label: 'List' }]} />
        </div>
      </div>
      <div className={s.tabs}>
        <SegmentedControl label="Status" value={tab} onValueChange={(v) => { setTab(v); setArranging(false) }} overflow="scroll"
          options={['All', 'Active', 'Draft', 'Archived'].map((v) => ({ value: v, label: `${v} ${matched.filter((p) => v === 'All' || p.status === v).length}` }))} />
        {canArrange && (
          <Button size="sm" variant={arranging ? 'soft' : 'ghost'} aria-pressed={arranging} onClick={() => { setArranging(!arranging); setSelected([]) }}>
            {arranging ? 'Done arranging' : 'Arrange order'}
          </Button>
        )}
      </div>
      <AnimatePresence initial={false}>
        {filters.length > 0 && (
          <motion.div key="chips" {...collapse}>
            <FilterToolbar variant="plain" label="Applied filters" filters={filters} onRemove={(id) => setFilters((f) => f.filter((x) => x.id !== id))} onClearAll={() => setFilters([])} />
          </motion.div>
        )}
      </AnimatePresence>
      {load === 'loading' ? (
        <Skeleton variant={layout === 'grid' ? 'card' : 'rows'} lines={6} label="Loading products" />
      ) : shown.length === 0 ? (
        filtering
          ? <EmptyState title="No products match" description="Try another word or remove a filter." action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />
          : <EmptyState title="No products here yet" description="Add a product, or list an existing one from its panel." action={<Button variant="secondary" onClick={add}>Add a product</Button>} />
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={arranging && canArrange ? 'arrange' : layout} {...fade}>
            {arranging && canArrange ? arrange : layout === 'grid' ? grid : table}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  )

  type Level = { id: string; name: string; size: string; units: number; product: ListingProduct }
  const inventory = (
    <div className={s.page}>
      {totals(products)}
      <div className={s.table}>
        <SortableDataTable<Level>
          caption="Inventory by size"
          title="Stock by size"
          itemName={{ one: 'line', other: 'lines' }}
          loading={load === 'loading'}
          emptyMessage="Add a product to start counting stock."
          defaultSort={{ key: 'units', direction: 'asc' }}
          rows={products.flatMap((p) => p.stock.map((x) => ({ id: `${p.id}-${x.size}`, name: p.name, size: x.size, units: x.units, product: p })))}
          rowKey="id"
          columns={[
            { key: 'name', label: 'Product', width: '48%', render: (_, row) => productCell(row.product, row.product.sku) },
            { key: 'size', label: 'Size' },
            { key: 'units', label: 'Units', numeric: true, render: (_, row) => <span className={s.units} data-low={row.units <= lowStock || undefined}>{row.units === 0 ? 'Out of stock' : row.units <= lowStock ? `Low, ${row.units}` : row.units}</span> },
          ]}
        />
      </div>
    </div>
  )

  const failed = (
    <div className={s.page}>
      <EmptyState title="Products did not load" description="Nothing was lost. Check the connection and try again."
        action={<Button variant="secondary" onClick={() => { setRetried(true); onRetry?.() }}>Try again</Button>} />
    </div>
  )
  const actions = (
    <div className={s.actions}>
      <Button size="sm" variant="ghost" onClick={exportCsv}><Download size={iconSize.sm} aria-hidden="true" /> Export CSV</Button>
      <Button size="sm" variant="primary" onClick={add}><Plus size={iconSize.sm} aria-hidden="true" /> Add product</Button>
    </div>
  )
  const item = (id: string, label: string, icon: NavItem['icon'], group: string, badge: number, content = listing): NavItem =>
    ({ id, label, icon, group, badge, content: load === 'error' ? failed : content, actions })
  const channelIcons = [<Globe key="g" size={iconSize.md} />, <Store key="s" size={iconSize.md} />, <Warehouse key="w" size={iconSize.md} />]
  const items: NavItem[] = [
    item('all', 'Products', <LayoutGrid size={iconSize.md} />, 'Store', products.length),
    item('inventory', 'Inventory', <Boxes size={iconSize.md} />, 'Store', products.filter((p) => level(p) !== 'In stock').length, inventory),
    ...collections.map((c) => item(`collection:${c}`, c, <Tag size={iconSize.md} />, 'Collections', inPage(`collection:${c}`).length)),
    ...channels.map((c, i) => item(`channel:${c}`, c, channelIcons[i % channelIcons.length], 'Sales channels', inPage(`channel:${c}`).length)),
  ]

  return (
    <>
      <AppShell
        brand={storeName}
        height="full"
        items={items}
        page={page}
        onPageChange={goTo}
        footer={
          <p className={s.account}>
            <Avatar name={currentUser} src={v2Avatar(currentUser)} size="sm" />
            <span>{currentUser}<small>Sample store</small></span>
          </p>
        }
        panel={open ? {
          id: open.id,
          title: open.name || 'Untitled product',
          description: open.sku,
          content: <ProductDetail key={open.id} product={open} collections={collections} channels={channels} onChange={(change) => patch(open.id, change)} />,
          footer: (
            <div className={s.panelFoot}>
              <Button size="sm" variant="ghost" onClick={() => remove([open.id])}><Trash2 size={iconSize.sm} aria-hidden="true" /> Delete</Button>
              <Button size="sm" variant="secondary" onClick={() => setOpenId(null)}>Done</Button>
            </div>
          ),
        } : null}
        onPanelClose={() => setOpenId(null)}
      />
      <div className={s.bar}>
        <SelectionToolbar
          count={picked.length}
          noun="product"
          onClear={() => setSelected([])}
          actions={[
            { label: 'Activate', icon: <CircleCheck size={iconSize.md} aria-hidden="true" />, onClick: () => setStatus(picked, 'Active') },
            { label: 'Draft', icon: <CircleDashed size={iconSize.md} aria-hidden="true" />, onClick: () => setStatus(picked, 'Draft') },
            { label: 'Archive', icon: <Archive size={iconSize.md} aria-hidden="true" />, onClick: () => setStatus(picked, 'Archived') },
            { label: 'Delete', icon: <Trash2 size={iconSize.md} aria-hidden="true" />, onClick: () => remove(picked), destructive: true },
          ]}
        />
      </div>
      {toast && (
        <div className={s.toast} data-raised={picked.length > 0 || undefined}>
          <Toast key={toast.id} title={toast.title} duration={6000} onOpenChange={(o) => { if (!o) setToast(null) }}
            action={toast.undo ? { label: 'Undo', onClick: () => { commit(toast.undo!); setNote('Undone') } } : undefined} />
        </div>
      )}
      <Announce>{note}</Announce>
    </>
  )
}
