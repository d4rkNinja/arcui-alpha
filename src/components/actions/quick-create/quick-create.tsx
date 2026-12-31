'use client'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { ArrowLeft, Bell, Check, FileText, ListChecks, Plus, X } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { draw, shake, transitions } from '../../../design-system/motion/presets'
import { delay, iconSize, blur, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Button } from '../button/button'
import styles from './quick-create.module.css'

export type QuickCreateComposer = {
  /** Heading of the inline form. */
  title: string
  /** Hint inside the text field. */
  placeholder: string
  /** Uses a multi line field. Mod + Enter saves. */
  multiline?: boolean
  /** A short list of one choice only options listed under the field. */
  choices?: { label: string; options: string[] }
  /** Text of the save button. */
  submitLabel: string
  /** Read out after a successful save. */
  successLabel: string
  /** Shown when the field is empty on save. */
  emptyHint?: string
}
export type QuickCreateAction = {
  id: string
  label: string
  description?: string
  icon: ReactNode
  /** One letter that opens this action's form while the menu is open. */
  shortcut?: string
  composer: QuickCreateComposer
}
export type QuickCreateSubmission = { action: string; text: string; choice?: string }
export type QuickCreateProps = {
  /** Entries offered in the menu. Task, note and reminder when omitted. */
  actions?: QuickCreateAction[]
  /** Accessible name of the trigger, its visible text as a button, and the heading of the menu. */
  label?: string
  /** Receives the entry. Return a promise to hold the saving state. A rejection keeps the draft and shows an error. */
  onSubmit?: (submission: QuickCreateSubmission) => void | Promise<unknown>
  /** Shorthand called with the action id and the text after a successful save. */
  onCreate?: (type: string, title: string) => void
  /** Which edge the trigger sits on. The surface grows away from that edge. */
  corner?: 'end' | 'start'
  /** Whether the surface grows down from the trigger or up from it, for a trigger at the bottom of a screen. */
  direction?: 'down' | 'up'
  /** A labelled button, or a round floating button that shows only the plus. */
  variant?: 'button' | 'fab'
  /** Milliseconds the confirmation stays before the trigger comes back. */
  resetAfter?: number
  /** Extra class on the root, for example to place it in a header. */
  className?: string
}

export const quickCreateActions: QuickCreateAction[] = [
  { id: 'task', label: 'Task', description: 'Add it to your list', icon: <ListChecks size={iconSize.lg} strokeWidth={1.75} aria-hidden="true" />, shortcut: 't', composer: { title: 'New task', placeholder: 'What needs doing?', choices: { label: 'Due', options: ['Today', 'Tomorrow', 'Next week'] }, submitLabel: 'Add task', successLabel: 'Task added', emptyHint: 'Name the task first' } },
  { id: 'note', label: 'Note', description: 'Keep a thought for later', icon: <FileText size={iconSize.lg} strokeWidth={1.75} aria-hidden="true" />, shortcut: 'n', composer: { title: 'New note', placeholder: 'Write the note', multiline: true, submitLabel: 'Save note', successLabel: 'Note saved', emptyHint: 'Write the note first' } },
  { id: 'reminder', label: 'Reminder', description: 'Get a nudge at a set time', icon: <Bell size={iconSize.lg} strokeWidth={1.75} aria-hidden="true" />, shortcut: 'r', composer: { title: 'New reminder', placeholder: 'Remind me to', choices: { label: 'When', options: ['In 1 hour', 'This evening', 'Tomorrow'] }, submitLabel: 'Set reminder', successLabel: 'Reminder set', emptyHint: 'Say what to remind you of' } },
]

type Phase = 'closed' | 'menu' | 'compose' | 'done'

/** Reports its size while it is the current face, so the surface can spring to fit it. */
function Face({ current, onSize, className, children }: { current: boolean; onSize: (w: number, h: number) => void; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || !current) return
    const report = () => onSize(el.offsetWidth, el.offsetHeight)
    report()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(report)
    ro.observe(el)
    return () => ro.disconnect()
  }, [current, onSize])
  const hidden = reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, filter: `blur(${blur.subtle}px)` }
  return (
    <motion.div ref={ref} className={cx(styles.face, className)} initial={hidden} animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={{ ...hidden, transition: transitions.instant }} // The words arrive as the surface starts to move. Waiting longer leaves an empty box on screen.
      transition={reduced ? transitions.instant : { ...transitions.press, delay: delay.follow }}>
      {children}
    </motion.div>
  )
}

