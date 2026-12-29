'use client'
import { distance, iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Archive, Check, Copy, Download, LoaderCircle, RefreshCw, Save, Send, Trash2, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import s from './action-system.module.css'

/** One thing a user can do. Declare it once, then render it as a button, a toolbar item, a menu row or a shortcut. */
export interface Action {
  /** Stable identifier used for state, focus and keys. */
  id: string
  /** Visible name, in sentence case. */
  label: string
  /** One short line shown in tooltips and menu rows. */
  description?: string
  /** A small icon shown before the label. */
  icon?: ReactNode
  /** Global shortcut such as 'mod+s', 'shift+d' or 'e'. mod is Ctrl, or Cmd on a Mac. */
  shortcut?: string
  /** Section name used by menus and the shortcut sheet. */
  group?: string
  /** danger tints the action in the danger color. */
  tone?: 'default' | 'danger'
  /** Blocks every way of running the action. */
  disabled?: boolean
  /** A question to ask inline before the action runs. */
  confirm?: string
  /** Does the work. A rejection puts the action in the error state. */
  run: () => Promise<void> | void
  /** Reverts the last run. It makes an Undo button appear in the status line. */
  undo?: () => void
}

export type ActionState = 'idle' | 'pending' | 'done' | 'error'
export type ActionResult = 'done' | 'error' | 'confirm' | 'skipped'

export interface ActionStatusInfo {
  /** The action the message is about. */
  id: string
  /** Plain sentence for the live status line. */
  message: string
  /** info while working or asking, success once done, error on a failure. */
  tone: 'info' | 'success' | 'error'
  /** True while the last run can still be reverted. */
  undoable: boolean
}

export interface UseActionsOptions {
  /** Listen for the actions' shortcuts on the window. Defaults to true. */
  shortcuts?: boolean
  /** Milliseconds a done or error state stays visible before returning to idle. */
  resetDelay?: number
}

export interface ActionsController {
  /** The current action list. */
  actions: Action[]
  /** State by action id. Missing ids are idle. */
  states: Record<string, ActionState>
  /** The state of one action. */
  stateOf: (id: string) => ActionState
  /** Runs an action. An action with a confirm question only asks and resolves to 'confirm'. */
  run: (id: string) => Promise<ActionResult>
  /** Reverts the last run that has an undo. */
  undo: () => void
  /** The last status message. */
  status: ActionStatusInfo | null
  /** The id of the action waiting for a yes, or null. */
  confirming: string | null
  /** Runs the action that is waiting for a yes. */
  confirm: () => Promise<ActionResult>
  /** Drops the pending question. */
  cancel: () => void
}

type Parsed = { key: string; mod: boolean; shift: boolean; alt: boolean }

function parseShortcut(shortcut: string): Parsed {
  const parts = shortcut.toLowerCase().split('+').map((p) => p.trim()).filter(Boolean)
  const key = parts.pop() ?? ''
  return { key, mod: parts.includes('mod'), shift: parts.includes('shift'), alt: parts.includes('alt') }
}

/** True when the keydown event is the given shortcut. */
export function matchesShortcut(event: KeyboardEvent, shortcut: string): boolean {
  const p = parseShortcut(shortcut)
  if (!p.key) return false
  if (p.mod !== (event.ctrlKey || event.metaKey)) return false
  if (p.alt !== event.altKey) return false
  const plain = p.key.length > 1 || /^[a-z0-9]$/.test(p.key)
  if (plain && p.shift !== event.shiftKey) return false
  return event.key.toLowerCase() === p.key
}

/** True when keys typed at this element belong to a text field or an open menu or dialog. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return true
  return Boolean(target.closest('[role="textbox"], [role="menu"], [role="dialog"]'))
}

const handled = new WeakSet<Event>()

/** Registers the actions' shortcuts. A key event runs at most one action even when several surfaces register the same list. */
function useShortcuts(enabled: boolean, listRef: { current: Action[] }, run: (id: string) => Promise<ActionResult>) {
  const runRef = useRef(run)
  useEffect(() => {
    runRef.current = run
  })
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || handled.has(e)) return
      const mod = e.ctrlKey || e.metaKey
      if (!mod && isTypingTarget(e.target)) return
      const hit = listRef.current.find((a) => a.shortcut && !a.disabled && matchesShortcut(e, a.shortcut))
      if (!hit) return
      handled.add(e)
      e.preventDefault()
      void runRef.current(hit.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [enabled, listRef])
}

