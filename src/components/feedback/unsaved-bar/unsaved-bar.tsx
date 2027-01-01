'use client'
import { AnimatePresence, animate, motion } from 'motion/react'
import { AlertCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { fade, shake, transitions } from '../../../design-system/motion/presets'
import { iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { Input } from '../../inputs/input/input'
import { Switch } from '../../inputs/switch/switch'
import { Mark } from '../../kit/kit'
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
  /** How many fields changed. Above 0, a rolling count replaces the message. Defaults to 0. */
  changes?: number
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

/** A floating bar that rises while a form has unsaved changes. It saves or discards, keeps a failure in view with its reason, and shrinks to a confirmation before leaving. */
export function UnsavedBar({
  dirty = true, onSave, onDiscard, message = 'Unsaved changes', changes = 0, saveLabel = 'Save', discardLabel = 'Discard', savedDuration = 900, shortcut = true, className, style,
}: UnsavedBarProps) {
  const reduced = useReducedMotion()
  const [phase, setPhase] = useState<Phase>('idle')
  const [reason, setReason] = useState('')
  const bar = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState(false)
  const later = useTimeout()
  const alive = useRef(true)
  const busy = useRef(false)
  // Each save is a round. Edits made after the form came clean start a new one, so a late timer cannot hide them.
  const round = useRef(0)
  const cameClean = useRef(false)
  const remaining = useRef(changes)
  useEffect(() => {
    remaining.current = changes
  }, [changes])

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  // A new round of edits brings the bar back, even while "Changes saved" is still up.
  useEffect(() => {
    if (!dirty) {
      cameClean.current = true
      if (phase === 'idle') setLeft(false)
    } else if (cameClean.current && phase === 'saved') {
      cameClean.current = false
      round.current += 1
      setPhase('idle')
      setLeft(false)
    }
  }, [dirty, phase])

  const save = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    cameClean.current = false
    const mine = (round.current += 1)
    setPhase('saving')
    setReason('')
    try {
      if (onSave) await onSave()
      else await new Promise<void>((resolve) => later(resolve, 900))
      if (!alive.current) return
      setPhase('saved')
      later(() => {
        if (round.current !== mine) return
        setPhase('idle')
        // Changes typed while the save was in flight are still unsaved, so the bar stays for them.
        setLeft(!(onSave && remaining.current > 0))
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

  // The two faces share one spot while the bar resizes, so the leaving one goes at once rather than printing over the next.
  const leaveNow = { opacity: 0, transition: transitions.instant }
  const saved = phase === 'saved'
  const failed = phase === 'error'

  return (
    <div className={cx(s.root, className)} style={style}>
      <AnimatePresence>
        {visible && (
          <motion.div
            className={s.slot}
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: 32 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 32, transition: transitions.exit }}
            transition={reduced ? transitions.instant : transitions.spring}
          >
            <div ref={bar} className={s.shake}>
              <motion.div layout={!reduced} transition={transitions.morph} className={cx(s.bar, failed && s.barError, saved && s.barSaved)} role="group" aria-label="Unsaved changes">
                <AnimatePresence mode="popLayout" initial={false}>
                  {saved ? (
                    <motion.p key="saved" layout={reduced ? false : 'position'} className={s.done} role="status" {...fade} exit={leaveNow}>
                      <Mark size="var(--icon-md)" />
                      Changes saved
                    </motion.p>
                  ) : (
                    <motion.div key="form" layout={reduced ? false : 'position'} className={s.body} {...fade} exit={leaveNow}>
                      <p className={s.message} role={failed ? 'alert' : 'status'}>
                        {failed
                          ? <AlertCircle className={s.alertIcon} size={iconSize.md} aria-hidden="true" />
                          : <span className={s.dot} aria-hidden="true" />}
                        <span>
                          {failed ? `Couldn't save. ${reason}` : changes > 0 ? (
                            <span className={s.count}>
                              <AnimatedCounter value={changes} transition={reduced ? { duration: 0 } : transitions.number} /> unsaved {changes === 1 ? 'change' : 'changes'}
                            </span>
                          ) : message}
                        </span>
                      </p>
                      <div className={s.actions}>
                        <Button variant="ghost" size="sm" onClick={discard} disabled={phase === 'saving'}>{discardLabel}</Button>
                        <Button size="sm" className={s.save} status={phase === 'saving' ? 'loading' : 'idle'} onClick={() => void save()}>
                          {failed ? 'Try again' : saveLabel}
                        </Button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

const profile = { name: 'Amara Okafor', email: 'amara@northwind.example', digest: true, mentions: false }

/** A profile form that starts with one edit, so the bar is up. A switch makes the next save fail. */
export function UnsavedBarDemo() {
  const [saved, setSaved] = useState(profile)
  const [draft, setDraft] = useState({ ...profile, name: 'Amara N. Okafor' })
  const [failNext, setFailNext] = useState(false)
  const changes = (Object.keys(saved) as Array<keyof typeof profile>).filter((key) => draft[key] !== saved[key]).length
  const later = useTimeout()

  const onSave = () =>
    new Promise<void>((resolve, reject) => {
      later(() => {
        if (failNext) {
          setFailNext(false)
          reject(new Error('The server did not respond.'))
          return
        }
        setSaved(draft)
        resolve()
      }, 900)
    })

  return (
    <div className={s.demo} data-house="">
      <div className={s.card}>
        <form className={s.form} onSubmit={(e) => e.preventDefault()} aria-label="Profile settings">
          <div>
            <h3 className={s.formTitle}>Profile</h3>
            <p className={s.formNote}>How teammates see you in this workspace.</p>
          </div>
          <Input label="Display name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <Input label="Email" type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} />
          <Switch label="Weekly digest" labelPosition="start" checked={draft.digest} onCheckedChange={(digest) => setDraft({ ...draft, digest })} />
          <Switch label="Email me on mentions" labelPosition="start" checked={draft.mentions} onCheckedChange={(mentions) => setDraft({ ...draft, mentions })} />
        </form>
        <UnsavedBar dirty={changes > 0} changes={changes} onSave={onSave} onDiscard={() => setDraft(saved)} />
      </div>
      <Switch label="Fail the next save" checked={failNext} onCheckedChange={setFailNext} />
      <p className={s.sample}>Sample profile. Saving is simulated.</p>
    </div>
  )
}