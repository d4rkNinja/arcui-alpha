'use client'
import { MobileTabBar, liquidPanelId, liquidTabId, type TabItem } from '../../components/navigation/mobile-tab-bar/mobile-tab-bar'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronLeft, Menu, Moon, PanelLeft, Sun, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { Breadcrumb } from '../../components/navigation/breadcrumb/breadcrumb'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/disclosure/tabs/tabs'
import { WorkspaceSwitcher, WorkspaceTile, type Workspace } from '../../components/navigation/workspace-switcher/workspace-switcher'
import { Drawer, DrawerContent, useDrawerItem } from '../../components/overlays/drawer/drawer'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, enter, fade, sheet, swap, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useOptionalTheme } from '../../design-system/themes/theme-provider'
import { iconSize } from '../../design-system/tokens/tokens'
import { ShellContext } from './app-shell-context'
import { AppShellMark } from './app-shell-mark'
import { useSampleShell } from './app-shell-sample'
import shell from './app-shell.module.css'

export { ShellSearch, type ShellSearchProps } from './app-shell-search'
export { useShell } from './app-shell-context'
export { AppShellDemo } from './app-shell-demo'
export type { Workspace }

export type ShellTab = {
  id: string
  label: string
  content: ReactNode
  /** A small total shown beside the label. */
  count?: number
}

export type ShellPanel = {
  /** Changing it swaps the content of an open panel. Defaults to the title. */
  id?: string
  title: string
  description?: string
  content: ReactNode
  /** Actions pinned to the bottom of the panel. */
  footer?: ReactNode
}

export type NavItem = {
  id: string
  label: string
  icon?: ReactNode
  /** Section heading. Neighbouring items with the same group share one. */
  group?: string
  /** The page. With tabs it sits above the tab panels and stays on every tab. */
  content: ReactNode
  /** One line at the top of the page, saying what the page is for. */
  description?: string
  /** Page level actions, shown in the top bar. */
  actions?: ReactNode
  /** A short count shown at the end of the nav row, such as open items. */
  badge?: string | number
  /** Top bar heading when it should differ from the nav label. */
  title?: string
  /** Views of the page, shown as tabs in the top bar. */
  tabs?: ShellTab[]
  /** The tab shown first. */
  defaultTab?: string
  /** The content fills the frame edge to edge and scrolls itself. For inboxes, boards and chats in full height mode. */
  flush?: boolean
  /** A step back shown before the title, for detail pages. */
  back?: { label: string; onClick: () => void }
  /** Left out of the sidebar and reached through `page`. */
  hidden?: boolean
  /** Pages nested under this one. Choosing the row unfolds them and opens the first. */
  children?: NavItem[]
}

export type AppShellProps = {
  brand?: string
  items?: NavItem[]
  /** Controls at the end of the top bar, on every page. */
  actions?: ReactNode
  initial?: string
  /** Pinned to the bottom of the sidebar, such as the signed in account. */
  footer?: ReactNode
  /** Starts with the sidebar collapsed to its icons. */
  defaultRail?: boolean
  /** Controls whether the sidebar is collapsed. Pair with onRailChange. */
  rail?: boolean
  /** Called when the sidebar is collapsed or expanded. */
  onRailChange?: (rail: boolean) => void
  /** The open page id, when the app owns routing. Pair with onPageChange. */
  page?: string
  /** Called when a page is chosen in the sidebar. */
  onPageChange?: (page: string) => void
  /** The open tab of the current page. Pair with onTabChange. */
  tab?: string
  /** Called when a tab is chosen. */
  onTabChange?: (tab: string, page: string) => void
  /** Lets section headings fold their items away. The current page stays visible. */
  collapsibleSections?: boolean
  /** Shows a workspace switcher in place of the brand. */
  workspaces?: Workspace[]
  /** The active workspace id. Pair with onWorkspaceChange. */
  workspace?: string
  /** Called once a workspace switch has finished. */
  onWorkspaceChange?: (id: string) => void
  /** Supply a complete navigation surface for both the desktop frame and the phone drawer. */
  renderSidebar?: (state: { rail: boolean; inSheet: boolean; setRail: (next: boolean) => void; go: (page: string) => void }) => ReactNode
  /** Frame treatment for a custom sidebar. */
  sidebarLayout?: 'docked' | 'inset' | 'floating'
  /** Compact navigation for narrow custom shells. Values correspond to page ids. */
  mobileTabs?: { id: string; items: TabItem[] }
  /** A slot under the brand, usually a ShellSearch. It can read useShell() to draw an icon-only form. */
  search?: ReactNode
  /** A detail panel that slides over the page from the right. Null or left out closes it. */
  panel?: ShellPanel | null
  /** Called when the panel asks to close, by its button, Escape or a page change. */
  onPanelClose?: () => void
  /** Shows the light and dark switch in the top bar. */
  themeToggle?: boolean
  /** `page` grows with its content. `full` fills the screen (or --app-shell-height) and scrolls inside. */
  height?: 'page' | 'full'
  /** Class on the frame. */
  className?: string
  /** Shows where the page sits (brand, then any parent page) in front of the title on wide frames. */
  breadcrumbs?: boolean
  /** Pinned to the bottom of the icon rail, where `footer` does not fit. */
  railFooter?: ReactNode
}

