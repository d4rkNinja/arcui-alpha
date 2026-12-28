'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowLeft, Check, ChevronsUpDown, Link2, Loader2, NotebookText, Plus, Route, Search, Settings, Users } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { fallbackGymArt, gymArt, type GymArt } from './workspace-switcher-art'
import styles from './workspace-switcher.module.css'

export interface Workspace {
  id: string
  name: string
  plan?: string
  members?: number
  role?: string
  /** A mark sized in em; the tile sets its own font-size. */
  logo?: ReactNode
  /** Tile colors. Without a logo the first letter of the name is drawn. */
  tile?: { background: string; color?: string }
}

export interface WorkspaceSwitcherProps {
  /** The gyms you set routes for. The first nine get Ctrl or Cmd plus a number. */
  workspaces?: Workspace[]
  /** The active gym id. Pair with onValueChange. */
  value?: string
  /** The starting gym when uncontrolled. Defaults to the first one. */
  defaultValue?: string
  /** Called once a switch has finished loading. */
  onValueChange?: (id: string, workspace: Workspace) => void
  /** Loads the gym. A rejection reverts and shows the error message. Simulated when left out. */
  onSwitch?: (workspace: Workspace, signal: AbortSignal) => Promise<void>
  /** Adds a gym. Return it to add and switch to it; throw an Error to show its message. */
  onCreateWorkspace?: (name: string, signal: AbortSignal) => Promise<Workspace | void>
  /** Joins a gym from a crew code. Return the gym to switch to it; throw an Error to show its message. */
  onJoinWorkspace?: (invite: string, signal: AbortSignal) => Promise<Workspace | void>
  /** Controls the list. Pair with onOpenChange. */
  open?: boolean
  /** Starts with the list open, without moving focus. */
  defaultOpen?: boolean
  /** Called when the list opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Listens for Ctrl or Cmd plus 1 to 9 anywhere on the page. Off, the shortcuts work while focus is inside. */
  globalShortcuts?: boolean
  /** How long the simulated switch takes, in milliseconds. */
  simulatedDelay?: number
  /** Disables the trigger. */
  disabled?: boolean
  /** Class on the root. */
  className?: string
}

const ROW = 44

function GymMark({ art }: { art: GymArt }) {
  return (
    <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {art.shapes.map((s) => (
        <path key={s.d} d={s.d} fill={s.solid ? 'currentColor' : 'none'} stroke={s.solid ? 'none' : 'currentColor'} />
      ))}
    </svg>
  )
}

const fromArt = (art: GymArt): Pick<Workspace, 'logo' | 'tile'> => ({ logo: <GymMark art={art} />, tile: { background: art.background, color: art.color } })
const gym = (id: string, name: string, plan: string, members: number, role: string): Workspace => ({ id, name, plan, members, role, ...fromArt(gymArt[id] ?? fallbackGymArt) })

export const sampleWorkspaces: Workspace[] = [
  gym('granite-yard', 'Granite Yard', 'Bouldering hall', 14, 'Head setter'),
  gym('overhang-works', 'Overhang Works', 'Roped walls', 9, 'Setter'),
  gym('tidewall', 'Tidewall', 'Mixed gym', 22, 'Grader'),
  gym('chalkline', 'Chalkline Annex', 'Training room', 5, 'Setter'),
  gym('summit-pocket', 'Summit Pocket', 'Roped walls', 11, 'Front desk'),
  gym('kestrel-crag', 'Kestrel Crag', 'Outdoor wall', 7, 'Guest'),
]
const inviteSamples: Record<string, Workspace> = {
  lowgrip: gym('lowgrip', 'Lowgrip Cellar', 'Bouldering hall', 8, 'Setter'),
  ember: gym('ember', 'Ember Slab Club', 'Mixed gym', 31, 'Setter'),
}

/** The gym avatar on its own: a drawn mark on its color, or the first letter of the name. */
export function WorkspaceTile({ workspace, size = 28 }: { workspace: Workspace; size?: number }) {
  const style = { '--tile': `${size}px`, '--tile-font': `${size * 0.6}px`, background: workspace.tile?.background ?? 'var(--surface-muted)', color: workspace.tile?.color ?? 'var(--foreground)' } as CSSProperties
  return (
    <span className={cx(styles.tile, !workspace.tile && styles.tileBare)} style={style} aria-hidden="true">
      {workspace.logo ?? workspace.name.charAt(0).toUpperCase()}
    </span>
  )
}

