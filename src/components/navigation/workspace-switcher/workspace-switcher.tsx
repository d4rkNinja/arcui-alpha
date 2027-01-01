'use client'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowLeft, Check, ChevronsUpDown, Link2, Loader2, Plus, Search } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { draw, fade, popover, swap, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { fallbackArt, workspaceArt, type WorkspaceArt } from './workspace-switcher-art'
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
  /** Joins a workspace from an invite code. Return the workspace to switch to it; throw an Error to show its message. */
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

function Mark({ art }: { art: WorkspaceArt }) {
  return (
    <svg viewBox="0 0 20 20" width="1em" height="1em" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      {art.shapes.map((shape) => (
        <path key={shape.d} d={shape.d} fill={shape.solid ? 'currentColor' : 'none'} stroke={shape.solid ? 'none' : 'currentColor'} />
      ))}
    </svg>
  )
}

const fromArt = (art: WorkspaceArt): Pick<Workspace, 'logo' | 'tile'> => ({ logo: <Mark art={art} />, tile: { background: art.background, color: art.color } })
const sample = (id: string, name: string, plan: string, members: number, role: string): Workspace => ({ id, name, plan, members, role, ...fromArt(workspaceArt[id] ?? fallbackArt) })

export const sampleWorkspaces: Workspace[] = [
  sample('northwind', 'Northwind Studio', 'Team', 14, 'Owner'),
  sample('harbor', 'Harbor Legal', 'Business', 48, 'Admin'),
  sample('meridian', 'Meridian Labs', 'Enterprise', 212, 'Member'),
  sample('copper', 'Copper and Co', 'Free', 3, 'Member'),
  sample('lumen', 'Lumen Health', 'Business', 67, 'Billing'),
  sample('atlas', 'Atlas Freight', 'Team', 9, 'Guest'),
]
const inviteSamples: Record<string, Workspace> = {
  fieldwork: sample('fieldwork', 'Fieldwork', 'Team', 8, 'Member'),
  orbit: sample('orbit', 'Orbit Supply', 'Business', 31, 'Member'),
}

/** The workspace avatar on its own: a drawn mark on its color, or the first letter of the name. */
export function WorkspaceTile({ workspace, size = 28 }: { workspace: Workspace; size?: number }) {
  const style = { '--tile': `${size}px`, '--tile-font': `${size * 0.6}px`, background: workspace.tile?.background ?? 'var(--surface-muted)', color: workspace.tile?.color ?? 'var(--foreground)' } as CSSProperties
  return (
    <span className={cx(styles.tile, !workspace.tile && styles.tileBare)} style={style} aria-hidden="true">
      {workspace.logo ?? workspace.name.charAt(0).toUpperCase()}
    </span>
  )
}

const meta = (w: Workspace) => [w.plan, w.members === undefined ? undefined : `${w.members.toLocaleString('en-US')} ${w.members === 1 ? 'member' : 'members'}`].filter(Boolean).join(' · ')
const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

type View = 'list' | 'create' | 'join'

/** A workspace switcher. The trigger shows the current workspace and plan; its menu has search, your role, number shortcuts and inline create and join forms. */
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
  const [done, setDone] = useState(false)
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
  const doneTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (/Mac|iPhone|iPad/.test(navigator.platform)) setMod('⌘')
    alive.current = true
    return () => {
      alive.current = false
      abort.current?.abort()
      window.clearTimeout(timer.current)
      window.clearTimeout(doneTimer.current)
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
  // Items: workspaces first, then the two actions under the list.
  const total = shown.length + 2
  const clampedActive = Math.min(active, total - 1)

  // Coming back from the create or join form removes the focused field, so focus has to be handed to the search box.
  const previousView = useRef(view)
  useEffect(() => {
    const returning = previousView.current !== 'list'
    previousView.current = view
    if (open && view === 'list') {
      const t = window.setTimeout(() => {
        const held = document.activeElement
        if (held && (root.current?.contains(held) || (returning && held === document.body))) search.current?.focus()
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

  // Escape belongs to this menu first. Inside a drawer or dialog the host listens on the document, so the menu has to hear it earlier,
  // or one press would close both layers. The form goes back to the list, a search is cleared, then the menu closes.
  useEffect(() => {
    if (!open) return
    const onEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || !root.current?.contains(e.target as Node)) return
      e.preventDefault()
      e.stopPropagation()
      if (view !== 'list') { setDirection(-1); setView('list'); setError(''); setField('') }
      else if (query) setQuery('')
      else setOpen(false, true)
    }
    window.addEventListener('keydown', onEscape, true)
    return () => window.removeEventListener('keydown', onEscape, true)
  }, [open, view, query, setOpen])

  const choose = useCallback(
    async (target: Workspace) => {
      setOpen(false, true)
      if (target.id === currentId) return
      abort.current?.abort()
      const ctl = new AbortController()
      abort.current = ctl
      setSwitching(target)
      setError('')
      setDone(false)
      setMessage(`Switching to ${target.name}`)
      try {
        if (onSwitch) await onSwitch(target, ctl.signal)
        else await new Promise<void>((resolve) => { timer.current = window.setTimeout(resolve, reduced ? 0 : simulatedDelay) })
        if (ctl.signal.aborted || !alive.current) return
        setInner(target.id)
        onValueChange?.(target.id, target)
        setMessage(onSwitch ? `Switched to ${target.name}` : `Switched to ${target.name}. Simulated, nothing was sent`)
        setDone(true)
        window.clearTimeout(doneTimer.current)
        doneTimer.current = window.setTimeout(() => setDone(false), duration.ambient * 1000)
      } catch (e) {
        if (ctl.signal.aborted || !alive.current) return
        const text = e instanceof Error ? e.message : 'Could not open that workspace'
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
      setError(view === 'create' ? 'Type a name for the workspace' : 'Paste an invite code or link')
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
          result = { id: slug(text) || 'new-workspace', name: text, plan: 'Free', members: 1, role: 'Owner' }
        }
      } else if (onJoinWorkspace) result = await onJoinWorkspace(text, ctl.signal)
      else {
        await new Promise<void>((resolve) => { timer.current = window.setTimeout(resolve, reduced ? 0 : 500) })
        const hit = Object.keys(inviteSamples).find((k) => text.toLowerCase().includes(k))
        if (!hit) throw new Error('That invite code does not exist or has expired.')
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
    }
  }
  const onRootKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!globalShortcuts) shortcut(e)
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
  const highlighted = (index: number) => (clampedActive === index ? true : undefined)

  if (!current) return null

  return (
    <div ref={root} data-house className={cx(styles.root, className)} onKeyDown={onRootKey} onBlur={(e) => { if (open && e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) setOpen(false) }}>
      <button
        ref={trigger}
        type="button"
        className={styles.trigger}
        aria-expanded={open}
        aria-controls={`${uid}-panel`}
        aria-busy={switching ? true : undefined}
        disabled={disabled}
        onClick={() => { setOpen(!open); if (!open) window.setTimeout(() => search.current?.focus(), 0) }}
        onKeyDown={onTriggerKey}
      >
        <span className={styles.triggerClip}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={shownWorkspace.id} {...(reduced ? fade : swap(1))} className={styles.triggerMain}>
              <WorkspaceTile workspace={shownWorkspace} size={36} />
              <span className={styles.text}>
                <span className={styles.name}>{shownWorkspace.name}</span>
                <span className={cx(styles.sub, switching && styles.shimmer)}>{switching ? 'Switching…' : meta(shownWorkspace)}</span>
              </span>
            </motion.span>
          </AnimatePresence>
        </span>
        <span className={styles.srOnly}>Switch workspace</span>
        <span className={styles.status} aria-hidden="true">
          {switching ? <Loader2 size={iconSize.md} className={styles.spin} /> : done ? (
            <svg className={styles.check} width={iconSize.md} height={iconSize.md} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
              <motion.path d="M20 6 9 17l-5-5" {...(reduced ? {} : draw)} />
            </svg>
          ) : <ChevronsUpDown size={iconSize.md} />}
        </span>
      </button>

      {error && !open && view === 'list' ? (
        <p className={styles.error} role="alert"><AlertCircle size={iconSize.sm} aria-hidden="true" />{error}</p>
      ) : null}

      <AnimatePresence>
        {open ? (
          <motion.div key="panel" id={`${uid}-panel`} className={styles.panel} role="dialog" aria-label="Switch workspace" {...(reduced ? fade : popover('bottom'))} transition={reduced ? fade.transition : { ...popover('bottom').transition, opacity: transitions.instant, filter: transitions.instant }}>
            {view === 'list' ? (
              <motion.div key="list" initial={reduced || direction > 0 ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.enter}>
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
                    aria-label="Find a workspace"
                    placeholder="Find a workspace"
                    autoComplete="off"
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); setActive(0) }}
                    onKeyDown={onSearchKey}
                  />
                </div>
                <div className={styles.scroll}>
                  <GlideHighlight className={styles.highlight} />
                  <ul id={`${uid}-list`} role="listbox" aria-label="Workspaces" className={styles.list}>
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
                          data-highlighted={highlighted(i)}
                          className={styles.row}
                          onPointerMove={() => i !== clampedActive && setActive(i)}
                          onClick={() => void choose(w)}
                        >
                          <WorkspaceTile workspace={w} size={32} />
                          <span className={styles.text}>
                            <span className={styles.name}>{w.name}</span>
                            <span className={styles.sub}>{w.role ? <span className={styles.roleInline}>{w.role} · </span> : null}{meta(w)}</span>
                          </span>
                          <span className={styles.role}>{w.role}</span>
                          <span className={styles.trail}>
                            {selected ? <Check size={iconSize.md} className={styles.check} aria-label="Current workspace" /> : place < 9 ? <kbd aria-hidden="true">{mod} {place + 1}</kbd> : null}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                  {!shown.length ? <p className={styles.empty}>No workspace matches “{query}”. Press Enter to create it.</p> : null}
                </div>
                <div className={styles.actions}>
                  <GlideHighlight className={styles.highlight} />
                  <button id={`${uid}-create`} type="button" tabIndex={-1} className={styles.action} data-highlighted={highlighted(shown.length)} onPointerMove={() => setActive(shown.length)} onClick={() => go('create', query.trim())}>
                    <span className={styles.actionIcon}><Plus size={iconSize.md} aria-hidden="true" /></span>Create workspace
                  </button>
                  <button id={`${uid}-join`} type="button" tabIndex={-1} className={styles.action} data-highlighted={highlighted(shown.length + 1)} onPointerMove={() => setActive(shown.length + 1)} onClick={() => go('join')}>
                    <span className={styles.actionIcon}><Link2 size={iconSize.md} aria-hidden="true" /></span>Join with invite
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.form key={view} className={styles.form} initial={reduced ? false : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={transitions.enter} onSubmit={(e) => { e.preventDefault(); if (!busy) void submit() }}>
                <Button type="button" variant="ghost" size="sm" className={styles.back} onClick={() => go('list')}><ArrowLeft size={iconSize.sm} aria-hidden="true" />All workspaces</Button>
                <h3 className={styles.formTitle}>{view === 'create' ? 'Create workspace' : 'Join with invite'}</h3>
                <label className={styles.label} htmlFor={`${uid}-field`}>{view === 'create' ? 'Workspace name' : 'Invite code or link'}</label>
                <input id={`${uid}-field`} autoFocus className={styles.input} value={field} readOnly={busy} autoComplete="off" placeholder={view === 'create' ? 'Acme Design' : 'fieldwork'} aria-invalid={error ? true : undefined} aria-describedby={`${uid}-hint`} onChange={(e) => { setField(e.target.value); setError('') }} />
                {error ? <p id={`${uid}-hint`} className={styles.error} role="alert"><AlertCircle size={iconSize.sm} aria-hidden="true" />{error}</p> : <p id={`${uid}-hint`} className={styles.hint}>{view === 'create' ? 'You will be its owner.' : onJoinWorkspace ? 'Ask an admin for the code.' : 'Sample codes: fieldwork or orbit.'}</p>}
                <Button type="submit" variant="primary" status={busy ? 'loading' : 'idle'}>{view === 'create' ? 'Create' : 'Join'}</Button>
              </motion.form>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
      <span className={styles.srOnly} role="status" aria-live="polite">{message}</span>
    </div>
  )
}

/** The switcher with its menu open over sample workspaces. Switching, creating and joining are simulated. */
export function WorkspaceSwitcherDemo(props: WorkspaceSwitcherProps) {
  return (
    <div data-house className={styles.demo}>
      <WorkspaceSwitcher {...props} />
      <p className={styles.note}>Sample workspaces. Switching is simulated.</p>
    </div>
  )
}
