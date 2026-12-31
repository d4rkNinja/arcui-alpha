'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, KeyRound, Trash2, UserMinus } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { draw, transitions } from '../../../design-system/motion/presets'
import { delay, iconSize, duration as dur } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { Avatar } from '../../data-display/avatar/avatar'
import { Switch } from '../../inputs/switch/switch'
import s from './inline-confirm.module.css'

export type ConfirmPhase = 'idle' | 'confirming' | 'working' | 'success' | 'error'
export type ConfirmContext = { setProgress: (value: number) => void; signal: AbortSignal }

export interface InlineConfirmProps {
  /** Accessible name of the trigger button. */
  label?: string
  /** The visible trigger text. Defaults to the label. */
  children?: ReactNode
  /** A plain icon before the trigger text. */
  icon?: ReactNode
  /** The question at the top of the card, which names the dialog. Defaults to the label with a question mark. */
  title?: ReactNode
  /** The consequence in one or two short sentences. */
  consequence?: string
  /** A phrase to type before Confirm unlocks. Matching ignores case and outer spaces. */
  phrase?: string
  /** Label of the confirm button. */
  confirmLabel?: string
  /** Label of the cancel button. */
  cancelLabel?: string
  /** Label on the progress button while the action runs, followed by the percentage when progress is reported. */
  pendingLabel?: string
  /** Shown with a drawn check where the trigger was once the action resolves. */
  successLabel?: string
  /** Heading of the failure. The rejection's message is shown after it. */
  errorTitle?: ReactNode
  /** Label of the confirm button after a failure. */
  retryLabel?: string
  /** danger tints the trigger and the confirm button in the danger color, neutral uses the foreground. */
  tone?: 'danger' | 'neutral'
  /** Color of the confirm fill when it should differ from the trigger. */
  confirmTone?: 'danger' | 'neutral' | 'accent'
  /** Runs the action. setProgress(0 to 1) drives the fill. A rejection shows the failure. */
  onConfirm?: (context: ConfirmContext) => Promise<unknown> | void
  /** Called when the question is dismissed by Cancel, Escape or a press outside. */
  onCancel?: () => void
  /** Called once the success state has been shown and the trigger is back at rest. */
  onDone?: () => void
  /** Called with the rejection when the action fails. */
  onError?: (error: unknown) => void
  /** Controlled open state. Pair with onOpenChange. */
  open?: boolean
  /** Opens on mount when uncontrolled. */
  defaultOpen?: boolean
  /** Called when the question opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Called with idle, confirming, working, success or error. */
  onPhaseChange?: (phase: ConfirmPhase) => void
  /** Which edge of the trigger the card keeps. */
  align?: 'start' | 'center' | 'end'
  /** Grow downward, upward, or upward only when there is not room below. */
  side?: 'bottom' | 'top' | 'auto'
  /** Width of the open card in px, never wider than the window less 32px. */
  width?: number
  /** Milliseconds the success state holds before the trigger returns to rest. */
  resultDuration?: number
  /** Disables the trigger. */
  disabled?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

type Place = { shift: number; side: 'bottom' | 'top'; width: number; tw: number; th: number }

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/** How much of the phrase is typed correctly so far, from 0 to 1. A wrong letter steps the fill back. */
function typedShare(typed: string, phrase: string) {
  const a = typed.trim().toLowerCase()
  const b = phrase.trim().toLowerCase()
  let n = 0
  while (n < a.length && n < b.length && a[n] === b[n]) n++
  return (a.length > n ? Math.max(0, n - 1) : n) / b.length
}

/** A destructive button that grows into a small confirmation card: the consequence, an optional phrase to type, progress on the confirm button, then a check or an error before it folds back. */
export function InlineConfirm({
  label = 'Delete project', children, icon, title, consequence = 'This removes the project, its 14 deployments and 3 domains. It cannot be undone.', phrase, confirmLabel = 'Confirm', cancelLabel = 'Cancel', pendingLabel = 'Working',
  successLabel = 'Done', errorTitle = 'That did not go through.', retryLabel = 'Try again', tone = 'danger', confirmTone, onConfirm, onCancel, onDone, onError, open: openProp, defaultOpen = false, onOpenChange,
  onPhaseChange, align = 'start', side = 'auto', width = 340, resultDuration = 1600, disabled, className, style,
}: InlineConfirmProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [innerOpen, setInnerOpen] = useState(defaultOpen)
  const open = openProp ?? innerOpen
  // The card stays mounted while it folds back, then the real trigger takes over again.
  const [covered, setCovered] = useState(defaultOpen)
  if (open && !covered) setCovered(true)
  const [phase, setPhase] = useState<ConfirmPhase>(defaultOpen ? 'confirming' : 'idle')
  const [typed, setTyped] = useState('')
  const [progress, setProgress] = useState(0)
  const [reported, setReported] = useState(false)
  const [message, setMessage] = useState('')
  const [place, setPlace] = useState<Place>({ shift: 0, side: 'bottom', width, tw: 120, th: 36 })
  const [faceWidth, setFaceWidth] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const face = useRef<HTMLSpanElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const abort = useRef<AbortController | null>(null)
  const later = useTimeout()
  const tn = confirmTone ?? tone

  const changePhase = useCallback((next: ConfirmPhase) => {
    setPhase(next)
    onPhaseChange?.(next)
  }, [onPhaseChange])
  const setOpen = useCallback((next: boolean) => {
    if (openProp === undefined) setInnerOpen(next)
    onOpenChange?.(next)
  }, [openProp, onOpenChange])

  const measure = () => {
    const el = trigger.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const vw = document.documentElement.clientWidth || window.innerWidth
    const w = Math.min(width, vw - 32)
    let shift = 0
    if (align === 'end') shift = clamp(rect.right, 16 + w, Math.max(16 + w, vw - 16)) - rect.right
    else {
      const left = align === 'center' ? rect.left + rect.width / 2 - w / 2 : rect.left
      shift = clamp(left, 16, Math.max(16, vw - 16 - w)) - rect.left
    }
    const room = window.innerHeight - rect.bottom
    const resolved = side === 'auto' ? (room < 260 && rect.top > room ? 'top' : 'bottom') : side
    setPlace({ shift, side: resolved, width: w, tw: el.offsetWidth, th: el.offsetHeight })
  }

  // Focus returns once the trigger is visible again, which is only true after the covered state has committed.
  const refocus = useRef(false)
  const finish = useCallback(() => {
    refocus.current = true
    setCovered(false)
  }, [])
  // A card that is already the trigger's size has nothing left to animate, so no completion fires. This covers it.
  useEffect(() => {
    if (open || !covered) return
    const id = window.setTimeout(finish, dur.slow * 1000)
    return () => window.clearTimeout(id)
  }, [open, covered, finish])
  useEffect(() => {
    if (covered || !refocus.current) return
    refocus.current = false
    trigger.current?.focus({ preventScroll: true })
  }, [covered])

  const openCard = () => {
    if (disabled) return
    measure()
    setTyped('')
    setProgress(0)
    setReported(false)
    setMessage('')
    setCovered(true)
    changePhase('confirming')
    setOpen(true)
  }
  const close = (cancelled: boolean) => {
    abort.current?.abort()
    if (cancelled) onCancel?.()
    setOpen(false)
    changePhase('idle')
  }

  const matched = phrase ? typed.trim().toLowerCase() === phrase.trim().toLowerCase() : true

  const run = async () => {
    if (!matched) { field.current?.focus(); return }
    if (phase === 'working') return
    const controller = new AbortController()
    abort.current = controller
    setProgress(0)
    setReported(false)
    changePhase('working')
    try {
      if (onConfirm) await onConfirm({ setProgress: (v) => { setReported(true); setProgress(clamp(v, 0, 1)) }, signal: controller.signal })
      else await new Promise<void>((resolve) => later(resolve, 1100))
      if (controller.signal.aborted) return
      setProgress(1)
      changePhase('success')
      later(() => { setOpen(false); changePhase('idle'); onDone?.() }, resultDuration)
    } catch (error) {
      if (controller.signal.aborted) return
      setMessage(error instanceof Error ? error.message : 'Nothing was changed. Try once more.')
      changePhase('error')
      onError?.(error)
    }
  }

  // Without reported progress the fill creeps toward its end until the action settles.
  useInterval(() => setProgress((p) => p + (0.9 - p) * 0.14), phase === 'working' && !reported ? 120 : null)

  // The success shape is as wide as its own words, never narrower than the trigger it replaces.
  useLayoutEffect(() => { if (phase === 'success') setFaceWidth(face.current?.scrollWidth ?? 0) }, [phase])

  useEffect(() => () => abort.current?.abort(), [])
  useEffect(() => {
    if (!open || phase !== 'confirming') return
    const el = phrase ? field.current : cancel.current
    el?.focus({ preventScroll: true })
  }, [open, phase, phrase])
  useEffect(() => {
    if (phase === 'error') card.current?.querySelector<HTMLElement>('[data-confirm]')?.focus({ preventScroll: true })
  }, [phase])
  useEffect(() => {
    if (!open) return
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || phase === 'working' || phase === 'success') return
      e.preventDefault()
      e.stopPropagation()
      close(true)
    }
    const onPointer = (e: PointerEvent) => {
      if (phase === 'working' || phase === 'success') return
      if (root.current && !root.current.contains(e.target as Node)) close(true)
    }
    window.addEventListener('keydown', onKey, true)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      document.removeEventListener('pointerdown', onPointer)
    }
  })

  const trapTab = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !card.current) return
    const nodes = Array.from(card.current.querySelectorAll<HTMLElement>('input, button')).filter((n) => !(n as HTMLButtonElement).disabled && !n.closest('[inert]'))
    if (!nodes.length) return
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const working = phase === 'working'
  const success = phase === 'success'
  const failed = phase === 'error'
  const pct = Math.round(progress * 100)
  // Success keeps the running label, so the button does not flip back to its first words while the card folds away.
  const confirmText = failed ? retryLabel : working || success ? `${pendingLabel}${reported ? ` ${pct}%` : ''}` : confirmLabel
  const fill = working || success ? progress : failed ? 1 : phrase ? typedShare(typed, phrase) : 1
  const heading = title ?? `${label}?`
  const spring = reduced ? transitions.instant : transitions.morph
  const resultWidth = Math.max(place.tw, faceWidth)
  const closed = { width: place.tw, height: place.th, x: 0 }
  const done = { width: resultWidth, height: place.th, x: align === 'center' ? (place.tw - resultWidth) / 2 : 0 }
  const target = success ? done : { width: place.width, height: 'auto', x: place.shift }
  const titleId = `${uid}-title`
  const descId = `${uid}-desc`
  const triggerContent = <span className={s.triggerContent}>{icon}<span>{children ?? label}</span></span>

  return (
    <div data-house="" ref={root} className={cx(s.root, covered && s.rootOpen, className)} style={style}>
      <Button
        ref={trigger} type="button" variant="secondary" className={cx(s.trigger, tone === 'neutral' && s.neutral, covered && s.covered)} aria-label={label} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={openCard}
      >
        {triggerContent}
      </Button>
      {covered && (
        <motion.div
          inert={!open || undefined} ref={card} role="dialog" aria-modal="false" aria-labelledby={titleId} aria-describedby={descId} aria-busy={working || undefined} onKeyDown={trapTab}
          className={cx(s.card, align === 'end' ? s.anchorEnd : s.anchorStart, place.side === 'top' ? s.up : s.down, success && s.cardDone)}
          initial={reduced ? { ...closed, opacity: 0 } : closed} animate={open ? { ...target, opacity: 1 } : { ...closed, opacity: reduced ? 0 : 1 }} transition={spring}
          onAnimationComplete={() => { if (!open) finish() }}
        >
          <motion.span className={cx(s.face, tone === 'neutral' && s.faceNeutral)} aria-hidden="true" initial={{ opacity: 1 }} animate={{ opacity: success || !open ? 1 : 0 }}
            // The question leaves first; only then does the trigger's face return, so the two never print over each other.
            transition={{ ...transitions.instant, delay: success || !open ? dur.instant : 0 }}>
            <span ref={face} className={s.faceContent}>
              {success ? (
                <>
                  <svg className={s.tick} viewBox="0 0 24 24" width={iconSize.md} height={iconSize.md}>
                    <motion.path d="M5 13l4 4L19 7" {...(reduced ? {} : draw)} />
                  </svg>
                  {successLabel}
                </>
              ) : triggerContent}
            </span>
          </motion.span>
          <motion.div
            className={s.content} style={{ width: place.width }} inert={success || undefined} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: success || !open ? 0 : 1, x: failed && !reduced ? [0, -6, 6, -4, 4, 0] : 0 }}
            transition={success || !open ? transitions.instant : { ...transitions.enter, delay: delay.follow }}
          >
            <h3 id={titleId} className={s.title}>{heading}</h3>
            <p id={descId} className={s.description}>{consequence}</p>
            {phrase && (
              <div className={s.phrase}>
                <label htmlFor={`${uid}-phrase`} className={s.phraseLabel}>Type <strong>{phrase}</strong> to confirm</label>
                <input
                  ref={field} id={`${uid}-phrase`} className={s.input} type="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} readOnly={working} aria-invalid={!matched && typed.length >= phrase.length}
                  value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void run() } }}
                />
              </div>
            )}
            <AnimatePresence initial={false}>
              {failed && (
                <motion.div key="err" className={s.errorWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                  <p role="alert" className={s.error}><AlertCircle size={iconSize.md} aria-hidden="true" /><span><strong>{errorTitle}</strong> {message}</span></p>
                </motion.div>
              )}
            </AnimatePresence>
            <div className={s.actions}>
              <motion.div className={cx(s.cancelWrap, working && s.cancelGone)} initial={false} animate={{ flexGrow: working ? 0 : 1, opacity: working ? 0 : 1, marginRight: working ? 0 : 'var(--space-2)' }} transition={reduced ? transitions.instant : transitions.spring} inert={working || undefined}>
                <Button ref={cancel} type="button" variant="secondary" className={s.cancel} onClick={() => close(true)}>{cancelLabel}</Button>
              </motion.div>
              <button type="button" data-confirm className={cx(s.confirm, s[`t_${tn}`])} disabled={!matched && !working && !failed ? true : undefined} aria-label={confirmText} onClick={() => void run()}>
                <span className={s.confirmBase} aria-hidden="true">{confirmText}</span>
                <motion.span className={s.confirmFill} aria-hidden="true" initial={false} animate={{ clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)` }} transition={reduced ? transitions.instant : transitions.press}>
                  <span>{confirmText}</span>
                </motion.span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
      <p className={s.visuallyHidden} role="status" aria-live="polite">{working ? `${pendingLabel}${reported ? ` ${pct}%` : ''}` : success ? successLabel : failed ? `${errorTitle} ${message}` : ''}</p>
    </div>
  )
}

/** Sample project settings: remove a member, revoke a key or delete the project, each confirmed in place. */
export function InlineConfirmDemo() {
  const [fail, setFail] = useState(false)
  const [gone, setGone] = useState<string[]>([])
  const act = (message: string) => async ({ setProgress, signal }: ConfirmContext) => {
    for (const step of [0.3, 0.7, 1]) {
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, 300)
        signal.addEventListener('abort', () => { window.clearTimeout(id); resolve() }, { once: true })
      })
      if (signal.aborted) return
      setProgress(step)
    }
    if (fail) throw new Error(message)
  }
  const mark = (id: string) => () => setGone((list) => [...list, id])
  return (
    <div data-house="" className={s.demo}>
      <section className={s.panel} aria-labelledby="atlas-settings">
        <header className={s.panelHead}>
          <h2 id="atlas-settings" className={s.panelTitle}>Project settings</h2>
          <p className={s.panelNote}>Atlas web app</p>
        </header>
        <ul className={s.zoneRows}>
          <li className={s.zoneRow}>
            <Avatar name="Priya Raman" className={s.lead} />
            <div className={s.zoneText}><strong>Priya Raman</strong><span>{gone.includes('member') ? 'No access' : 'Editor'}</span></div>
            <InlineConfirm
              label="Remove Priya Raman" icon={<UserMinus size={iconSize.md} aria-hidden="true" />} title="Remove Priya Raman?" consequence="Priya loses access to Atlas and its deploys right away." confirmLabel="Remove" pendingLabel="Removing" successLabel="Removed"
              errorTitle="Priya still has access." align="end" disabled={gone.includes('member')} onConfirm={act('The member service did not answer.')} onDone={mark('member')}
            >Remove</InlineConfirm>
          </li>
          <li className={s.zoneRow}>
            <span className={cx(s.lead, s.tile)} aria-hidden="true"><KeyRound size={iconSize.md} /></span>
            <div className={s.zoneText}><strong>Production key</strong><span>{gone.includes('key') ? 'Revoked' : 'Ends in 7Qd2'}</span></div>
            <InlineConfirm
              label="Revoke production key" icon={<KeyRound size={iconSize.md} aria-hidden="true" />} title="Revoke this key?" consequence="Requests signed with the key ending 7Qd2 start failing at once." confirmLabel="Revoke key" pendingLabel="Revoking" successLabel="Revoked"
              errorTitle="The key is still active." align="end" disabled={gone.includes('key')} onConfirm={act('The key service timed out.')} onDone={mark('key')}
            >Revoke</InlineConfirm>
          </li>
          <li className={s.zoneRow}>
            <span className={cx(s.lead, s.tile)} aria-hidden="true"><Trash2 size={iconSize.md} /></span>
            <div className={s.zoneText}><strong>Delete project</strong><span>{gone.includes('project') ? 'Deleted' : '14 deployments'}</span></div>
            <InlineConfirm
              label="Delete Atlas" icon={<Trash2 size={iconSize.md} aria-hidden="true" />} title="Delete Atlas?" consequence="All 14 deployments and 3 domains are removed. It cannot be undone." phrase="atlas" confirmLabel="Delete project" pendingLabel="Deleting"
              successLabel="Deleted" errorTitle="Atlas was not deleted." align="end" disabled={gone.includes('project')} onConfirm={act('A deploy is still running.')} onDone={mark('project')}
            >Delete</InlineConfirm>
          </li>
        </ul>
      </section>
      <div className={s.controls}>
        <Switch checked={fail} onCheckedChange={setFail} label="Simulate failure" />
        {gone.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setGone([])}>Reset sample</Button>}
      </div>
    </div>
  )
}