const meta = (w: Workspace) => [w.plan, w.members === undefined ? undefined : `${w.members.toLocaleString('en-US')} ${w.members === 1 ? 'setter' : 'setters'}`].filter(Boolean).join(' · ')
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

type View = 'list' | 'create' | 'join'

/** A gym switcher for route setters. The current gym sits in a bar; opening it unfolds a ledger below with search, roles, number shortcuts and inline add and join forms. */
export function WorkspaceSwitcher({
  workspaces: workspaceProp = sampleWorkspaces,
  value,
  defaultValue,
  onValueChange,
  onSwitch,
  onCreateWorkspace,
  onJoinWorkspace,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  globalShortcuts = false,
  simulatedDelay = 650,
  disabled = false,
  className,
}: WorkspaceSwitcherProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [added, setAdded] = useState<Workspace[]>([])
  const workspaces = useMemo(() => [...workspaceProp, ...added.filter((a) => !workspaceProp.some((w) => w.id === a.id))], [workspaceProp, added])
  const [inner, setInner] = useState(defaultValue ?? workspaceProp[0]?.id ?? '')
  const currentId = value ?? inner
  const current = workspaces.find((w) => w.id === currentId) ?? workspaces[0]
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const open = openProp ?? innerOpen
  const [view, setView] = useState<View>('list')
  const [direction, setDirection] = useState(1)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [switching, setSwitching] = useState<Workspace | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [field, setField] = useState('')
  const [busy, setBusy] = useState(false)
  const [mod, setMod] = useState('Ctrl')
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const alive = useRef(true)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setMod('⌘')
    alive.current = true
    return () => {
      alive.current = false
      abort.current?.abort()
      window.clearTimeout(timer.current)
    }
  }, [])

  const setOpen = useCallback(
    (next: boolean, focus = false) => {
      if (openProp === undefined) setInnerOpen(next)
      onOpenChange?.(next)
      if (!next) {
        setView('list')
        setQuery('')
        setField('')
        setError('')
        if (focus) trigger.current?.focus()
      }
    },
    [openProp, onOpenChange],
  )

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? workspaces.filter((w) => [w.name, w.plan, w.role].some((s) => s?.toLowerCase().includes(q))) : workspaces
  }, [workspaces, query])
  // Items: gyms first, then the two actions in the header band.
  const total = shown.length + 2
  const clampedActive = Math.min(active, total - 1)

  useEffect(() => {
    if (open && view === 'list') {
      const t = window.setTimeout(() => {
        if (document.activeElement && root.current?.contains(document.activeElement)) search.current?.focus()
      }, 0)
      return () => window.clearTimeout(t)
    }
    return undefined
  }, [open, view])

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open, setOpen])

  const choose = useCallback(
    async (target: Workspace) => {
      setOpen(false, true)
      if (target.id === currentId) return
      abort.current?.abort()
      const ctl = new AbortController()
      abort.current = ctl
      setSwitching(target)
      setError('')
      setMessage(`Moving to ${target.name}`)
      try {
        if (onSwitch) await onSwitch(target, ctl.signal)
        else await new Promise<void>((resolve) => { timer.current = window.setTimeout(resolve, reduced ? 0 : simulatedDelay) })
        if (ctl.signal.aborted || !alive.current) return
        setInner(target.id)
        onValueChange?.(target.id, target)
        setMessage(onSwitch ? `Now setting for ${target.name}` : `Now setting for ${target.name}. Simulated, nothing was sent`)
      } catch (e) {
        if (ctl.signal.aborted || !alive.current) return
        const text = e instanceof Error ? e.message : 'Could not open that gym'
        setError(text)
        setMessage(text)
      } finally {
        if (!ctl.signal.aborted && alive.current) setSwitching(null)
      }
    },
    [currentId, onSwitch, onValueChange, reduced, setOpen, simulatedDelay],
  )

  const go = (next: View, preset = '') => {
    setDirection(next === 'list' ? -1 : 1)
    setView(next)
    setField(preset)
    setError('')
  }

  const submit = async () => {
    const text = field.trim()
    if (!text) {
      setError(view === 'create' ? 'Type a name for the gym' : 'Paste a crew code or link')
      return
    }
    abort.current?.abort()
    const ctl = new AbortController()
    abort.current = ctl
    setBusy(true)
    setError('')
    try {
      let result: Workspace | void
      if (view === 'create') {
        if (onCreateWorkspace) result = await onCreateWorkspace(text, ctl.signal)
        else {
          await new Promise<void>((resolve) => { timer.current = window.setTimeout(resolve, reduced ? 0 : 500) })
          result = { id: slug(text) || 'new-gym', name: text, plan: 'New gym', members: 1, role: 'Head setter' }
        }
      } else if (onJoinWorkspace) result = await onJoinWorkspace(text, ctl.signal)
      else {
        await new Promise<void>((resolve) => { timer.current = window.setTimeout(resolve, reduced ? 0 : 500) })
        const hit = Object.keys(inviteSamples).find((k) => text.toLowerCase().includes(k))
        if (!hit) throw new Error('No crew uses that code, or it has run out.')
        result = inviteSamples[hit]
      }
      if (ctl.signal.aborted || !alive.current) return
      if (result) {
        const made = result
        setAdded((a) => [...a.filter((x) => x.id !== made.id), made])
        void choose(made)
      } else setOpen(false, true)
    } catch (e) {
      if (!ctl.signal.aborted && alive.current) setError(e instanceof Error ? e.message : 'That did not work')
    } finally {
      if (!ctl.signal.aborted && alive.current) setBusy(false)
    }
  }

  const activate = (index: number) => {
    if (index < shown.length) void choose(shown[index])
    else if (index === shown.length) go('create', query.trim())
    else go('join')
  }

  const shortcut = useCallback(
    (e: globalThis.KeyboardEvent | KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || !/^[1-9]$/.test(e.key)) return false
      const target = workspaces[Number(e.key) - 1]
      if (!target) return false
      e.preventDefault()
      void choose(target)
      return true
    },
    [workspaces, choose],
  )
  useEffect(() => {
    if (!globalShortcuts) return
    const onKey = (e: globalThis.KeyboardEvent) => void shortcut(e)
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [globalShortcuts, shortcut])

  const onSearchKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((clampedActive + 1) % total) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((clampedActive - 1 + total) % total) }
    else if (e.key === 'Home' && !query) { e.preventDefault(); setActive(0) }
    else if (e.key === 'End' && !query) { e.preventDefault(); setActive(total - 1) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (!shown.length) go('create', query.trim())
      else activate(clampedActive)
    } else if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (query) setQuery('')
      else setOpen(false, true)
    }
  }
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!globalShortcuts && shortcut(e)) return
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      if (view !== 'list') go('list')
      else setOpen(false, true)
    }
  }
  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' && !open) {
      e.preventDefault()
      setOpen(true)
      window.setTimeout(() => search.current?.focus(), 0)
    }
  }

  const rowId = (w: Workspace) => `${uid}-opt-${w.id}`
  const activeId = clampedActive < shown.length ? rowId(shown[clampedActive]) : clampedActive === shown.length ? `${uid}-create` : `${uid}-join`
  const rowRefs = useRef<Record<string, HTMLElement | null>>({})
  useEffect(() => {
    if (open && view === 'list') rowRefs.current[activeId]?.scrollIntoView?.({ block: 'nearest' })
  }, [activeId, open, view])

  const shownWorkspace = switching ?? current
  const fadeProps = { initial: reduced ? false : ({ opacity: 0, y: 2 } as const), animate: { opacity: 1, y: 0 }, transition: transitions.enter }
  const shift = reduced ? 0 : 8 * direction

  if (!current) return null

  return (
    <div ref={root} data-house className={cx(styles.root, className)} onKeyDown={onRootKey} onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setOpen(false) }}>
      <button
        ref={trigger}
        type="button"
        className={cx(styles.trigger, open && styles.triggerOpen)}
        aria-expanded={open}
        aria-controls={`${uid}-panel`}
        aria-busy={switching ? true : undefined}
        disabled={disabled}
        onClick={() => { setOpen(!open); if (!open) window.setTimeout(() => search.current?.focus(), 0) }}
        onKeyDown={onTriggerKey}
      >
        <motion.span key={shownWorkspace.id} {...fadeProps} className={styles.triggerMain}>
          <WorkspaceTile workspace={shownWorkspace} size={32} />
          <span className={styles.triggerText}>
            <span className={styles.name}>{shownWorkspace.name}</span>
            <span className={cx(styles.sub, switching && styles.shimmer)}>{switching ? 'Opening the gym…' : meta(shownWorkspace)}</span>
          </span>
        </motion.span>
        <span className={styles.srOnly}>Switch gym</span>
        {switching ? <Loader2 size={iconSize.md} className={styles.spin} aria-hidden="true" /> : <ChevronsUpDown size={iconSize.md} className={styles.chevron} aria-hidden="true" />}
      </button>

      {error && !open ? (
        <p className={styles.error} role="alert"><AlertCircle size={iconSize.sm} aria-hidden="true" />{error}</p>
      ) : null}

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            key="disclosure"
            className={styles.disclosure}
            initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduced ? { opacity: 0, transition: transitions.exit } : { height: 0, opacity: 0, transition: transitions.exit }}
            transition={reduced ? transitions.instant : transitions.collapse}
          >
            <div id={`${uid}-panel`} className={styles.panel} role="dialog" aria-label="Switch gym">
              <AnimatePresence mode="wait" initial={false}>
                {view === 'list' ? (
                  <motion.div key="list" className={styles.view} initial={reduced ? false : { opacity: 0, y: -shift }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -shift }} transition={transitions.instant}>
                    <div className={styles.band}>
                      <h3 className={styles.bandTitle}>Your gyms</h3>
                      <div className={styles.bandActions}>
                        <button id={`${uid}-create`} ref={(el) => { rowRefs.current[`${uid}-create`] = el }} type="button" tabIndex={-1} className={cx(styles.action, clampedActive === shown.length && styles.actionActive)} onPointerMove={() => setActive(shown.length)} onClick={() => go('create', query.trim())}>
                          <Plus size={iconSize.sm} aria-hidden="true" />New gym
                        </button>
                        <button id={`${uid}-join`} ref={(el) => { rowRefs.current[`${uid}-join`] = el }} type="button" tabIndex={-1} className={cx(styles.action, clampedActive === shown.length + 1 && styles.actionActive)} onPointerMove={() => setActive(shown.length + 1)} onClick={() => go('join')}>
                          <Link2 size={iconSize.sm} aria-hidden="true" />Join with code
                        </button>
                      </div>
                    </div>
                    <div className={styles.searchRow}>
                      <Search size={iconSize.md} aria-hidden="true" />
                      <input
                        ref={search}
                        className={styles.search}
                        role="combobox"
                        aria-expanded="true"
                        aria-controls={`${uid}-list`}
                        aria-activedescendant={activeId}
                        aria-autocomplete="list"
                        aria-label="Find a gym"
                        placeholder="Find a gym"
                        autoComplete="off"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setActive(0) }}
                        onKeyDown={onSearchKey}
                      />
                    </div>
                    <div className={cx(styles.cols, styles.colHead)} aria-hidden="true">
                      <span className={styles.slot}>{mod}</span>
                      <span>Gym</span>
                      <span>Your role</span>
                      <span />
                    </div>
                    <div className={styles.listWrap}>
                      <ul id={`${uid}-list`} role="listbox" aria-label="Gyms" className={styles.list}>
                        {shown.length && clampedActive < shown.length ? (
                          <motion.li role="presentation" className={styles.highlight} aria-hidden="true" style={{ height: ROW }} initial={reduced ? false : { y: clampedActive * ROW, opacity: 0 }} animate={{ y: clampedActive * ROW, opacity: 1 }} transition={reduced ? transitions.instant : transitions.layout} />
                        ) : null}
                        {shown.map((w, i) => {
                          const selected = w.id === current.id
                          const place = workspaces.indexOf(w)
                          return (
                            <li
                              key={w.id}
                              id={rowId(w)}
                              ref={(el) => { rowRefs.current[rowId(w)] = el }}
                              role="option"
                              aria-selected={selected}
                              className={cx(styles.cols, styles.row, selected && styles.rowSelected)}
                              style={{ height: ROW }}
                              onPointerMove={() => i !== clampedActive && setActive(i)}
                              onClick={() => void choose(w)}
                            >
                              <span className={styles.slot} aria-hidden="true">{place < 9 ? place + 1 : ''}</span>
                              <span className={styles.rowMain}>
                                <WorkspaceTile workspace={w} size={28} />
                                <span className={styles.rowText}>
                                  <span className={styles.rowName}>{w.name}</span>
                                  <span className={styles.sub}>{meta(w)}</span>
                                </span>
                              </span>
                              <span className={styles.role}>{w.role}</span>
                              <span className={styles.mark}>{selected ? <Check size={iconSize.md} className={styles.check} aria-label="Current gym" /> : null}</span>
                            </li>
                          )
                        })}
                      </ul>
                      {!shown.length ? <p className={styles.empty}>No gym matches “{query}”. Press Enter to add it.</p> : null}
                    </div>
                    <p className={styles.hint}>{mod} plus a number opens that gym. Esc closes this list.</p>
                  </motion.div>
                ) : (
                  <motion.form key={view} className={styles.view} initial={reduced ? false : { opacity: 0, y: shift }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: shift }} transition={transitions.instant} onSubmit={(e) => { e.preventDefault(); void submit() }}>
                    <div className={styles.band}>
                      <h3 className={styles.bandTitle}>{view === 'create' ? 'Add a gym' : 'Join a crew'}</h3>
                      <button type="button" className={styles.action} onClick={() => go('list')}><ArrowLeft size={iconSize.sm} aria-hidden="true" />All gyms</button>
                    </div>
                    <div className={styles.form}>
                      <label className={styles.label} htmlFor={`${uid}-field`}>{view === 'create' ? 'Gym name' : 'Crew code or link'}</label>
                      <div className={styles.formRow}>
                        <input id={`${uid}-field`} autoFocus className={styles.input} value={field} readOnly={busy} placeholder={view === 'create' ? 'Slate and Sky' : 'Try “lowgrip” or “ember”'} aria-invalid={error ? true : undefined} onChange={(e) => { setField(e.target.value); setError('') }} />
                        <button type="submit" className={styles.submit} aria-busy={busy}>
                          {busy ? <Loader2 size={iconSize.sm} className={styles.spin} aria-hidden="true" /> : null}
                          {view === 'create' ? 'Create' : 'Join'}
                        </button>
                      </div>
                      {error ? <p className={styles.formError} role="alert"><AlertCircle size={iconSize.sm} aria-hidden="true" />{error}</p> : null}
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <span className={styles.srOnly} role="status" aria-live="polite">{message}</span>
    </div>
  )
}

