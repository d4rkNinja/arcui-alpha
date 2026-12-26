'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowLeft, Check, ChevronsUpDown, Link2, Loader2, Plus, Search, Zap } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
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
  /** The workspaces you belong to. The first nine get Ctrl or Cmd plus a number. */
  workspaces?: Workspace[]
  /** The active workspace id. Pair with onValueChange. */
  value?: string
  /** The starting workspace when uncontrolled. Defaults to the first one. */
  defaultValue?: string
  /** Called once a switch has finished loading. */
  onValueChange?: (id: string, workspace: Workspace) => void
  /** Loads the workspace. A rejection reverts and shows the error message. Simulated when left out. */
  onSwitch?: (workspace: Workspace, signal: AbortSignal) => Promise<void>
  /** Creates a workspace. Return it to add and switch to it; throw an Error to show its message. */
  onCreateWorkspace?: (name: string, signal: AbortSignal) => Promise<Workspace | void>
  /** Joins from an invite link or code. Return the workspace to switch to it; throw an Error to show its message. */
  onJoinWorkspace?: (invite: string, signal: AbortSignal) => Promise<Workspace | void>
  /** Controls the menu. Pair with onOpenChange. */
  open?: boolean
  /** Starts with the menu open, without moving focus. */
  defaultOpen?: boolean
  /** Called when the menu opens or closes. */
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

const tile = (background: string): Workspace['tile'] => ({ background, color: 'white' })
const dark = { background: 'black', color: 'white' }

const Stripes = () => (
  <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true">
    <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
    <path d="M5.5 12.5 12.5 5.5M5.5 15 15 5.5M8 16 16 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
)
const Triangle = () => (
  <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true"><path d="M10 4 17 16H3z" fill="currentColor" /></svg>
)
const Letter = ({ c }: { c: string }) => <span className={styles.letter} aria-hidden="true">{c}</span>
const Squares = () => (
  <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true">
    <rect x="5" y="3" width="5" height="5" rx="2.5" fill="var(--tone-rose)" />
    <rect x="10" y="3" width="5" height="5" rx="1" fill="var(--tone-sky)" />
    <rect x="5" y="8" width="5" height="5" rx="1" fill="var(--tone-violet)" />
    <rect x="5" y="13" width="5" height="5" rx="2.5" fill="var(--tone-teal)" />
    <circle cx="12.5" cy="10.5" r="2.5" fill="var(--tone-amber)" />
  </svg>
)
const Diamond = () => (
  <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true"><path d="M10 3 17 10 10 17 3 10z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
)

export const sampleWorkspaces: Workspace[] = [
  { id: 'linear', name: 'Linear', plan: 'Enterprise', members: 214, role: 'Admin', logo: <Stripes />, tile: tile('var(--tone-violet)') },
  { id: 'vercel', name: 'Vercel', plan: 'Pro', members: 38, role: 'Owner', logo: <Triangle />, tile: dark },
  { id: 'stripe', name: 'Stripe', plan: 'Enterprise', members: 1240, role: 'Member', logo: <Letter c="S" />, tile: tile('var(--tone-orchid)') },
  { id: 'figma', name: 'Figma', plan: 'Organization', members: 96, role: 'Member', logo: <Squares />, tile: dark },
  { id: 'supabase', name: 'Supabase', plan: 'Team', members: 52, role: 'Billing', logo: <Zap size={16} aria-hidden="true" style={{ color: 'var(--tone-teal)' }} />, tile: dark },
  { id: 'raycast', name: 'Raycast', plan: 'Pro', members: 24, role: 'Guest', logo: <Diamond />, tile: tile('var(--tone-rose)') },
]
const inviteSamples: Record<string, Workspace> = {
  resend: { id: 'resend', name: 'Resend', plan: 'Pro', members: 18, role: 'Member', tile: dark },
  notion: { id: 'notion', name: 'Notion', plan: 'Team', members: 420, role: 'Member', tile: { background: 'white', color: 'black' } },
}

/** The workspace avatar on its own: a brand mark on its color, or the first letter of the name. */
export function WorkspaceTile({ workspace, size = 28 }: { workspace: Workspace; size?: number }) {
  const style = { '--tile': `${size}px`, '--tile-font': `${size * 0.58}px`, '--tile-radius': `${size * 0.28}px`, background: workspace.tile?.background ?? 'var(--surface-muted)', color: workspace.tile?.color ?? 'var(--foreground)' } as CSSProperties
  return (
    <span className={cx(styles.tile, !workspace.tile && styles.tileBare)} style={style} aria-hidden="true">
      {workspace.logo ?? workspace.name.charAt(0).toUpperCase()}
    </span>
  )
}

