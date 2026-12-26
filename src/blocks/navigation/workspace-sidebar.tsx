'use client'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion, Reorder } from 'motion/react'
import { ArrowUpDown, Check, FileText, Folder, Grid2x2, Hash, Map as MapIcon, PanelLeftClose, PanelLeftOpen, Plus, Search, Wind, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement } from 'react'
import { InlineCounter } from '../../components/kit/kit'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { TextMorph } from '../../components/typography/text-morph/text-morph'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import styles from './workspace-sidebar.module.css'

export interface WorkspaceTarget {
  workspace: string
  id: string
  name: string
}

type Favorite = { id: string; name: string; icon: LucideIcon }
type Project = { id: string; name: string; tone: string; unread: boolean }

const workspaces = [
  { id: 'northwind', name: 'Northwind', plan: 'Business · 24 members' },
  { id: 'halden', name: 'Halden Studio', plan: 'Team · 8 members' },
  { id: 'personal', name: 'Personal', plan: 'Free · 1 member' },
]
const startFavorites: Favorite[] = [
  { id: 'checkout-flows', name: 'Checkout flows', icon: Hash },
  { id: 'critique-notes', name: 'Critique notes', icon: FileText },
  { id: 'q4-roadmap', name: 'Q4 roadmap', icon: MapIcon },
  { id: 'component-audit', name: 'Component audit', icon: Grid2x2 },
]
const startProjects: Project[] = [
  { id: 'checkout-redesign', name: 'Checkout redesign', tone: 'var(--accent)', unread: false },
  { id: 'mobile-app', name: 'Mobile app 4.0', tone: 'var(--success)', unread: true },
  { id: 'design-system', name: 'Design system', tone: 'var(--tone-violet)', unread: false },
  { id: 'onboarding', name: 'Onboarding', tone: 'var(--tone-amber)', unread: true },
  { id: 'help-center', name: 'Help center', tone: 'var(--tone-rose)', unread: false },
  { id: 'admin-console', name: 'Admin console', tone: 'var(--text-muted)', unread: false },
]
const tones = ['var(--tone-teal)', 'var(--tone-sky)', 'var(--tone-orchid)', 'var(--tone-amber)']

function Tip({ label, on, children }: { label: string; on: boolean; children: ReactElement }) {
  return on ? <Tooltip content={label} side="right">{children}</Tooltip> : children
}