/** Per-action state, a status message, confirm and undo handling, and global shortcuts for a list of actions. */
export function useActions(actions: Action[], options: UseActionsOptions = {}): ActionsController {
  const { shortcuts = true, resetDelay = 1800 } = options
  const list = useRef(actions)
  const busy = useRef(new Set<string>())
  const timers = useRef(new Map<string, number>())
  const mounted = useRef(false)
  const confirmingRef = useRef<string | null>(null)
  const undoRef = useRef<{ id: string; label: string; fn: () => void } | null>(null)
  const [states, setStates] = useState<Record<string, ActionState>>({})
  const [status, setStatus] = useState<ActionStatusInfo | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  useEffect(() => {
    list.current = actions
  })
  useEffect(() => {
    mounted.current = true
    const pending = timers.current
    return () => {
      mounted.current = false
      pending.forEach((id) => window.clearTimeout(id))
    }
  }, [])

  const execute = useCallback(async (id: string): Promise<ActionResult> => {
    const a = list.current.find((x) => x.id === id)
    if (!a || a.disabled || busy.current.has(id)) return 'skipped'
    confirmingRef.current = null
    setConfirming(null)
    busy.current.add(id)
    undoRef.current = null
    window.clearTimeout(timers.current.get(id))
    setStates((p) => ({ ...p, [id]: 'pending' }))
    setStatus({ id, message: `${a.label} in progress`, tone: 'info', undoable: false })
    let result: ActionResult = 'done'
    try {
      await a.run()
      if (mounted.current) {
        if (a.undo) undoRef.current = { id, label: a.label, fn: a.undo }
        setStatus({ id, message: `${a.label} complete`, tone: 'success', undoable: Boolean(a.undo) })
      }
    } catch (error) {
      result = 'error'
      const detail = error instanceof Error && error.message ? ` ${error.message}` : ''
      if (mounted.current) setStatus({ id, message: `${a.label} failed.${detail}`, tone: 'error', undoable: false })
    }
    busy.current.delete(id)
    if (!mounted.current) return result
    setStates((p) => ({ ...p, [id]: result === 'done' ? 'done' : 'error' }))
    timers.current.set(id, window.setTimeout(() => setStates((p) => ({ ...p, [id]: 'idle' })), resetDelay))
    return result
  }, [resetDelay])

  const run = useCallback(async (id: string): Promise<ActionResult> => {
    const a = list.current.find((x) => x.id === id)
    if (!a || a.disabled || busy.current.has(id)) return 'skipped'
    if (a.confirm) {
      confirmingRef.current = id
      setConfirming(id)
      setStatus({ id, message: a.confirm, tone: 'info', undoable: false })
      return 'confirm'
    }
    return execute(id)
  }, [execute])

  const confirm = useCallback(async (): Promise<ActionResult> => {
    const id = confirmingRef.current
    return id ? execute(id) : 'skipped'
  }, [execute])

  const cancel = useCallback(() => {
    confirmingRef.current = null
    setConfirming(null)
    setStatus((p) => (p && p.tone === 'info' ? null : p))
  }, [])

  const undo = useCallback(() => {
    const u = undoRef.current
    if (!u) return
    undoRef.current = null
    u.fn()
    setStates((p) => ({ ...p, [u.id]: 'idle' }))
    setStatus({ id: u.id, message: `Undid ${u.label}`, tone: 'info', undoable: false })
  }, [])

  useShortcuts(shortcuts, list, run)

  return useMemo(() => ({
    actions, states, stateOf: (id: string) => states[id] ?? 'idle', run, undo, status, confirming, confirm, cancel,
  }), [actions, states, run, undo, status, confirming, confirm, cancel])
}

const subscribeNothing = () => () => {}
const readIsMac = () => /mac|iphone|ipad/i.test(navigator.userAgent)

/** True on Apple platforms. False during the first render so markup stays deterministic. */
export function useIsMac(): boolean {
  return useSyncExternalStore(subscribeNothing, readIsMac, () => false)
}

const NAMED: Record<string, [string, string]> = {
  backspace: ['⌫', 'Backspace'], delete: ['Del', 'Del'], enter: ['↵', 'Enter'], escape: ['Esc', 'Esc'], arrowup: ['↑', '↑'], arrowdown: ['↓', '↓'],
  arrowleft: ['←', '←'], arrowright: ['→', '→'], tab: ['Tab', 'Tab'], ' ': ['Space', 'Space'],
}