const demoNav = [
  { icon: <Route size={iconSize.md} aria-hidden="true" />, label: 'Route board', current: true },
  { icon: <Users size={iconSize.md} aria-hidden="true" />, label: 'Setting crew', current: false },
  { icon: <NotebookText size={iconSize.md} aria-hidden="true" />, label: 'Logbook', current: false },
  { icon: <Settings size={iconSize.md} aria-hidden="true" />, label: 'Settings', current: false },
]

const demoLanes = [
  { lane: 'Lane one', detail: 'Slab wall · yellow reset', count: '6 problems' },
  { lane: 'Lane two', detail: 'Vertical wall · circuit', count: '9 problems' },
  { lane: 'The cave', detail: 'Steep · holds washing', count: 'closed' },
]

/** The reference state: the switcher in the gym app sidebar, its list unfolded. Switching gyms retitles the route board beside it. */
export function WorkspaceSwitcherDemo(props: WorkspaceSwitcherProps) {
  const [gym, setGym] = useState<Workspace>(sampleWorkspaces[0])
  return (
    <div data-house className={styles.demo}>
      <div className={styles.appFrame}>
        <div className={styles.sidebar}>
          <WorkspaceSwitcher
            defaultOpen
            {...props}
            onValueChange={(id, w) => {
              setGym(w)
              props.onValueChange?.(id, w)
            }}
          />
          <nav className={styles.sideNav} aria-label="Gym sections">
            {demoNav.map((item) => (
              <a key={item.label} className={styles.sideLink} href={`#${item.label}`} aria-current={item.current ? 'page' : undefined} onClick={(e) => e.preventDefault()}>
                {item.icon}
                <span>{item.label}</span>
              </a>
            ))}
          </nav>
        </div>
        <div className={styles.board}>
          <header className={styles.boardHead}>
            <h2 className={styles.boardTitle}>Route board</h2>
            <p className={styles.boardMeta}>{gym.name} · Saturday reset</p>
          </header>
          <ul className={styles.lanes} aria-label="Sample lanes">
            {demoLanes.map((x) => (
              <li key={x.lane} className={styles.lane}>
                <span className={styles.laneName}>{x.lane}</span>
                <span className={styles.laneDetail}>{x.detail}</span>
                <span className={styles.laneCount}>{x.count}</span>
              </li>
            ))}
          </ul>
          <p className={styles.boardNote}>Sample board. Nothing here is saved.</p>
        </div>
      </div>
    </div>
  )
}