/** Below this frame width the sidebar becomes a sheet. Matches the container query in the stylesheet. */
const NARROW = 700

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

const highlight = {
  onFocus: (e: React.FocusEvent<HTMLElement>) => e.currentTarget.matches(':focus-visible') && e.currentTarget.setAttribute('data-highlighted', ''),
  onBlur: (e: React.FocusEvent<HTMLElement>) => e.currentTarget.removeAttribute('data-highlighted'),
}

function Frame({
  brand = 'Northline', items = [], actions, initial, footer, defaultRail = false, rail: railProp, onRailChange, page, onPageChange,
  tab: tabProp, onTabChange, collapsibleSections = true, workspaces, workspace, onWorkspaceChange, search, panel, onPanelClose,
  themeToggle = true, height = 'page', className, breadcrumbs = false, railFooter, renderSidebar, mobileTabs, sidebarLayout = 'docked',
}: AppShellProps) {
  const [pageState, setPageState] = useState(initial ?? items[0]?.id)
  const [tabs, setTabs] = useState<Record<string, string>>({})
  const [sheetOpen, setSheetOpen] = useState(false)
  const [railState, setRailState] = useState(defaultRail)
  const [closed, setClosed] = useState<string[]>([])
  const [byKeyboard, setByKeyboard] = useState(false)
  const [workspaceState, setWorkspaceState] = useState(workspaces?.[0]?.id)
  const [narrow, setNarrow] = useState(false)
  const [localDark, setLocalDark] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLElement>(null)
  const theme = useOptionalTheme()
  const reduced = useReducedMotion()
  const menuButton = useRef<HTMLButtonElement>(null)
  const dark = theme ? theme.resolved === 'dark' : localDark
  const rail = railProp ?? railState
  // The sidebar fades its new contents in after a collapse or expand, never on first render.
  const [firstRail] = useState(rail)
  const [railMoved, setRailMoved] = useState(false)
  if (!railMoved && rail !== firstRail) setRailMoved(true)
  const all = items.flatMap((i) => [i, ...(i.children ?? [])])
  const wanted = all.find((i) => i.id === (page ?? pageState)) ?? all[0]
  // A parent is only a heading for its pages, so choosing it opens the first of them.
  const current = wanted.children?.[0] ?? wanted
  const parent = items.find((i) => i.children?.some((c) => c.id === current.id))
  const [unfolded, setUnfolded] = useState<string[]>(() => (parent ? [parent.id] : []))
  const currentTab = tabProp ?? tabs[current.id] ?? current.defaultTab ?? current.tabs?.[0]?.id ?? ''
  const title = current.title ?? current.label
  const workspaceId = workspace ?? workspaceState
  const activeWorkspace = workspaces?.find((w) => w.id === workspaceId) ?? workspaces?.[0]
  const open = Boolean(panel)
  const shownPanel = useDrawerItem(panel)
  const bar = narrow && renderSidebar && mobileTabs
  if (sheetOpen && (open || !narrow)) setSheetOpen(false)

  const setRail = (next: boolean) => { setRailState(next); onRailChange?.(next) }
  const toggleTheme = () => (theme ? theme.set({ appearance: dark ? 'light' : 'dark' }) : setLocalDark(!dark))
  const go = (id: string) => {
    const owner = items.find((i) => i.children?.some((c) => c.id === id))
    if (owner) setUnfolded((u) => (u.includes(owner.id) ? u : [...u, owner.id]))
    setSheetOpen(false)
    if (id === current.id) return
    setPageState(id)
    onPageChange?.(id)
    if (open) onPanelClose?.()
  }

  useEffect(() => {
    const node = root.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setNarrow(node.offsetWidth > 0 && node.offsetWidth < NARROW))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  // The in-frame panel is not modal: it takes focus as it opens and hands it back as it closes. On phones the drawer does both.
  useEffect(() => {
    if (!open || narrow) return
    const from = document.activeElement as HTMLElement | null
    const node = panelRef.current
    node?.focus({ preventScroll: true })
    return () => {
      const at = document.activeElement
      if (!at || at === document.body || node?.contains(at)) from?.focus({ preventScroll: true })
    }
  }, [open, narrow])

  const groups = useMemo(() => items.filter((i) => !i.hidden).reduce<{ group?: string; items: NavItem[] }[]>((all, item) => {
    const last = all[all.length - 1]
    if (last && last.group === item.group) last.items.push(item)
    else all.push({ group: item.group, items: [item] })
    return all
  }, []), [items])

  const navRow = (item: NavItem, slim: boolean, child = false) => {
    const kids = item.children
    const open = Boolean(kids) && !slim && unfolded.includes(item.id)
    // The row stands for its page whenever the page's own row is not on screen.
    const here = kids ? !open && parent?.id === item.id : item.id === current.id
    const row = (
      // reuse-ok: the whole nav row is one hit area with icon, label and badge; Button centres one label
      <button
        type="button"
        data-nav-item=""
        className={child ? `${shell.link} ${shell.child}` : shell.link}
        aria-current={here ? 'page' : undefined}
        aria-expanded={kids && !slim ? open : undefined}
        data-within={kids && parent?.id === item.id ? '' : undefined}
        onClick={(e) => {
          setByKeyboard(e.detail === 0)
          if (!kids) return go(item.id)
          if (open) return setUnfolded((u) => u.filter((id) => id !== item.id))
          setUnfolded((u) => (u.includes(item.id) ? u : [...u, item.id]))
          if (parent?.id !== item.id) go(kids[0].id)
          if (!slim) return
          // The icon rail has nowhere to list the pages under a row, so it unfolds and hands focus to the one on screen.
          setRail(false)
          const nav = e.currentTarget.closest('nav')
          requestAnimationFrame(() => nav?.querySelector<HTMLElement>('[role="group"] [aria-current="page"]')?.focus({ preventScroll: true }))
        }}
        {...highlight}
      >
        {!child && <span aria-hidden="true" className={shell.icon}>{item.icon ?? item.label[0]}</span>}
        <span className={slim ? shell.srOnly : shell.text}>{item.label}</span>
        {item.badge !== undefined && !slim && <span className={shell.badge}>{item.badge}</span>}
        {kids && !slim && <ChevronDown size={iconSize.sm} className={shell.caret} aria-hidden="true" />}
      </button>
    )
    if (slim) return <Tooltip content={item.label} side="right">{row}</Tooltip>
    if (!kids) return row
    return (
      <>
        {row}
        <AnimatePresence initial={false}>
          {open && (
            <motion.div className={shell.sub} role="group" aria-label={item.label} {...collapse}>
              {kids.filter((c) => !c.hidden).map((c) => <div key={c.id} className={shell.entry}>{navRow(c, false, true)}</div>)}
            </motion.div>
          )}
        </AnimatePresence>
      </>
    )
  }

  const nav = (inSheet: boolean) => {
    const slim = rail && !inSheet
    return (
      <nav aria-label={inSheet ? 'Menu' : 'Primary'} className={shell.nav} onKeyDown={walk}>
        <GlideHighlight hover="[data-nav-item]" className={shell.glide} />
        <AppShellMark instant={byKeyboard} className={shell.mark} />
        {groups.map(({ group, items: rows }, index) => {
          const folded = !slim && collapsibleSections && group !== undefined && closed.includes(group)
          return (
            <div key={group ?? index} className={shell.section} role={group ? 'group' : undefined} aria-label={group}>
              {group && !slim && (collapsibleSections ? (
                // reuse-ok: a section heading that folds its rows is a full-width quiet row, not a button chrome
                <button type="button" data-nav-item="" className={shell.group} aria-expanded={!folded} onClick={() => setClosed((all) => (folded ? all.filter((g) => g !== group) : [...all, group]))} {...highlight}>
                  <span>{group}</span>
                  <ChevronDown size={iconSize.sm} aria-hidden="true" />
                </button>
              ) : <p className={shell.group}>{group}</p>)}
              <AnimatePresence initial={false}>
                {rows.filter((item) => !folded || item.id === current.id || item.id === parent?.id).map((item) => (
                  <motion.div key={item.id} className={shell.entry} {...collapse}>{navRow(item, slim)}</motion.div>
                ))}
              </AnimatePresence>
            </div>
          )
        })}
      </nav>
    )
  }

  const sidebar = (inSheet: boolean) => {
    const slim = rail && !inSheet
    if (renderSidebar) return renderSidebar({ rail: slim, inSheet, setRail: inSheet ? () => setSheetOpen(false) : setRail, go })
    return (
      <ShellContext.Provider value={{ rail: slim, inSheet, closeSheet: () => setSheetOpen(false) }}>
        {(!inSheet || workspaces || search) && <div className={shell.head}>
          {workspaces && activeWorkspace ? (
            slim ? (
              <Tooltip content="Switch workspace" side="right">
                {/* reuse-ok: the workspace mark is the whole control in the icon rail */}
                <button type="button" className={shell.tile} aria-label={`${activeWorkspace.name}, expand sidebar to switch workspace`} onClick={() => setRail(false)}>
                  <WorkspaceTile workspace={activeWorkspace} />
                </button>
              </Tooltip>
            ) : (
              <WorkspaceSwitcher className={shell.switcher} workspaces={workspaces} value={activeWorkspace.id} onValueChange={(id) => { setWorkspaceState(id); onWorkspaceChange?.(id) }} />
            )
          ) : !inSheet && (
            <p className={shell.brand}><span aria-hidden="true" className={shell.monogram}>{brand[0]}</span><span className={slim ? shell.srOnly : shell.brandName}>{brand}</span></p>
          )}
          {search}
        </div>}
        <div className={shell.scroll}>{nav(inSheet)}</div>
        {footer && !slim && <div className={shell.footer}>{footer}</div>}
        {railFooter && slim && <div className={`${shell.footer} ${shell.railFooter}`}>{railFooter}</div>}
      </ShellContext.Provider>
    )
  }

  const panelKey = shownPanel?.id ?? shownPanel?.title
  const slide = sheet('right')
  const pageCanvas = (
    <Tabs className={shell.main} value={currentTab} onValueChange={(next) => { setTabs((all) => ({ ...all, [current.id]: next })); onTabChange?.(next, current.id) }}>
      <header className={shell.header}>
        <div className={shell.bar}>
          <div className={shell.lead}>
            <span className={shell.mobile}><Button ref={menuButton} iconOnly variant="ghost" size="sm" aria-label="Open menu" aria-expanded={sheetOpen} aria-haspopup="dialog" onClick={() => setSheetOpen(true)}><Menu size={iconSize.lg} aria-hidden="true" /></Button></span>
            {!renderSidebar && <span className={shell.wide}><Button iconOnly variant="ghost" size="sm" aria-label="Collapse sidebar" aria-pressed={rail} onClick={() => setRail(!rail)}><PanelLeft size={iconSize.md} aria-hidden="true" /></Button></span>}
          </div>
          <div className={shell.heading}>
            {current.back && (
              <span className={shell.back}>
                <Button variant="ghost" size="sm" onClick={current.back.onClick}><ChevronLeft size={iconSize.md} aria-hidden="true" /> {current.back.label}</Button>
              </span>
            )}
            {breadcrumbs && (
              <span className={shell.trail}>
                <Breadcrumb items={[{ label: activeWorkspace?.name ?? brand, onClick: () => go(all[0].id) }, ...(parent ? [{ label: parent.label, onClick: () => go(parent.children![0].id) }] : []), { label: title }]} />
              </span>
            )}
            <h2 className={breadcrumbs ? `${shell.title} ${shell.trailed}` : shell.title}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={current.id} {...swap(1)}>{title}</motion.span>
              </AnimatePresence>
            </h2>
          </div>
          {current.actions && <div className={shell.pageActions}>{current.actions}</div>}
          <div className={shell.actions}>
            {actions}
            {themeToggle && (
              <Button iconOnly variant="ghost" size="sm" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={toggleTheme}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={dark ? 'sun' : 'moon'} className={shell.themeIcon} {...swap(dark ? -1 : 1)}>{dark ? <Sun size={iconSize.md} aria-hidden="true" /> : <Moon size={iconSize.md} aria-hidden="true" />}</motion.span>
                </AnimatePresence>
              </Button>
            )}
          </div>
        </div>
        {current.tabs && (
          <div className={shell.tabs}>
            <TabsList key={current.id} variant="line" aria-label={`${title} views`}>
              {current.tabs.map((t) => <TabsTrigger key={t.id} value={t.id} count={t.count}>{t.label}</TabsTrigger>)}
            </TabsList>
          </div>
        )}
      </header>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={current.id} className={shell.region} data-page-content data-flush={current.flush || undefined} {...(reduced ? {} : enter)}>
          <div className={shell.content} {...(bar ? { role: "tabpanel", id: liquidPanelId(bar.id, current.id), "aria-labelledby": liquidTabId(bar.id, current.id) } : {})}>
            {current.description && <p className={shell.description}>{current.description}</p>}
            {current.content}
            {current.tabs?.map((t) => <TabsContent key={t.id} value={t.id} className={shell.tabPanel}>{t.content}</TabsContent>)}
          </div>
        </motion.div>
      </AnimatePresence>
    </Tabs>
  )

  return (
    <div
      ref={root}
      className={className ? `${shell.shell} ${className}` : shell.shell}
      data-theme={!theme && localDark ? 'dark' : undefined}
      data-rail={rail || undefined}
      data-swap={railMoved ? (rail ? 'rail' : 'full') : undefined}
      data-height={height}
      data-sidebar-layout={renderSidebar ? sidebarLayout : undefined}
      onKeyDown={(e) => { if (e.key === 'Escape' && open && !narrow && !e.defaultPrevented) onPanelClose?.() }}
    >
      {renderSidebar ? (
        <motion.div className={shell.side} layout={reduced ? false : 'position'} transition={transitions.layout}>{sidebar(false)}</motion.div>
      ) : (
        <aside className={shell.side}>
          <div className={shell.sideInner}>{sidebar(false)}</div>
        </aside>
      )}
      {renderSidebar ? (
        <motion.div className={shell.canvas} layout={reduced ? false : 'position'} transition={transitions.layout}>
          {pageCanvas}
          {bar && <div className={shell.bottom}>
            <MobileTabBar {...bar} value={current.id} onChange={go} labels="none" label="Pages" />
          </div>}
        </motion.div>
      ) : pageCanvas}

      <AnimatePresence>
        {panel && !narrow && (
          <motion.div key="panel" className={shell.detailLayer} {...slide} exit={{ ...slide.exit, transition: transitions.exit }}>
            <aside ref={panelRef} className={shell.detail} aria-label={panel.title} tabIndex={-1}>
              <div className={shell.detailHead}>
                <div className={shell.detailTitle}>
                  <h3>{panel.title}</h3>
                  {panel.description && <p>{panel.description}</p>}
                </div>
                <Button iconOnly variant="ghost" size="sm" aria-label="Close panel" onClick={onPanelClose}><X size={iconSize.md} aria-hidden="true" /></Button>
              </div>
              <motion.div key={panelKey} className={shell.detailBody} {...fade}>{panel.content}</motion.div>
              {panel.footer && <div className={shell.detailFoot}>{panel.footer}</div>}
            </aside>
          </motion.div>
        )}
      </AnimatePresence>
      <Drawer open={open && narrow} onOpenChange={(next) => !next && onPanelClose?.()}>
        {shownPanel && (
          <DrawerContent side="right" size="sm" title={shownPanel.title} description={shownPanel.description} footer={shownPanel.footer} {...(!shownPanel.description && { 'aria-describedby': undefined })}>
            {shownPanel.content}
          </DrawerContent>
        )}
      </Drawer>
      <Drawer open={sheetOpen} onOpenChange={setSheetOpen}>
        <DrawerContent side="left" size="sm" title={`${brand} menu`} className={shell.drawer} aria-describedby={undefined}
          onCloseAutoFocus={event => { event.preventDefault(); if (!open) menuButton.current?.focus({ preventScroll: true }) }}>
          {sidebar(true)}
        </DrawerContent>
      </Drawer>
    </div>
  )
}

/**
 * Responsive application frame: a collapsible sidebar with sections, workspace switcher and search slots, a top bar with
 * title, tabs and actions, a detail panel that slides over, and a menu sheet on phones. Without `items` it shows sample data.
 */
export function AppShell(props: AppShellProps) {
  const sample = useSampleShell()
  return <Frame {...(props.items ? props : { ...sample, ...props })} />
}
