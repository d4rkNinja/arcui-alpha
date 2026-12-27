'use client'
import { Reorder, AnimatePresence, LayoutGroup, motion, useDragControls } from 'motion/react'
import { Anchor, Bell, ChevronLeft, ChevronRight, Compass, Download, Gavel, GripVertical, Handshake, Lamp, Landmark, PanelTop, Plus, Search, SlidersHorizontal, Store, TreePine, Warehouse, X, CircleCheck, CircleDashed, Package, type LucideIcon } from 'lucide-react'
import { useId, useMemo, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../components/actions/button/button'
import { InlineCounter } from '../components/kit/kit'
import { transitions } from '../design-system/motion/presets'
import { duration, easing } from '../design-system/tokens/tokens'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useTimeout } from '../hooks/use-timers'
import { cx } from '../utilities/cx'
import { channelNames, isLow, sampleProducts, totalStock, type ListingChannel, type ListingProduct, type ListingStatus } from './commerce-admin-data'
import { FilterMenu } from './crm-workspace-menu'
import styles from './commerce-admin.module.css'

export type { ListingChannel, ListingProduct, ListingStatus } from './commerce-admin-data'
export type ListingSort = 'featured' | 'best-selling' | 'newest' | 'stock-asc' | 'price-asc' | 'price-desc'

export interface CommerceAdminProps {
  /** Products to manage. A new array replaces local edits. */
  products?: ListingProduct[]
  /** Initial sort. Featured is the manual order, which the list view lets you drag. */
  defaultSort?: ListingSort
  /** Start in the photo grid or the dense list. */
  defaultView?: 'grid' | 'list'
  /** Called after any edit to a product: price, name, status, stock or channels. */
  onProductChange?: (product: ListingProduct) => void
  /** Shop name in the header. */
  storeName?: string
  /** Page title for the full catalog. A scope picked in the navigation strip uses its own name. */
  title?: string
  /** ISO currency for prices. */
  currency?: string
  /** Locale for prices and counts. */
  locale?: string
  /** Signed in person shown beside the shop name. */
  user?: { name: string; email: string }
  /** Extra class on the root. */
  className?: string
}

type Scope = { type: 'all' } | { type: 'inventory' } | { type: 'collection'; id: string } | { type: 'channel'; id: ListingChannel }
const collections: { id: string; icon: LucideIcon }[] = [
  { id: 'Brass', icon: Bell }, { id: 'Navigation', icon: Compass }, { id: 'Lighting', icon: Lamp }, { id: 'Rope and canvas', icon: Anchor }, { id: 'Timber', icon: TreePine },
]
const channelIcons = { shop: Store, auction: Gavel, museum: Landmark, dealers: Handshake } as const
const sortLabels: Record<ListingSort, string> = { featured: 'Featured', 'best-selling': 'Best selling', newest: 'Newest', 'stock-asc': 'Stock, low to high', 'price-asc': 'Price, low to high', 'price-desc': 'Price, high to low' }
const statuses: ListingStatus[] = ['active', 'draft', 'archived']
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

type NavButtonProps = { label: string; icon: LucideIcon; count: number; active: boolean; reduced: boolean; onClick: () => void }

/** One entry in the scope strip. The active entry carries a sliding rule. */
function NavButton({ label, icon: Icon, count, active, reduced, onClick }: NavButtonProps) {
  return (
    <button type="button" className={cx(styles.navBtn, active && styles.navBtnOn)} aria-current={active ? 'page' : undefined} onClick={onClick}>
      <Icon size={14} aria-hidden />
      <span>{label}</span>
      <span className={styles.navCount}>{count}</span>
      {active && <motion.span layoutId="scope-rule" className={styles.navRule} transition={reduced ? transitions.instant : transitions.morph} />}
    </button>
  )
}

