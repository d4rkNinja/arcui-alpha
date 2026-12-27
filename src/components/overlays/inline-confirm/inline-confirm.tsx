'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, Check, Trash2, TriangleAlert, UserMinus } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration as dur } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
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
  /** The question in the header band, which names the dialog. Defaults to the label with a question mark. */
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
  /** Shown with a check in the trigger's shape once the action resolves. */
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

/** A destructive action whose button unfolds into a framed question with a header band, the consequence, an optional phrase to type and a footer of two buttons. */
export function InlineConfirm({
  label = 'Delete project', children, icon, title, consequence = 'This deletes the postcard swap, its 38 postcards and both guest lists. It cannot be undone.', phrase, confirmLabel = 'Confirm', cancelLabel = 'Cancel', pendingLabel = 'Working',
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
  const [place, setPlace] = useState<Place>({ shift: 0, side: 'bottom', width, tw: 120, th: 38 })
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const card = useRef<HTMLDivElement>(null)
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
    const vw = window.innerWidth
    const w = Math.min(width, vw - 32)
    const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
    let shift = 0
    if (align === 'end') shift = clamp(rect.right, 16 + w, Math.max(16 + w, vw - 16)) - rect.right
    else {
      const left = align === 'center' ? rect.left + rect.width / 2 - w / 2 : rect.left
      shift = clamp(left, 16, Math.max(16, vw - 16 - w)) - rect.left
    }
    const room = window.innerHeight - rect.bottom
    const resolved = side === 'auto' ? (room < 250 && rect.top > room ? 'top' : 'bottom') : side
    setPlace({ shift, side: resolved, width: w, tw: rect.width, th: rect.height })
  }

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
  const prefix = phrase ? (() => {
    const a = typed.trim().toLowerCase()
    const b = phrase.trim().toLowerCase()
    let n = 0
    while (n < a.length && n < b.length && a[n] === b[n]) n++
    return a.length > n ? Math.max(0, n - 1) / b.length : n / b.length
  })() : 1

  const run = async () => {
    if (!matched) { field.current?.focus(); return }
    if (phase === 'working') return
    const controller = new AbortController()
    abort.current = controller
    setProgress(0)
    setReported(false)
    changePhase('working')
    try {
      if (onConfirm) await onConfirm({ setProgress: (v) => { setReported(true); setProgress(Math.max(0, Math.min(1, v))) }, signal: controller.signal })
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
    const nodes = Array.from(card.current.querySelectorAll<HTMLElement>('input, button')).filter((n) => !(n as HTMLButtonElement).disabled)
    if (!nodes.length) return
    const first = nodes[0]
    const last = nodes[nodes.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const working = phase === 'working'
  const success = phase === 'success'
  const pct = Math.round(progress * 100)
  const confirmText = phase === 'error' ? retryLabel : working ? `${pendingLabel}${reported ? ` ${pct}%` : ''}` : confirmLabel
  const fill = working || success ? progress : prefix
  const heading = title ?? `${label}?`
  const spring = reduced ? transitions.instant : transitions.morph
  const anchorEnd = align === 'end'
  const closed = { width: place.tw, height: place.th, x: 0 }
  const target = success ? closed : { width: place.width, height: 'auto', x: place.shift }
  const titleId = `${uid}-title`
  const descId = `${uid}-desc`

  return (
    <div data-house="" ref={root} className={cx(s.root, covered && s.rootOpen, className)} style={style}>
      <button
        ref={trigger} type="button" className={cx(s.trigger, tone === 'neutral' && s.neutral, covered && s.covered)} aria-label={label} aria-haspopup="dialog" aria-expanded={open} disabled={disabled} onClick={openCard}
      >
        {icon}
        <span>{children ?? label}</span>
      </button>
        {covered && (
          <motion.div
            inert={!open || undefined} ref={card} role="dialog" aria-modal="false" aria-labelledby={titleId} aria-describedby={descId} aria-busy={working || undefined} onKeyDown={trapTab}
            className={cx(s.card, anchorEnd ? s.anchorEnd : s.anchorStart, place.side === 'top' ? s.up : s.down)}
            initial={reduced ? { ...closed, opacity: 0 } : closed} animate={open ? { ...target, opacity: 1 } : { ...closed, opacity: reduced ? 0 : 1 }} transition={spring}
            onAnimationComplete={() => {
              if (open) return
              setCovered(false)
              requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }))
            }}
          >
            <motion.span className={s.face} aria-hidden="true" initial={{ opacity: 1 }} animate={{ opacity: success ? 1 : 0 }} transition={transitions.instant}>
              {success ? <><Check size={iconSize.md} />{successLabel}</> : <>{icon}{children ?? label}</>}
            </motion.span>
            <motion.div
              className={s.content} style={{ width: place.width }} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: success ? 0 : 1, y: 0, x: phase === 'error' && !reduced ? [0, -6, 6, -4, 4, 0] : 0 }}
              transition={{ ...transitions.page, delay: success ? 0 : dur.instant }}
            >
              <div className={s.head}>
                <h3 id={titleId} className={s.title}>{heading}</h3>
              </div>
              <div className={s.body}>
                <p id={descId} className={s.description}>{consequence}</p>
                {phrase && !working && (
                  <div className={s.phrase}>
                    <label htmlFor={`${uid}-phrase`} className={s.phraseLabel}>To go ahead, type <strong>{phrase}</strong></label>
                    <input
                      ref={field} id={`${uid}-phrase`} className={s.input} type="text" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-invalid={typed.length > 0 && !matched && typed.length >= phrase.length}
                      value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void run() } }}
                    />
                  </div>
                )}
                <AnimatePresence initial={false}>
                  {phase === 'error' && (
                    <motion.div key="err" className={s.errorWrap} initial={reduced ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                      <p role="alert" className={s.error}><AlertCircle size={iconSize.sm} aria-hidden="true" /><span><strong>{errorTitle}</strong> {message}</span></p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              <div className={s.actions}>
                <motion.div className={s.cancelWrap} initial={false} animate={{ flexGrow: working ? 0 : 1, opacity: working ? 0 : 1 }} transition={reduced ? transitions.instant : transitions.spring} inert={working || undefined}>
                  <button ref={cancel} type="button" className={s.cancel} onClick={() => close(true)}>{cancelLabel}</button>
                </motion.div>
                <button type="button" data-confirm className={cx(s.confirm, s[`t_${tn}`])} disabled={!matched && !working && phase !== 'error' ? true : undefined} onClick={() => void run()}>
                  <span className={s.confirmBase}>{confirmText}</span>
                  <motion.span className={s.confirmFill} aria-hidden="true" initial={false} animate={{ clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)` }} transition={reduced ? transitions.instant : transitions.press}>
                    <span>{confirmText}</span>
                  </motion.span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      <p className={s.visuallyHidden} role="status" aria-live="polite">{working ? `${pendingLabel}${reported ? ` ${pct}%` : ''}` : success ? successLabel : phase === 'error' ? `${errorTitle} ${message}` : ''}</p>
    </div>
  )
}

function Switch({ checked, onChange, label }: { checked: boolean; onChange: (next: boolean) => void; label: string }) {
  return (
    <label className={s.switchRow}>
      <button type="button" role="switch" aria-checked={checked} className={cx(s.switch, checked && s.switchOn)} onClick={() => onChange(!checked)}><span className={s.thumb} /></button>
      <span>{label}</span>
    </label>
  )
}

/** The reference state: a danger zone for one stamp club, with a failure switch in the header and both destructive actions in one row at the bottom. */
export function InlineConfirmDemo() {
  const [fail, setFail] = useState(false)
  const act = (message: string) => async ({ setProgress, signal }: ConfirmContext) => {
    for (const step of [0.3, 0.7, 1]) {
      await new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, 260)
        signal.addEventListener('abort', () => { window.clearTimeout(id); resolve() }, { once: true })
      })
      if (signal.aborted) return
      setProgress(step)
    }
    if (fail) throw new Error(message)
  }
  return (
    <div data-house="" className={s.demo}>
      <section className={s.panel} aria-labelledby="zone-title">
        <header className={s.panelHead}>
          <TriangleAlert size={iconSize.md} aria-hidden="true" />
          <h2 id="zone-title" className={s.panelTitle}>Danger zone</h2>
          <Switch checked={fail} onChange={setFail} label="Simulate a failure" />
        </header>
        <p className={s.zoneText}>
          Lantern Lane stamp club keeps 41 stamps and 2 member rosters. Handing off the treasurer role or closing the club takes effect straight away, so check the roster first.
        </p>
        <div className={s.zoneActions}>
          <InlineConfirm
            label="Hand off role of treasurer" icon={<UserMinus size={iconSize.md} aria-hidden="true" />} title="Hand off the treasurer role?" consequence="Imre Valkonen loses access to dues and receipts right away." confirmLabel="Hand off" pendingLabel="Handing off" successLabel="Handed off"
            errorTitle="Imre is still treasurer." tone="neutral" confirmTone="accent" align="start" side="top" onConfirm={act('The roster service did not answer.')}
          >Hand off role</InlineConfirm>
          <InlineConfirm
            label="Close club" icon={<Trash2 size={iconSize.md} aria-hidden="true" />} title="Close the stamp club?" consequence="All 41 stamps and both rosters are removed. It cannot be undone." phrase="lantern" confirmLabel="Close club" pendingLabel="Closing"
            successLabel="Closed" errorTitle="The club is still open." align="start" side="top" onConfirm={act('The records office is shut.')}
          >Close club</InlineConfirm>
        </div>
      </section>
    </div>
  )
}
