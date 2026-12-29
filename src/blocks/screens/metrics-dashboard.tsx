'use client'
import { Bookmark, Download, FileText, Globe, LayoutDashboard, MapPin, Monitor, Radio, Target, Trash2, WifiOff, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '../../components/actions/button/button'
import { CopyButton } from '../../components/actions/copy-button/copy-button'
import { CartesianChart, type Series } from '../../components/charts/core/cartesian'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/disclosure/tabs/tabs'
import { EmptyState } from '../../components/feedback/empty-state/empty-state'
import { Skeleton } from '../../components/feedback/skeleton/skeleton'
import Toast from '../../components/feedback/toast/toast'
import { Switch } from '../../components/inputs/switch/switch'
import { DropdownMenu } from '../../components/overlays/dropdown-menu/dropdown-menu'
import { iconSize } from '../../design-system/tokens/tokens'
import { AppShell, ShellSearch, type NavItem } from '../navigation/app-shell'
import {
  breakdown, dimensionLabel, filterKeys, filterOf, formatDuration, formatNumber, ranges, sampleGoals, sampleSites, sampleViews, series, totals,
  type AnalyticsGoal, type AnalyticsSite, type DayPoint, type DimensionId, type FilterKey, type Filters, type MetricId, type RangeId, type SavedView,
} from './metrics-dashboard-data'
import { BreakdownCard, Delta, DetailActions, DimensionTable, FilterMenu, OnlineNow, RowDetail, SaveViewMenu, type OpenRow } from './metrics-dashboard-views'
import styles from './metrics-dashboard.module.css'

export type { AnalyticsGoal, AnalyticsSite, SavedView } from './metrics-dashboard-data'

export type MetricsDashboardProps = {
  /** Sites that can be switched between in the sidebar. Zero traffic shows the setup state. */
  sites?: AnalyticsSite[]
  /** The site shown first. */
  defaultSite?: string
  /** The date range shown first. */
  defaultRange?: RangeId
  /** Saved filter and range combinations listed in the sidebar. */
  savedViews?: SavedView[]
  /** Called when a view is saved, updated, deleted or restored. */
  onViewsChange?: (views: SavedView[]) => void
  /** Conversion goals, with completion rates against all visitors. */
  goals?: AnalyticsGoal[]
  /** The signed in person shown at the foot of the sidebar. */
  account?: { name: string; email: string }
  /** Shows placeholders while figures are on their way. */
  loading?: boolean
  /** Shows that the figures could not be loaded, with a retry. */
  error?: boolean
  /** Called when retry is pressed in the error state. */
  onRetry?: () => void
  /** Class on the screen, for setting --app-shell-height. */
  className?: string
}

const metrics: { id: MetricId; label: string; format: (v: number) => string; lowerIsBetter?: boolean }[] = [
  { id: 'visitors', label: 'Visitors', format: formatNumber },
  { id: 'views', label: 'Page views', format: formatNumber },
  { id: 'signups', label: 'Signups', format: formatNumber },
  { id: 'bounce', label: 'Bounce rate', format: (v) => `${v.toFixed(1)}%`, lowerIsBetter: true },
  { id: 'duration', label: 'Visit duration', format: formatDuration },
]

const breakdowns: Record<'pages' | 'sources' | 'locations' | 'devices', { title: string; tabs: { id: DimensionId; label: string }[] }> = {
  pages: { title: 'Pages', tabs: [{ id: 'page', label: 'Top' }, { id: 'entry', label: 'Entry' }] },
  sources: { title: 'Sources', tabs: [{ id: 'source', label: 'Referrers' }, { id: 'campaign', label: 'Campaigns' }] },
  locations: { title: 'Locations', tabs: [{ id: 'country', label: 'Countries' }, { id: 'city', label: 'Cities' }] },
  devices: { title: 'Devices', tabs: [{ id: 'device', label: 'Device' }, { id: 'browser', label: 'Browser' }, { id: 'os', label: 'System' }] },
}

const sameFilters = (a: Filters, b: Filters) => filterKeys.every(({ key }) => [...(a[key] ?? [])].sort().join() === [...(b[key] ?? [])].sort().join())

function download(name: string, rows: (string | number)[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
  link.download = name
  link.click()
  URL.revokeObjectURL(link.href)
}

/**
 * A complete product analytics app: sites, saved views, a date range and filters, five headline figures over one chart that
 * drag-zooms, breakdowns by page, source, location and device, goals, sortable tables and a detail panel for any row.
 * The figures are sample data computed in the browser; export writes a real CSV of what is on screen.
 */
export function MetricsDashboard({
  sites = sampleSites, defaultSite, defaultRange = '30d', savedViews = sampleViews, onViewsChange, goals = sampleGoals,
  account = { name: 'Maya Lindqvist', email: 'maya@northline.app' }, loading = false, error = false, onRetry, className,
}: MetricsDashboardProps) {
  const [siteId, setSiteId] = useState(defaultSite ?? sites[0].id)
  const [page, setPage] = useState('overview')
  const [range, setRange] = useState<RangeId>(defaultRange)
  const [filters, setFilters] = useState<Filters>({})
  const [metric, setMetric] = useState<MetricId>('visitors')
  const [compare, setCompare] = useState(false)
  const [views, setViews] = useState(savedViews)
  const [open, setOpen] = useState<OpenRow | null>(null)
  const [toast, setToast] = useState<{ title: string; undo?: () => void } | null>(null)
  const [exported, setExported] = useState(false)
  const exportTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  const site = sites.find((s) => s.id === siteId) ?? sites[0]
  const view = views.find((v) => `view:${v.id}` === page)
  const data = series(site, filters, range)
  const now = totals(data.current)
  const before = totals(data.previous)
  const days = data.current
  const chosen = metrics.find((m) => m.id === metric)!
  const filterCount = Object.values(filters).reduce((a, v) => a + (v?.length ?? 0), 0)
  const rowsFor = (dimension: DimensionId) => breakdown(dimension, now.visitors, filters, range, site.id)
  const changeOf = (id: MetricId) => (id === 'bounce' ? now.bounce - before.bounce : before[id] ? ((now[id] - before[id]) / before[id]) * 100 : 0)
  const empty = !site.traffic

  const saveViews = (next: SavedView[]) => { setViews(next); onViewsChange?.(next) }
  const toggleFilter = (key: FilterKey, value: string) => setFilters((all) => {
    const had = all[key] ?? []
    const next = had.includes(value) ? had.filter((v) => v !== value) : [...had, value]
    const rest = { ...all, [key]: next }
    if (!next.length) delete rest[key]
    return rest
  })
  const go = (id: string) => {
    const next = views.find((v) => `view:${v.id}` === id)
    if (next) { setFilters(next.filters); setRange(next.range) }
    else if (view && id === 'overview') { setFilters({}); setRange(defaultRange) }
    setPage(id)
    setOpen(null)
  }
  const clearFilters = () => {
    const was = filters
    setFilters({})
    setToast({ title: 'Filters cleared', undo: () => setFilters(was) })
  }
  const deleteView = (target: SavedView) => {
    const was = views
    saveViews(views.filter((v) => v.id !== target.id))
    setPage('overview')
    setToast({ title: `Deleted “${target.name}”`, undo: () => { saveViews(was); setPage(`view:${target.id}`); setFilters(target.filters); setRange(target.range) } })
  }
  const saveView = (name: string) => {
    const id = `v${views.length}-${name.toLowerCase().replace(/\W+/g, '-')}`
    saveViews([...views, { id, name, filters, range }])
    setPage(`view:${id}`)
    setToast({ title: `Saved “${name}” to the sidebar` })
  }
  const exportCsv = () => {
    const table = Object.entries(breakdowns).find(([id]) => id === page)?.[1]
    if (table) download(`${site.name}-${page}.csv`, [[table.title, 'Visitors', 'Page views', 'Bounce rate', 'Signups'], ...table.tabs.flatMap((t) => rowsFor(t.id).map((r) => [`${dimensionLabel[t.id]}: ${r.name}`, r.visitors, r.views, r.bounce, r.signups]))])
    else if (page === 'goals') download(`${site.name}-goals.csv`, [['Goal', 'Completions', 'Conversion rate'], ...goals.map((g) => [g.name, Math.round(now.visitors * g.rate), `${(g.rate * 100).toFixed(2)}%`])])
    else download(`${site.name}-${range}.csv`, [['Day', ...metrics.map((m) => m.label)], ...days.map((d) => [d.label, d.visitors, d.views, d.signups, d.bounce, d.duration])])
    setExported(true)
    clearTimeout(exportTimer.current)
    exportTimer.current = setTimeout(() => setExported(false), 2000)
  }

  const toolbar = (chartPage: boolean) => (
    <div className={styles.toolbar}>
      <div className={styles.controls}>
        <DropdownMenu label={ranges[range].label} items={(Object.keys(ranges) as RangeId[]).map((id) => ({ label: ranges[id].label, checked: id === range, onSelect: () => setRange(id) }))} />
        <FilterMenu filters={filters} onToggle={toggleFilter} onClear={clearFilters} />
        {view && chartPage && (!sameFilters(view.filters, filters) || view.range !== range) && (
          <Button variant="soft" size="sm" onClick={() => { saveViews(views.map((v) => (v.id === view.id ? { ...v, filters, range } : v))); setToast({ title: `Updated “${view.name}”` }) }}>Update view</Button>
        )}
        {!view && chartPage && filterCount > 0 && <SaveViewMenu suggestion={Object.values(filters).flat().slice(0, 2).join(', ')} onSave={saveView} />}
        {view && chartPage && <Button variant="ghost" size="sm" iconOnly aria-label={`Delete view ${view.name}`} onClick={() => deleteView(view)}><Trash2 size={iconSize.sm} aria-hidden="true" /></Button>}
      </div>
      <p className={styles.span}>{days[0].label} to {days[days.length - 1].label}, sample data</p>
      {filterCount > 0 && (
        <ul className={styles.chips} aria-label="Active filters">
          {filterKeys.flatMap(({ key, label }) => (filters[key] ?? []).map((value) => (
            <li key={`${key}-${value}`}>
              <Button variant="soft" size="xs" aria-label={`Remove filter: ${label} is ${value}`} onClick={() => toggleFilter(key, value)}>
                <span className={styles.chipKey}>{label}</span> {value} <X size={iconSize.xs} aria-hidden="true" />
              </Button>
            </li>
          )))}
          <li><Button variant="ghost" size="xs" onClick={clearFilters}>Clear</Button></li>
        </ul>
      )}
    </div>
  )

  const chartSeries: Series[] = [
    { name: chosen.label, type: 'area', values: days.map((d) => d[metric]) },
    ...(compare ? [{ name: 'Previous period', type: 'line' as const, dashed: true, color: 'var(--text-muted)', values: data.previous.map((d) => d[metric]) }] : []),
  ]

  const goalList = (limit?: number) => (
    <ul className={styles.goals}>
      {goals.slice(0, limit).map((g) => (
        <li key={g.id}>
          <div className={styles.goalName}><span>{g.name}</span><span className={styles.muted}>{g.trigger}</span></div>
          <span className={styles.track} aria-hidden="true"><span style={{ transform: `scaleX(${g.rate / Math.max(...goals.map((x) => x.rate))})` }} /></span>
          <span className={styles.goalCount}><AnimatedCounter value={Math.round(now.visitors * g.rate)} /></span>
          <span className={styles.goalRate}>{(g.rate * 100).toFixed(1)}%</span>
          <Delta value={g.change} />
        </li>
      ))}
    </ul>
  )

  const emptyText = 'Nothing in this range matches the filters. Remove one to widen it.'
  const card = (id: keyof typeof breakdowns) => (
    <BreakdownCard {...breakdowns[id]} data={rowsFor} open={open} onOpen={setOpen} onViewAll={() => go(id)} emptyText={emptyText} />
  )

  const setup = (
    <EmptyState
      icon={<Radio aria-hidden="true" />}
      title={`Waiting for the first visit to ${site.name}`}
      description="Add the tracking snippet to the site’s head. Figures appear here within a minute of the first visit."
      action={<CopyButton value={`<script defer src="https://${site.name}/pulse.js"></script>`} label="Copy snippet" size="md" />}
      secondaryAction={<Button variant="ghost" onClick={() => setSiteId(sites[0].id)}>Back to {sites[0].name}</Button>}
    />
  )
  const failed = (
    <EmptyState icon={<WifiOff aria-hidden="true" />} title="Figures did not load" description="The analytics service did not answer. Your filters are kept." action={<Button onClick={onRetry}>Try again</Button>} />
  )
  const frame = (chartPage: boolean, body: React.ReactNode) => (
    <div className={styles.page}>
      {empty ? setup : error ? failed : <>{toolbar(chartPage)}{loading ? <><Skeleton variant="stats" lines={5} /><Skeleton variant="rows" lines={5} /></> : body}</>}
    </div>
  )

  const overview = frame(true, (
    <>
      <Tabs className={styles.hero} value={metric} onValueChange={(v) => setMetric(v as MetricId)}>
        <TabsList variant="line" aria-label="Headline figures" className={styles.kpis}>
          {metrics.map((m) => (
            <TabsTrigger key={m.id} value={m.id} className={styles.kpi}>
              <span className={styles.kpiBody}>
                <span className={styles.kpiLabel}>{m.label}</span>
                <span className={styles.kpiValue}>
                  {m.id === 'duration' ? m.format(now[m.id]) : <AnimatedCounter value={now[m.id]} decimals={m.id === 'bounce' ? 1 : 0} suffix={m.id === 'bounce' ? '%' : ''} />}
                </span>
                <Delta value={changeOf(m.id)} unit={m.id === 'bounce' ? ' pts' : '%'} lowerIsBetter={m.lowerIsBetter} />
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={metric} className={styles.chart}>
          <CartesianChart
            key={`${site.id}-${range}`}
            title={`${chosen.label} per day`}
            labels={days.map((d: DayPoint) => d.label)}
            series={chartSeries}
            goodDirection={metric === 'bounce' ? 'down' : 'up'}
            format={metric === 'duration' ? formatDuration : metric === 'bounce' ? (v) => `${Math.round(v)}%` : undefined}
            height={260}
            legend={false}
            heading={<p className={styles.previous}>Previous period <span>{chosen.format(before[metric])}</span></p>}
            actions={<Switch label="Compare" checked={compare} onCheckedChange={setCompare} />}
          />
        </TabsContent>
      </Tabs>
      <div className={styles.grid}>
        {card('pages')}
        {card('sources')}
        {card('locations')}
        {card('devices')}
      </div>
      <section className={styles.card} aria-label="Goals">
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>Goals</h3>
          <Button variant="ghost" size="sm" onClick={() => go('goals')}>View all {goals.length}</Button>
        </div>
        {goalList(3)}
      </section>
    </>
  ))

  const table = (id: keyof typeof breakdowns) => frame(false, <DimensionTable {...breakdowns[id]} data={rowsFor} onOpen={setOpen} emptyText={emptyText} />)

  const exportButton = (
    <Button size="sm" onClick={exportCsv} disabled={empty || error || loading} status={exported ? 'success' : 'idle'} successLabel="Exported">
      <Download size={iconSize.sm} aria-hidden="true" /> Export
    </Button>
  )
  const nav = (id: string, label: string, icon: React.ReactNode, content: React.ReactNode, more?: Partial<NavItem>): NavItem => ({ id, label, icon, content, actions: exportButton, ...more })
  const size = iconSize.md
  const items: NavItem[] = [
    nav('overview', 'Overview', <LayoutDashboard size={size} />, overview),
    nav('pages', 'Pages', <FileText size={size} />, table('pages'), { group: 'Explore' }),
    nav('sources', 'Sources', <Globe size={size} />, table('sources'), { group: 'Explore' }),
    nav('locations', 'Locations', <MapPin size={size} />, table('locations'), { group: 'Explore' }),
    nav('devices', 'Devices', <Monitor size={size} />, table('devices'), { group: 'Explore' }),
    nav('goals', 'Goals', <Target size={size} />, frame(false, <section className={styles.card} aria-label="Goals"><h3 className={styles.cardTitle}>Completions</h3>{goalList()}</section>), { group: 'Explore', badge: goals.length }),
    ...views.map((v) => nav(`view:${v.id}`, v.name, <Bookmark size={size} />, overview, { group: 'Saved views' })),
  ]

  // The open row, recomputed so the panel follows the range and filters.
  const row = open && rowsFor(open.dimension).find((r) => r.name === open.name)
  const key = open && filterOf[open.dimension]
  const relatedDimension: DimensionId = open?.dimension === 'source' || open?.dimension === 'campaign' ? 'page' : 'source'
  const scoped = row && key ? { ...filters, [key]: [row.name] } : filters
  const rowDays = row ? series(site, scoped, range).current : []
  const rowTotal = rowDays.reduce((a, d) => a + d.visitors, 0) || 1

  return (
    <div className={className ? `${styles.screen} ${className}` : styles.screen}>
      <AppShell
        brand={site.name}
        height="full"
        className={styles.shell}
        items={items}
        page={page}
        onPageChange={go}
        workspaces={sites.map((s) => ({ id: s.id, name: s.name, plan: s.plan }))}
        workspace={site.id}
        onWorkspaceChange={(id) => { setSiteId(id); setOpen(null) }}
        search={<ShellSearch items={items.map((i) => ({ id: i.id, label: i.label, group: i.group ?? 'Pages' }))} onSelect={(command) => go(command.id)} />}
        footer={(
          <div className={styles.foot}>
            <OnlineNow scale={site.traffic} />
            <div className={styles.account}>
              <Avatar name={account.name} size="sm" />
              <span><span>{account.name}</span><span className={styles.muted}>{account.email}</span></span>
            </div>
          </div>
        )}
        panel={row && open ? {
          id: `${open.dimension}-${open.name}`,
          title: row.name,
          description: dimensionLabel[open.dimension],
          content: (
            <RowDetail
              row={row}
              visitors={now.visitors}
              daily={rowDays.map((d) => Math.round((d.visitors / rowTotal) * row.visitors))}
              labels={rowDays.map((d) => d.label)}
              related={breakdown(relatedDimension, row.visitors, {}, range, site.id + row.name).slice(0, 4)}
              relatedTitle={relatedDimension === 'page' ? 'Pages they visit' : 'Where they come from'}
            />
          ),
          footer: (
            <DetailActions
              canFilter={Boolean(key)}
              filtered={Boolean(key && filters[key]?.includes(row.name))}
              onFilter={() => { toggleFilter(key!, row.name); setOpen(null) }}
              copy={open.dimension === 'page' || open.dimension === 'entry' ? `https://${site.name}${row.name}` : undefined}
            />
          ),
        } : null}
        onPanelClose={() => setOpen(null)}
      />
      <div className={styles.toast}>
        <Toast
          title={toast?.title ?? ''}
          open={Boolean(toast)}
          onOpenChange={(next) => !next && setToast(null)}
          duration={5000}
          action={toast?.undo ? { label: 'Undo', onClick: toast.undo } : undefined}
        />
      </div>
    </div>
  )
}
