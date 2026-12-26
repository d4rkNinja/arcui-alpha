'use client'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import {
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  FileText,
  Filter,
  Flag,
  Globe,
  LayoutDashboard,
  MapPin,
  Monitor,
  Plus,
  Search,
  Target,
  X,
  Link2,
} from 'lucide-react'
import { Button } from '../components/actions/button/button'
import SegmentedControl from '../components/inputs/segmented-control/segmented-control'
import { Switch } from '../components/inputs/switch/switch'
import { InlineCounter } from '../components/kit/kit'
import { Popover, PopoverContent, PopoverTrigger } from '../components/overlays/popover/popover'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { useInterval } from '../hooks/use-timers'
import { transitions } from '../design-system/motion/presets'
import { seeded } from '../utilities/cx'
import { v2Avatar } from '../utilities/arc/v2-avatars'
import { AppFrame, FrameMark } from './team-directory-shell'
import type { FrameSection } from './team-directory-shell'
import { MetricChart } from './analytics-dashboard-chart'
import {
  campaigns, countries, dayLabel, devices, entryPages, filterOptions, formatMetric, goals, metricMeta,
  metricOrder, pages, rangeMeta, rangeOrder, rangeText, realtimeSeed, referrers, savedViews, siteMeta, summarize,
} from './analytics-dashboard-data'
import type { MetricId, RangeId, Row, SiteId } from './analytics-dashboard-data'
import styles from './analytics-dashboard.module.css'

type PageId = 'overview' | 'sources' | 'locations' | 'goals' | 'pages' | 'devices'

export interface AnalyticsDashboardProps {
  /** Site the screen opens on: web, docs or status. */
  defaultSite?: SiteId
  /** Starting date range. */
  defaultRange?: RangeId
  /** KPI the main chart starts on. */
  defaultMetric?: MetricId
}

const siteIds: SiteId[] = ['web', 'docs', 'status']
const siteByName = (name: string) => siteIds.find((s) => siteMeta[s].name === name) ?? 'web'
const num = (n: number) => Math.round(n).toLocaleString('en-US')