/** A create button that grows into a short menu, then into an inline form, and folds back with a check once the entry is saved. */
export function QuickCreate({ actions = quickCreateActions, label = 'Create', onSubmit, onCreate, corner = 'end', direction = 'down', variant = 'button', resetAfter = 1600, className }: QuickCreateProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const alive = useRef(true)
  const refocusTrigger = useRef(false)
  const [phase, setPhase] = useState<Phase>('closed')
  const [activeId, setActiveId] = useState(actions[0]?.id ?? '')
  const [drafts, setDrafts] = useState<Record<string, { text: string; choice: string }>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState(false)
  /** Shakes the field in place. Remounting it would drop the caret. */
  const wobble = useAnimationControls()
  const [okLabel, setOkLabel] = useState('')
  const [hot, setHot] = useState(-1)
  /** Null until measured, so the first paint takes the trigger's own size. */
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [rest, setRest] = useState<{ w: number; h: number } | null>(null)
  /** The surface springs only after a press, so the trigger never grows in on first paint. */
  const [used, setUsed] = useState(false)
  const action = actions.find((a) => a.id === activeId) ?? actions[0]
  const draft = drafts[action?.id ?? ''] ?? { text: '', choice: action?.composer.choices?.options[0] ?? '' }

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const onSize = useCallback((w: number, h: number) => setSize((s) => (s && s.w === w && s.h === h ? s : { w, h })), [])
  const onRest = useCallback((w: number, h: number) => {
    setSize((s) => (s && s.w === w && s.h === h ? s : { w, h }))
    setRest((s) => (s && s.w === w && s.h === h ? s : { w, h }))
  }, [])

  const close = (restoreFocus = true) => { refocusTrigger.current = restoreFocus; setPhase('closed'); setBusy(false); setError(''); setInvalid(false); setSize(rest) }
  const openMenu = () => { setUsed(true); setPhase('menu'); setHot(0) }
  const back = () => { if (!busy) { setPhase('menu'); setHot(0) } }
  const compose = (id: string) => { setActiveId(id); setInvalid(false); setError(''); setPhase('compose') }

  useEffect(() => {
    if (phase === 'closed' && refocusTrigger.current) { refocusTrigger.current = false; trigger.current?.focus() }
    if (phase === 'menu') menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus({ preventScroll: true })
    if (phase === 'compose') field.current?.focus({ preventScroll: true })
  }, [phase, activeId])
  useEffect(() => {
    if (phase !== 'menu' && phase !== 'compose') return
    const away = (e: PointerEvent) => { if (!busy && root.current && !root.current.contains(e.target as Node)) close(false) }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, busy])

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])
    const at = items.indexOf(document.activeElement as HTMLElement)
    const go = (i: number) => { e.preventDefault(); items[(i + items.length) % items.length]?.focus() }
    if (e.key === 'ArrowDown') go(at + 1)
    else if (e.key === 'ArrowUp') go(at - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(items.length - 1)
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const hit = actions.find((a) => a.shortcut?.toLowerCase() === e.key.toLowerCase())
      if (hit) { e.preventDefault(); compose(hit.id) }
    }
  }
  /** Escape steps back one view: the form returns to the menu, the menu closes. */
  const onEscape = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Escape' || (phase !== 'menu' && phase !== 'compose')) return
    e.preventDefault()
    e.stopPropagation()
    if (phase === 'compose') back()
    else close()
  }

  const setDraft = (patch: Partial<{ text: string; choice: string }>) => { setDrafts((d) => ({ ...d, [action.id]: { ...draft, ...patch } })); setInvalid(false); setError('') }
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy || !action) return
    const text = draft.text.trim()
    if (!text) { setInvalid(true); if (!reduced) void wobble.start({ ...shake.animate, transition: shake.transition }); field.current?.focus(); return }
    setBusy(true); setError('')
    try {
      await onSubmit?.({ action: action.id, text, choice: action.composer.choices ? draft.choice : undefined })
      onCreate?.(action.id, text)
      if (!alive.current) return
      setBusy(false); setOkLabel(action.composer.successLabel)
      setDrafts((d) => ({ ...d, [action.id]: { text: '', choice: draft.choice } }))
      refocusTrigger.current = Boolean(root.current?.contains(document.activeElement))
      setPhase('done')
      later(() => { setPhase('closed'); setOkLabel(''); setSize(null) }, resetAfter)
    } catch {
      if (alive.current) { setBusy(false); if (!reduced) void wobble.start({ ...shake.animate, transition: shake.transition }); setError('Not saved. Your draft is kept.'); field.current?.focus() }
    }
  }
  const onFieldKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' && action?.composer.multiline && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit() }
  }

  const faceKey = phase === 'compose' ? `compose-${activeId}` : phase
  const hintId = `${uid}-hint`
  const fab = variant === 'fab'
  const open = phase === 'menu' || phase === 'compose'
  const closeButton = (
    <Button type="button" variant="ghost" size="sm" iconOnly className={styles.headButton} aria-label="Close" onClick={() => close()} disabled={busy}>
      <X size={iconSize.md} aria-hidden="true" />
    </Button>
  )

  return (
    <div ref={root} className={cx(styles.root, className)} data-house="" data-corner={corner} data-direction={direction} data-variant={variant} style={rest ? { width: rest.w, height: rest.h } : undefined} onKeyDown={onEscape}>
      <motion.div className={styles.surface} data-phase={phase}
        initial={false} animate={size ? { width: size.w, height: size.h } : { width: 'auto', height: 'auto' }} transition={reduced || !used ? { duration: 0 } : spring.morph}>
        {/* Keeps the surface the trigger's size before the first measurement. */}
        {!size && <span className={styles.ghost} aria-hidden="true">{fab ? null : label}</span>}
        <AnimatePresence initial={false}>
          {phase === 'closed' && (
            <Face key="closed" current onSize={onRest}>
              <Button ref={trigger} type="button" className={styles.trigger} iconOnly={fab} aria-label={fab ? label : undefined} aria-haspopup="menu" aria-expanded={open} onClick={openMenu}>
                <Plus size={fab ? iconSize.xl : iconSize.md} aria-hidden="true" />
                {!fab && <span>{label}</span>}
              </Button>
            </Face>
          )}
          {phase === 'menu' && (
            <Face key={faceKey} current onSize={onSize} className={styles.panel}>
              <div className={styles.panelHead}>
                <p id={`${uid}-title`} className={styles.panelTitle}>{label}</p>
                {closeButton}
              </div>
              <div ref={menu} role="menu" aria-labelledby={`${uid}-title`} className={styles.items} onKeyDown={onMenuKey}>
                <GlideHighlight className={styles.highlight} />
                {actions.map((a, i) => (
                  <button key={a.id} type="button" role="menuitem" className={styles.item} aria-keyshortcuts={a.shortcut} tabIndex={i === 0 ? 0 : -1} data-highlighted={hot === i || undefined}
                    onPointerEnter={() => setHot(i)} onFocus={() => setHot(i)} onClick={() => compose(a.id)}>
                    <span className={styles.itemIcon}>{a.icon}</span>
                    <span className={styles.itemText}><span className={styles.itemName}>{a.label}</span>{a.description && <span className={styles.itemHint}>{a.description}</span>}</span>
                    {a.shortcut && <kbd className={styles.kbd} aria-hidden="true">{a.shortcut.toUpperCase()}</kbd>}
                  </button>
                ))}
              </div>
            </Face>
          )}
          {phase === 'compose' && action && (
            <Face key={faceKey} current onSize={onSize} className={cx(styles.panel, styles.wide)}>
              <form className={styles.form} onSubmit={submit} aria-busy={busy || undefined} aria-label={action.composer.title} noValidate>
                <div className={styles.panelHead} data-back="">
                  <Button type="button" variant="ghost" size="sm" iconOnly className={styles.headButton} aria-label="Back to the list" onClick={back}><ArrowLeft size={iconSize.md} aria-hidden="true" /></Button>
                  <h3 className={styles.panelTitle}>{action.composer.title}</h3>
                  {closeButton}
                </div>
                <div className={styles.formBody}>
                  <motion.div animate={wobble}>
                    {action.composer.multiline ? (
                      <textarea ref={field} className={styles.field} rows={3} placeholder={action.composer.placeholder} aria-label={action.composer.title} aria-invalid={invalid || undefined} aria-describedby={hintId} value={draft.text} onChange={(e) => setDraft({ text: e.target.value })} onKeyDown={onFieldKey} />
                    ) : (
                      <input ref={field} className={styles.field} type="text" autoComplete="off" placeholder={action.composer.placeholder} aria-label={action.composer.title} aria-invalid={invalid || undefined} aria-describedby={hintId} value={draft.text} onChange={(e) => setDraft({ text: e.target.value })} onKeyDown={onFieldKey} />
                    )}
                  </motion.div>
                  {action.composer.choices && (
                    <div className={styles.choices}>
                      <span className={styles.legend} aria-hidden="true">{action.composer.choices.label}</span>
                      <SegmentedControl fullWidth label={action.composer.choices.label} options={action.composer.choices.options.map((o) => ({ value: o, label: o }))} value={draft.choice} onValueChange={(choice) => setDraft({ choice })} />
                    </div>
                  )}
                  <p id={hintId} className={styles.message} data-bad={invalid || error ? '' : undefined} role={invalid || error ? 'alert' : undefined}>{error || (invalid ? action.composer.emptyHint ?? 'Write something first' : '')}</p>
                  <Button type="submit" className={styles.submit} loading={busy}>{action.composer.submitLabel}</Button>
                </div>
              </form>
            </Face>
          )}
          {phase === 'done' && (
            <Face key="done" current onSize={onSize}>
              <span className={styles.check} aria-hidden="true">
                <svg viewBox="0 0 24 24" width={fab ? iconSize.xl : iconSize.md} height={fab ? iconSize.xl : iconSize.md} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><motion.path d="M5 12.5l4.5 4.5L19 7.5" {...(reduced ? {} : draw)} /></svg>
                {!fab && <span>{okLabel || 'Saved'}</span>}
              </span>
            </Face>
          )}
        </AnimatePresence>
      </motion.div>
      <span className={styles.sr} role="status">{okLabel}</span>
    </div>
  )
}