/** A shop admin for recovered goods: a scope strip for collections and sales channels, status and collection filters, a contact sheet or a list you can reorder, bulk actions with undo and a details dock under the list. */
export function CommerceAdmin({
  products: productsProp = sampleProducts,
  defaultSort = 'featured',
  defaultView = 'grid',
  onProductChange,
  storeName = 'Kestrel Salvage',
  title = 'Products',
  currency = 'USD',
  locale = 'en-US',
  user = { name: 'Tomasz Rekke', email: 'tomasz@kestrel-salvage.example' },
  className,
}: CommerceAdminProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const [products, setProducts] = useState(productsProp)
  const [synced, setSynced] = useState(productsProp)
  if (synced !== productsProp) { setSynced(productsProp); setProducts(productsProp) }
  const [scope, setScope] = useState<Scope>({ type: 'all' })
  const [query, setQuery] = useState('')
  const [statusSel, setStatusSel] = useState<string[]>([])
  const [filterSel, setFilterSel] = useState<string[]>([])
  const [sort, setSort] = useState<ListingSort>(defaultSort)
  const [view, setView] = useState(defaultView)
  const [page, setPage] = useState(0)
  const [picked, setPicked] = useState<string[]>([])
  const [openId, setOpenId] = useState<string | null>(null)
  const [navOpen, setNavOpen] = useState(true)
  const [undo, setUndo] = useState<{ text: string; prev: ListingProduct[] } | null>(null)
  const [announce, setAnnounce] = useState('')
  const [copied, setCopied] = useState(false)

  const fmt = useMemo(() => new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }), [locale, currency])
  const pageSize = view === 'grid' ? 6 : 8

  const inScope = useMemo(() => products.filter((p) => scope.type === 'all' || (scope.type === 'inventory' ? isLow(p) : scope.type === 'collection' ? p.category === scope.id : p.channels.includes(scope.id))), [products, scope])
  const collectionSel = filterSel.filter((f) => f !== 'low')
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = inScope.filter((p) => (!statusSel.length || statusSel.includes(p.status)) && (!collectionSel.length || collectionSel.includes(p.category)) && (!filterSel.includes('low') || isLow(p)) && (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)))
    const by: Record<ListingSort, (a: ListingProduct, b: ListingProduct) => number> = {
      featured: (a, b) => a.rank - b.rank,
      'best-selling': (a, b) => b.sold30 - a.sold30,
      newest: (a, b) => b.added - a.added,
      'stock-asc': (a, b) => totalStock(a) - totalStock(b),
      'price-asc': (a, b) => a.price - b.price,
      'price-desc': (a, b) => b.price - a.price,
    }
    return list.sort(by[sort])
  }, [inScope, query, statusSel, collectionSel, filterSel, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const cur = Math.min(page, pages - 1)
  const slice = filtered.slice(cur * pageSize, cur * pageSize + pageSize)
  const open = products.find((p) => p.id === openId) ?? null
  const canReorder = view === 'list' && sort === 'featured' && scope.type === 'all' && !query && !statusSel.length && !filterSel.length

  const resetPage = () => { setPage(0); setPicked([]) }
  const patch = (id: string, change: Partial<ListingProduct>) => {
    const next = products.map((p) => (p.id === id ? { ...p, ...change } : p))
    setProducts(next)
    const updated = next.find((p) => p.id === id)
    if (updated) onProductChange?.(updated)
  }
  const showUndo = (text: string, prev: ListingProduct[]) => { setUndo({ text, prev }); setAnnounce(text); later(() => setUndo(null), 6000) }
  const bulk = (status: ListingStatus) => {
    const prev = products
    setProducts(products.map((p) => (picked.includes(p.id) ? { ...p, status } : p)))
    showUndo(`${picked.length} ${picked.length === 1 ? 'product' : 'products'} set to ${status}.`, prev)
    setPicked([])
  }
  const togglePick = (id: string) => setPicked((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]))
  const addProduct = () => {
    const id = `${uid}-new${products.length}`
    const p: ListingProduct = { id, name: 'Untitled product', detail: 'Draft', price: 0, image: '', alt: 'Untitled product', sku: `KST-${200 + products.length}`, category: 'Brass', status: 'draft', stock: { Polished: 0, Raw: 0 }, sold30: 0, sales14: Array.from({ length: 14 }, () => 0), channels: [], updated: 'Today', added: 999, rank: 0 }
    setProducts([p, ...products.map((x) => ({ ...x, rank: x.rank + 1 }))])
    setOpenId(id)
    setAnnounce('New draft product added.')
  }
  const exportCsv = async () => {
    const csv = [['Name', 'SKU', 'Status', 'Price', 'Stock'], ...filtered.map((p) => [p.name, p.sku, p.status, String(p.price), String(totalStock(p))])].map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(',')).join('\n')
    try { await navigator.clipboard.writeText(csv); setCopied(true); setAnnounce('Product list copied as CSV.') } catch { setAnnounce('Could not copy the list.') }
    later(() => setCopied(false), 1800)
  }
  const applyOrder = (next: ListingProduct[]) => {
    const ranked = [...products].sort((a, b) => a.rank - b.rank)
    const start = ranked.findIndex((p) => p.id === slice[0]?.id)
    if (start < 0) return
    ranked.splice(start, next.length, ...next)
    setProducts(ranked.map((p, i) => ({ ...p, rank: i + 1 })))
  }
  const moveBy = (p: ListingProduct, dir: -1 | 1) => {
    const i = slice.findIndex((x) => x.id === p.id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= slice.length) return
    const next = [...slice]
    ;[next[i], next[j]] = [next[j], next[i]]
    applyOrder(next)
    setAnnounce(`${p.name} moved ${dir < 0 ? 'up' : 'down'}.`)
  }

  const onWrapKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement
    const typing = t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT'
    if (e.key === '/' && !typing) { e.preventDefault(); document.getElementById(`${uid}-search`)?.focus(); return }
    if (e.key === 'Escape') { if (query && typing) setQuery(''); else if (picked.length) setPicked([]) ; return }
    if (typing) return
    const k = e.key.toLowerCase()
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-product]'))
    const i = items.indexOf(t)
    if (i >= 0 && (k === 'x')) { e.preventDefault(); togglePick(t.dataset.product ?? '') }
    if (i >= 0 && ['arrowright', 'arrowleft', 'arrowdown', 'arrowup'].includes(k) && !e.altKey) {
      const cols = view === 'grid' ? getComputedStyle(t.closest('ul') ?? t).gridTemplateColumns.split(' ').length : 1
      const step = k === 'arrowright' ? 1 : k === 'arrowleft' ? -1 : k === 'arrowdown' ? cols : -cols
      const target = items[i + step]
      if (target) { e.preventDefault(); target.focus() }
    }
  }
  const stepOpen = (dir: 1 | -1) => {
    const i = filtered.findIndex((p) => p.id === openId)
    const n = filtered[i + dir]
    if (n) setOpenId(n.id)
  }

  const fade = reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }
  const slide = reduced ? transitions.instant : transitions.collapse
  const scopeTitle = scope.type === 'all' ? title : scope.type === 'inventory' ? 'Inventory' : scope.type === 'collection' ? scope.id : channelNames[scope.id]
  const goScope = (s: Scope) => { setScope(s); resetPage() }
  const isScope = (s: Scope) => scope.type === s.type && ('id' in scope && 'id' in s ? scope.id === s.id : true)

  const price = (p: ListingProduct) => (
    <span className={styles.price}>
      <span className={p.compareAt ? styles.sale : undefined}>{fmt.format(p.price)}</span>
      {p.compareAt && <span className={styles.was}>{fmt.format(p.compareAt)}</span>}
    </span>
  )
  const stockText = (p: ListingProduct) => { const n = totalStock(p); return n === 0 ? <span className={styles.out}>Out of stock</span> : isLow(p) ? <span className={styles.low}>{n} left</span> : <span>{n} in stock</span> }
  const label = (p: ListingProduct) => `${p.name}, ${fmt.format(p.price)}, ${p.status}, ${totalStock(p)} in stock`

  const gridView = (
    <ul className={cx(styles.grid, picked.length > 0 && styles.anyPicked)} aria-label="Products">
      <AnimatePresence initial={false} mode="popLayout">
        {slice.map((p) => (
          <motion.li key={p.id} layout={!reduced} className={cx(styles.card, openId === p.id && styles.cardOpen)} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: reduced ? 0 : duration.exit } }} transition={reduced ? transitions.instant : transitions.layout}>
            <button type="button" className={styles.cardBtn} data-product={p.id} onClick={() => setOpenId(p.id)}>
              <span className={styles.photo}>{p.image ? <img src={p.image} alt={p.alt} loading="lazy" /> : null}</span>
              <span className={styles.name}>{p.name}</span>
              <span className={styles.meta}>{price(p)}{stockText(p)}</span>
              <span className={styles.srOnly}>, {p.status}</span>
            </button>
            <label className={styles.pick}><input type="checkbox" aria-label={`Select ${p.name}`} checked={picked.includes(p.id)} onChange={() => togglePick(p.id)} /></label>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )

  const listView = (
    <div role="table" aria-label="Products" className={styles.list}>
      <div role="row" className={styles.listHead}><span /><span /><span role="columnheader">Product</span><span role="columnheader" className={styles.hideNarrow}>Status</span><span role="columnheader">Stock</span><span role="columnheader" className={styles.hideNarrow}>Sold</span><span role="columnheader">Price</span></div>
      {canReorder ? (
        <Reorder.Group axis="y" values={slice} onReorder={applyOrder} as="div" role="rowgroup" className={styles.rows}>
          {slice.map((p) => <ListRow key={p.id} p={p} reorder open={openId === p.id} picked={picked.includes(p.id)} onOpen={() => setOpenId(p.id)} onPick={() => togglePick(p.id)} onMove={(d) => moveBy(p, d)} price={price(p)} stock={stockText(p)} label={label(p)} reduced={reduced} />)}
        </Reorder.Group>
      ) : (
        <div role="rowgroup">{slice.map((p) => <ListRow key={p.id} p={p} open={openId === p.id} picked={picked.includes(p.id)} onOpen={() => setOpenId(p.id)} onPick={() => togglePick(p.id)} onMove={(d) => moveBy(p, d)} price={price(p)} stock={stockText(p)} label={label(p)} reduced={reduced} />)}</div>
      )}
    </div>
  )

  return (
    <div className={cx(styles.root, className)} data-house role="region" aria-label={`${storeName} products`}>
      <header className={styles.header}>
        <button type="button" className={styles.iconButton} aria-label={navOpen ? 'Hide navigation' : 'Show navigation'} aria-expanded={navOpen} aria-controls={`${uid}-nav`} onClick={() => setNavOpen((v) => !v)}>
          <PanelTop size={16} aria-hidden />
        </button>
        <div className={styles.titleBlock}>
          <h1 className={styles.title}>{scopeTitle}</h1>
          <p className={styles.headMeta}><span aria-live="polite">{filtered.length} {filtered.length === 1 ? 'listing' : 'listings'}</span><span className={styles.who}> · {storeName}, {user.name}</span></p>
        </div>
        <div className={styles.headTools}>
          <select className={cx(styles.select, styles.sortSelect)} aria-label="Order by" value={sort} onChange={(e) => { setSort(e.target.value as ListingSort); resetPage() }}>
            {(Object.keys(sortLabels) as ListingSort[]).map((s) => <option key={s} value={s}>{sortLabels[s]}</option>)}
          </select>
          <LayoutGroup id={`${uid}-view`}>
            <div className={styles.seg} role="group" aria-label="View as">
              {(['grid', 'list'] as const).map((v) => (
                <button key={v} type="button" className={cx(styles.segBtn, view === v && styles.segOn)} aria-pressed={view === v} onClick={() => { setView(v); resetPage() }}>
                  {view === v && <motion.span layoutId="seg" className={styles.segThumb} transition={reduced ? transitions.instant : transitions.morph} />}
                  <span className={styles.segLabel}>{v === 'grid' ? 'Sheet' : 'Rows'}</span>
                </button>
              ))}
            </div>
          </LayoutGroup>
          <Button size="sm" variant="secondary" onClick={exportCsv}><Download size={14} aria-hidden />{copied ? 'Copied' : 'Copy as CSV'}</Button>
          <Button size="sm" onClick={addProduct}><Plus size={14} aria-hidden />New listing</Button>
        </div>
      </header>

      <AnimatePresence initial={false}>
        {navOpen && (
          <motion.div key="nav" id={`${uid}-nav`} className={styles.navWrap} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
            <LayoutGroup id={uid}>
              <nav className={styles.nav} aria-label="Scopes">
                <div className={styles.navRow}>
                  <NavButton label="Products" icon={Package} count={products.length} active={isScope({ type: 'all' })} reduced={reduced} onClick={() => goScope({ type: 'all' })} />
                  <NavButton label="Inventory" icon={Warehouse} count={products.filter(isLow).length} active={isScope({ type: 'inventory' })} reduced={reduced} onClick={() => goScope({ type: 'inventory' })} />
                </div>
                <div className={styles.navRow}>
                  <span className={styles.navLabel}>Collections</span>
                  {collections.map((c) => <NavButton key={c.id} label={c.id} icon={c.icon} count={products.filter((p) => p.category === c.id).length} active={scope.type === 'collection' && scope.id === c.id} reduced={reduced} onClick={() => goScope({ type: 'collection', id: c.id })} />)}
                </div>
                <div className={styles.navRow}>
                  <span className={styles.navLabel}>Sales channels</span>
                  {(Object.keys(channelNames) as ListingChannel[]).map((ch) => <NavButton key={ch} label={channelNames[ch]} icon={channelIcons[ch]} count={products.filter((p) => p.channels.includes(ch)).length} active={scope.type === 'channel' && scope.id === ch} reduced={reduced} onClick={() => goScope({ type: 'channel', id: ch })} />)}
                </div>
              </nav>
            </LayoutGroup>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={styles.work} onKeyDown={onWrapKey}>
        <div className={styles.toolbar}>
          <AnimatePresence initial={false}>
            {picked.length === 0 ? (
              <motion.div key="filters" className={styles.layer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                <label className={styles.search}><Search size={14} aria-hidden /><input id={`${uid}-search`} type="search" aria-label="Find a listing" placeholder="Name or part number" value={query} onChange={(e) => { setQuery(e.target.value); resetPage() }} /><span className={styles.kbd} aria-hidden>/</span></label>
                <FilterMenu label="Listing state" icon={CircleCheck} options={statuses.map((s) => ({ id: s, label: `${cap(s)} (${inScope.filter((p) => p.status === s).length})` }))} selected={statusSel} onChange={(v) => { setStatusSel(v); resetPage() }} />
                <FilterMenu label="Narrow by" icon={SlidersHorizontal} options={[...collections.map((c) => ({ id: c.id, label: c.id })), { id: 'low', label: 'Low stock only' }]} selected={filterSel} onChange={(v) => { setFilterSel(v); resetPage() }} />
                <span className={styles.spacer} />
                <span className={styles.pager}>
                  {filtered.length ? `Page ${cur + 1} of ${pages}` : 'No pages'}
                  <button type="button" className={styles.pageBtn} aria-label="Previous page" disabled={cur === 0} onClick={() => setPage(cur - 1)}><ChevronLeft size={14} aria-hidden /></button>
                  <button type="button" className={styles.pageBtn} aria-label="Next page" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)}><ChevronRight size={14} aria-hidden /></button>
                </span>
              </motion.div>
            ) : (
              <motion.div key="bulk" className={styles.layer} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
                <span className={styles.bulkCount}><InlineCounter value={picked.length} /> selected</span>
                <Button size="sm" variant="secondary" onClick={() => bulk('active')}>Set active</Button>
                <Button size="sm" variant="secondary" onClick={() => bulk('draft')}>Set draft</Button>
                <Button size="sm" variant="secondary" onClick={() => bulk('archived')}>Archive</Button>
                <span className={styles.spacer} />
                <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Clear</Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className={styles.scroller}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={view} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={fade}>
              {view === 'grid' ? gridView : listView}
            </motion.div>
          </AnimatePresence>
          {!filtered.length && <p className={styles.empty}>No products match these filters.</p>}
        </div>
        <AnimatePresence>
          {undo && (
            <motion.div key="undo" role="status" className={styles.notice} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
              {undo.text}
              <Button size="sm" variant="secondary" onClick={() => { setProducts(undo.prev); setUndo(null); setAnnounce('Change undone.') }}>Undo</Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.section key="dock" className={styles.dock} aria-label="Product details" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={slide}>
            <Detail key={open.id} p={open} fmt={fmt} reduced={reduced} onClose={() => setOpenId(null)} onPatch={(c) => patch(open.id, c)} onStep={stepOpen} />
          </motion.section>
        )}
      </AnimatePresence>
      <span className={styles.live} role="status" aria-live="polite">{announce}</span>
    </div>
  )
}

type RowProps = { p: ListingProduct; open: boolean; picked: boolean; reorder?: boolean; onOpen: () => void; onPick: () => void; onMove: (dir: -1 | 1) => void; price: ReactNode; stock: ReactNode; label: string; reduced: boolean }

function ListRow({ p, open, picked, reorder, onOpen, onPick, onMove, price, stock, reduced }: RowProps) {
  const controls = useDragControls()
  const total = totalStock(p)
  const body = (
    <>
      {reorder ? (
        <button type="button" className={styles.handle} aria-label={`Reorder ${p.name}. Use arrow up and down.`} onPointerDown={(e) => controls.start(e)} onKeyDown={(e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); onMove(e.key === 'ArrowUp' ? -1 : 1) } }}><GripVertical size={14} aria-hidden /></button>
      ) : <input type="checkbox" aria-label={`Select ${p.name}`} checked={picked} onChange={onPick} />}
      {p.image ? <img className={styles.thumb} src={p.image} alt="" loading="lazy" /> : <span className={styles.thumb} />}
      <button type="button" className={styles.rowBtn} data-product={p.id} onClick={onOpen}>{p.name}<small>{p.sku}</small></button>
      <span className={cx(styles.statusTag, styles.hideNarrow)}>{p.status === 'active' ? <CircleCheck size={13} aria-hidden /> : <CircleDashed size={13} aria-hidden />}{cap(p.status)}</span>
      <span>{stock}<span className={styles.meter}><motion.span className={styles.meterFill} initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: Math.min(1, total / 40) }} transition={reduced ? transitions.instant : transitions.spring} /></span></span>
      <span className={styles.hideNarrow}>{p.sold30}</span>
      {price}
    </>
  )
  const cls = cx(styles.listRow, open && styles.listRowOpen)
  return reorder
    ? <Reorder.Item value={p} as="div" role="row" className={cls} dragListener={false} dragControls={controls}>{body}</Reorder.Item>
    : <div role="row" className={cls}>{body}</div>
}

