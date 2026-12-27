'use client'
import { Fragment, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { ArrowDownRight, ArrowUpRight, Bookmark, CalendarDays, Check, ChevronDown, ChevronRight, Download, Filter, Plus, Search, X } from 'lucide-react'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Switch } from '../components/inputs/switch/switch'
import { InlineCounter } from '../components/kit/kit'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useInterval } from '../hooks/use-timers'
import { collapse, transitions } from '../design-system/motion/presets'
import { seeded } from '../utilities/cx'
import { MetricChart } from './analytics-dashboard-chart'
import {
  baseVisitors, campaigns, countries, dayLabel, devices, entryPages, filterOptions, formatMetric, goals, metricMeta,
  metricOrder, pages, rangeMeta, rangeOrder, rangeText, realtimeSeed, referrers, savedViews, siteMeta, summarize,
} from './analytics-dashboard-data'
import type { MetricId, RangeId, Row, SiteId } from './analytics-dashboard-data'
import styles from './analytics-dashboard.module.css'

type PageId = 'overview' | 'sources' | 'locations' | 'goals' | 'pages' | 'devices'

export interface AnalyticsDashboardProps {
  /** Counting point the screen opens on: web is the shop floor, docs the cellar, status the pavement stall. */
  defaultSite?: SiteId
  /** Starting date range. */
  defaultRange?: RangeId
  /** Measure the main chart starts on. */
  defaultMetric?: MetricId
}

const siteIds: SiteId[] = ['web', 'docs', 'status']
const num = (n: number) => Math.round(n).toLocaleString('en-US')

const pageLabels: Record<PageId, string> = {
  overview: 'Overview',
  sources: 'How they heard',
  locations: 'Where they live',
  goals: 'Outcomes',
  pages: 'Shelves',
  devices: 'Who comes in',
}
const pageOrder: PageId[] = ['overview', 'sources', 'locations', 'goals', 'pages', 'devices']

const tableMeta: Record<Exclude<PageId, 'overview'>, { title: string; rows: Row[]; extra?: string }> = {
  sources: { title: 'How they heard', rows: [...referrers, ...campaigns] },
  locations: { title: 'Where they live', rows: countries },
  goals: { title: 'Outcomes', rows: goals, extra: 'Share of door count' },
  pages: { title: 'Shelves', rows: pages },
  devices: { title: 'Who comes in', rows: devices, extra: 'Group' },
}

function Change({ value, bad = false, points = false }: { value: number; bad?: boolean; points?: boolean }) {
  const up = value >= 0
  const good = bad ? !up : up
  return (
    <span className={good ? styles.good : styles.bad}>
      {up ? <ArrowUpRight size={12} aria-hidden="true" /> : <ArrowDownRight size={12} aria-hidden="true" />}
      <span className={styles.srOnly}>{up ? 'Up ' : 'Down '}</span>
      {Math.abs(value).toFixed(1)}{points ? ' pts' : '%'}
    </span>
  )
}

interface DetailProps {
  row: Row
  from: string
  value: number
  share: number
  trend: number[]
  reduced: boolean
  onClose: () => void
  onFilter: () => void
}

/** The disclosure that opens under a row. Escape closes it. */
function Detail({ row, from, value, share, trend, reduced, onClose, onFilter }: DetailProps) {
  const lo = Math.min(...trend)
  const hi = Math.max(...trend)
  const points = trend.map((v, i) => `${(i / Math.max(1, trend.length - 1)) * 100},${30 - ((v - lo) / (hi - lo || 1)) * 26}`).join(' ')
  const motionProps = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: transitions.instant } : collapse
  return (
    <motion.div className={styles.detailWrap} {...motionProps}>
      <div className={styles.detail} role="region" aria-label={`Details for ${row.name}`} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose() } }}>
        <dl className={styles.facts}>
          <div><dt>{from === 'Outcomes' ? 'Completed' : 'People'}</dt><dd><InlineCounter value={value} /></dd></div>
          <div><dt>Against the period before</dt><dd><Change value={row.change} /></dd></div>
          <div><dt>Share of door count</dt><dd>{share.toFixed(1)}%</dd></div>
          {row.extra ? <div><dt>{from === 'Outcomes' ? 'Reached by' : 'Group'}</dt><dd>{row.extra}</dd></div> : null}
        </dl>
        <svg className={styles.trend} viewBox="0 0 100 32" preserveAspectRatio="none" role="img" aria-label="Door count over the last 14 days of this range" focusable="false">
          <polyline fill="none" vectorEffect="non-scaling-stroke" className={styles.trendLine} points={points} />
        </svg>
        <div className={styles.detailActions}>
          <Button size="sm" onClick={onFilter}>Filter by this</Button>
          <Button size="sm" variant="ghost" onClick={onClose}>Close details</Button>
        </div>
      </div>
    </motion.div>
  )
}

