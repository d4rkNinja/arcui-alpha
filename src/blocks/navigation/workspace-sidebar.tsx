'use client'
import { iconSize } from '../../design-system/tokens/tokens'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion, Reorder } from 'motion/react'
import { BookOpen, Check, ChevronsUpDown, ClipboardList, PanelLeftClose, PanelLeftOpen, PawPrint, Plus, Search, Syringe, Truck, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactElement } from 'react'
import { Button } from '../../components/actions/button/button'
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
type Project = { id: string; name: string; tone: string; unread: boolean; visits: number }

const workspaces = [
  { id: 'fernhill', name: 'Fernhill Mobile Vets', area: 'Eastern valley' },
  { id: 'oakbrook', name: 'Oakbrook Large Animal', area: 'Hill farms' },
  { id: 'personal', name: 'Personal notes', area: 'Only you' },
]
const startFavorites: Favorite[] = [
  { id: 'tuesday-sheet', name: 'Tuesday route sheet', icon: ClipboardList },
  { id: 'vaccine-protocols', name: 'Vaccine protocols', icon: Syringe },
  { id: 'farm-checklist', name: 'Farm call checklist', icon: Truck },
  { id: 'formulary', name: 'Formulary', icon: BookOpen },
]
const startProjects: Project[] = [
  { id: 'oakbrook-morning', name: 'Oakbrook morning round', tone: 'var(--accent)', unread: false, visits: 6 },
  { id: 'farm-east', name: 'Farm calls, east', tone: 'var(--success)', unread: true, visits: 4 },
  { id: 'senior-checks', name: 'Senior pet check ups', tone: 'var(--tone-violet)', unread: false, visits: 5 },
  { id: 'puppy-firsts', name: 'Puppy first visits', tone: 'var(--tone-amber)', unread: true, visits: 3 },
  { id: 'callbacks', name: 'Emergency callbacks', tone: 'var(--tone-rose)', unread: false, visits: 2 },
  { id: 'archived', name: 'Archived rounds', tone: 'var(--text-muted)', unread: false, visits: 0 },
]
const tones = ['var(--tone-teal)', 'var(--tone-sky)', 'var(--tone-orchid)', 'var(--tone-amber)']

function Tip({ label, on, side = 'right', children }: { label: string; on: boolean; side?: 'right' | 'top'; children: ReactElement }) {
  return on ? <Tooltip content={label} side={side}>{children}</Tooltip> : children
}

