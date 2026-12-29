'use client'
import { ArrowDownRight, ArrowUpRight, ChevronRight, ListFilter, SearchX } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { useWidth } from '../../components/charts/core/chart'
import { Sparkline } from '../../components/charts/sparkline/sparkline'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { SortableDataTable, type DataColumn } from '../../components/data-display/sortable-data-table/sortable-data-table'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Checkbox } from '../../components/inputs/checkbox/checkbox'
import { Input } from '../../components/inputs/input/input'
import { SearchField } from '../../components/inputs/search-field/search-field'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/overlays/popover/popover'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { iconSize } from '../../design-system/tokens/tokens'
import { dimensionLabel, filterKeys, formatDuration, formatNumber, online, rows, type BreakdownRow, type DimensionId, type FilterKey, type Filters } from './metrics-dashboard-data'
import styles from './metrics-dashboard.module.css'

/** A change with its direction in words and shape, so colour is not the only cue. */
export function Delta({ value, unit = '%', lowerIsBetter = false }: { value: number; unit?: string; lowerIsBetter?: boolean }) {
  if (!value) return <span className={styles.delta}>No change</span>
  const Icon = value > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span className={styles.delta} data-tone={value > 0 !== lowerIsBetter ? 'good' : 'bad'}>
      <Icon size={iconSize.sm} aria-hidden="true" />
      <span className={styles.srOnly}>{value > 0 ? 'Up ' : 'Down '}</span>
      {Math.abs(value).toFixed(1)}{unit}
    </span>
  )
}

export type OpenRow = { dimension: DimensionId; name: string }

export type BreakdownCardProps = {
  title: string
  tabs: { id: DimensionId; label: string }[]
  data: (dimension: DimensionId) => BreakdownRow[]
  open: OpenRow | null
  onOpen: (row: OpenRow) => void
  onViewAll: () => void
  /** Said when the filters leave nothing in this breakdown. */
  emptyText: string
}

export function BreakdownCard({ title, tabs, data, open, onOpen, onViewAll, emptyText }: BreakdownCardProps) {
  const [tab, setTab] = useState(tabs[0].id)
  const all = data(tab)
  const top = all.slice(0, 5)
  const most = Math.max(1, ...all.map((r) => r.visitors))
  return (
    <section className={styles.card} aria-label={title}>
      <div className={styles.cardHead}>
        <h3 className={styles.cardTitle}>{title}</h3>
        <SegmentedControl label={`${title} by`} options={tabs.map((t) => ({ value: t.id, label: t.label }))} value={tab} onValueChange={(v) => setTab(v as DimensionId)} />
      </div>
      {top.length ? (
        <>
          <div className={styles.columns} aria-hidden="true"><span>{dimensionLabel[tab]}</span><span>Visitors</span><span className={styles.changeCol}>Change</span></div>
          <ul className={styles.rows}>
            <GlideHighlight hover="li" className={styles.glide} />
            {top.map((r) => (
              <li key={r.name}>
                {/* reuse-ok: a breakdown row is one hit area with a share bar, a name and two figures */}
                <button type="button" className={styles.row} aria-current={open?.dimension === tab && open.name === r.name ? 'true' : undefined} onClick={() => onOpen({ dimension: tab, name: r.name })}>
                  <span className={styles.bar} style={{ transform: `scaleX(${r.visitors / most})` }} aria-hidden="true" />
                  <span className={styles.rowName}>{r.name}</span>
                  <span className={styles.rowValue}>{formatNumber(r.visitors)}<span className={styles.srOnly}> visitors</span></span>
                  <span className={styles.changeCol}><Delta value={r.change} /></span>
                </button>
              </li>
            ))}
          </ul>
          <span className={styles.more}>
            <Button variant="ghost" size="sm" onClick={onViewAll}>{all.length > 1 ? `View all ${all.length} ${title.toLowerCase()}` : `Open the ${title.toLowerCase()} table`} <ChevronRight size={iconSize.sm} aria-hidden="true" /></Button>
          </span>
        </>
      ) : (
        <EmptyState size="compact" icon={<SearchX aria-hidden="true" />} title={`No ${dimensionLabel[tab].toLowerCase()} traffic`} description={emptyText} />
      )}
    </section>
  )
}

export type DimensionTableProps = {
  title: string
  tabs: { id: DimensionId; label: string }[]
  data: (dimension: DimensionId) => BreakdownRow[]
  onOpen: (row: OpenRow) => void
  emptyText: string
}