/* ---------- demo ---------- */
type Entry = { id: number; label: string; kind: 'task' | 'note' | 'reminder'; meta: string; done?: boolean }
const start: Entry[] = [
  { id: 1, label: 'Review the pricing page', kind: 'task', meta: 'Today' },
  { id: 2, label: 'Call with Priya', kind: 'reminder', meta: '4:30 PM' },
  { id: 3, label: 'Send release notes', kind: 'task', meta: 'Tomorrow', done: true },
  { id: 4, label: 'Lead with the free plan', kind: 'note', meta: 'Note' },
]

/** A short day list with the floating create button in its corner, and a switch that makes saving fail. */
export function QuickCreateDemo() {
  const reduced = useReducedMotion()
  const [items, setItems] = useState(start)
  const [result, setResult] = useState('success')
  const nextId = useRef(start.length + 1)
  const open = items.filter((i) => i.kind === 'task' && !i.done).length
  const add = async (s: QuickCreateSubmission) => {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 700))
    if (result === 'failure') throw new Error('Simulated failure')
    const kind = s.action === 'note' ? 'note' : s.action === 'reminder' ? 'reminder' : 'task'
    const entry: Entry = { id: nextId.current++, label: s.text, kind, meta: s.choice ?? 'Note' }
    setItems((list) => [entry, ...list].slice(0, 5))
  }
  return (
    <div className={styles.demo}>
      <section className={styles.board} data-house="" aria-label="Today">
        <header className={styles.boardHead}>
          <h3 className={styles.boardTitle}>Today</h3>
          <span className={styles.boardCount}><AnimatedCounter value={open} /> open {open === 1 ? 'task' : 'tasks'}</span>
        </header>
        <ul className={styles.list}>
          <AnimatePresence initial={false}>
            {items.map((it) => (
              <motion.li key={it.id} className={styles.entry} layout={reduced ? false : 'position'} initial={reduced ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={transitions.layout}>
                {it.kind === 'task' ? (
                  <button type="button" className={styles.tick} aria-pressed={!!it.done} aria-label={`Done: ${it.label}`} onClick={() => setItems((l) => l.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}>
                    <span><Check size={iconSize.sm} aria-hidden="true" /></span>
                  </button>
                ) : (
                  <span className={styles.kind} role="img" aria-label={it.kind === 'note' ? 'Note' : 'Reminder'}>{it.kind === 'note' ? <FileText size={iconSize.lg} aria-hidden="true" /> : <Bell size={iconSize.lg} aria-hidden="true" />}</span>
                )}
                <span className={styles.entryLabel} data-done={it.done || undefined}>{it.label}</span>
                <span className={styles.entryMeta}>{it.kind === 'note' ? '' : it.meta}</span>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <div className={styles.corner}>
          <QuickCreate variant="fab" direction="up" onSubmit={add} />
        </div>
      </section>
      <SegmentedControl label="Simulated save" options={[{ value: 'success', label: 'Saves' }, { value: 'failure', label: 'Fails' }]} value={result} onValueChange={setResult} />
    </div>
  )
}