/** Splits a shortcut string into the key caps to display. */
export function formatShortcut(shortcut: string, mac: boolean): string[] {
  const parts = shortcut.toLowerCase().split('+').map((p) => p.trim()).filter(Boolean)
  return parts.map((p) => {
    if (p === 'mod') return mac ? '⌘' : 'Ctrl'
    if (p === 'shift') return mac ? '⇧' : 'Shift'
    if (p === 'alt') return mac ? '⌥' : 'Alt'
    const named = NAMED[p]
    if (named) return named[mac ? 0 : 1]
    return p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1)
  })
}

export interface ShortcutKeysProps {
  /** The shortcut to show, for example 'mod+s'. */
  shortcut?: string
  /** Class on the wrapper. */
  className?: string
}

/** Key caps for a shortcut, using the symbols of the visitor's platform. */
export function ShortcutKeys({ shortcut = 'mod+s', className }: ShortcutKeysProps) {
  const mac = useIsMac()
  return (
    <span className={cx(s.keys, className)}>
      {formatShortcut(shortcut, mac).map((k, i) => <kbd key={i} className={s.key}>{k}</kbd>)}
    </span>
  )
}

/** The shortcut as words for a tooltip or a screen reader. */
export function shortcutText(shortcut: string, mac: boolean): string {
  return formatShortcut(shortcut, mac).join(mac ? ' ' : '+')
}

export interface ActionStateIconProps {
  /** The state to show. */
  state?: ActionState
  /** The icon shown while idle. */
  icon?: ReactNode
  /** Class on the icon box. */
  className?: string
}

/** A fixed size icon box that crossfades between the action icon, a spinner, a check and an alert. */
export function ActionStateIcon({ state = 'idle', icon, className }: ActionStateIconProps) {
  const reduced = useReducedMotion()
  const content = state === 'pending' ? <LoaderCircle size={iconSize.md} className={s.spin} />
    : state === 'done' ? <Check size={iconSize.md} className={s.doneIcon} />
    : state === 'error' ? <AlertCircle size={iconSize.md} className={s.errorIcon} />
    : icon
  const from = reduced ? { opacity: 0 } : { opacity: 0, scale: 0.8 }
  const to = reduced ? { opacity: 1 } : { opacity: 1, scale: 1 }
  return (
    <span className={cx(s.iconBox, className)} aria-hidden="true">
      <AnimatePresence initial={false}>
        {content && (
          <motion.span key={state} className={s.iconLayer} initial={from} animate={to} exit={from} transition={reduced ? { duration: 0 } : transitions.instant}>
            {content}
          </motion.span>
        )}
      </AnimatePresence>
    </span>
  )
}

export interface ActionConfirmProps {
  /** The question. */
  message?: string
  /** Label of the button that goes ahead. */
  confirmLabel?: string
  /** Label of the button that backs out. */
  cancelLabel?: string
  /** danger colors the confirm button in the danger color. */
  tone?: 'default' | 'danger'
  /** Called when the user says yes. */
  onConfirm?: () => void
  /** Called on Cancel or Escape. */
  onCancel?: () => void
  /** Class on the wrapper. */
  className?: string
}

/** A small inline question that folds open under an action. Focus starts on Cancel and returns to where it was. */
export function ActionConfirm({
  message = 'Delete this document? This cannot be undone.', confirmLabel = 'Delete', cancelLabel = 'Cancel', tone = 'danger', onConfirm, onCancel, className,
}: ActionConfirmProps) {
  const reduced = useReducedMotion()
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const previous = document.activeElement
    cancel.current?.focus({ preventScroll: true })
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true })
    }
  }, [])
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape') return
    e.preventDefault()
    e.stopPropagation()
    onCancel?.()
  }
  const folded = reduced ? { opacity: 0 } : { height: 0, opacity: 0 }
  const open = reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }
  return (
    <motion.div className={s.confirmWrap} initial={folded} animate={open} exit={folded} transition={reduced ? { duration: 0 } : transitions.collapse}>
      <div role="group" aria-label="Confirm action" className={cx(s.confirm, tone === 'danger' && s.confirmTinted, className)} onKeyDown={onKeyDown}>
        <p className={s.confirmText}>{message}</p>
        <div className={s.confirmButtons}>
          <Button ref={cancel} type="button" size="sm" variant="ghost" onClick={onCancel}>{cancelLabel}</Button>
          <Button type="button" size="sm" className={tone === 'danger' ? s.confirmDanger : undefined} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </motion.div>
  )
}