function Detail({ p, fmt, reduced, onClose, onPatch, onStep }: { p: ListingProduct; fmt: Intl.NumberFormat; reduced: boolean; onClose: () => void; onPatch: (c: Partial<ListingProduct>) => void; onStep: (dir: 1 | -1) => void }) {
  const uid = useId()
  const max = Math.max(1, ...p.sales14)
  return (
    <div className={styles.detail} onKeyDown={(e) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT') return
      if (e.key.toLowerCase() === 'j') onStep(1)
      if (e.key.toLowerCase() === 'k') onStep(-1)
    }}>
      <div className={styles.detailHead}>
        <h2 className={styles.detailTitle}>{p.name}</h2>
        <span className={styles.detailMeta}>{fmt.format(p.price)} · {p.sku} · Updated {p.updated}</span>
        <button type="button" className={styles.iconButton} aria-label="Close panel" onClick={onClose}><X size={16} aria-hidden /></button>
      </div>
      <div className={styles.detailBody}>
        <div className={styles.detailPhotoCol}>{p.image ? <img className={styles.detailPhoto} src={p.image} alt={p.alt} /> : <span className={styles.detailPhoto} />}</div>
        <div className={styles.detailForm}>
          <label className={styles.field}>Name<input className={styles.input} value={p.name} onChange={(e) => onPatch({ name: e.target.value })} /></label>
          <div className={styles.twin}>
            <label className={styles.field}>Price<input className={styles.input} type="number" min={0} value={p.price} onChange={(e) => onPatch({ price: Math.max(0, Number(e.target.value) || 0) })} /></label>
            <label className={styles.field}>Status<select className={styles.input} value={p.status} onChange={(e) => onPatch({ status: e.target.value as ListingStatus })}>{statuses.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select></label>
          </div>
          <div className={styles.twin}>
            {Object.entries(p.stock).map(([size, n]) => (
              <label key={size} className={styles.field}>Stock, {size.toLowerCase()}
                <input className={styles.input} type="number" min={0} value={n} onChange={(e) => onPatch({ stock: { ...p.stock, [size]: Math.max(0, Math.floor(Number(e.target.value) || 0)) } })} />
              </label>
            ))}
          </div>
        </div>
        <div className={styles.detailSide}>
          <div>
            <p className={styles.sectionTitle}>Sales channels</p>
            {(Object.keys(channelNames) as ListingChannel[]).map((ch) => (
              <label key={ch} className={styles.switchRow}>{channelNames[ch]}
                <input type="checkbox" role="switch" checked={p.channels.includes(ch)} onChange={(e) => onPatch({ channels: e.target.checked ? [...p.channels, ch] : p.channels.filter((x) => x !== ch) })} />
              </label>
            ))}
          </div>
          <div>
            <p className={styles.sectionTitle} id={`${uid}-sales`}>Sold in 30 days: <InlineCounter value={p.sold30} /></p>
            <div className={styles.bars} role="img" aria-labelledby={`${uid}-sales`}>
              {p.sales14.map((v, i) => <motion.span key={i} className={styles.bar} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} initial={reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={reduced ? transitions.instant : transitions.spring} />)}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
