'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, Pencil, Plus, Waves, Wind } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { draw, shake, transitions } from '../../../design-system/motion/presets'
import { iconSize, blur, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Checkbox } from '../../inputs/checkbox/checkbox'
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
  /** Entries offered in the menu. Tide reading, storm alert and field note when omitted. */
  actions?: QuickCreateAction[]
  /** Visible text and accessible name of the trigger, and the heading of the menu. */
  label?: string
  /** Receives the entry. Return a promise to hold the saving state. A rejection keeps the draft and shows an error. */
  onSubmit?: (submission: QuickCreateSubmission) => void | Promise<unknown>
  /** Shorthand called with the action id and the text after a successful save. */
  onCreate?: (type: string, title: string) => void
  /** Which edge the trigger sits on. The surface opens downward from that edge. */
  corner?: 'end' | 'start'
  /** Milliseconds the confirmation stays before the trigger comes back. */
  resetAfter?: number
  /** Extra class on the root, for example to place it in a header. */
  className?: string
}

export const quickCreateActions: QuickCreateAction[] = [
  { id: 'reading', label: 'Log tide reading', description: 'Height in metres at one gauge', icon: <Waves size={iconSize.lg} strokeWidth={1.75} aria-hidden="true" />, shortcut: 'l', composer: { title: 'Tide reading', placeholder: 'Height in metres, for example 2.4', choices: { label: 'Gauge', options: ['Skerry pier', 'North jetty', 'Outer buoy'] }, submitLabel: 'Log reading', successLabel: 'Reading logged', emptyHint: 'Enter a height first' } },
  { id: 'alert', label: 'Set storm alert', description: 'Warn the crew at a wind threshold', icon: <Wind size={iconSize.lg} strokeWidth={1.75} aria-hidden="true" />, shortcut: 'a', composer: { title: 'Storm alert', placeholder: 'Gust speed that triggers it, in knots', choices: { label: 'Notify', options: ['Duty crew', 'All staff', 'Harbour office'] }, submitLabel: 'Set alert', successLabel: 'Alert set', emptyHint: 'Enter a threshold first' } },
  { id: 'note', label: 'Add field note', description: 'What you saw along the shore', icon: <Pencil size={iconSize.lg} strokeWidth={1.75} aria-hidden="true" />, shortcut: 'n', composer: { title: 'Field note', placeholder: 'What did you see at the waterline?', multiline: true, submitLabel: 'Save note', successLabel: 'Note saved', emptyHint: 'Write the note first' } },
]

type Phase = 'closed' | 'menu' | 'compose' | 'done'
/** The trigger's size before it is measured. */
const REST = { w: 136, h: 40 }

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
    <motion.div ref={ref} className={cx(styles.face, className)} initial={hidden} animate={reduced ? { opacity: 1 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }} exit={hidden} transition={transitions.press}>
      {children}
    </motion.div>
  )
}