/** A footfall ledger for a second hand bookshop: counting points, a vertical measure index beside a zoomable chart, ranked lists that open in place, sortable tables, saved views and filters. */
export function AnalyticsDashboard({ defaultSite = 'web', defaultRange = '30d', defaultMetric = 'visitors' }: AnalyticsDashboardProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const opener = useRef<HTMLElement | null>(null)
  const [site, setSite] = useState<SiteId>(defaultSite)
  const [range, setRange] = useState<RangeId>(defaultRange)
  const [metric, setMetric] = useState<MetricId>(defaultMetric)
  const [page, setPage] = useState<PageId>('overview')
  const [filters, setFilters] = useState<string[]>([])
  const [compare, setCompare] = useState(false)
  const [zoom, setZoom] = useState<{ from: number; to: number } | null>(null)
  const [pagesTab, setPagesTab] = useState('top')
  const [sourcesTab, setSourcesTab] = useState('ref')
  const [views, setViews] = useState(savedViews)
  const [view, setView] = useState('')
  const [detail, setDetail] = useState<{ row: Row; from: string } | null>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: 'name' | 'visitors' | 'change'; dir: 'asc' | 'desc' }>({ key: 'visitors', dir: 'desc' })
  const [filterQuery, setFilterQuery] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [bars, setBars] = useState(realtimeSeed)
  const [notice, setNotice] = useState('')
  const walk = useRef(seeded(23))

  const siteScale = siteMeta[site].scale
  const filterScale = Math.max(0.02, filters.reduce((acc, f) => acc * (filterOptions.find((o) => o.label === f)?.share ?? 1), 1))
  const scale = siteScale * filterScale
  const volume = summarize('visitors', range, 1).value / baseVisitors
  const rowScale = scale * volume

  useInterval(() => setBars((now) => [...now.slice(1), Math.max(2, Math.round(now[now.length - 1] + (walk.current() - 0.5) * 6))]), reduced ? null : 5000)
  const inShop = Math.max(0, Math.round(bars[bars.length - 1] * siteScale))

  const summary = useMemo(() => summarize(metric, range, scale), [metric, range, scale])
  const first = zoom?.from ?? 0
  const days = zoom ? summary.days.slice(zoom.from, zoom.to + 1) : summary.days
  const before = zoom ? summary.before.slice(zoom.from, zoom.to + 1) : summary.before
  const kpis = useMemo(() => Object.fromEntries(metricOrder.map((m) => [m, summarize(m, range, scale)])) as Record<MetricId, ReturnType<typeof summarize>>, [range, scale])

  const setRangeId = (r: RangeId) => { setRange(r); setZoom(null); setView('') }
  const addFilter = (label: string) => { setFilters((now) => (now.includes(label) ? now : [...now, label])); setView(''); setFilterOpen(false); setFilterQuery(''); setNotice(`Filter added: ${label}.`) }
  const removeFilter = (label: string) => { setFilters((now) => now.filter((f) => f !== label)); setView(''); setNotice(`Filter removed: ${label}.`) }

  const applyView = (id: string) => {
    const v = views.find((x) => x.id === id)
    if (!v) return
    setPage('overview'); setRange(v.range); setFilters(v.filter ? [v.filter] : []); setZoom(null); setView(id); setDetail(null)
    setNotice(`Opened saved view ${v.label}.`)
  }
  const saveView = () => {
    const id = `v${views.length}`
    setViews((now) => [...now, { id, label: `My view ${now.length + 1}`, when: range === '30d' ? '30d' : range === '90d' ? '90d' : '7d', range, filter: filters[0] ?? null }])
    setView(id)
    setNotice('Saved the current range and filters as a view.')
  }

  const exportCsv = () => {
    const rows = [['Date', metricMeta[metric].label], ...summary.days.map((v, i) => [dayLabel(summary.start + i), v.toFixed(metricMeta[metric].kind === 'mean' ? 1 : 0)])]
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `tallow-lane-${metric}.csv`
    a.click()
    URL.revokeObjectURL(url)
    setNotice(`Exported ${rows.length - 1} days of ${metricMeta[metric].label.toLowerCase()}.`)
  }

  const closeDetail = () => { setDetail(null); window.requestAnimationFrame(() => opener.current?.focus()) }
  const toggleDetail = (row: Row, from: string, el: HTMLElement) => {
    if (detail?.row.id === row.id && detail.from === from) { setDetail(null); return }
    opener.current = el
    setDetail({ row, from })
  }
  const filterFor = (row: Row) => {
    const label = filterOptions.find((o) => o.name === row.name)?.label
    if (label) addFilter(label)
    else setNotice(`No filter is available for ${row.name}.`)
  }

  const onKpiKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const i = metricOrder.indexOf(metric)
    const count = metricOrder.length
    const n = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? (i + 1) % count
      : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? (i + count - 1) % count
      : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : -1
    if (n < 0) return
    e.preventDefault()
    setMetric(metricOrder[n])
    window.requestAnimationFrame(() => document.getElementById(`${uid}-kpi-${metricOrder[n]}`)?.focus())
  }

  const rowsFor = (list: Row[]) => list.map((r) => ({ ...r, visitors: Math.round(r.visitors * rowScale) }))
  const detailFor = (row: Row, from: string) => (
    <AnimatePresence initial={false}>
      {detail?.row.id === row.id && detail.from === from ? (
        <Detail
          key="detail" row={row} from={from} value={row.visitors} share={(row.visitors / (baseVisitors * rowScale)) * 100} trend={summary.days.slice(-14)} reduced={reduced}
          onClose={closeDetail} onFilter={() => filterFor(row)}
        />
      ) : null}
    </AnimatePresence>
  )

  /** A ranked list with a segmented switch. Each row opens in place. */
  const ranked = (title: string, tabs: { value: string; label: string }[], tab: string, setTab: (v: string) => void, lists: Record<string, Row[]>, from: PageId, noun: string) => {
    const rows = rowsFor(lists[tab] ?? [])
    const peak = Math.max(1, ...rows.map((r) => r.visitors))
    return (
      <section className={styles.panel} aria-label={title}>
        <header className={styles.panelHead}>
          <h2 className={styles.panelTitle}>{title}</h2>
          <SegmentedControl label={`${title} view`} options={tabs} value={tab} onValueChange={setTab} />
        </header>
        <div className={styles.cols} aria-hidden="true"><span>Name</span><span /><span>People</span><span>Change</span></div>
        <ul className={styles.list}>
          {rows.slice(0, 5).map((r) => (
            <li key={r.id} className={styles.entry}>
              <button type="button" className={styles.line} aria-expanded={detail?.row.id === r.id && detail.from === title} onClick={(e) => toggleDetail(r, title, e.currentTarget)}>
                <span className={styles.lineName}>{r.name}</span>
                <span className={styles.track} aria-hidden="true">
                  <motion.span className={styles.trackFill} initial={false} animate={{ scaleX: r.visitors / peak }} transition={reduced ? transitions.instant : transitions.spring} />
                </span>
                <span className={styles.lineValue}>{num(r.visitors)}</span>
                <span className={styles.lineChange}><Change value={r.change} /></span>
              </button>
              {detailFor(r, title)}
            </li>
          ))}
        </ul>
        <button type="button" className={styles.more} onClick={() => { setPage(from); setQuery(''); setDetail(null) }}>
          See all {(lists[tab] ?? []).length} {noun}<ChevronRight size={14} aria-hidden="true" />
        </button>
      </section>
    )
  }

  const table = (id: Exclude<PageId, 'overview'>) => {
    const meta = tableMeta[id]
    const rows = rowsFor(meta.rows)
      .filter((r) => r.name.toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a, b) => {
        const d = sort.key === 'name' ? a.name.localeCompare(b.name) : a[sort.key] - b[sort.key]
        return sort.dir === 'asc' ? d : -d
      })
    const peak = Math.max(1, ...rows.map((r) => r.visitors))
    const head = (key: 'name' | 'visitors' | 'change', label: string) => (
      <th scope="col" aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'} className={key === 'name' ? undefined : styles.right}>
        <button type="button" className={styles.sortButton} onClick={() => setSort((s) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' }))}>
          {label}{sort.key === key ? (sort.dir === 'asc' ? <ArrowUpRight size={12} aria-hidden="true" /> : <ArrowDownRight size={12} aria-hidden="true" />) : null}
        </button>
      </th>
    )
    const span = meta.extra ? 4 : 3
    return (
      <section className={styles.panel} aria-label={meta.title}>
        <header className={styles.panelHead}>
          <h2 className={styles.panelTitle}>{meta.title}</h2>
          <label className={styles.search}>
            <Search size={14} aria-hidden="true" />
            <input type="search" aria-label={`Search ${meta.title.toLowerCase()}`} placeholder="Search this list" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </header>
        <div className={styles.tableScroll}>
          <table className={styles.table}>
            <thead>
              <tr>
                {head('name', 'Name')}
                {meta.extra ? <th scope="col" className={styles.right}>{meta.extra}</th> : null}
                {head('visitors', id === 'goals' ? 'Completed' : 'People')}
                {head('change', 'Change')}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const open = detail?.row.id === r.id && detail.from === meta.title
                return (
                  <Fragment key={r.id}>
                    <tr aria-current={open ? 'true' : undefined}>
                      <th scope="row">
                        <button type="button" className={styles.nameButton} aria-expanded={open} onClick={(e) => toggleDetail(r, meta.title, e.currentTarget)}>
                          <span className={styles.fillSmall} aria-hidden="true" style={{ transform: `scaleX(${r.visitors / peak})` }} />
                          <span className={styles.nameText}>{r.name}</span>
                        </button>
                      </th>
                      {meta.extra ? <td className={styles.right}>{r.extra}</td> : null}
                      <td className={styles.right}>{num(r.visitors)}</td>
                      <td className={styles.right}><Change value={r.change} /></td>
                    </tr>
                    {open ? <tr><td colSpan={span} className={styles.detailCell}>{detailFor(r, meta.title)}</td></tr> : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 ? <p className={styles.empty} role="status">Nothing on this list matches the search.</p> : null}
      </section>
    )
  }

  const filterList = filterOptions.filter((o) => !filters.includes(o.label) && o.label.toLowerCase().includes(filterQuery.trim().toLowerCase())).slice(0, 12)
  const onFilterKey = (e: ReactKeyboardEvent<HTMLElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    e.preventDefault()
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-option]'))
    const at = items.indexOf(document.activeElement as HTMLElement)
    const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, at + 1) : Math.max(0, at - 1)
    items[next]?.focus()
  }

  const fade = reduced ? transitions.instant : transitions.enter
  const peakBar = Math.max(1, ...bars)

  return (
    <div className={styles.root} data-house role="region" aria-label="Shop footfall">
      <header className={styles.head}>
        <div className={styles.headTitle}>
          <h1 className={styles.h1}>Tallow Lane footfall</h1>
          <p className={styles.small}>Sample counts for a second hand bookshop. {rangeText(range)}.</p>
        </div>
        <div className={styles.headTools}>
          <SegmentedControl
            label="Counting point"
            value={site}
            onValueChange={(v) => { setSite(v as SiteId); setZoom(null); setDetail(null) }}
            options={siteIds.map((s) => ({ value: s, label: siteMeta[s].name }))}
          />
          <Dropdown.Root>
            <Dropdown.Trigger className={styles.tool} aria-label={`Date range: ${rangeMeta[range].label}`}>
              <CalendarDays size={14} aria-hidden="true" />{rangeMeta[range].label}<ChevronDown size={12} aria-hidden="true" />
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Content className={styles.menu} data-house sideOffset={6} align="start" collisionPadding={12}>
                <Dropdown.RadioGroup value={range} onValueChange={(v) => setRangeId(v as RangeId)}>
                  {rangeOrder.map((r) => (
                    <Dropdown.RadioItem key={r} value={r} className={styles.menuItem}>
                      <span>{rangeMeta[r].label}</span>
                      <Dropdown.ItemIndicator className={styles.menuCheck}><Check size={14} aria-hidden="true" /></Dropdown.ItemIndicator>
                    </Dropdown.RadioItem>
                  ))}
                </Dropdown.RadioGroup>
              </Dropdown.Content>
            </Dropdown.Portal>
          </Dropdown.Root>
          <Popover open={filterOpen} onOpenChange={setFilterOpen}>
            <PopoverTrigger className={styles.tool}><Filter size={14} aria-hidden="true" />Filter{filters.length ? <span className={styles.badgeCount}>{filters.length}</span> : null}</PopoverTrigger>
            <PopoverContent align="start" data-house className={styles.filterPanel} onKeyDown={onFilterKey} aria-label="Add a filter">
              <input className={styles.filterInput} aria-label="Search filters" placeholder="Search filters" autoFocus value={filterQuery} onChange={(e) => setFilterQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && filterList[0]) addFilter(filterList[0].label) }} />
              <ul className={styles.filterList}>
                {filterList.map((o) => <li key={o.label}><button type="button" data-option="" className={styles.filterOption} onClick={() => addFilter(o.label)}>{o.label}</button></li>)}
              </ul>
              {filterList.length === 0 ? <p className={styles.empty}>No filter matches that search.</p> : null}
            </PopoverContent>
          </Popover>
          <Dropdown.Root>
            <Dropdown.Trigger className={styles.tool}>
              <Bookmark size={14} aria-hidden="true" />Saved views<ChevronDown size={12} aria-hidden="true" />
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Content className={styles.menu} data-house sideOffset={6} align="start" collisionPadding={12}>
                <Dropdown.RadioGroup value={view} onValueChange={applyView}>
                  {views.map((v) => (
                    <Dropdown.RadioItem key={v.id} value={v.id} className={styles.menuItem}>
                      <span>{v.label}</span>
                      <span className={styles.menuHint}>{v.when}</span>
                      <Dropdown.ItemIndicator className={styles.menuCheck}><Check size={14} aria-hidden="true" /></Dropdown.ItemIndicator>
                    </Dropdown.RadioItem>
                  ))}
                </Dropdown.RadioGroup>
                <Dropdown.Separator className={styles.menuSep} />
                <Dropdown.Item className={styles.menuItem} onSelect={saveView}><Plus size={14} aria-hidden="true" />Save current view</Dropdown.Item>
              </Dropdown.Content>
            </Dropdown.Portal>
          </Dropdown.Root>
          <Button size="sm" variant="ghost" onClick={exportCsv}><Download size={14} aria-hidden="true" /><span className={styles.hideNarrow}>Export CSV</span></Button>
        </div>
      </header>

      <div className={styles.strip}>
        <nav aria-label="Report pages">
          <ul className={styles.pageList}>
            {pageOrder.map((id) => (
              <li key={id}>
                <button type="button" className={styles.pageButton} aria-current={page === id ? 'page' : undefined} onClick={() => { setPage(id); setQuery(''); setDetail(null) }}>
                  {pageLabels[id]}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <div className={styles.live}>
          <span className={styles.liveText}>In the shop now <strong className={styles.liveCount}><InlineCounter value={inShop} /></strong></span>
          <div className={styles.spark} role="img" aria-label="People in the shop in each of the last 30 minutes">
            {bars.map((b, i) => <span key={i} className={i === bars.length - 1 ? `${styles.spike} ${styles.spikeNow}` : styles.spike} style={{ height: `${Math.max(10, Math.round((b / peakBar) * 100))}%` }} />)}
          </div>
        </div>
      </div>

      <div className={styles.body}>
        {filters.length ? (
          <ul className={styles.chips} aria-label="Active filters">
            {filters.map((f) => (
              <li key={f}><button type="button" className={styles.chip} aria-label={`Remove filter: ${f}`} onClick={() => removeFilter(f)}>{f}<X size={12} aria-hidden="true" /></button></li>
            ))}
          </ul>
        ) : null}

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={page}
            className={styles.inner}
            initial={reduced ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0, transition: transitions.instant } : { opacity: 0, transition: transitions.exit }}
            transition={fade}
          >
            {page === 'overview' ? (
              <>
                <div className={styles.overview}>
                  <div className={styles.kpis} role="tablist" aria-label="Measures" aria-orientation="vertical">
                    {metricOrder.map((m) => (
                      <button
                        key={m} id={`${uid}-kpi-${m}`} type="button" role="tab" aria-selected={metric === m} aria-controls={`${uid}-chart`}
                        tabIndex={metric === m ? 0 : -1} className={styles.kpi} onKeyDown={onKpiKey} onClick={() => { setMetric(m); setZoom(null) }}
                      >
                        <span className={styles.kpiLabel}>{metricMeta[m].label}</span>
                        <span className={styles.kpiValue}>
                          {m === 'bounce' ? <InlineCounter value={kpis[m].value} decimals={1} suffix="%" /> : m === 'duration' ? formatMetric(m, kpis[m].value) : <InlineCounter value={kpis[m].value} />}
                        </span>
                        <Change value={kpis[m].change} bad={metricMeta[m].badUp} points={m === 'bounce'} />
                      </button>
                    ))}
                  </div>

                  <section id={`${uid}-chart`} role="tabpanel" aria-label={`${metricMeta[metric].label} chart`} className={styles.chartPanel}>
                    <header className={styles.panelHead}>
                      <h2 className={styles.panelTitle}>{metricMeta[metric].label}</h2>
                      <span className={styles.prev}>Period before: <strong>{formatMetric(metric, summary.previous)}</strong></span>
                      <span className={styles.grow} />
                      {zoom ? <Button size="sm" variant="ghost" onClick={() => setZoom(null)}>Show the whole range</Button> : null}
                      <label className={styles.compare}>Compare<Switch checked={compare} onCheckedChange={setCompare} aria-label="Compare with the period before" /></label>
                    </header>
                    <div className={styles.chartBody}>
                      <MetricChart days={days} before={before} start={summary.start + first} metric={metric} compare={compare} onZoom={(a, b) => { setZoom({ from: first + a, to: first + b }); setNotice(`Zoomed to ${dayLabel(summary.start + first + a)} to ${dayLabel(summary.start + first + b)}.`) }} />
                    </div>
                  </section>
                </div>

                <div className={styles.lists}>
                  {ranked('Shelves', [{ value: 'top', label: 'Busiest shelves' }, { value: 'entry', label: 'First stop' }], pagesTab, setPagesTab, { top: pages, entry: entryPages }, 'pages', pagesTab === 'top' ? 'shelves' : 'first stops')}
                  {ranked('How they heard', [{ value: 'ref', label: 'Word spread' }, { value: 'camp', label: 'Events' }], sourcesTab, setSourcesTab, { ref: referrers, camp: campaigns }, 'sources', sourcesTab === 'ref' ? 'ways' : 'events')}
                </div>
              </>
            ) : table(page)}
          </motion.div>
        </AnimatePresence>
      </div>
      <p className={styles.srOnly} role="status">{notice}</p>
    </div>
  )
}