export interface ActionStatusLineProps {
  /** The controller returned by useActions. */
  controller: ActionsController
  /** Text shown before any action has run. Leave empty to show nothing. */
  placeholder?: string
  /** Class on the wrapper. */
  className?: string
}

/** A live status line with an outcome mark, and an Undo button while the last run can be reverted. */
export function ActionStatusLine({ controller, placeholder = '', className }: ActionStatusLineProps) {
  const { status, undo } = controller
  const reduced = useReducedMotion()
  const text = status?.message ?? placeholder
  const state = status ? controller.stateOf(status.id) : 'idle'
  // While a question is open it is already on screen above, so the line announces it and shows only that it is waiting.
  const asking = Boolean(status && controller.confirming === status.id)
  const mark = status?.tone === 'error' ? <AlertCircle size={iconSize.md} className={s.errorIcon} />
    : status?.tone === 'success' ? <svg className={s.drawn} viewBox="0 0 24 24"><path pathLength={1} d="M5 13l4 4L19 7" /></svg>
    : state === 'pending' ? <LoaderCircle size={iconSize.md} className={s.spin} />
    : null
  return (
    <div className={cx(s.statusLine, !text && s.statusEmpty, className)} data-tone={status && !asking ? status.tone : undefined}>
      <p role="status" aria-live="polite" className={cx(s.status, status?.tone === 'error' && s.statusError)}>
        {mark && <span key={`${status?.id}-${status?.tone}`} className={s.mark} aria-hidden="true">{mark}</span>}
        <motion.span key={text} className={asking ? s.srOnly : undefined} initial={reduced || !status ? false : { opacity: 0, y: distance.sm }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>{text}</motion.span>
        {asking && <span aria-hidden="true">Waiting for your answer</span>}
      </p>
      <AnimatePresence initial={false}>
        {status?.undoable && (
          <motion.span key="undo" className={s.undo} initial={reduced ? false : { opacity: 0, x: distance.sm }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={transitions.enter}>
            <Button type="button" size="sm" variant="soft" onClick={undo}><Undo2 size={iconSize.sm} aria-hidden="true" />Undo</Button>
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

/** Actions bucketed by their group field, in order of first appearance. */
export function groupActions(actions: Action[], fallback = ''): [string, Action[]][] {
  const map = new Map<string, Action[]>()
  for (const a of actions) map.set(a.group ?? fallback, [...(map.get(a.group ?? fallback) ?? []), a])
  return Array.from(map)
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
let syncAttempts = 0

/** Sample actions used by every demo. They only wait and report: nothing is saved, exported or deleted. */
export const sampleActions: Action[] = [
  { id: 'save', label: 'Save', description: 'Keep the current draft', icon: <Save size={iconSize.md} aria-hidden="true" />, shortcut: 'mod+s', group: 'File', run: () => wait(800) },
  { id: 'duplicate', label: 'Duplicate', description: 'Make a copy of this document', icon: <Copy size={iconSize.md} aria-hidden="true" />, shortcut: 'd', group: 'File', run: () => wait(600) },
  { id: 'export', label: 'Export PDF', description: 'Download a copy to share', icon: <Download size={iconSize.md} aria-hidden="true" />, shortcut: 'mod+shift+e', group: 'File', run: () => wait(900) },
  { id: 'archive', label: 'Archive', description: 'Move out of active work', icon: <Archive size={iconSize.md} aria-hidden="true" />, shortcut: 'e', group: 'Manage', run: () => wait(600), undo: () => {} },
  {
    id: 'sync', label: 'Sync', description: 'Send changes to the shared drive', icon: <RefreshCw size={iconSize.md} aria-hidden="true" />, shortcut: 'r', group: 'Manage',
    run: async () => {
      await wait(700)
      syncAttempts += 1
      if (syncAttempts % 2 === 1) throw new Error('The sample server did not answer.')
    },
  },
  { id: 'publish', label: 'Publish', description: 'Needs an approval first', icon: <Send size={iconSize.md} aria-hidden="true" />, shortcut: 'mod+shift+p', group: 'Manage', disabled: true, run: () => wait(600) },
  {
    id: 'delete', label: 'Delete', description: 'Remove the document for everyone', icon: <Trash2 size={iconSize.md} aria-hidden="true" />, shortcut: 'mod+backspace', group: 'Danger zone', tone: 'danger',
    confirm: 'Delete this document? This is a sample, nothing is removed.', run: () => wait(700),
  },
]

export interface ActionSystemProps {
  /** The actions to show. The first safe one is the primary button, the rest are rows. */
  actions?: Action[]
  /** Heading of the surface. */
  title?: string
  /** One line under the heading. */
  note?: string
  /** Class on the root. */
  className?: string
}

const BUTTON_STATUS = { idle: 'idle', pending: 'loading', done: 'success', error: 'error' } as const

/** Declare actions once, then run them from buttons or keys with pending, done and error states, inline confirm and undo. */
export function ActionSystem({ actions = sampleActions, title = 'Document actions', note = 'Sample actions. Click one or press its shortcut. Nothing is saved.', className }: ActionSystemProps) {
  const uid = useId()
  const ctl = useActions(actions)
  /** The keyboard focused row, which holds the highlight over wherever the pointer rests. */
  const [lit, setLit] = useState<string | null>(null)
  const primary = actions.find((a) => a.tone !== 'danger' && !a.confirm)
  const rows = actions.filter((a) => a !== primary)
  const primaryState = primary ? ctl.stateOf(primary.id) : 'idle'
  const question = (a: Action) => (
    <AnimatePresence initial={false}>
      {ctl.confirming === a.id && (
        <ActionConfirm key={a.id} message={a.confirm} confirmLabel={a.label} tone={a.tone} onConfirm={() => void ctl.confirm()} onCancel={ctl.cancel} />
      )}
    </AnimatePresence>
  )
  return (
    <section className={cx(s.root, className)} aria-labelledby={`${uid}-title`}>
      <header className={s.head}>
        <div className={s.heading}>
          <h2 id={`${uid}-title`} className={s.title}>{title}</h2>
          <p className={s.note}>{note}</p>
        </div>
        {primary && (
          <Button
            type="button" className={s.primary} status={BUTTON_STATUS[primaryState]} successLabel="Done" disabled={primary.disabled} title={primary.description}
            aria-keyshortcuts={primary.shortcut} onClick={() => void ctl.run(primary.id)}
          >
            {primary.icon}
            {primary.label}
            {primary.shortcut && <ShortcutKeys shortcut={primary.shortcut} className={s.onAccent} />}
          </Button>
        )}
      </header>
      {rows.length > 0 && (
        <div className={s.list}>
          <GlideHighlight hover="button[data-row]:not(:disabled)" className={s.highlight} />
          {groupActions(rows).map(([name, items]) => (
            <div key={name} className={s.group} role={name ? 'group' : undefined} aria-label={name || undefined}>
              {items.map((a) => {
                const state = ctl.stateOf(a.id)
                return (
                  <div key={a.id} className={s.entry}>
                    <button
                      type="button" data-row="" className={cx(s.row, a.tone === 'danger' && s.danger)} data-state={state} data-highlighted={lit === a.id || undefined} disabled={a.disabled}
                      aria-busy={state === 'pending' || undefined} onClick={() => void ctl.run(a.id)}
                      onFocus={(e) => { let visible = false; try { visible = e.currentTarget.matches(':focus-visible') } catch { visible = false } setLit(visible ? a.id : null) }}
                      onBlur={() => setLit(null)}
                    >
                      <ActionStateIcon state={state} icon={a.icon} className={s.rowIcon} />
                      <span className={s.text}>
                        <span className={s.name}>{a.label}</span>
                        {a.description && <span className={s.description}>{a.description}</span>}
                      </span>
                      {a.shortcut && <ShortcutKeys shortcut={a.shortcut} className={s.rowKeys} />}
                    </button>
                    {question(a)}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {primary && question(primary)}
      <ActionStatusLine controller={ctl} placeholder="Choose an action, or press its keys." className={s.foot} />
    </section>
  )
}

/** A document's action panel. The actions are the shared samples and change nothing. */
export function ActionSystemDemo() {
  return <ActionSystem title="Q4 launch plan" note="Sample document. Nothing is saved, and Sync fails on its first try." />
}
