'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUpRight, BarChart3, Bell, CheckCircle2, Clock3, Download, FolderKanban, LayoutDashboard, Menu, Moon, PanelLeft, Plus, Settings, Sun, Users } from 'lucide-react'
import { useState, type KeyboardEvent, type ReactNode } from 'react'
import { enter, swap } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { useOptionalTheme } from '../../design-system/themes/theme-provider'
import { Button } from '../../components/actions/button/button'
import { Drawer, DrawerContent } from '../../components/overlays/drawer/drawer'
import { AppShellMark } from './app-shell-mark'
import shell from './app-shell.module.css'

export type NavItem = {
  id: string
  label: string
  icon?: ReactNode
  group?: string
  content: ReactNode
  /** One line under the page title, saying what the page is for. */
  description?: string
  /** Page level actions, shown beside the page title. */
  actions?: ReactNode
  /** A short count shown at the end of the nav row, such as open items. */
  badge?: string | number
}
export type AppShellProps = {
  brand?: string
  items?: NavItem[]
  /** Controls at the end of the top bar. */
  actions?: ReactNode
  initial?: string
  /** Pinned to the bottom of the sidebar, such as the signed in account. */
  footer?: ReactNode
  /** Starts with the sidebar collapsed to its icons. */
  defaultRail?: boolean
}
type SampleTone = 'accent' | 'ok' | 'warn'

function Metric({ label, value, meta, tone = 'accent', icon }: { label: string; value: string; meta: string; tone?: SampleTone; icon: ReactNode }) {
  return (
    <div className={shell.metric}>
      <div className={shell.metricTop}>
        <p>{label}</p>
        <span className={shell.metricIcon} data-tone={tone} aria-hidden="true">{icon}</span>
      </div>
      <p className={shell.metricValue}>{value}</p>
      <p className={shell.metricMeta} data-tone={tone}>{meta}</p>
    </div>
  )
}

const boardRows = [
  { name: 'Fernhill campaign system', owner: 'Mina Rahal', status: 'On track', tone: 'ok' as const, icon: <CheckCircle2 size={iconSize.md} aria-hidden="true" /> },
  { name: 'Oakbrook booking flow', owner: 'Theo Watts', status: 'Review Friday', tone: 'accent' as const, icon: <Clock3 size={iconSize.md} aria-hidden="true" /> },
  { name: 'Mossline retail launch', owner: 'June Park', status: 'Needs copy', tone: 'warn' as const, icon: <Bell size={iconSize.md} aria-hidden="true" /> },
]

