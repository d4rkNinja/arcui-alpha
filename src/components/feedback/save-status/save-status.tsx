'use client'
import { AnimatePresence, motion } from 'motion/react'
import { CircleAlert, CloudOff, RotateCw } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { draw, fade, press, swap, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Switch } from '../../inputs/switch/switch'
import s from './save-status.module.css'

export type SaveState = 'saving' | 'saved' | 'offline' | 'error'

export interface SaveStatusProps {
  /** What the document is doing: saving, saved, offline or error. */
  status?: SaveState
  /** When the last save finished, in milliseconds since the epoch. Defaults to the moment the status became saved. */
  savedAt?: number
  /** Called by the Retry button shown when the status is error. */
  onRetry?: () => void
  /** Milliseconds the plain "Saved" holds before it becomes "Saved 2 min ago". */
  settleAfter?: number
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** Formats the time since a save as a short phrase. */
function ago(ms: number): string {
  const minutes = Math.floor(ms / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  return hours < 24 ? `${hours} h ago` : `${Math.floor(hours / 24)} d ago`
}

/** A compact pill for saving, saved, offline and failed states. The pill resizes as its message changes, and a failure brings its own Retry. */
/** The old words leave before the new ones arrive, so two lines are never printed on top of each other. */
const textSwap = () => {
  const base = swap()
  return { ...base, exit: { ...base.exit, transition: { duration: duration.instant } }, transition: { ...base.transition, delay: duration.instant } }
}

export function SaveStatus({ status = 'saved', savedAt, onRetry, settleAfter = 1800, className, style }: SaveStatusProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const [stamp, setStamp] = useState<number | null>(null)
  const [now, setNow] = useState<number | null>(null)
  const [fresh, setFresh] = useState(savedAt === undefined)

  useEffect(() => {
    if (status !== 'saved') return
    const at = savedAt ?? Date.now()
    const t = Date.now()
    setStamp(at)
    setNow(t)
    const isFresh = t - at < settleAfter
    setFresh(isFresh)
    if (isFresh) later(() => setFresh(false), settleAfter - (t - at))
  }, [status, savedAt, settleAfter, later])
  useInterval(() => setNow(Date.now()), status === 'saved' ? 15000 : null)

  const settled = status === 'saved' && !fresh && stamp !== null && now !== null
  const label =
    status === 'saving' ? 'Saving' : status === 'offline' ? 'Offline, not saved yet' : status === 'error' ? 'Could not save' : settled ? `Saved ${ago(Math.max(0, now - stamp))}` : 'Saved'

  // The pill springs to the width of what it holds, so neighbours never jump.
  const inner = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState<number | null>(null)
  useLayoutEffect(() => {
    const node = inner.current
    if (!node) return
    setWidth(node.offsetWidth)
    // Web fonts and density changes resize the text after the first measure.
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setWidth(node.offsetWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [label, status])

  return (
    <motion.span
      className={cx(s.root, className)}
      data-state={status}
      tabIndex={-1}
      style={style}
      initial={false}
      animate={width ? { width } : undefined}
      transition={reduced ? transitions.instant : transitions.morph}
    >
      <span ref={inner} className={s.inner}>
        <span className={s.live} role="status" aria-live="polite">
          <span className={s.icon} aria-hidden="true">
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={status} className={s.iconFace} {...fade}>
                {status === 'saving' && <span className={s.spinner} />}
                {status === 'saved' && (
                  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <motion.path d="M3.5 8.5l3 3 6-7" {...(reduced ? { initial: false } : draw)} />
                  </svg>
                )}
                {status === 'offline' && <CloudOff size={iconSize.sm} />}
                {status === 'error' && <CircleAlert size={iconSize.sm} />}
              </motion.span>
            </AnimatePresence>
          </span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={label} className={s.label} {...(reduced ? fade : textSwap())}>
              {label}
            </motion.span>
          </AnimatePresence>
        </span>
        <AnimatePresence mode="popLayout" initial={false}>
          {status === 'error' && (
            <motion.button key="retry" type="button" className={s.retry} onClick={(event) => { event.currentTarget.closest<HTMLElement>('[data-state]')?.focus(); onRetry?.() }} {...fade} {...(reduced ? {} : press)}>
              <RotateCw size={iconSize.xs} aria-hidden="true" />
              Retry
            </motion.button>
          )}
        </AnimatePresence>
      </span>
    </motion.span>
  )
}

/** A document that saves itself shortly after typing stops, with switches to go offline or fail the next save. */
export function SaveStatusDemo() {
  const [text, setText] = useState('We are moving billing to the new dashboard on Monday. Invoices and payment methods stay as they are.')
  const [status, setStatus] = useState<SaveState>('saved')
  const [savedAt, setSavedAt] = useState(() => Date.now() - 120000)
  const [offline, setOffline] = useState(false)
  const [failNext, setFailNext] = useState(false)
  const offlineRef = useRef(false)
  const failRef = useRef(false)
  const later = useTimeout()
  const timer = useRef<number>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const flush = () => {
    if (offlineRef.current) {
      setStatus('offline')
      return
    }
    setStatus('saving')
    later(() => {
      if (failRef.current) {
        failRef.current = false
        setFailNext(false)
        setStatus('error')
        return
      }
      setSavedAt(Date.now())
      setStatus('saved')
    }, 900)
  }

  // Edits wait for a short pause, then save. Going back online saves what was queued.
  const schedule = (wait: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(flush, wait)
  }
  const edit = (value: string) => {
    setText(value)
    if (offlineRef.current) {
      window.clearTimeout(timer.current)
      setStatus('offline')
      return
    }
    setStatus('saving')
    schedule(700)
  }
  const toggleOffline = (next: boolean) => {
    offlineRef.current = next
    setOffline(next)
    if (next) {
      window.clearTimeout(timer.current)
      setStatus('offline')
    } else {
      setStatus('saving')
      schedule(400)
    }
  }
  const toggleFail = (next: boolean) => {
    failRef.current = next
    setFailNext(next)
  }

  return (
    <div className={s.demo} data-house="">
      <div className={s.doc}>
        <div className={s.docHead}>
          <label htmlFor="save-status-note" className={s.docTitle}>Billing announcement</label>
          <SaveStatus status={status} savedAt={savedAt} onRetry={flush} />
        </div>
        <textarea id="save-status-note" className={s.textarea} rows={5} value={text} onChange={(e) => edit(e.target.value)} />
      </div>
      <div className={s.controls}>
        <Switch label="Offline" checked={offline} onCheckedChange={toggleOffline} />
        <Switch label="Fail the next save" checked={failNext} onCheckedChange={toggleFail} />
      </div>
      <p className={s.sample}>Sample draft. Type to save. Saving is simulated.</p>
    </div>
  )
}