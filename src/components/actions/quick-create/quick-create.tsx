'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Bell, Check, ClipboardList, Plus, CheckSquare } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { draw, shake, transitions } from '../../../design-system/motion/presets'
import { blur, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import styles from './quick-create.module.css'

export type QuickCreateComposer = {
  /** Title of the inline form. */
  title: string
  /** Placeholder of the text field. */
  placeholder: string
  /** Uses a multi line field. Mod + Enter submits. */
  multiline?: boolean
  /** A small radio group shown under the field. */
  choices?: { label: string; options: string[] }
  /** Text of the submit button. */
  submitLabel: string
  /** Announced after a successful submit. */
  successLabel: string
  /** Shown when the field is empty on submit. */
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
  /** Actions in the menu. Task, reminder and note when omitted. */
  actions?: QuickCreateAction[]
  /** Accessible name of the button and the title of the menu. */
  label?: string
  /** Receives the submission. Return a promise to hold the sending state. A rejection keeps the draft and shows an error. */
  onSubmit?: (submission: QuickCreateSubmission) => void | Promise<unknown>
  /** Shorthand called with the action id and the text after a successful submit. */
  onCreate?: (type: string, title: string) => void
  /** Which bottom corner the button sits in. The surface grows away from it. */
  corner?: 'end' | 'start'
  /** Milliseconds the check stays before the button returns to its plus. */
  resetAfter?: number
  /** Extra class on the root, for example to position it fixed. */
  className?: string
}

export const quickCreateActions: QuickCreateAction[] = [
  { id: 'task', label: 'New task', description: 'Add to your list', icon: <CheckSquare size={18} strokeWidth={1.75} aria-hidden="true" />, shortcut: 't', composer: { title: 'New task', placeholder: 'What needs doing?', choices: { label: 'Due', options: ['Today', 'Tomorrow', 'Next week'] }, submitLabel: 'Add', successLabel: 'Task added', emptyHint: 'Write the task first' } },
  { id: 'reminder', label: 'New reminder', description: 'Get a nudge later', icon: <Bell size={18} strokeWidth={1.75} aria-hidden="true" />, shortcut: 'r', composer: { title: 'New reminder', placeholder: 'Remind me to', choices: { label: 'When', options: ['In 1 hour', 'Tonight', 'Tomorrow'] }, submitLabel: 'Set', successLabel: 'Reminder set', emptyHint: 'Say what to remember' } },
  { id: 'note', label: 'New note', description: 'Capture a thought', icon: <ClipboardList size={18} strokeWidth={1.75} aria-hidden="true" />, shortcut: 'n', composer: { title: 'New note', placeholder: 'Write a note', multiline: true, submitLabel: 'Save', successLabel: 'Note saved', emptyHint: 'Write something first' } },
]

type Phase = 'closed' | 'menu' | 'compose' | 'done'
const FAB = 56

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
  const hidden = reduced ? { opacity: 0 } : { opacity: 0, scale: 0.94, filter: `blur(${blur.subtle}px)` }
  return (
    <motion.div ref={ref} className={cx(styles.face, className)} initial={hidden} animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={hidden} transition={transitions.press}>
      {children}
    </motion.div>
  )
}

