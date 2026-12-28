'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, animate, motion } from 'motion/react'
import { AlertCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { draw, shake, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import s from './unsaved-bar.module.css'

type Phase = 'idle' | 'saving' | 'saved' | 'error'

export interface UnsavedBarProps {
  /** Whether the form has changes that are not saved. The bar rises while this is true. */
  dirty?: boolean
  /** Saves the changes. A rejection keeps the bar open and shows the error message as the reason. Without it a save is simulated. */
  onSave?: () => Promise<unknown> | void
  /** Throws the changes away. */
  onDiscard?: () => void
  /** The text beside the buttons. */
  message?: string
  /** Label of the save button. */
  saveLabel?: string
  /** Label of the discard button. */
  discardLabel?: string
  /** Milliseconds the check holds before the bar leaves. */
  savedDuration?: number
  /** Listens for mod+s (Ctrl+S or Cmd+S) while the bar is open. */
  shortcut?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** A bar that rises from the bottom of its container while a form has unsaved changes, with Discard and Save. */
export function UnsavedBar({
  dirty = true, onSave, onDiscard, message = 'Unsaved changes', saveLabel = 'Save', discardLabel = 'Discard', savedDuration = 900, shortcut = true, className, style,
}: UnsavedBarProps) {
  const reduced = useReducedMotion()
  const [phase, setPhase] = useState<Phase>('idle')
  const [reason, setReason] = useState('')
  const bar = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState(false)
  const later = useTimeout()
  const alive = useRef(true)
  const busy = useRef(false)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  // A new round of edits brings the bar back.
  useEffect(() => {
    if (!dirty && phase === 'idle') setLeft(false)
  }, [dirty, phase])

  const save = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    setPhase('saving')
    setReason('')
    try {
      if (onSave) await onSave()
      else await new Promise<void>((resolve) => later(resolve, 900))
      if (!alive.current) return
      setPhase('saved')
      later(() => {
        setPhase('idle')
        setLeft(true)
      }, savedDuration)
    } catch (error) {
      if (!alive.current) return
      setReason(error instanceof Error && error.message ? error.message : 'Something went wrong')
      setPhase('error')
      if (!reduced && bar.current) void animate(bar.current, { x: shake.animate.x }, shake.transition)
    } finally {
      busy.current = false
    }
  }, [onSave, later, savedDuration, reduced])

  const discard = () => {
    setPhase('idle')
    setReason('')
    setLeft(true)
    onDiscard?.()
  }

  const visible = (dirty && !left) || phase === 'saved'
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    if (!shortcut || !visible) return
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 's') {
        event.preventDefault()
        void saveRef.current()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [shortcut, visible])

  const working = phase === 'saving' || phase === 'saved'
  const text = phase === 'error' ? `Couldn't save. ${reason}` : message

  return (
    <div className={cx(s.root, className)} style={style}>
      <AnimatePresence>
        {visible && (
          <motion.div
            className={s.slot}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
            transition={reduced ? { duration: 0 } : transitions.spring}
          >
            <div ref={bar} className={cx(s.bar, phase === 'error' && s.barError)} role="group" aria-label="Unsaved changes">
              <p className={s.message} role={phase === 'error' ? 'alert' : 'status'}>
                {phase === 'error' && <AlertCircle className={s.alertIcon} size={iconSize.md} aria-hidden />}
                <span>{text}</span>
              </p>
              <div className={s.actions}>
                <button type="button" className={s.discard} onClick={discard} disabled={working}>
                  {discardLabel}
                </button>
                <button type="button" className={s.save} onClick={() => void save()} disabled={working} aria-busy={phase === 'saving'}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    {phase === 'saving' ? (
                      <motion.span key="saving" className={s.face} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                        <span className={s.spinner} aria-hidden />
                        Saving
                      </motion.span>
                    ) : phase === 'saved' ? (
                      <motion.span key="saved" className={s.face} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                        <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                          <motion.path d="M3.5 8.5l3 3 6-7" {...(reduced ? { initial: false } : draw)} />
                        </svg>
                        Saved
                      </motion.span>
                    ) : (
                      <motion.span key="idle" className={s.face} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                        {phase === 'error' ? 'Try again' : saveLabel}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A small settings form that makes the bar rise when it is edited. */
export function UnsavedBarDemo() {
  const base = { name: 'Avery Stone', email: 'avery@example.com', digest: true }
  const [saved, setSaved] = useState(base)
  const [draft, setDraft] = useState({ ...base, name: 'Avery J. Stone' })
  const [failNext, setFailNext] = useState(false)
  const dirty = draft.name !== saved.name || draft.email !== saved.email || draft.digest !== saved.digest
  const later = useTimeout()

  const onSave = () =>
    new Promise<void>((resolve, reject) => {
      later(() => {
        if (failNext) {
          setFailNext(false)
          reject(new Error('The server did not respond. Your edits are still here.'))
          return
        }
        setSaved(draft)
        resolve()
      }, 900)
    })

  return (
    <div className={s.demo}>
      <form className={s.form} onSubmit={(e) => e.preventDefault()} aria-label="Profile settings">
        <h3 className={s.formTitle}>Profile</h3>
        <label className={s.field}>
          <span className={s.label}>Display name</span>
          <input className={s.input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        </label>
        <label className={s.field}>
          <span className={s.label}>Email</span>
          <input className={s.input} type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
        </label>
        <label className={s.check}>
          <input type="checkbox" checked={draft.digest} onChange={(e) => setDraft({ ...draft, digest: e.target.checked })} />
          <span>Send me a weekly digest</span>
        </label>
        <label className={s.check}>
          <input type="checkbox" checked={failNext} onChange={(e) => setFailNext(e.target.checked)} />
          <span>Make the next save fail (demo)</span>
        </label>
      </form>
      <UnsavedBar dirty={dirty} onSave={onSave} onDiscard={() => setDraft(saved)} />
    </div>
  )
}