const meta = (w: Workspace) => [w.plan, w.members === undefined ? undefined : `${w.members.toLocaleString('en-US')} members`].filter(Boolean).join(' · ')
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

type View = 'list' | 'create' | 'join'

/** A workspace switcher: a trigger with the current workspace and a menu with search, roles, number shortcuts and inline create and join views. */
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
  // Items: workspaces first, then the two actions.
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
      setMessage(`Switching to ${target.name}`)
      try {
        if (onSwitch) await onSwitch(target, ctl.signal)
        else await new Promise<void>((resolve) => { timer.current = window.setTimeout(resolve, reduced ? 0 : simulatedDelay) })
        if (ctl.signal.aborted || !alive.current) return
        setInner(target.id)
        onValueChange?.(target.id, target)
        setMessage(onSwitch ? `Switched to ${target.name}` : `Switched to ${target.name}. Simulated, nothing was sent`)
      } catch (e) {
        if (ctl.signal.aborted || !alive.current) return
        const text = e instanceof Error ? e.message : 'Could not switch workspace'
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
      setError(view === 'create' ? 'Enter a workspace name' : 'Paste an invite link or code')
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
          result = { id: slug(text) || 'workspace', name: text, plan: 'Free', members: 1, role: 'Owner' }
        }
      } else if (onJoinWorkspace) result = await onJoinWorkspace(text, ctl.signal)
      else {
        await new Promise<void>((resolve) => { timer.current = window.setTimeout(resolve, reduced ? 0 : 500) })
        const hit = Object.keys(inviteSamples).find((k) => text.toLowerCase().includes(k))
        if (!hit) throw new Error('That invite is not valid or has expired.')
        result = inviteSamples[hit]
      }
      if (ctl.signal.aborted || !alive.current) return
      if (result) {
        const made = result
        setAdded((a) => [...a.filter((x) => x.id !== made.id), made])
        void choose(made)
      } else setOpen(false, true)
    } catch (e) {
      if (!ctl.signal.aborted && alive.current) setError(e instanceof Error ? e.message : 'Something went wrong')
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

  if (!current) return null

  return (
    <div ref={root} className={cx(styles.root, className)} onKeyDown={onRootKey} onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setOpen(false) }}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-busy={switching ? true : undefined}
        disabled={disabled}
        onClick={() => { setOpen(!open); if (!open) window.setTimeout(() => search.current?.focus(), 0) }}
        onKeyDown={onTriggerKey}
      >
        <motion.span key={shownWorkspace.id} {...fadeProps} className={styles.triggerMain}>
          <WorkspaceTile workspace={shownWorkspace} size={32} />
          <span className={styles.triggerText}>
            <span className={styles.name}>{shownWorkspace.name}</span>
            <span className={cx(styles.sub, switching && styles.shimmer)}>{switching ? 'Switching…' : meta(shownWorkspace)}</span>
          </span>
        </motion.span>
        <span className={styles.srOnly}>Switch workspace</span>
        {switching ? <Loader2 size={16} className={styles.spin} aria-hidden="true" /> : <ChevronsUpDown size={16} className={styles.chevron} aria-hidden="true" />}
      </button>

      {error && !open ? (
        <p className={styles.error} role="alert"><AlertCircle size={14} aria-hidden="true" />{error}</p>
      ) : null}

      <AnimatePresence initial={false}>
        {open ? (
          <motion.div
            className={styles.panel}
            role="dialog"
            aria-label="Switch workspace"
            initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.98, transition: transitions.exit }}
            transition={transitions.enter}
          >
            <AnimatePresence mode="wait" initial={false}>
              {view === 'list' ? (
                <motion.div key="list" className={styles.view} initial={reduced ? false : { opacity: 0, x: -6 * direction }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -6 * direction }} transition={transitions.instant}>
                  <div className={styles.searchRow}>
                    <Search size={16} aria-hidden="true" />
                    <input
                      ref={search}
                      className={styles.search}
                      role="combobox"
                      aria-expanded="true"
                      aria-controls={`${uid}-list`}
                      aria-activedescendant={activeId}
                      aria-autocomplete="list"
                      aria-label="Find a workspace"
                      placeholder="Find a workspace"
                      autoComplete="off"
                      value={query}
                      onChange={(e) => { setQuery(e.target.value); setActive(0) }}
                      onKeyDown={onSearchKey}
                    />
                  </div>
                  <div className={styles.listWrap}>
                    <ul id={`${uid}-list`} role="listbox" aria-label="Workspaces" className={styles.list}>
                      {shown.length && clampedActive < shown.length ? (
                        <motion.li role="presentation" className={styles.highlight} aria-hidden="true" initial={reduced ? false : { y: clampedActive * 48, opacity: 0 }} animate={{ y: clampedActive * 48, opacity: 1 }} transition={reduced ? { duration: 0 } : transitions.layout} />
                      ) : null}
                      {shown.map((w, i) => {
                        const selected = w.id === current.id
                        return (
                          <li
                            key={w.id}
                            id={rowId(w)}
                            ref={(el) => { rowRefs.current[rowId(w)] = el }}
                            role="option"
                            aria-selected={selected}
                            className={cx(styles.row, selected && styles.rowSelected)}
                            onPointerMove={() => i !== clampedActive && setActive(i)}
                            onClick={() => void choose(w)}
                          >
                            <WorkspaceTile workspace={w} size={28} />
                            <span className={styles.rowText}>
                              <span className={styles.rowName}>{w.name}</span>
                              <span className={styles.sub}>{meta(w)}</span>
                            </span>
                            {w.role ? <span className={styles.role}>{w.role}</span> : null}
                            {selected ? (
                              <Check size={16} className={styles.check} aria-label="Current workspace" />
                            ) : workspaces.indexOf(w) < 9 ? (
                              <span className={styles.keys} aria-hidden="true"><kbd className={styles.kbd}>{mod}</kbd><kbd className={styles.kbd}>{workspaces.indexOf(w) + 1}</kbd></span>
                            ) : <span className={styles.keys} />}
                          </li>
                        )
                      })}
                    </ul>
                    {!shown.length ? <p className={styles.empty}>No workspace matches “{query}”. Press Enter to create it.</p> : null}
                  </div>
                  <div className={styles.actions}>
                    <button id={`${uid}-create`} ref={(el) => { rowRefs.current[`${uid}-create`] = el }} type="button" tabIndex={-1} className={cx(styles.action, clampedActive === shown.length && styles.actionActive)} onPointerMove={() => setActive(shown.length)} onClick={() => go('create', query.trim())}>
                      <Plus size={16} aria-hidden="true" />Create workspace
                    </button>
                    <button id={`${uid}-join`} ref={(el) => { rowRefs.current[`${uid}-join`] = el }} type="button" tabIndex={-1} className={cx(styles.action, clampedActive === shown.length + 1 && styles.actionActive)} onPointerMove={() => setActive(shown.length + 1)} onClick={() => go('join')}>
                      <Link2 size={16} aria-hidden="true" />Join with invite
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.form key={view} className={cx(styles.view, styles.form)} initial={reduced ? false : { opacity: 0, x: 6 * direction }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 6 * direction }} transition={transitions.instant} onSubmit={(e) => { e.preventDefault(); void submit() }}>
                  <button type="button" className={styles.back} onClick={() => go('list')}><ArrowLeft size={16} aria-hidden="true" />Back</button>
                  <h3 className={styles.formTitle}>{view === 'create' ? 'Create workspace' : 'Join with invite'}</h3>
                  <label className={styles.label}>
                    {view === 'create' ? 'Workspace name' : 'Invite link or code'}
                    <input autoFocus className={styles.input} value={field} readOnly={busy} placeholder={view === 'create' ? 'Acme Studio' : 'Try “resend” or “notion”'} aria-invalid={error ? true : undefined} onChange={(e) => { setField(e.target.value); setError('') }} />
                  </label>
                  {error ? <p className={styles.formError} role="alert"><AlertCircle size={14} aria-hidden="true" />{error}</p> : null}
                  <button type="submit" className={styles.submit} aria-busy={busy}>
                    {busy ? <Loader2 size={14} className={styles.spin} aria-hidden="true" /> : null}
                    {view === 'create' ? 'Create' : 'Join'}
                  </button>
                </motion.form>
              )}
            </AnimatePresence>
          </motion.div>
        ) : null}
      </AnimatePresence>
      <span className={styles.srOnly} role="status" aria-live="polite">{message}</span>
    </div>
  )
}

/** The switcher with its menu open, as in the reference preview. */
export function WorkspaceSwitcherDemo(props: WorkspaceSwitcherProps) {
  return (
    <div className={styles.demo}>
      <WorkspaceSwitcher defaultOpen {...props} />
    </div>
  )
}