/** Every row of a dimension, sortable and searchable. Columns drop away as the space narrows. */
export function DimensionTable({ title, tabs, data, onOpen, emptyText }: DimensionTableProps) {
  const [tab, setTab] = useState(tabs[0].id)
  const [query, setQuery] = useState('')
  const [ref, width] = useWidth(900)
  const all = data(tab)
  const found = all.filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()))
  const columns: DataColumn<BreakdownRow>[] = [
    // reuse-ok: the row name opens the detail panel; it reads as a link inside the table cell
    { key: 'name', label: dimensionLabel[tab], sortable: true, render: (_, r) => <button type="button" className={styles.nameButton} onClick={() => onOpen({ dimension: tab, name: r.name })}>{r.name}</button> },
    { key: 'visitors', label: 'Visitors', sortable: true, numeric: true, render: (_, r) => <Figure label="visitors">{formatNumber(r.visitors)}</Figure> },
    ...(width >= 760 ? [{ key: 'views', label: 'Page views', sortable: true, numeric: true, render: (_: unknown, r: BreakdownRow) => <Figure label="page views">{formatNumber(r.views)}</Figure> }] : []),
    ...(width >= 680 ? [{ key: 'bounce', label: 'Bounce', sortable: true, numeric: true, render: (_: unknown, r: BreakdownRow) => <Figure label="bounce">{r.bounce}%</Figure> }] : []),
    ...(width >= 840 ? [{ key: 'duration', label: 'Duration', sortable: true, numeric: true, render: (_: unknown, r: BreakdownRow) => <Figure label="">{formatDuration(r.duration)}</Figure> }] : []),
    ...(width >= 600 ? [{ key: 'signups', label: 'Signups', sortable: true, numeric: true, render: (_: unknown, r: BreakdownRow) => <Figure label="signups">{formatNumber(r.signups)}</Figure> }] : []),
    { key: 'change', label: 'Change', sortable: true, numeric: true, render: (_, r) => <Delta value={r.change} /> },
  ]
  return (
    <div ref={ref} className={styles.tablePage}>
      <div className={styles.tableTools}>
        {tabs.length > 1 && <SegmentedControl label={`${title} by`} options={tabs.map((t) => ({ value: t.id, label: t.label }))} value={tab} onValueChange={(v) => { setTab(v as DimensionId); setQuery('') }} />}
        <div className={styles.search}><SearchField label={`Search ${title.toLowerCase()}`} placeholder={`Search ${title.toLowerCase()}`} value={query} onValueChange={setQuery} resultCount={query ? found.length : undefined} /></div>
      </div>
      <SortableDataTable
        key={`${tab}-${columns.length}`}
        caption={`${title} by ${dimensionLabel[tab].toLowerCase()}`}
        rows={found}
        columns={columns}
        rowKey="name"
        itemName={{ one: 'row', other: 'rows' }}
        defaultSort={{ key: 'visitors', direction: 'desc' }}
        title={dimensionLabel[tab]}
        emptyMessage={query ? `Nothing matches “${query}”` : emptyText}
      />
    </div>
  )
}

/** A table figure that keeps its column name once the table folds into cards on a phone. */
function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return <span className={styles.figure}>{children}{label && <span className={styles.figureLabel}> {label}</span>}</span>
}

export function FilterMenu({ filters, onToggle, onClear }: { filters: Filters; onToggle: (key: FilterKey, value: string) => void; onClear: () => void }) {
  const [query, setQuery] = useState('')
  const count = Object.values(filters).reduce((a, v) => a + (v?.length ?? 0), 0)
  const q = query.trim().toLowerCase()
  const groups = filterKeys.map((g) => ({ ...g, values: rows[g.key].map((r) => r.name).filter((n) => !q || n.toLowerCase().includes(q) || g.label.toLowerCase().includes(q)) })).filter((g) => g.values.length)
  return (
    <Popover onOpenChange={(open) => !open && setQuery('')}>
      <PopoverTrigger asChild>
        <Button variant="secondary" size="sm"><ListFilter size={iconSize.sm} aria-hidden="true" /> Filter{count > 0 && <span className={styles.count}>{count}</span>}</Button>
      </PopoverTrigger>
      <PopoverContent className={styles.filterMenu} aria-label="Filter traffic">
        <div className={styles.filterSearch}><SearchField label="Search filters" placeholder="Search pages, sources, countries" value={query} onValueChange={setQuery} /></div>
        <div className={styles.filterList}>
          {groups.map((g) => (
            <fieldset key={g.key} className={styles.filterGroup}>
              <legend>{g.label}</legend>
              {g.values.map((v) => <Checkbox key={v} label={v} checked={filters[g.key]?.includes(v) ?? false} onCheckedChange={() => onToggle(g.key, v)} />)}
            </fieldset>
          ))}
          {!groups.length && <p className={styles.muted}>Nothing matches “{query}”.</p>}
        </div>
        {count > 0 && <span className={styles.more}><Button variant="ghost" size="sm" onClick={onClear}>Clear all filters</Button></span>}
      </PopoverContent>
    </Popover>
  )
}