/** Practice sidebar: your duty card on top, quick sheets you can reorder, a timeline of the day's van runs, a filter bar and a practice switcher at the foot. Folds to an icon rail with the [ key. Sample data. */
export function WorkspaceSidebar({ className, onNavigate, defaultCollapsed = false, onCollapsedChange }: {
  /** Extra class on the root element. */
  className?: string
  /** Called when a quick sheet or a van run is opened. Connect it to your router. */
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
  const [active, setActive] = useState('oakbrook-morning')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState('')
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
    const name = draft.trim() || 'Untitled run'
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${projects.length}`
    setProjects((list) => [...list, { id, name, tone: tones[list.length % tones.length], unread: false, visits: 0 }])
    setCreating(false)
    setDraft('')
    open(id, name)
    setStatus(`Van run ${name} added. Simulated.`)
  }
  const onFavKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); move(i, e.key === 'ArrowUp' ? -1 : 1) }
  }
  const spring = reduced ? transitions.instant : transitions.layout
  const empty = shownFavs.length === 0 && shownProjects.length === 0

  return (
    <motion.aside
      className={cx(styles.root, className)}
      data-house=""
      data-collapsed={collapsed || undefined}
      aria-label="Practice"
      initial={false}
      animate={{ width: collapsed ? 64 : 288 }}
      transition={spring}
      style={{ maxWidth: '100%' }}
    >
      <div className={styles.head}>
        <div className={styles.user}>
          <Avatar name="Tamsin Orlov" src={v2Avatar('Tamsin Orlov')} size="md" status="online" />
          <span className={styles.who}><span className={styles.userName}>Dr. Tamsin Orlov</span><span className={styles.plan}>On duty until 18:00</span></span>
        </div>
        <Button iconOnly variant="ghost" aria-label={collapsed ? 'Unfold sidebar' : 'Fold sidebar'} aria-expanded={!collapsed} aria-keyshortcuts="[" onClick={() => toggle()}>
          {collapsed ? <PanelLeftOpen size={iconSize.lg} /> : <PanelLeftClose size={iconSize.lg} />}
        </Button>
      </div>

      <div className={styles.scroll}>
        {shownFavs.length > 0 && (
          <nav aria-label="Pinned notes" className={styles.group}>
            <h3 className={styles.label}><span>Keep close</span><span className={styles.tally}>{shownFavs.length}</span></h3>
            <Reorder.Group axis="y" values={favs} onReorder={setFavs} className={styles.list}>
              {favs.map((f, i) => {
                if (!f.name.toLowerCase().includes(q)) return null
                const Icon = f.icon
                return (
                  <Reorder.Item key={f.id} value={f} drag={collapsed || q ? false : 'y'} layout={reduced ? undefined : 'position'} className={styles.item} whileDrag={reduced ? undefined : { scale: 1.02 }}>
                    <Tip label={f.name} on={collapsed}>
                      {/* reuse-ok: the whole pinned row is one hit area and a drag handle; Button centres one label */}
                      <button type="button" className={styles.row} data-active={active === f.id || undefined} aria-current={active === f.id ? 'page' : undefined} aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" onClick={() => open(f.id, f.name)} onKeyDown={(e) => onFavKey(e, i)}>
                        <Icon size={iconSize.md} className={styles.glyph} aria-hidden="true" />
                        <span className={styles.text}>{f.name}</span>
                      </button>
                    </Tip>
                  </Reorder.Item>
                )
              })}
            </Reorder.Group>
          </nav>
        )}

        <nav aria-label="Routes" className={styles.group}>
          {(shownProjects.length > 0 || !q) && <h3 className={styles.label}><span>Van runs today</span><span className={styles.tally}>{shownProjects.length}</span></h3>}
          <ul className={cx(styles.list, styles.timeline)}>
            <AnimatePresence initial={false}>
              {shownProjects.map((p) => (
                <motion.li key={p.id} className={styles.stop} initial={reduced ? false : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: reduced ? transitions.instant : transitions.exit }} transition={reduced ? transitions.instant : transitions.enter} layout={reduced ? false : 'position'}>
                  <Tip label={p.name} on={collapsed}>
                    {/* reuse-ok: the whole run row is one hit area with marker, name and counts */}
                    <button type="button" className={styles.row} data-active={active === p.id || undefined} aria-current={active === p.id ? 'page' : undefined} onClick={() => open(p.id, p.name)}>
                      <span className={styles.marker} style={{ '--tone': p.tone } as CSSProperties} aria-hidden="true" />
                      <span className={styles.text}>{p.name}</span>
                      {p.unread && <span className={styles.fresh}>New<span className={styles.srOnly}> requests</span></span>}
                      <span className={styles.visits}>{p.visits}<span className={styles.srOnly}> stops</span></span>
                    </button>
                  </Tip>
                </motion.li>
              ))}
            </AnimatePresence>
            {!q && (
              <li className={styles.stop}>
                {creating && !collapsed ? (
                  <form className={cx(styles.row, styles.creating)} onSubmit={(e) => { e.preventDefault(); create() }}>
                    <Plus size={iconSize.md} className={styles.glyph} aria-hidden="true" />
                    {/* reuse-ok: chromeless in-row name editor; Input adds a visible label and field border */}
                    <input ref={newName} className={styles.nameInput} aria-label="New route name" placeholder="Name this run" value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => { if (!draft) setCreating(false) }} onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setCreating(false); setDraft('') } }} />
                  </form>
                ) : (
                  <Tip label="New route" on={collapsed}>
                    {/* reuse-ok: a list row that lines up with the run rows above it */}
                    <button type="button" className={cx(styles.row, styles.add)} onClick={() => { if (collapsed) toggle(false); setCreating(true) }}>
                      <Plus size={iconSize.md} className={styles.glyph} aria-hidden="true" />
                      <span className={styles.text}>New route</span>
                    </button>
                  </Tip>
                )}
              </li>
            )}
          </ul>
        </nav>
        {empty && <p className={styles.empty}>Nothing matches “{query}”.</p>}
      </div>

      <Tip label="Search" on={collapsed}>
        <label className={styles.search} onClick={() => { if (collapsed) { toggle(false); window.requestAnimationFrame(() => search.current?.focus()) } }}>
          <Search size={iconSize.md} aria-hidden="true" />
          {/* reuse-ok: footer filter strip with no visible label; SearchField and Input always draw one */}
          <input ref={search} className={styles.searchInput} type="search" aria-label="Search sidebar" placeholder="Filter sheets and runs" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && query) { e.preventDefault(); setQuery('') } }} />
        </label>
      </Tip>

      <div className={styles.foot}>
        <Menu.Root>
          <Tip label={workspace.name} on={collapsed} side="top">
            <Menu.Trigger asChild>
              {/* reuse-ok: two-line switcher row is one hit area and collapses to the logo */}
              <button type="button" className={styles.switcher}>
                <span className={styles.logo}><PawPrint size={iconSize.lg} aria-hidden="true" /></span>
                <span className={styles.who}>
                  <span className={styles.workspaceName}><TextMorph>{workspace.name}</TextMorph></span>
                  <span className={styles.plan}>{workspace.area}</span>
                </span>
                {collapsed && <span className={styles.srOnly}>{workspace.name}</span>}
                <span className={styles.srOnly}>Switch workspace</span>
                <ChevronsUpDown size={iconSize.md} className={styles.swap} aria-hidden="true" />
              </button>
            </Menu.Trigger>
          </Tip>
          <Menu.Portal>
            <Menu.Content data-house="" className={styles.menu} side="top" align="start" sideOffset={8}>
              <Menu.RadioGroup value={workspace.id} onValueChange={(id) => { const w = workspaces.find((x) => x.id === id); if (w) { setWorkspace(w); setStatus(`Switched to ${w.name}.`) } }}>
                {workspaces.map((w) => (
                  <Menu.RadioItem key={w.id} value={w.id} className={styles.menuItem}>
                    <span className={styles.logo} data-small><PawPrint size={iconSize.sm} aria-hidden="true" /></span>
                    <span className={styles.who}><span>{w.name}</span><span className={styles.plan}>{w.area}</span></span>
                    <Menu.ItemIndicator className={styles.tick}><Check size={iconSize.sm} /></Menu.ItemIndicator>
                  </Menu.RadioItem>
                ))}
              </Menu.RadioGroup>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{status || (q ? `${shownFavs.length + shownProjects.length} results` : '')}</p>
    </motion.aside>
  )
}

const demoStops = [
  { time: '08:40', name: 'Biscuit', detail: 'Booster and weight check', place: 'Oakbrook Farm' },
  { time: '09:20', name: 'Mabel', detail: 'Lameness follow up', place: 'Hilltop Barn' },
  { time: '10:10', name: 'Kestrel', detail: 'Dental review', place: 'Mill House' },
]

/** The sidebar in a small practice app frame, so collapsing, filtering and switching have surrounding context. */
export function WorkspaceSidebarDemo() {
  const [target, setTarget] = useState<WorkspaceTarget>({ workspace: 'fernhill', id: 'oakbrook-morning', name: 'Oakbrook morning round' })
  const run = startProjects.find((project) => project.id === target.id)
  return (
    <section className={styles.demo} aria-label="Veterinary practice workspace">
      <WorkspaceSidebar className={styles.demoSidebar} onNavigate={setTarget} />
      <div className={styles.demoMain}>
        <header className={styles.demoHead}>
          <div>
            <p className={styles.demoCrumb}>Fernhill Mobile Vets</p>
            <h2>{target.name}</h2>
            <p>{run ? 'Today’s van sheet, sample calls and travel order.' : 'A pinned practice sheet with sample notes for the team.'}</p>
          </div>
          <span className={styles.demoBadge}><Truck size={iconSize.sm} aria-hidden="true" /> On the road</span>
        </header>

        <div className={styles.demoStats}>
          <div><strong>{run?.visits ?? 4}</strong><span>{run ? 'stops planned' : 'sections updated'}</span></div>
          <div><strong>42 min</strong><span>drive time</span></div>
          <div><strong>2</strong><span>notes to file</span></div>
        </div>

        <section className={styles.demoPanel} aria-labelledby="workspace-demo-list">
          <div className={styles.demoPanelHead}>
            <h3 id="workspace-demo-list">{run ? 'Next calls' : 'Sheet sections'}</h3>
            <span>Sample data</span>
          </div>
          {run ? (
            <ol className={styles.demoStops}>
              {demoStops.map((stop) => (
                <li key={`${stop.time}-${stop.name}`}>
                  <time>{stop.time}</time>
                  <span><strong>{stop.name}</strong><small>{stop.detail}</small></span>
                  <em>{stop.place}</em>
                </li>
              ))}
            </ol>
          ) : (
            <ul className={styles.demoSheets}>
              <li><ClipboardList size={iconSize.md} aria-hidden="true" /><span><strong>Before leaving</strong><small>Confirm restraint kit, cool box and charge cards.</small></span></li>
              <li><Syringe size={iconSize.md} aria-hidden="true" /><span><strong>Clinical notes</strong><small>Dose table and withdrawal periods are pinned here.</small></span></li>
            </ul>
          )}
        </section>
        <p className={styles.demoNote}>Practice, patients and timings are fictional. Navigation and sidebar actions work in this preview.</p>
      </div>
    </section>
  )
}