/** A labelled trigger that opens a short entry menu, turns into an inline form below it and folds back with a check once the entry is saved. */
export function QuickCreate({ actions = quickCreateActions, label = 'Log entry', onSubmit, onCreate, corner = 'end', resetAfter = 1600, className }: QuickCreateProps) {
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
  const [shakes, setShakes] = useState(0)
  const [okLabel, setOkLabel] = useState('')
  const [hot, setHot] = useState(-1)
  const [size, setSize] = useState(REST)
  const [rest, setRest] = useState(REST)
  const action = actions.find((a) => a.id === activeId) ?? actions[0]
  const draft = drafts[action?.id ?? ''] ?? { text: '', choice: action?.composer.choices?.options[0] ?? '' }

  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const onSize = useCallback((w: number, h: number) => setSize((s) => (s.w === w && s.h === h ? s : { w, h })), [])
  const onRest = useCallback((w: number, h: number) => {
    setSize((s) => (s.w === w && s.h === h ? s : { w, h }))
    setRest((s) => (s.w === w && s.h === h ? s : { w, h }))
  }, [])

  const close = (restoreFocus = true) => { refocusTrigger.current = restoreFocus; setPhase('closed'); setBusy(false); setError(''); setInvalid(false); setSize(rest) }
  const openMenu = () => { setPhase('menu'); setHot(0) }
  const compose = (id: string) => { setActiveId(id); setInvalid(false); setError(''); setPhase('compose') }

  useEffect(() => {
    if (phase === 'closed' && refocusTrigger.current) { refocusTrigger.current = false; trigger.current?.focus() }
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
      setPhase('done')
      later(() => { setPhase('closed'); setOkLabel('') }, resetAfter)
    } catch {
      if (alive.current) { setBusy(false); setError('The entry was not saved. Your draft is kept, try again.') }
    }
  }
  const onFieldKey = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); if (!busy) { setPhase('menu'); setHot(0) } }
    else if (e.key === 'Enter' && action?.composer.multiline && (e.metaKey || e.ctrlKey)) { e.preventDefault(); void submit() }
  }

  const faceKey = phase === 'compose' ? `compose-${activeId}` : phase
  const hintId = `${uid}-hint`

  return (
    <div ref={root} className={cx(styles.root, className)} data-house="" data-corner={corner} style={{ width: rest.w, height: rest.h }}>
      <motion.div className={styles.surface} data-phase={phase}
        initial={false} animate={{ width: size.w, height: size.h }} transition={reduced ? transitions.instant : spring.morph}>
        <AnimatePresence initial={false}>
          {phase === 'closed' && (
            <Face key="closed" current onSize={onRest}>
              <Button ref={trigger} type="button" className={styles.trigger} aria-haspopup="menu" aria-expanded={false} onClick={openMenu}>
                <Plus size={iconSize.md} aria-hidden="true" />
                <span>{label}</span>
              </Button>
            </Face>
          )}
          {phase === 'menu' && (
            <Face key={faceKey} current onSize={onSize} className={styles.menuFace}>
              <div ref={menu} role="menu" aria-labelledby={`${uid}-title`} className={styles.menu} onKeyDown={onMenuKey}>
                <p id={`${uid}-title`} className={styles.menuTitle}>{label}</p>
                <div className={styles.items}>
                  <GlideHighlight className={styles.highlight} />
                  {actions.map((a, i) => (
                    <button key={a.id} type="button" role="menuitem" className={styles.item} aria-keyshortcuts={a.shortcut} tabIndex={i === 0 ? 0 : -1} data-highlighted={hot === i || undefined}
                      onPointerEnter={() => setHot(i)} onFocus={() => setHot(i)} onClick={() => compose(a.id)}>
                      <span className={styles.itemIcon}>{a.icon}</span>
                      <span className={styles.itemText}><span>{a.label}</span>{a.description && <span className={styles.itemHint}>{a.description}</span>}</span>
                      {a.shortcut && <kbd className={styles.kbd} aria-hidden="true">{a.shortcut.toUpperCase()}</kbd>}
                    </button>
                  ))}
                </div>
              </div>
            </Face>
          )}
          {phase === 'compose' && action && (
            <Face key={faceKey} current onSize={onSize} className={styles.composeFace}>
              <form className={styles.form} onSubmit={submit} aria-busy={busy || undefined} aria-label={action.composer.title} noValidate>
                <div className={styles.formHead}>
                  <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Back to the entry list" onClick={() => { if (!busy) { setPhase('menu'); setHot(0) } }}><ArrowLeft size={iconSize.md} aria-hidden="true" /></Button>
                  <h3 className={styles.formTitle}>{action.composer.title}</h3>
                </div>
                <div className={styles.formBody}>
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
                      <div className={styles.track}>
                        <ElasticIndicator selector="[data-active]" className={styles.pill} />
                        {action.composer.choices.options.map((o) => (
                          <label key={o} className={styles.choice} data-active={draft.choice === o || undefined}>
                            <input type="radio" name={`${uid}-choice`} value={o} checked={draft.choice === o} onChange={() => setDraft({ choice: o })} onKeyDown={onFieldKey} />
                            <span>{o}</span>
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  )}
                </div>
                <div className={styles.formFoot}>
                  <p id={hintId} className={styles.message} data-bad={invalid || error ? '' : undefined} role={invalid || error ? 'alert' : undefined}>{error || (invalid ? action.composer.emptyHint ?? 'Write something first' : action.composer.multiline ? 'Cmd or Ctrl and Enter saves' : '')}</p>
                  <Button type="submit" size="sm" className={styles.submit} loading={busy}>{action.composer.submitLabel}</Button>
                </div>
              </form>
            </Face>
          )}
          {phase === 'done' && (
            <Face key="done" current onSize={onSize}>
              <span className={styles.check} aria-hidden="true">
                <svg viewBox="0 0 24 24" width={iconSize.lg} height={iconSize.lg} fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"><motion.path d="M5 12.5l4.5 4.5L19 7.5" {...(reduced ? {} : draw)} /></svg>
                <span>{okLabel || 'Saved'}</span>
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
type Entry = { id: string; label: string; kind: 'reading' | 'alert' | 'note'; time: string; meta?: string; done?: boolean }
const start: Entry[] = [
  { id: 'e1', label: 'High water at Skerry pier', kind: 'reading', time: '05:42', meta: '3.1 m' },
  { id: 'e2', label: 'Gusts over 35 knots, outer buoy', kind: 'alert', time: '05:10', meta: 'Duty crew' },
  { id: 'e3', label: 'Swell easing at the north jetty', kind: 'alert', time: '04:30', meta: 'All staff', done: true },
  { id: 'e4', label: 'Kelp raft drifting past the slipway', kind: 'note', time: '04:05' },
]
const kindName: Record<Entry['kind'], string> = { reading: 'Reading', alert: 'Alert', note: 'Note' }

/** A station log ledger with the entry trigger in its header and a switch that makes the next save fail. */
export function QuickCreateDemo() {
  const reduced = useReducedMotion()
  const [items, setItems] = useState(start)
  const [fail, setFail] = useState(false)
  const open = items.filter((i) => i.kind === 'alert' && !i.done).length
  const add = async (s: QuickCreateSubmission) => {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 600))
    if (fail) throw new Error('Simulated failure')
    setItems((list) => [{ id: `n${list.length + 1}${s.text.length}`, label: s.text, kind: s.action === 'alert' ? 'alert' : s.action === 'note' ? 'note' : 'reading', time: 'Now', meta: s.choice }, ...list])
  }
  return (
    <section className={styles.board} data-house="" aria-label="Station log">
      <header className={styles.boardHead}>
        <div className={styles.boardTitleCol}>
          <h3 className={styles.boardTitle}>Station log</h3>
          <span className={styles.boardCount} aria-live="polite">{open} {open === 1 ? 'alert' : 'alerts'} to acknowledge</span>
        </div>
        <QuickCreate onSubmit={add} />
      </header>
      <ul className={styles.list}>
        <AnimatePresence initial={false}>
          {items.map((it) => (
            <motion.li key={it.id} className={styles.entry} layout={reduced ? false : 'position'} initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={transitions.layout}>
              <span className={styles.time}>{it.time}</span>
              <span className={styles.kindName}>{kindName[it.kind]}</span>
              <span className={styles.entryLabel} data-done={it.done || undefined}>{it.label}</span>
              {it.meta && <span className={styles.entryMeta}>{it.meta}</span>}
              {it.kind === 'alert' && (
                <span className={styles.ack}>
                  <Checkbox label="Acknowledge" checked={!!it.done} onCheckedChange={() => setItems((l) => l.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))} />
                </span>
              )}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      <footer className={styles.boardFoot}>
        <Checkbox label="Make the next save fail" checked={fail} onCheckedChange={(value) => setFail(value === true)} />
        <span className={styles.sample}>Sample data</span>
      </footer>
    </section>
  )
}