/** Workspace switcher, live search, draggable favourites and inline projects. Folds to an icon rail with the [ key. Sample data. */
export function WorkspaceSidebar({ className, onNavigate, defaultCollapsed = false, onCollapsedChange }: {
  /** Extra class on the root element. */
  className?: string
  /** Called when a favourite or project is opened. Connect it to your router. */
  onNavigate?: (target: WorkspaceTarget) => void
  /** Start as the narrow icon rail. */
  defaultCollapsed?: boolean
  /** Called when the sidebar collapses or expands, from the toggle or the [ shortcut. */
  onCollapsedChange?: (collapsed: boolean) => void
}) {
  const reduced = useReducedMotion()
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  const [workspace, setWorkspace] = useState(workspaces[0])
  const [favs, setFavs] = useState(startFavorites)
  const [projects, setProjects] = useState(startProjects)
  const [active, setActive] = useState('checkout-redesign')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const [used, setUsed] = useState(38.4)
  const [status, setStatus] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const newName = useRef<HTMLInputElement>(null)
  const q = query.trim().toLowerCase()
  const shownFavs = favs.filter((f) => f.name.toLowerCase().includes(q))
  const shownProjects = projects.filter((p) => p.name.toLowerCase().includes(q))

  const toggle = (next = !collapsed) => { setCollapsed(next); onCollapsedChange?.(next) }
  const toggleRef = useRef(toggle)
  useEffect(() => { toggleRef.current = toggle })
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="menu"], [role="dialog"]')) return
      e.preventDefault()
      toggleRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => { if (creating) newName.current?.focus() }, [creating])

  const open = (id: string, name: string) => {
    setActive(id)
    setProjects((list) => list.map((p) => (p.id === id ? { ...p, unread: false } : p)))
    onNavigate?.({ workspace: workspace.id, id, name })
  }
  const move = (index: number, by: -1 | 1) => {
    const to = index + by
    if (to < 0 || to >= favs.length) return
    const next = [...favs]
    ;[next[index], next[to]] = [next[to], next[index]]
    setFavs(next)
    setStatus(`${favs[index].name} moved to position ${to + 1}.`)
  }
  const create = () => {
    const name = draft.trim() || 'Untitled project'
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${projects.length}`
    setProjects((list) => [...list, { id, name, tone: tones[list.length % tones.length], unread: false }])
    setUsed((u) => Math.round((u + 0.4) * 10) / 10)
    setCreating(false)
    setDraft('')
    open(id, name)
    setStatus(`Project ${name} created. Simulated.`)
  }
  const onFavKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); move(i, e.key === 'ArrowUp' ? -1 : 1) }
  }
  const spring = reduced ? { duration: 0 } : transitions.layout
  const empty = shownFavs.length === 0 && shownProjects.length === 0

  return (
    <motion.aside
      className={cx(styles.root, className)}
      data-collapsed={collapsed || undefined}
      aria-label="Workspace"
      initial={false}
      animate={{ width: collapsed ? 64 : 272 }}
      transition={spring}
      style={{ maxWidth: '100%' }}
    >
      <div className={styles.head}>
        <Menu.Root>
          <Tip label={workspace.name} on={collapsed}>
            <Menu.Trigger asChild>
              <button type="button" className={styles.switcher}>
                <span className={styles.logo}><Wind size={18} aria-hidden="true" /></span>
                <span className={styles.who}>
                  <span className={styles.workspaceName}><TextMorph>{workspace.name}</TextMorph></span>
                  <span className={styles.plan}>{workspace.plan}</span>
                </span>
                {collapsed && <span className={styles.srOnly}>{workspace.name}</span>}
                <span className={styles.srOnly}>Switch workspace</span>
                <ArrowUpDown size={16} className={styles.swap} aria-hidden="true" />
              </button>
            </Menu.Trigger>
          </Tip>
          <Menu.Portal>
            <Menu.Content className={styles.menu} align="start" sideOffset={8}>
              <Menu.RadioGroup value={workspace.id} onValueChange={(id) => { const w = workspaces.find((x) => x.id === id); if (w) { setWorkspace(w); setStatus(`Switched to ${w.name}.`) } }}>
                {workspaces.map((w) => (
                  <Menu.RadioItem key={w.id} value={w.id} className={styles.menuItem}>
                    <span className={styles.logo} data-small><Wind size={14} aria-hidden="true" /></span>
                    <span className={styles.who}><span>{w.name}</span><span className={styles.plan}>{w.plan}</span></span>
                    <Menu.ItemIndicator className={styles.tick}><Check size={14} /></Menu.ItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>

      <div className={styles.searchRow}>
        <Tip label="Search" on={collapsed}>
          <label className={styles.search} onClick={() => { if (collapsed) { toggle(false); window.requestAnimationFrame(() => search.current?.focus()) } }}>
            <Search size={16} aria-hidden="true" />
            <input ref={search} className={styles.searchInput} type="search" aria-label="Search sidebar" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') } }} />
          </label>
        </Tip>
        <button type="button" className={styles.toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed} aria-keyshortcuts="[" onClick={() => toggle()}>
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <div className={styles.scroll}>
        {shownFavs.length > 0 && (
          <nav aria-label="Favorites" className={styles.group}>
            <h3 className={styles.label}>Favorites</h3>
            <Reorder.Group axis="y" values={favs} onReorder={setFavs} className={styles.list}>
              {favs.map((f, i) => {
                if (!f.name.toLowerCase().includes(q)) return null
                const Icon = f.icon
                return (
                  <Reorder.Item key={f.id} value={f} drag={collapsed || q ? false : 'y'} layout={reduced ? undefined : 'position'} className={styles.item} whileDrag={{ boxShadow: 'var(--shadow-floating)' }}>
                    <Tip label={f.name} on={collapsed}>
                      <button type="button" className={styles.row} data-active={active === f.id || undefined} aria-current={active === f.id ? 'page' : undefined} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onClick={() => open(f.id, f.name)} onKeyDown={(e) => onFavKey(e, i)}>
                        <Icon size={16} className={styles.glyph} aria-hidden="true" />
                        <span className={styles.text}>{f.name}</span>
                      </button>
                    </Tip>
                  </Reorder.Item>
                )
              })}
            </Reorder.Group>
          </nav>
        )}

        <nav aria-label="Projects" className={styles.group}>
          {(shownProjects.length > 0 || !q) && <h3 className={styles.label}>Projects</h3>}
          <ul className={styles.list}>
            <AnimatePresence initial={false}>
              {shownProjects.map((p) => (
                <motion.li key={p.id} className={styles.item} initial={reduced ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: reduced ? { duration: 0 } : transitions.exit }} transition={reduced ? { duration: 0 } : transitions.enter} layout={reduced ? false : 'position'}>
                  <Tip label={p.name} on={collapsed}>
                    <button type="button" className={styles.row} data-active={active === p.id || undefined} aria-current={active === p.id ? 'page' : undefined} onClick={() => open(p.id, p.name)}>
                      <Folder size={16} className={styles.glyph} style={{ color: active === p.id ? undefined : p.tone }} aria-hidden="true" />
                      <span className={styles.text}>{p.name}</span>
                      {p.unread && <span className={styles.dot}><span className={styles.srOnly}>Unread updates</span></span>}
                    </button>
                  </Tip>
                </motion.li>
              ))}
            </AnimatePresence>
            {!q && (
              <li className={styles.item}>
                {creating && !collapsed ? (
                  <form className={cx(styles.row, styles.creating)} onSubmit={(e) => { e.preventDefault(); create() }}>
                    <Plus size={16} className={styles.glyph} aria-hidden="true" />
                    <input ref={newName} className={styles.nameInput} aria-label="New project name" placeholder="Project name" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (!draft) setCreating(false) }} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setCreating(false); setDraft('') } }} />
                  </form>
                ) : (
                  <Tip label="New project" on={collapsed}>
                    <button type="button" className={cx(styles.row, styles.add)} onClick={() => { if (collapsed) toggle(false); setCreating(true) }}>
                      <Plus size={16} className={styles.glyph} aria-hidden="true" />
                      <span className={styles.text}>New project</span>
                    </button>
                  </Tip>
                )}
              </li>
            )}
          </ul>
        </nav>
        {empty && <p className={styles.empty}>No matches for “{query}”.</p>}
      </div>

      <div className={styles.foot}>
        <div className={styles.storage}>
          <div className={styles.storageHead}>
            <span>Storage</span>
            <span className={styles.count}><InlineCounter value={Math.round(used)} suffix="%" label="Storage used" /></span>
          </div>
          <div className={styles.meter} role="progressbar" aria-label="Storage used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(used)}>
            <motion.span className={styles.meterFill} initial={false} animate={{ scaleX: used / 100 }} transition={spring} />
          </div>
          <p className={styles.storageText}><span className={styles.count}><InlineCounter value={used} decimals={1} suffix=" GB" /></span> of 100 GB</p>
        </div>
        <div className={styles.user}>
          <Avatar name="Emma Collins" src={v2Avatar('Emma Collins')} size="md" status="online" />
          <span className={styles.who}><span className={styles.userName}>Emma Collins</span><span className={styles.plan}>Active</span></span>
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{status || (q ? `${shownFavs.length + shownProjects.length} results` : '')}</p>
    </motion.aside>
  )
}