const tableMeta: Record<Exclude<PageId, 'overview'>, { title: string; rows: Row[]; extra?: string }> = {
  sources: { title: 'Sources', rows: [...referrers, ...campaigns] },
  locations: { title: 'Locations', rows: countries },
  goals: { title: 'Goals', rows: goals, extra: 'Conversion' },
  pages: { title: 'Pages', rows: pages },
  devices: { title: 'Devices', rows: devices, extra: 'Type' },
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

/** A product analytics app: KPI tabs over a zoomable chart, breakdown cards, sortable tables, saved views, filters and a detail panel. */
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
  const [view, setView] = useState<string | null>(null)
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
  const volume = summarize('visitors', range, 1).value / 55333
  const rowScale = scale * volume

  useInterval(() => setBars((now) => [...now.slice(1), Math.max(40, Math.round(now[now.length - 1] + (walk.current() - 0.5) * 24))]), reduced ? null : 5000)
  const online = Math.round(bars[bars.length - 1] * siteScale)

  const summary = useMemo(() => summarize(metric, range, scale), [metric, range, scale])
  const first = zoom?.from ?? 0
  const days = zoom ? summary.days.slice(zoom.from, zoom.to + 1) : summary.days
  const before = zoom ? summary.before.slice(zoom.from, zoom.to + 1) : summary.before
  const kpis = useMemo(() => Object.fromEntries(metricOrder.map((m) => [m, summarize(m, range, scale)])) as Record<MetricId, ReturnType<typeof summarize>>, [range, scale])

  const resetView = () => setView(null)
  const setRangeId = (r: RangeId) => { setRange(r); setZoom(null); resetView() }
  const addFilter = (label: string) => { setFilters((now) => (now.includes(label) ? now : [...now, label])); resetView(); setFilterOpen(false); setFilterQuery(''); setNotice(`Filter added: ${label}.`) }
  const removeFilter = (label: string) => { setFilters((now) => now.filter((f) => f !== label)); resetView(); setNotice(`Filter removed: ${label}.`) }

  const applyView = (id: string) => {
    const v = views.find((x) => x.id === id)
    if (!v) return
    setPage('overview'); setRange(v.range); setFilters(v.filter ? [v.filter] : []); setZoom(null); setView(id)
    setNotice(`Opened saved view ${v.label}.`)
  }
  const saveView = () => {
    const id = `v${views.length}`
    setViews((now) => [...now, { id, label: `View ${now.length + 1}`, when: range === '30d' ? '30d' : range === '90d' ? '90d' : '7d', range, filter: filters[0] ?? null }])
    setView(id)
    setNotice('Saved the current range and filters as a view.')
  }

  const exportCsv = () => {
    const rows = [['Date', metricMeta[metric].label], ...summary.days.map((v, i) => [dayLabel(summary.start + i), v.toFixed(metricMeta[metric].kind === 'mean' ? 1 : 0)])]
    const url = URL.createObjectURL(new Blob([rows.map((r) => r.join(',')).join('\n')], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `haiden-${metric}.csv`
    a.click()
    URL.revokeObjectURL(url)
    setNotice(`Exported ${rows.length - 1} days of ${metricMeta[metric].label.toLowerCase()}.`)
  }

  const openDetail = (row: Row, from: string, el: HTMLElement | null) => { opener.current = el; setDetail({ row, from }) }
  const closeDetail = () => { setDetail(null); window.requestAnimationFrame(() => opener.current?.focus()) }

  const onKpiKey = (e: ReactKeyboardEvent<HTMLButtonElement>) => {
    const i = metricOrder.indexOf(metric)
    const n = e.key === 'ArrowRight' ? (i + 1) % metricOrder.length : e.key === 'ArrowLeft' ? (i + metricOrder.length - 1) % metricOrder.length : -1
    if (n < 0) return
    e.preventDefault()
    setMetric(metricOrder[n])
    window.requestAnimationFrame(() => document.getElementById(`${uid}-kpi-${metricOrder[n]}`)?.focus())
  }

  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closeDetail() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const nav = (id: PageId, label: string, icon: ReactNode, trailing?: ReactNode) => ({ id, label, icon, trailing, active: page === id, onSelect: () => { setPage(id); setQuery(''); setDetail(null) } })
  const sections: FrameSection[] = [
    { id: 'main', items: [nav('overview', 'Overview', <LayoutDashboard size={14} />)] },
    { id: 'growth', label: 'Growth', items: [nav('sources', 'Sources', <Link2 size={14} />), nav('locations', 'Locations', <MapPin size={14} />), nav('goals', 'Goals', <Target size={14} />, goals.length)] },
    { id: 'product', label: 'Product', items: [nav('pages', 'Pages', <FileText size={14} />), nav('devices', 'Devices', <Monitor size={14} />)] },
    {
      id: 'views',
      label: 'Saved views',
      icon: <Bookmark size={12} />,
      action: <button type="button" className={styles.iconButton} aria-label="Save current view" onClick={saveView}><Plus size={14} aria-hidden="true" /></button>,
      items: views.map((v) => ({
        id: v.id, label: v.label, icon: <Flag size={14} />, trailing: v.when, active: view === v.id,
        onSelect: () => applyView(v.id),
      })),
    },
  ]

  const rowsFor = (list: Row[]) => list.map((r) => ({ ...r, visitors: Math.round(r.visitors * rowScale) }))

  /** A breakdown card with a segmented switch and bars sized by visitors. */
  const card = (title: string, tabs: { value: string; label: string }[], tab: string, setTab: (v: string) => void, lists: Record<string, Row[]>, from: PageId, noun: string, icon: ReactNode) => {
    const rows = rowsFor(lists[tab] ?? [])
    const peak = Math.max(1, ...rows.map((r) => r.visitors))
    return (
      <section className={styles.card} aria-label={title}>
        <header className={styles.cardHead}>
          <h3 className={styles.cardTitle}>{title}</h3>
          <SegmentedControl label={`${title} view`} options={tabs} value={tab} onValueChange={setTab} />
        </header>
        <div className={styles.cols} aria-hidden="true"><span>{title === 'Pages' ? 'Page' : 'Source'}</span><span>Visitors</span><span>Change</span></div>
        <ul className={styles.bars}>
          {rows.slice(0, 5).map((r) => (
            <li key={r.id}>
              <button type="button" className={styles.barRow} onClick={(e) => openDetail(r, title, e.currentTarget)}>
                <motion.span
                  className={styles.fill} aria-hidden="true" initial={false}
                  animate={{ scaleX: r.visitors / peak }} transition={reduced ? { duration: 0 } : transitions.spring}
                />
                <span className={styles.barName}><span className={styles.barIcon} aria-hidden="true">{icon}</span>{r.name}</span>
                <span className={styles.barValue}>{num(r.visitors)}</span>
                <span className={styles.barChange}><Change value={r.change} /></span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className={styles.viewAll} onClick={() => { setPage(from); setQuery('') }}>
          View all {(lists[tab] ?? []).length} {noun}<ChevronRight size={14} aria-hidden="true" />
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
    return (
      <section className={styles.tableCard} aria-label={meta.title}>
        <header className={styles.tableHead}>
          <h2 className={styles.tableTitle}>{meta.title}</h2>
          <label className={styles.search}>
            <Search size={14} aria-hidden="true" />
            <input type="search" aria-label={`Search ${meta.title.toLowerCase()}`} placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </header>
        <table className={styles.table}>
          <thead>
            <tr>
              {head('name', 'Name')}
              {meta.extra ? <th scope="col" className={styles.right}>{meta.extra}</th> : null}
              {head('visitors', id === 'goals' ? 'Completions' : 'Visitors')}
              {head('change', 'Change')}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} aria-current={detail?.row.id === r.id ? 'true' : undefined}>
                <th scope="row">
                  <button type="button" className={styles.nameButton} onClick={(e) => openDetail(r, meta.title, e.currentTarget)}>
                    <span className={styles.fillSmall} aria-hidden="true" style={{ transform: `scaleX(${r.visitors / peak})` }} />
                    <span className={styles.nameText}>{r.name}</span>
                  </button>
                </th>
                {meta.extra ? <td className={styles.right}>{r.extra}</td> : null}
                <td className={styles.right}>{num(r.visitors)}</td>
                <td className={styles.right}><Change value={r.change} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className={styles.empty}>Nothing matches.</p> : null}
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

  const delta = (m: MetricId) => kpis[m].change
  const fade = reduced ? { duration: 0 } : transitions.enter

  return (
    <AppFrame
      workspace={siteMeta[site].name}
      workspaces={siteIds.map((s) => siteMeta[s].name)}
      onWorkspace={(name) => { setSite(siteByName(name)); setZoom(null); setDetail(null) }}
      mark={<FrameMark />}
      label="Analytics"
      sections={sections}
      sidebarFooter={
        <div className={styles.realtime}>
          <div className={styles.realtimeHead}>
            <span>Online now</span>
            <strong className={styles.online} aria-live="polite"><InlineCounter value={online} /></strong>
          </div>
          <div className={styles.spark} role="img" aria-label="Visitors online in each of the last 30 minutes">
            {bars.map((b, i) => <span key={i} className={i === bars.length - 1 ? `${styles.spike} ${styles.spikeNow}` : styles.spike} style={{ height: `${Math.round((b / 200) * 100)}%` }} />)}
          </div>
        </div>
      }
      user={{ name: 'Chloe Nguyen', email: 'chloe@haiden.io', avatar: v2Avatar('Chloe Nguyen') }}
      header={
        <>
          <Dropdown.Root>
            <Dropdown.Trigger className={styles.headButton} aria-label={`Date range: ${rangeMeta[range].label}`}>
              <CalendarDays size={14} aria-hidden="true" />{rangeMeta[range].label}<ChevronDown size={12} aria-hidden="true" />
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Content className={styles.menu} sideOffset={6} align="start" collisionPadding={12}>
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
            <PopoverTrigger className={styles.headButton}><Filter size={14} aria-hidden="true" />Filter{filters.length ? <span className={styles.badgeCount}>{filters.length}</span> : null}</PopoverTrigger>
            <PopoverContent align="start" className={styles.filterPanel} onKeyDown={onFilterKey} aria-label="Add a filter">
              <input className={styles.filterInput} aria-label="Search filters" placeholder="Search filters" autoFocus value={filterQuery} onChange={(e) => setFilterQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && filterList[0]) addFilter(filterList[0].label) }} />
              <ul className={styles.filterList}>
                {filterList.map((o) => <li key={o.label}><button type="button" data-option="" className={styles.filterOption} onClick={() => addFilter(o.label)}>{o.label}</button></li>)}
              </ul>
              {filterList.length === 0 ? <p className={styles.empty}>No matching filters.</p> : null}
            </PopoverContent>
          </Popover>
          <span className={styles.grow} />
          <span className={styles.rangeText}>{rangeText(range)}</span>
          <Button size="sm" variant="ghost" onClick={exportCsv}><Download size={14} aria-hidden="true" /><span className={styles.hideNarrow}>Export</span></Button>
        </>
      }
    >
      <div className={styles.page}>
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
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, transition: transitions.exit }}
            transition={fade}
          >
            {page === 'overview' ? (
              <>
                <div className={styles.kpis} role="tablist" aria-label="Metrics">
                  {metricOrder.map((m) => (
                    <button
                      key={m} id={`${uid}-kpi-${m}`} type="button" role="tab" aria-selected={metric === m} aria-controls={`${uid}-chart`}
                      tabIndex={metric === m ? 0 : -1} className={styles.kpi} onKeyDown={onKpiKey} onClick={() => { setMetric(m); setZoom(null) }}
                    >
                      <span className={styles.kpiLabel}>{metricMeta[m].label}</span>
                      <span className={styles.kpiValue}>
                        {m === 'bounce' ? <InlineCounter value={kpis[m].value} decimals={1} suffix="%" /> : m === 'duration' ? formatMetric(m, kpis[m].value) : <InlineCounter value={kpis[m].value} />}
                      </span>
                      <Change value={delta(m)} bad={metricMeta[m].badUp} points={m === 'bounce'} />
                    </button>
                  ))}
                </div>

                <section id={`${uid}-chart`} role="tabpanel" aria-label={`${metricMeta[metric].label} chart`} className={styles.chartCard}>
                  <div className={styles.chartHead}>
                    <span className={styles.prev}>Previous period <strong>{formatMetric(metric, summary.previous)}</strong></span>
                    <span className={styles.grow} />
                    {zoom ? <Button size="sm" variant="ghost" onClick={() => setZoom(null)}>Reset zoom</Button> : null}
                    <label className={styles.compare}>Compare<Switch checked={compare} onCheckedChange={setCompare} aria-label="Compare with previous period" /></label>
                  </div>
                  <MetricChart days={days} before={before} start={summary.start + first} metric={metric} compare={compare} onZoom={(a, b) => { setZoom({ from: first + a, to: first + b }); setNotice(`Zoomed to ${dayLabel(summary.start + first + a)} to ${dayLabel(summary.start + first + b)}.`) }} />
                </section>

                <div className={styles.cards}>
                  {card('Pages', [{ value: 'top', label: 'Top pages' }, { value: 'entry', label: 'Entry pages' }], pagesTab, setPagesTab, { top: pages, entry: entryPages }, 'pages', pagesTab === 'top' ? 'pages' : 'entry pages', <FileText size={14} />)}
                  {card('Sources', [{ value: 'ref', label: 'Referrers' }, { value: 'camp', label: 'Campaigns' }], sourcesTab, setSourcesTab, { ref: referrers, camp: campaigns }, 'sources', sourcesTab === 'ref' ? 'referrers' : 'campaigns', <Globe size={14} />)}
                </div>
              </>
            ) : table(page)}
          </motion.div>
        </AnimatePresence>

        <p className={styles.srOnly} role="status">{notice}</p>

        <AnimatePresence initial={false}>
          {detail ? (
            <motion.aside
              key="detail"
              className={styles.detail}
              aria-label={`Details for ${detail.row.name}`}
              initial={reduced ? false : { opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: 24, transition: transitions.exit }}
              transition={fade}
            >
              <div className={styles.detailHead}>
                <div><p className={styles.small}>{detail.from}</p><h3 className={styles.detailTitle}>{detail.row.name}</h3></div>
                <button type="button" className={styles.iconButton} aria-label="Close details" autoFocus onClick={closeDetail}><X size={14} aria-hidden="true" /></button>
              </div>
              <p className={styles.detailValue}><InlineCounter value={Math.round(detail.row.visitors * rowScale)} /> <span className={styles.small}>{detail.from === 'Goals' ? 'completions' : 'visitors'}</span></p>
              <svg className={styles.trend} viewBox="0 0 100 32" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <polyline fill="none" vectorEffect="non-scaling-stroke" className={styles.trendLine} points={summary.days.slice(-14).map((v, i, a) => `${(i / (a.length - 1)) * 100},${30 - ((v - Math.min(...a)) / ((Math.max(...a) - Math.min(...a)) || 1)) * 26}`).join(' ')} />
              </svg>
              <dl className={styles.facts}>
                <dt>Change</dt><dd><Change value={detail.row.change} /></dd>
                <dt>Share of visitors</dt><dd>{((detail.row.visitors / 55333) * 100).toFixed(1)}%</dd>
                {detail.row.extra ? <><dt>{detail.from === 'Goals' ? 'Conversion' : 'Type'}</dt><dd>{detail.row.extra}</dd></> : null}
              </dl>
              <Button size="sm" onClick={() => {
                const label = filterOptions.find((o) => o.label.endsWith(`is ${detail.row.name}`))?.label
                if (label) addFilter(label); else setNotice(`No filter is available for ${detail.row.name}.`)
              }}>Filter by this</Button>
            </motion.aside>
          ) : null}
        </AnimatePresence>
      </div>
    </AppFrame>
  )
}