function OverviewContent() {
  return (
    <>
      <div className={shell.metricGrid}>
        <Metric label="Active briefs" value="18" meta="3 new this week" icon={<FolderKanban size={iconSize.md} />} />
        <Metric label="People in studio" value="12" meta="4 in reviews now" tone="ok" icon={<Users size={iconSize.md} />} />
        <Metric label="Launch window" value="9 days" meta="Next release 14 June" tone="warn" icon={<Clock3 size={iconSize.md} />} />
      </div>
      <section className={shell.panel} aria-labelledby="sample-board-title">
        <div className={shell.panelHead}>
          <div>
            <h3 id="sample-board-title">Launch board</h3>
            <p>Sample studio data. Navigation is real; project actions are illustrative.</p>
          </div>
          <span className={shell.panelMeta}><ArrowUpRight size={iconSize.sm} aria-hidden="true" /> 82% ready</span>
        </div>
        <ul className={shell.boardList}>
          {boardRows.map((row) => (
            <li key={row.name}>
              <span className={shell.rowStatus} data-tone={row.tone}>{row.icon}</span>
              <span className={shell.rowText}><strong>{row.name}</strong><span>{row.owner}</span></span>
              <span className={shell.rowMeta}>{row.status}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function ProjectsContent() {
  return (
    <section className={shell.panel} aria-labelledby="sample-projects-title">
      <div className={shell.panelHead}>
        <div>
          <h3 id="sample-projects-title">Current projects</h3>
          <p>Grouped client work with owners and next milestones.</p>
        </div>
      </div>
      <ul className={shell.boardList}>
        {boardRows.map((row) => (
          <li key={row.name}>
            <span className={shell.rowStatus} data-tone={row.tone}>{row.icon}</span>
            <span className={shell.rowText}><strong>{row.name}</strong><span>{row.owner}</span></span>
            <span className={shell.rowMeta}>{row.status}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function ReportsContent() {
  return (
    <section className={shell.panel} aria-labelledby="sample-reports-title">
      <div className={shell.panelHead}>
        <div>
          <h3 id="sample-reports-title">Studio reports</h3>
          <p>Monthly summaries ready for the operations review.</p>
        </div>
        <span className={shell.panelMeta}>May</span>
      </div>
      <div className={shell.reportGrid}>
        <Metric label="Utilisation" value="76%" meta="4 points above target" tone="ok" icon={<BarChart3 size={iconSize.md} />} />
        <Metric label="Open invoices" value="7" meta="2 waiting on clients" icon={<Download size={iconSize.md} />} />
      </div>
    </section>
  )
}

function SettingsContent() {
  return (
    <section className={shell.panel} aria-labelledby="sample-settings-title">
      <div className={shell.panelHead}>
        <div>
          <h3 id="sample-settings-title">Workspace settings</h3>
          <p>Studio preferences, billing and access live here in a real app.</p>
        </div>
      </div>
      <div className={shell.settingsList}>
        <p><strong>Workspace</strong><span>Northline Studio, London</span></p>
        <p><strong>Plan</strong><span>Studio, 12 of 15 seats used</span></p>
        <p><strong>Access</strong><span>Single sign-on required for clients</span></p>
      </div>
    </section>
  )
}

function SampleActions() {
  const [unread, setUnread] = useState(true)
  return (
    <Button iconOnly variant="ghost" size="sm" aria-label={unread ? 'View notifications, 3 unread' : 'Notifications read'} onClick={() => setUnread(false)}>
      <span className={shell.notifyIcon}><Bell size={iconSize.md} aria-hidden="true" />{unread && <span className={shell.notifyDot} aria-hidden="true" />}</span>
    </Button>
  )
}

const sampleActions = <SampleActions />

const sampleFooter = (
  <div className={shell.account}>
    <span className={shell.accountAvatar} aria-hidden="true">MR</span>
    <span className={shell.accountText}><strong>Mina Rahal</strong><span>Studio admin</span></span>
  </div>
)

const sample: NavItem[] = [
  {
    id: 'overview',
    label: 'Overview',
    group: 'Studio',
    icon: <LayoutDashboard size={iconSize.md} />,
    description: 'A quick read on the work moving through Northline this week.',
    actions: <><Button variant="secondary" size="sm"><Download size={iconSize.md} aria-hidden="true" /> Export</Button><Button size="sm"><Plus size={iconSize.md} aria-hidden="true" /> New brief</Button></>,
    content: <OverviewContent />,
  },
  {
    id: 'projects',
    label: 'Projects',
    group: 'Studio',
    icon: <FolderKanban size={iconSize.md} />,
    badge: 18,
    description: 'Client work grouped by owner, status and the next milestone.',
    actions: <Button size="sm"><Plus size={iconSize.md} aria-hidden="true" /> New project</Button>,
    content: <ProjectsContent />,
  },
  {
    id: 'reports',
    label: 'Reports',
    group: 'Insights',
    icon: <BarChart3 size={iconSize.md} />,
    badge: 2,
    description: 'Utilisation, invoicing and delivery summaries for studio leads.',
    actions: <Button variant="secondary" size="sm"><Download size={iconSize.md} aria-hidden="true" /> Download</Button>,
    content: <ReportsContent />,
  },
  {
    id: 'settings',
    label: 'Settings',
    group: 'Workspace',
    icon: <Settings size={iconSize.md} />,
    description: 'Workspace preferences, access and billing details.',
    content: <SettingsContent />,
  },
]

const moves: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => (at + 1) % count,
  ArrowUp: (at, count) => (at - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
}

/** Arrow keys walk the nav rows; Tab still works as usual. */
function walk(event: KeyboardEvent<HTMLElement>) {
  const move = moves[event.key]
  if (!move) return
  const rows = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-nav-item]')]
  const at = rows.indexOf(document.activeElement as HTMLElement)
  if (at === -1) return
  event.preventDefault()
  rows[move(at, rows.length)]?.focus()
}

/** Responsive application frame: collapsible sidebar on wide screens, a drawer on phones, a page header and animated page changes. */
export function AppShell({ brand = 'Northline', items = sample, actions = sampleActions, initial, footer = sampleFooter, defaultRail = false }: AppShellProps) {
  const [active, setActive] = useState(initial ?? items[0].id)
  const [open, setOpen] = useState(false)
  const [rail, setRail] = useState(defaultRail)
  const [byKeyboard, setByKeyboard] = useState(false)
  const theme = useOptionalTheme()
  const [localDark, setLocalDark] = useState(false)
  const dark = theme ? theme.resolved === 'dark' : localDark
  const toggleTheme = () => (theme ? theme.set({ appearance: dark ? 'light' : 'dark' }) : setLocalDark(!dark))
  const current = items.find((i) => i.id === active) ?? items[0]

  const nav = (mobile: boolean) => {
    const slim = rail && !mobile
    return (
      <nav aria-label={mobile ? 'Menu' : 'Primary'} className={shell.nav} onKeyDown={walk}>
        <GlideHighlight hover="[data-nav-item]" className={shell.glide} />
        <AppShellMark instant={byKeyboard} className={shell.mark} />
        {items.map((item, i) => (
          <div key={item.id} className={shell.entry}>
            {item.group && item.group !== items[i - 1]?.group && !slim && <p className={shell.group}>{item.group}</p>}
            {/* reuse-ok: the whole nav row is one hit area with icon, label and badge; Button centres one label */}
            <button
              type="button"
              data-nav-item=""
              className={shell.link}
              aria-current={item.id === active ? 'page' : undefined}
              title={slim ? item.label : undefined}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && e.currentTarget.setAttribute('data-highlighted', '')}
              onBlur={(e) => e.currentTarget.removeAttribute('data-highlighted')}
              onClick={(e) => { setByKeyboard(e.detail === 0); setActive(item.id); setOpen(false) }}
            >
              <span aria-hidden="true" className={shell.icon}>{item.icon ?? item.label[0]}</span>
              <span className={slim ? shell.srOnly : shell.text}>{item.label}</span>
              {item.badge !== undefined && !slim && <span className={shell.badge}>{item.badge}</span>}
            </button>
          </div>
        ))}
      </nav>
    )
  }

  const mark = <span aria-hidden="true" className={shell.monogram}>{brand[0]}</span>

  return (
    <div className={shell.shell} data-theme={!theme && localDark ? 'dark' : undefined} data-rail={rail || undefined}>
      <aside className={shell.side}>
        <div className={shell.sideInner}>
          <p className={shell.brand}>{mark}<span className={rail ? shell.srOnly : shell.brandName}>{brand}</span></p>
          {nav(false)}
          {footer && !rail && <div className={shell.footer}>{footer}</div>}
        </div>
      </aside>
      <div className={shell.main}>
        <header className={shell.header}>
          <span className={shell.mobile}><Button iconOnly variant="ghost" size="sm" aria-label="Open menu" aria-expanded={open} aria-haspopup="dialog" onClick={() => setOpen(true)}><Menu size={iconSize.lg} /></Button></span>
          <span className={shell.wide}><Button iconOnly variant="ghost" size="sm" aria-label="Collapse sidebar" aria-pressed={rail} onClick={() => setRail(!rail)}><PanelLeft size={iconSize.md} /></Button></span>
          <p className={shell.crumb} aria-hidden="true">
            <span className={shell.crumbBrand}>{brand}<span className={shell.slash}>/</span></span>
            <span className={shell.crumbPage}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={current.id} {...swap(1)}>{current.label}</motion.span>
              </AnimatePresence>
            </span>
          </p>
          <div className={shell.actions}>
            {actions}
            <Button iconOnly variant="ghost" size="sm" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={dark ? 'sun' : 'moon'} className={shell.themeIcon} {...swap(dark ? -1 : 1)}>{dark ? <Sun size={iconSize.md} /> : <Moon size={iconSize.md} />}</motion.span>
              </AnimatePresence>
            </Button>
          </div>
        </header>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={current.id} className={shell.content} data-page-content {...enter}>
            <div className={shell.pageHeader}>
              <div className={shell.pageTitle}>
                <h2 className={shell.title}>{current.label}</h2>
                {current.description && <p className={shell.description}>{current.description}</p>}
              </div>
              {current.actions && <div className={shell.pageActions}>{current.actions}</div>}
            </div>
            {current.content}
          </motion.div>
        </AnimatePresence>
      </div>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent side="left" size="sm" title={`${brand} menu`} className={shell.drawer} aria-describedby={undefined}>
          {nav(true)}
          {footer && <div className={shell.footer}>{footer}</div>}
        </DrawerContent>
      </Drawer>
    </div>
  )
}
