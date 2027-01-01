'use client'
import { AnimatePresence, motion, Reorder } from 'motion/react'
import { FileText, Folder, Frame, LayoutGrid, Map, PanelLeft, Plus, Search, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type ReactElement, type ReactNode } from 'react'
import { Button } from '../../components/actions/button/button'
import { Avatar } from '../../components/data-display/avatar/avatar'
import { Progress } from '../../components/feedback/progress/progress'
import { SearchField } from '../../components/inputs/search-field/search-field'
import { WorkspaceSwitcher, WorkspaceTile, type Workspace } from '../../components/navigation/workspace-switcher/workspace-switcher'
import { Tooltip } from '../../components/overlays/tooltip/tooltip'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { collapse, enter, transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { AppShellMark } from './app-shell-mark'
import styles from './workspace-sidebar.module.css'

export interface WorkspaceTarget {
  workspace: string
  id: string
  name: string
}

type Favorite = { id: string; name: string; icon: LucideIcon }
type Project = { id: string; name: string; tone: string; unread: boolean }

const workspaces: Workspace[] = [
  { id: 'studio', name: 'Northline Studio', plan: 'Team plan' },
  { id: 'labs', name: 'Northline Labs', plan: 'Free plan' },
  { id: 'personal', name: 'Personal', plan: 'Free plan' },
]
const startFavorites: Favorite[] = [
  { id: 'checkout-flows', name: 'Checkout flows', icon: Frame },
  { id: 'review-notes', name: 'Review notes', icon: FileText },
  { id: 'roadmap', name: 'Q3 roadmap', icon: Map },
  { id: 'audit', name: 'Component audit', icon: LayoutGrid },
]
const startProjects: Project[] = [
  { id: 'checkout', name: 'Checkout redesign', tone: 'teal', unread: false },
  { id: 'mobile', name: 'Mobile onboarding', tone: 'sky', unread: true },
  { id: 'billing', name: 'Billing migration', tone: 'violet', unread: false },
  { id: 'design-system', name: 'Design system', tone: 'orchid', unread: true },
  { id: 'help', name: 'Help centre', tone: 'amber', unread: false },
]
const tones = ['teal', 'sky', 'violet', 'orchid', 'amber']

function Tip({ label, on, children }: { label: string; on: boolean; children: ReactElement }) {
  return on ? <Tooltip content={label} side="right">{children}</Tooltip> : children
}

/** A product sidebar: workspace switcher, live search, favorites you can reorder, projects you can add in place, storage and account. Folds to an icon rail with the [ key. Sample data. */
export function WorkspaceSidebar({ className, onNavigate, defaultCollapsed = false, onCollapsedChange }: {
  /** Extra class on the root element. */
  className?: string
  /** Called when a favorite or a project is opened. Connect it to your router. */
  onNavigate?: (target: WorkspaceTarget) => void
  /** Start as the narrow icon rail. */
  defaultCollapsed?: boolean
  /** Called when the sidebar collapses or expands, from the toggle or the [ shortcut. */
  onCollapsedChange?: (collapsed: boolean) => void
}) {
  const reduced = useReducedMotion()
  const [collapsed, setCollapsed] = useState(defaultCollapsed)
  // New contents fade in once the person has collapsed or expanded it, never on first render.
  const [firstCollapsed] = useState(collapsed)
  const [moved, setMoved] = useState(false)
  if (!moved && collapsed !== firstCollapsed) setMoved(true)
  const [workspace, setWorkspace] = useState(workspaces[0].id)
  const [favs, setFavs] = useState(startFavorites)
  const [projects, setProjects] = useState(startProjects)
  const [active, setActive] = useState('checkout')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
  const [status, setStatus] = useState('')
  const root = useRef<HTMLElement>(null)
  const newName = useRef<HTMLInputElement>(null)
  const dragged = useRef(false)
  const q = query.trim().toLowerCase()
  const shownFavs = favs.filter((f) => f.name.toLowerCase().includes(q))
  const shownProjects = projects.filter((p) => p.name.toLowerCase().includes(q))
  const count = shownFavs.length + shownProjects.length
  const space = workspaces.find((w) => w.id === workspace) ?? workspaces[0]

  const toggle = (next = !collapsed) => { setCollapsed(next); setQuery(''); setCreating(false); onCollapsedChange?.(next) }
  const toggleRef = useRef(toggle)
  useEffect(() => { toggleRef.current = toggle })
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== '[' || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.target as HTMLElement | null
      // reuse-ok: this is a selector string that skips the [ shortcut inside menus and dialogs, not a hand-rolled one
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
    onNavigate?.({ workspace, id, name })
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
    const name = draft.trim()
    setCreating(false)
    setDraft('')
    if (!name) return
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${projects.length}`
    setProjects((list) => [...list, { id, name, tone: tones[list.length % tones.length], unread: false }])
    open(id, name)
    setStatus(`Project ${name} added.`)
  }
  const onFavKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); move(i, e.key === 'ArrowUp' ? -1 : 1) }
  }

  const row = (id: string, name: string, glyph: ReactNode, unread: boolean, onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void) => (
    <Tip label={unread ? `${name}, new activity` : name} on={collapsed}>
      {/* reuse-ok: the whole row is one hit area with glyph, name and unread mark, and a drag handle for favorites */}
      <button type="button" data-row="" className={styles.row} data-unread={unread || undefined} aria-current={active === id ? 'page' : undefined} aria-keyshortcuts={onKeyDown ? 'Alt+ArrowUp Alt+ArrowDown' : undefined} onKeyDown={onKeyDown} onClick={() => { if (dragged.current) { dragged.current = false; return } open(id, name) }}>
        <span className={styles.glyph} aria-hidden="true">{glyph}</span>
        <span className={styles.text}>{name}</span>
        {unread && <span className={styles.fresh}><span className={styles.srOnly}>New activity</span></span>}
      </button>
    </Tip>
  )

  return (
    <motion.aside
      ref={root}
      className={cx(styles.root, className)}
      data-house=""
      data-collapsed={collapsed || undefined}
      data-swap={moved ? (collapsed ? 'rail' : 'full') : undefined}
      aria-label="Workspace"
      initial={false}
      animate={{ width: collapsed ? 64 : 280 }}
      transition={reduced ? transitions.instant : transitions.layout}
    >
      <div className={styles.head}>
        {collapsed ? (
          <Tooltip content={`${space.name}, expand to switch`} side="right">
            {/* reuse-ok: the workspace mark is the whole control in the icon rail */}
            <button type="button" className={styles.tile} aria-label={`${space.name}, expand sidebar to switch workspace`} onClick={() => toggle(false)}><WorkspaceTile workspace={space} /></button>
          </Tooltip>
        ) : (
          <WorkspaceSwitcher className={styles.switcher} workspaces={workspaces} value={workspace} onValueChange={(id, w) => { setWorkspace(id); setStatus(`Switched to ${w.name}.`) }} />
        )}
        <div className={styles.tools}>
          {collapsed ? (
            <Tooltip content="Search" side="right">
              <Button iconOnly variant="ghost" size="sm" aria-label="Search sidebar" onClick={() => { toggle(false); window.requestAnimationFrame(() => root.current?.querySelector('input')?.focus()) }}><Search size={iconSize.md} aria-hidden="true" /></Button>
            </Tooltip>
          ) : (
            <div className={styles.search}>
              <SearchField label="Search sidebar" placeholder="Search" value={query} onValueChange={setQuery} onKeyDown={(e) => { if (e.key === 'Enter' && q) { const first = shownFavs[0] ?? shownProjects[0]; if (first) open(first.id, first.name) } }} />
            </div>
          )}
          <Button iconOnly variant="ghost" size="sm" aria-label={collapsed ? 'Unfold sidebar' : 'Fold sidebar'} aria-expanded={!collapsed} aria-keyshortcuts="[" onClick={() => toggle()}><PanelLeft size={iconSize.md} aria-hidden="true" /></Button>
        </div>
      </div>

      <div className={styles.scroll}>
        <div className={styles.lists}>
          <GlideHighlight hover="[data-row]" className={styles.glide} />
          <AppShellMark className={styles.mark} />
          {shownFavs.length > 0 && (
            <nav aria-label="Favorites">
              {!collapsed && <h3 className={styles.label}>Favorites</h3>}
              <Reorder.Group axis="y" values={favs} onReorder={setFavs} className={styles.list}>
                {favs.map((f, i) => {
                  if (!f.name.toLowerCase().includes(q)) return null
                  const Icon = f.icon
                  return (
                    <Reorder.Item key={f.id} value={f} drag={collapsed || q ? false : 'y'} layout={reduced ? undefined : 'position'} className={styles.item} onDragStart={() => { dragged.current = true }} onDragEnd={() => window.setTimeout(() => { dragged.current = false })}>
                      {row(f.id, f.name, <Icon size={iconSize.md} />, false, (e) => onFavKey(e, i))}
                    </Reorder.Item>
                  )
                })}
              </Reorder.Group>
            </nav>
          )}

          {(shownProjects.length > 0 || !q) && (
            <nav aria-label="Projects">
              {!collapsed && <h3 className={styles.label}>Projects</h3>}
              <ul className={styles.list}>
                <AnimatePresence initial={false}>
                  {shownProjects.map((p) => (
                    <motion.li key={p.id} className={styles.entry} {...collapse}>
                      {row(p.id, p.name, <Folder size={iconSize.md} data-tone={p.tone} />, p.unread)}
                    </motion.li>
                  ))}
                </AnimatePresence>
                {!q && (
                  <li>
                    {creating ? (
                      <motion.form className={cx(styles.row, styles.creating)} onSubmit={(e) => { e.preventDefault(); create() }} {...enter}>
                        <span className={styles.glyph} aria-hidden="true"><Folder size={iconSize.md} /></span>
                        {/* reuse-ok: chromeless in-row name editor; Input adds a visible label and field border */}
                        <input ref={newName} className={styles.nameInput} aria-label="New project name" placeholder="Project name" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={create} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setDraft(''); setCreating(false) } }} />
                      </motion.form>
                    ) : (
                      <Tip label="New project" on={collapsed}>
                        {/* reuse-ok: a list row that lines up with the project rows above it */}
                        <button type="button" data-row="" className={cx(styles.row, styles.add)} onClick={() => { if (collapsed) toggle(false); setCreating(true) }}>
                          <span className={styles.glyph} aria-hidden="true"><Plus size={iconSize.md} /></span>
                          <span className={styles.text}>New project</span>
                        </button>
                      </Tip>
                    )}
                  </li>
                )}
              </ul>
            </nav>
          )}
        </div>
        {count === 0 && (
          <div className={styles.empty}>
            <p>Nothing matches “{query.trim()}”.</p>
            <Button variant="secondary" size="sm" onClick={() => setQuery('')}>Clear search</Button>
          </div>
        )}
      </div>

      <div className={styles.foot}>
        {!collapsed && <Progress label="Storage" value={38} showValue size="sm" detail="38 GB of 100 GB" />}
        <div className={styles.account}>
          <Avatar name="Jordan Lee" size="sm" status="online" />
          <span className={collapsed ? styles.srOnly : styles.who}><span className={styles.userName}>Jordan Lee</span><span className={styles.userNote}>Active</span></span>
        </div>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{q ? `${count} ${count === 1 ? 'result' : 'results'}` : status}</p>
    </motion.aside>
  )
}

const notes: Record<string, string[]> = {
  'checkout-flows': ['Basket to payment', 'Saved cards', 'Failed payment'],
  'review-notes': ['Spacing on the payment sheet', 'Focus order in the address form'],
  roadmap: ['Single sign-on', 'Audit log export', 'Offline drafts'],
  audit: ['Buttons', 'Form fields', 'Overlays'],
}

const edited = ['Edited today', 'Edited yesterday', 'Edited last week']
const people = ['Jordan Lee', 'Mina Rahal', 'Theo Watts']
const states = ['In progress', 'In review', 'Not started']

/** The sidebar beside a small content pane, so choosing, filtering and adding have somewhere to land. */
export function WorkspaceSidebarDemo() {
  const [target, setTarget] = useState<WorkspaceTarget>({ workspace: 'studio', id: 'checkout', name: 'Checkout redesign' })
  const rows = notes[target.id] ?? ['Scope and goals', 'Open tasks', 'Release notes', 'Design review', 'Launch checklist']
  return (
    <div className={styles.demo}>
      <WorkspaceSidebar className={styles.demoSidebar} onNavigate={setTarget} />
      <section className={styles.demoMain} aria-labelledby="workspace-demo-title">
        <motion.div key={target.id} {...enter}>
          <h2 id="workspace-demo-title">{target.name}</h2>
          <p>Sample content for {workspaces.find((w) => w.id === target.workspace)?.name}.</p>
          <div className={styles.demoProgress}><Progress label="Milestone" value={target.name.length * 3} showValue size="sm" /></div>
          <ul>
            {rows.map((r, i) => (
              <li key={r}>
                <Avatar name={people[i % people.length]!} size="sm" />
                <span className={styles.demoRow}><span>{r}</span><span className={styles.demoMeta}>{people[i % people.length]}, {edited[i % edited.length]!.toLowerCase()}</span></span>
                <span className={styles.demoMeta}>{states[i % states.length]}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      </section>
    </div>
  )
}
