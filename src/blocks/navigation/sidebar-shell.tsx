'use client'
import { useId, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import {
  ArrowUpRight, Bookmark, BookmarkCheck, Clock3, History, LayoutGrid, LayoutDashboard, List,
  PanelLeft, PanelLeftDashed, PanelsLeftBottom, Columns2, type LucideIcon,
} from 'lucide-react'
import { AppShell, type ShellPanel } from './app-shell'
import { Sidebar, type SidebarItem, type SidebarVariant } from '../../components/navigation/sidebar/sidebar'
import { presets } from '../../components/navigation/sidebar/sidebar-data'
import { portraits } from '../../components/navigation/sidebar/sidebar-art'
import { Button } from '../../components/actions/button/button'
import { Select } from '../../components/inputs/select/select'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { cascade, enter, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { iconSize } from '../../design-system/tokens/tokens'
import { workspaces } from './sidebar-shell-data'
import s from './sidebar-shell.module.css'

export type SidebarLayout = 'docked' | 'inset' | 'floating' | 'rail'
export type ShellPage = SidebarItem & { content: ReactNode }
export interface SidebarShellProps {
  /** Docked edges, inset canvas, floating panels or a compact icon rail. */
  layout?: SidebarLayout
  /** Sidebar design and sample workspace. Defaults to architecture. */
  variant?: SidebarVariant
  /** Override the workspace name. */
  brand?: string
  /** Supply your own destinations and page content in place of the sample workspace. */
  pages?: ShellPage[]
  /** Controlled destination id. */
  page?: string
  /** Called when a different page is selected. */
  onPageChange?: (id: string) => void
  /** Optional custom content under the navigation links. */
  sidebarContent?: ReactNode
  /** Optional account area pinned to the sidebar. */
  footer?: ReactNode
  /** Additional controls in the top bar. */
  actions?: ReactNode
  /** Optional detail displayed in the inspector or phone drawer. */
  panel?: ShellPanel | null
  /** Called to dismiss a controlled detail panel. */
  onPanelClose?: () => void
  /** Apply custom dimensions using --app-shell-height. */
  className?: string
}

/** Responsive workspace with a collapsible sidebar, four frame layouts and a sliding detail panel. */
export function SidebarShell(props: SidebarShellProps = {}) {
  return props.pages
    ? <Frame {...props} pages={props.pages} />
    : <Sample key={props.variant} {...props} />
}

function Frame({ layout = 'inset', variant = 'architecture', brand = presets[variant].name, pages, page, onPageChange, sidebarContent, footer, actions, panel, onPanelClose, className }: SidebarShellProps & { pages: ShellPage[] }) {
  const [active, setActive] = useState(pages[0]?.id)
  const barId = useId()
  const [fold, setFold] = useState({ layout, rail: layout === 'rail' })
  if (fold.layout !== layout) setFold({ layout, rail: layout === 'rail' })
  const selected = pages.find(item => item.id === (page ?? active)) ?? pages[0]
  if (!selected) return <p role="status">No pages available.</p>
  const surface = layout === 'rail' ? 'docked' : layout
  return <AppShell
    brand={brand} height="full" items={pages.map(({ id, label, content }) => ({ id, label, content }))}
    className={[s.frame, className].filter(Boolean).join(' ')} sidebarLayout={surface}
    rail={fold.rail} onRailChange={rail => setFold({ layout, rail })}
    mobileTabs={layout === 'rail' && pages.length >= 2 && pages.length <= 5 ? {
      id: barId,
      items: pages.map(({ id, label, icon: Icon }) => ({ value: id, label, icon: Icon ? <Icon size={iconSize.lg} /> : label.slice(0, 1) })),
    } : undefined}
    page={selected.id} onPageChange={id => { setActive(id); onPageChange?.(id) }}
    actions={actions} panel={panel} onPanelClose={onPanelClose}
    renderSidebar={({ rail: compact, inSheet, setRail, go }) => (
      <Sidebar
        variant={variant} brand={brand} items={pages} value={selected.id}
        inDrawer={inSheet} appearance={!inSheet && variant === 'voice' ? 'dark' : 'inherit'}
        className={inSheet ? s.sheet : s.navigation}
        collapsed={compact} onCollapsedChange={setRail}
        onNavigate={item => go(item.id)} footer={footer}
      >{sidebarContent}</Sidebar>
    )}
  />
}

function Summary({ variant }: { variant: SidebarVariant }) {
  const { cover, metric, values } = workspaces[variant]
  const [period, setPeriod] = useState('6')
  const reduced = useReducedMotion()
  if (cover) return <motion.img className={s.cover} src={cover} alt="Ashford House at dusk" {...(reduced ? {} : enter)} />
  const visible = values.slice(-Number(period))
  const total = visible.reduce((a, b) => a + b, 0)
  return <section className={s.summary} aria-label={metric}>
    <div className={s.line}>
      <AnimatedCounter label={metric} value={total} size="md" />
      <Select variant="inline" label="Period" value={period} onValueChange={setPeriod}
        options={['3', '6'].map(n => ({ value: n, label: 'Last ' + n + ' weeks' }))} />
    </div>
    <div className={s.bars} role="img" aria-label={'Weekly totals, oldest first, ' + visible.join(', ')}>
      {values.map((value, i) => <motion.span key={i} title={String(value)}
        initial={reduced ? false : { scaleY: .1 }}
        animate={{ scaleY: value / Math.max(...values), opacity: i < values.length - visible.length ? .18 : 1 }}
        transition={reduced ? { duration: 0 } : transitions.chart} />)}
    </div>
  </section>
}

function Sample({ variant = 'architecture', ...props }: SidebarShellProps) {
  const preset = presets[variant]
  const sample = workspaces[variant]
  const reduced = useReducedMotion()
  const [saved, setSaved] = useState([0])
  const [history, setHistory] = useState<number[]>([])
  const [view, setView] = useState('list')
  const [selected, setSelected] = useState<number | null>(null)
  const [current, setCurrent] = useState('overview')
  const Icon = sample.icon
  const toggle = (index: number) => setSaved(previous => previous.includes(index) ? previous.filter(i => i !== index) : [index, ...previous])
  const inspect = (index: number) => {
    setSelected(index)
    setHistory(previous => [index, ...previous.filter(i => i !== index)])
  }
  function recordPanel(index: number): ShellPanel {
    const [title, note, status, image] = sample.entries[index]
    const pinned = saved.includes(index)
    return {
      title, description: note,
      content: <div className={s.inspector}>
        {image ? <img src={image} alt="" /> : sample.cover ? <img src={sample.cover} alt="" /> : <Icon size={iconSize.xl} />}
        <div className={s.line}><span>Workspace</span>{sample.title}</div>
        <div className={s.line}><span>Status</span>{status}</div>
        <div className={s.line}><span>Owner</span>{preset.person}</div>
      </div>,
      footer: <Button variant="secondary" onClick={() => toggle(index)}>
        {pinned ? <BookmarkCheck size={iconSize.md} /> : <Bookmark size={iconSize.md} />}
        {pinned ? 'Remove from saved' : 'Save item'}
      </Button>,
    }
  }
  function records(indices: number[], empty: string) {
    if (!indices.length) return <p className={s.empty}>{empty}</p>
    return <div className={s.records} data-view={view}>
      <GlideHighlight hover="[data-record]" selector="[data-record]:has(:focus-visible)" className={s.highlight} />
      {indices.map((i, position) => {
        const [title, note, status, photo] = sample.entries[i]
        const pinned = saved.includes(i)
        return <motion.div data-record="" className={s.record} key={i} layout={reduced ? false : 'position'}
          {...(reduced ? {} : enter)} transition={{ ...cascade(position, 3), layout: transitions.layout }}>
          {/* reuse-ok: the record title, image and metadata share a single full-row hit area. */}
          <button type="button" className={s.open} onClick={() => inspect(i)}>
            {photo ? <img src={photo} alt="" /> : <span className={s.symbol}><Icon size={iconSize.lg} /></span>}
            <span className={s.copy}><span className={s.srOnly}>Open </span>{title}<small>{note}</small></span>
            <span className={s.status}>{status}</span>
          </button>
          <Button iconOnly size="sm" variant="ghost" aria-label={'Save ' + title} aria-pressed={pinned} onClick={() => toggle(i)}>
            <Bookmark size={iconSize.md} fill={pinned ? 'currentColor' : 'none'} />
          </Button>
        </motion.div>
      })}
    </div>
  }
  const all = sample.entries.map((_, i) => i)
  const modes = <Button variant="ghost" iconOnly size="sm" aria-label={view === 'list' ? 'Grid view' : 'List view'}
    onClick={() => setView(view === 'list' ? 'grid' : 'list')}>{view === 'list' ? <LayoutGrid size={iconSize.md} /> : <List size={iconSize.md} />}</Button>
  const pages: ShellPage[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, content: <div className={s.overview}>
      <div className={s.line}>
        <h3>{sample.title}</h3>
        <div className={s.team} role="img" aria-label="Sample team">{portraits.slice(0, 3).map(src => <img key={src} alt="" src={src} />)}</div>
      </div>
      <Summary variant={variant} />
      <div className={s.line}><h4>{sample.collection}</h4>{modes}</div>
      {records(all, '')}
    </div> },
    { id: 'collection', label: sample.collection, icon: Icon, badge: all.length, content: records(all, '') },
    { id: 'saved', label: 'Saved', icon: Bookmark, badge: saved.length, content: records(saved, 'Save an item with the bookmark button to find it here.') },
    { id: 'recent', label: 'Recent', icon: History, content: records(history, 'Open an item to see it here.') },
  ]
  const account = <div className={s.account}>
    <img src={portraits[preset.photo]} alt="" />
    <span className={s.copy}>{preset.person}<small>{preset.role}</small></span>
  </div>
  const shortcuts = <div className={s.shortcuts}>
    <h3>Quick access</h3>
    {saved.length ? saved.map(i => <Button key={i} variant="ghost" size="sm" onClick={() => inspect(i)}>
      <ArrowUpRight size={iconSize.sm} />{sample.entries[i][0]}
    </Button>) : <small>No saved items</small>}
    <span className={s.hint}><Clock3 size={iconSize.sm} />Sample workspace</span>
  </div>
  return <Frame {...props} variant={variant} pages={pages} page={props.page ?? current}
    onPageChange={id => { setCurrent(id); props.onPageChange?.(id) }}
    footer={props.footer ?? account} sidebarContent={props.sidebarContent ?? shortcuts}
    actions={<>{(props.page ?? current) !== 'overview' && modes}{props.actions}</>}
    panel={selected === null ? props.panel : recordPanel(selected)}
    onPanelClose={() => { setSelected(null); props.onPanelClose?.() }} />
}

const layouts: [SidebarLayout, string, LucideIcon][] = [
  ['docked', 'Docked', Columns2], ['inset', 'Inset', PanelLeftDashed],
  ['floating', 'Floating', PanelsLeftBottom], ['rail', 'Rail', PanelLeft],
]

export function SidebarShellDemo() {
  const [layout, setLayout] = useState<SidebarLayout>('inset')
  const [variant, setVariant] = useState<SidebarVariant>('architecture')
  const reduced = useReducedMotion()
  return <div className={s.demo}>
    <div className={s.controls}>
      <SegmentedControl label="Shell layout" value={layout} onValueChange={next => setLayout(next as SidebarLayout)}
        options={layouts.map(([value, label, Icon]) => ({ value, label, icon: <Icon size={iconSize.sm} /> }))} />
      <Select variant="inline" label="Sample workspace" value={variant} onValueChange={next => setVariant(next as SidebarVariant)}
        options={Object.entries(workspaces).map(([value, { title }]) => ({ value, label: presets[value as SidebarVariant].name + ' · ' + title }))} />
    </div>
    <motion.div key={variant} {...(reduced ? {} : enter)}>
      <SidebarShell variant={variant} layout={layout} />
    </motion.div>
  </div>
}