/** A floating button that opens a quick action menu, switches to an inline composer and folds back with a check on success. */
export function QuickCreate({ actions = quickCreateActions, label = 'Create', onSubmit, onCreate, corner = 'end', resetAfter = 1600, className }: QuickCreateProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const root = useRef<HTMLDivElement>(null)
  const fab = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
  const alive = useRef(true)
  const refocusFab = useRef(false)
  const [phase, setPhase] = useState<Phase>('closed')
  const [activeId, setActiveId] = useState(actions[0]?.id ?? '')
  const [drafts, setDrafts] = useState<Record<string, { text: string; choice: string }>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [invalid, setInvalid] = useState(false)
  const [shakes, setShakes] = useState(0)
  const [okLabel, setOkLabel] = useState('')
  const [hot, setHot] = useState(-1)
  const [size, setSize] = useState({ w: FAB, h: FAB })
  const action = actions.find((a) => a.id === activeId) ?? actions[0]
  const draft = drafts[action?.id ?? ''] ?? { text: '', choice: action?.composer.choices?.options[0] ?? '' }

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const onSize = useCallback((w: number, h: number) => setSize((s) => (s.w === w && s.h === h ? s : { w, h })), [])

  const close = (restoreFocus = true) => { refocusFab.current = restoreFocus; setPhase('closed'); setBusy(false); setError(''); setInvalid(false); setSize({ w: FAB, h: FAB }) }
  const openMenu = () => { setPhase('menu'); setHot(0) }
  const compose = (id: string) => { setActiveId(id); setInvalid(false); setError(''); setPhase('compose') }

  useEffect(() => {
    if (phase === 'closed' && refocusFab.current) { refocusFab.current = false; fab.current?.focus() }
    if (phase === 'menu') menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    if (phase === 'compose') field.current?.focus()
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
    else if (e.key === 'Escape') { e.preventDefault(); close() }
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) {
      const hit = actions.find((a) => a.shortcut?.toLowerCase() === e.key.toLowerCase())
      if (hit) { e.preventDefault(); compose(hit.id) }
    }
  }

  const setDraft = (patch: Partial<{ text: string; choice: string }>) => { setDrafts((d) => ({ ...d, [action.id]: { ...draft, ...patch } })); setInvalid(false); setError('') }
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy || !action) return
    const text = draft.text.trim()
    if (!text) { setInvalid(true); setShakes((n) => n + 1); field.current?.focus(); return }
    setBusy(true); setError('')
    try {
      await onSubmit?.({ action: action.id, text, choice: action.composer.choices ? draft.choice : undefined })
      onCreate?.(action.id, text)
      if (!alive.current) return
      setBusy(false); setOkLabel(action.composer.successLabel)
      setDrafts((d) => ({ ...d, [action.id]: { text: '', choice: draft.choice } }))
      setPhase('done'); setSize({ w: FAB, h: FAB })
      later(() => { setPhase('closed'); setOkLabel('') }, resetAfter)
    } catch {
      if (alive.current) { setBusy(false); setError('Could not save. Your draft is kept, try again.') }
    }
  }
  const onFieldKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); if (!busy) { setPhase('menu'); setHot(0) } }
    else if (e.key === 'Enter' && action?.composer.multiline && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit() }
  }

  const faceKey = phase === 'compose' ? `compose-${activeId}` : phase
  const radius = phase === 'closed' || phase === 'done' ? FAB / 2 : 24
  const side = corner === 'end' ? { right: 0 } : { left: 0 }
  const hintId = `${uid}-hint`

  return (
    <div ref={root} className={cx(styles.root, className)} data-corner={corner}>
      <motion.div className={styles.surface} data-phase={phase} style={side}
        initial={false} animate={{ width: size.w, height: size.h, borderRadius: radius }} transition={reduced ? transitions.instant : spring.morph}>
        <AnimatePresence initial={false}>
          {phase === 'closed' && (
            <Face key="closed" current onSize={onSize}>
              <button ref={fab} type="button" className={styles.fab} aria-haspopup="menu" aria-expanded={false} aria-label={label} onClick={openMenu}>
                <motion.span className={styles.plus} initial={reduced ? false : { rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} transition={transitions.press}><Plus size={24} strokeWidth={1.75} aria-hidden="true" /></motion.span>
              </button>
            </Face>
          )}
          {phase === 'menu' && (
            <Face key={faceKey} current onSize={onSize} className={styles.menuFace}>
              <div ref={menu} role="menu" aria-labelledby={`${uid}-title`} className={styles.menu} onKeyDown={onMenuKey}>
                <p id={`${uid}-title`} className={styles.menuTitle}>{label}</p>
                {actions.map((a, i) => (
                  <button key={a.id} type="button" role="menuitem" className={styles.item} aria-keyshortcuts={a.shortcut} tabIndex={i === 0 ? 0 : -1}
                    onPointerEnter={() => setHot(i)} onFocus={() => setHot(i)} onClick={() => compose(a.id)}>
                    {hot === i && <motion.span className={styles.hot} layoutId={reduced ? undefined : `${uid}-hot`} transition={spring.snappy} aria-hidden="true" />}
                    <span className={styles.itemIcon}>{a.icon}</span>
                    <span className={styles.itemText}><span className={styles.itemLabel}>{a.label}</span>{a.description && <span className={styles.itemHint}>{a.description}</span>}</span>
                    {a.shortcut && <kbd className={styles.kbd} aria-hidden="true">{a.shortcut.toUpperCase()}</kbd>}
                  </button>
                ))}
              </div>
            </Face>
          )}
          {phase === 'compose' && action && (
            <Face key={faceKey} current onSize={onSize} className={styles.composeFace}>
              <form className={styles.form} onSubmit={submit} aria-busy={busy || undefined} aria-label={action.composer.title} noValidate>
                <div className={styles.formHead}>
                  <button type="button" className={styles.back} aria-label="Back to actions" onClick={() => { if (!busy) { setPhase('menu'); setHot(0) } }}><ArrowLeft size={16} aria-hidden="true" /></button>
                  <h3 className={styles.formTitle}>{action.composer.title}</h3>
                </div>
                <motion.div key={shakes} animate={shakes && !reduced ? shake.animate : undefined} transition={shake.transition}>
                  {action.composer.multiline ? (
                    <textarea ref={field} className={styles.field} rows={3} placeholder={action.composer.placeholder} aria-label={action.composer.title} aria-invalid={invalid || undefined} aria-describedby={hintId} value={draft.text} onChange={(e) => setDraft({ text: e.target.value })} onKeyDown={onFieldKey} />
                  ) : (
                    <input ref={field} className={styles.field} type="text" placeholder={action.composer.placeholder} aria-label={action.composer.title} aria-invalid={invalid || undefined} aria-describedby={hintId} value={draft.text} onChange={(e) => setDraft({ text: e.target.value })} onKeyDown={onFieldKey} />
                  )}
                </motion.div>
                {action.composer.choices && (
                  <fieldset className={styles.choices}>
                    <legend className={styles.legend}>{action.composer.choices.label}</legend>
                    {action.composer.choices.options.map((o) => (
                      <label key={o} className={styles.choice}>
                        <input type="radio" name={`${uid}-choice`} value={o} checked={draft.choice === o} onChange={() => setDraft({ choice: o })} onKeyDown={onFieldKey} />
                        <span>{o}</span>
                      </label>
                    ))}
                  </fieldset>
                )}
                <div className={styles.formFoot}>
                  <p id={hintId} className={styles.message} data-bad={invalid || error ? '' : undefined} role={invalid || error ? 'alert' : undefined}>{error || (invalid ? action.composer.emptyHint ?? 'Write something first' : action.composer.multiline ? 'Cmd or Ctrl and Enter to save' : '')}</p>
                  <button type="submit" className={styles.submit} disabled={busy}>
                    {busy ? <span className={styles.spin} aria-hidden="true" /> : null}
                    <span>{action.composer.submitLabel}</span>
                  </button>
                </div>
              </form>
            </Face>
          )}
          {phase === 'done' && (
            <Face key="done" current onSize={onSize}>
              <span className={styles.check} aria-hidden="true">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><motion.path d="M5 12.5l4.5 4.5L19 7.5" {...(reduced ? {} : draw)} /></svg>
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
type Entry = { id: string; label: string; kind: 'task' | 'reminder' | 'note'; meta?: string; done?: boolean }
const start: Entry[] = [
  { id: 'e1', label: 'Review onboarding', kind: 'task', meta: 'Today' },
  { id: 'e2', label: 'Call Andre', kind: 'reminder', meta: '4:30 PM' },
  { id: 'e3', label: 'Send launch notes', kind: 'task', meta: 'Tomorrow', done: true },
  { id: 'e4', label: 'Lead with the free plan', kind: 'note' },
]

/** A small task list with the button in its corner and a switch to simulate a failed save. */
export function QuickCreateDemo() {
  const reduced = useReducedMotion()
  const [items, setItems] = useState(start)
  const [outcome, setOutcome] = useState('success')
  const open = items.filter((i) => i.kind === 'task' && !i.done).length
  const add = async (s: QuickCreateSubmission) => {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 600))
    if (outcome === 'failure') throw new Error('Simulated failure')
    setItems((list) => [{ id: `n${list.length + 1}${s.text.length}`, label: s.text, kind: s.action === 'reminder' ? 'reminder' : s.action === 'note' ? 'note' : 'task', meta: s.choice }, ...list])
  }
  return (
    <div className={styles.demo}>
      <section className={styles.board} aria-label="Today">
        <header className={styles.boardHead}><h3 className={styles.boardTitle}>Today</h3><span className={styles.boardCount} aria-live="polite">{open} open {open === 1 ? 'task' : 'tasks'}</span></header>
        <ul className={styles.list}>
          <AnimatePresence initial={false}>
            {items.map((it) => (
              <motion.li key={it.id} className={styles.entry} layout={reduced ? false : 'position'} initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={transitions.layout}>
                {it.kind === 'task' ? (
                  <button type="button" className={styles.tick} role="checkbox" aria-checked={!!it.done} aria-label={it.label} data-on={it.done || undefined} onClick={() => setItems((l) => l.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}>
                    {it.done ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : null}
                  </button>
                ) : (
                  <span className={styles.kind} aria-hidden="true">{it.kind === 'reminder' ? <Bell size={16} strokeWidth={1.75} /> : <ClipboardList size={16} strokeWidth={1.75} />}</span>
                )}
                <span className={styles.entryLabel} data-done={it.done || undefined}>{it.label}</span>
                {it.meta && <span className={styles.entryMeta}>{it.meta}</span>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        <div className={styles.corner}><QuickCreate onSubmit={add} /></div>
      </section>
      <SegmentedControl label="Simulate" value={outcome} onValueChange={setOutcome} options={[{ value: 'success', label: 'Success' }, { value: 'failure', label: 'Failure' }]} />
    </div>
  )
}