export function SaveViewMenu({ suggestion, onSave }: { suggestion: string; onSave: (name: string) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [tried, setTried] = useState(false)
  return (
    <Popover open={open} onOpenChange={(next) => { setOpen(next); if (next) { setName(suggestion); setTried(false) } }}>
      <PopoverTrigger asChild><Button variant="soft" size="sm">Save view</Button></PopoverTrigger>
      <PopoverContent align="end" className={styles.saveMenu} aria-label="Save view">
        <form onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return setTried(true); onSave(name.trim()); setOpen(false) }} noValidate>
          <Input label="View name" value={name} maxLength={32} onChange={(e) => setName(e.target.value)} error={tried && !name.trim() ? 'Give the view a name.' : undefined} />
          <p className={styles.muted}>Keeps the filters and date range in the sidebar.</p>
          <Button type="submit" size="sm">Save</Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}

/** The live visitor count at the foot of the sidebar. It ticks after mount, so the first render is fixed. */
export function OnlineNow({ scale }: { scale: number }) {
  const [tick, setTick] = useState(24)
  useEffect(() => {
    const timer = setInterval(() => setTick((t) => t + 1), 4000)
    return () => clearInterval(timer)
  }, [])
  const bars = Array.from({ length: 24 }, (_, i) => online(tick - 23 + i, scale))
  const most = Math.max(1, ...bars)
  return (
    <div className={styles.online}>
      <p><span className={styles.onlineDot} aria-hidden="true" data-idle={!scale || undefined} />Online now <span className={styles.onlineValue}><AnimatedCounter value={bars[23]} /></span></p>
      <div className={styles.onlineBars} aria-hidden="true">{bars.map((v, i) => <span key={i} style={{ transform: `scaleY(${Math.max(0.06, v / most)})` }} />)}</div>
    </div>
  )
}

export function RowDetail({ row, visitors, daily, labels, related, relatedTitle }: { row: BreakdownRow; visitors: number; daily: number[]; labels: string[]; related: BreakdownRow[]; relatedTitle: string }) {
  const most = Math.max(1, ...related.map((r) => r.visitors))
  return (
    <div className={styles.detail}>
      <div>
        <p className={styles.detailValue}><AnimatedCounter value={row.visitors} /> <span>visitors</span></p>
        <p className={styles.detailShare}><Delta value={row.change} /> <span>{visitors ? ((row.visitors / visitors) * 100).toFixed(1) : 0}% of all visitors</span></p>
      </div>
      <Sparkline data={daily} labels={labels} label="Visitors per day" value={formatNumber(daily[daily.length - 1] ?? 0)} width={280} height={64} />
      <dl className={styles.facts}>
        <div><dt>Page views</dt><dd>{formatNumber(row.views)}</dd></div>
        <div><dt>Bounce rate</dt><dd>{row.bounce}%</dd></div>
        <div><dt>Visit duration</dt><dd>{formatDuration(row.duration)}</dd></div>
        <div><dt>Signups</dt><dd>{formatNumber(row.signups)}</dd></div>
      </dl>
      {related.length > 0 && (
        <div>
          <h4 className={styles.detailHeading}>{relatedTitle}</h4>
          <ul className={styles.related}>
            {related.map((r) => (
              <li key={r.name}>
                <span className={styles.rowName}>{r.name}</span>
                <span className={styles.track} aria-hidden="true"><span style={{ transform: `scaleX(${r.visitors / most})` }} /></span>
                <span className={styles.rowValue}>{formatNumber(r.visitors)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export function DetailActions({ filtered, canFilter, onFilter, copy }: { filtered: boolean; canFilter: boolean; onFilter: () => void; copy?: string }) {
  return (
    <>
      {copy && <CopyButton value={copy} label="Copy URL" />}
      {canFilter && <Button size="sm" onClick={onFilter}>{filtered ? 'Remove filter' : 'Add filter'}</Button>}
    </>
  )
}
