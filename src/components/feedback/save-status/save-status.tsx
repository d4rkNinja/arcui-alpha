'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, WifiOff } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { draw, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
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

/** An inline indicator for saving, saved, offline and failed states, with text that morphs without the width jumping. */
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
    status === 'saving' ? 'Saving' : status === 'offline' ? 'Offline' : status === 'error' ? 'Failed to save' : settled ? `Saved ${ago(Math.max(0, now - stamp))}` : 'Saved'

  // The text slot animates to the width of the current label, so neighbours do not jump.
  const sizer = useRef<HTMLSpanElement>(null)
  const [width, setWidth] = useState<number | null>(null)
  useLayoutEffect(() => {
    const node = sizer.current
    if (!node) return
    setWidth(node.offsetWidth)
    // Web fonts and density changes resize the text after the first measure.
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setWidth(node.offsetWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [label])

  const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: reduced ? { duration: 0 } : transitions.instant }
  const rise = reduced ? fade : { ...fade, initial: { opacity: 0, y: 6 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -6 }, transition: transitions.enter }

  return (
    <span className={cx(s.root, status === 'error' && s.error, className)} style={style}>
      <span className={s.live} role="status" aria-live="polite">
        <span className={s.icon} aria-hidden>
          <AnimatePresence mode="popLayout" initial={false}>
            {status === 'saving' && (
              <motion.span key="saving" className={s.iconFace} {...fade}>
                <span className={s.spinner} />
              </motion.span>
            )}
            {status === 'saved' && (
              <motion.span key="saved" className={s.iconFace} {...fade}>
                <svg viewBox="0 0 16 16" width="16" height="16" fill="none" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={s.check}>
                  <motion.path d="M3.5 8.5l3 3 6-7" {...(reduced ? { initial: false } : draw)} />
                </svg>
              </motion.span>
            )}
            {status === 'offline' && (
              <motion.span key="offline" className={cx(s.iconFace, s.warn)} {...fade}>
                <WifiOff size={iconSize.md} />
              </motion.span>
            )}
            {status === 'error' && (
              <motion.span key="error" className={s.iconFace} {...fade}>
                <AlertCircle size={iconSize.md} />
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        <motion.span className={s.text} initial={false} animate={width === null ? undefined : { width }} transition={reduced ? { duration: 0 } : transitions.spring}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={label} className={s.label} {...rise}>
              {label}
            </motion.span>
          </AnimatePresence>
        </motion.span>
        <span ref={sizer} className={s.sizer} aria-hidden>
          {label}
        </span>
      </span>
      <AnimatePresence initial={false}>
        {status === 'error' && (
          <motion.button key="retry" type="button" className={s.retry} onClick={onRetry} {...fade}>
            Retry
          </motion.button>
        )}
      </AnimatePresence>
    </span>
  )
}

/** A note field that autosaves after you stop typing, with switches to simulate going offline or a failed save. */
export function SaveStatusDemo() {
  const [text, setText] = useState('Ideas for the launch post: lead with the speed numbers.')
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
    <div className={s.demo}>
      <div className={s.demoHead}>
        <label htmlFor="save-status-note" className={s.demoLabel}>
          Note
        </label>
        <SaveStatus status={status} savedAt={savedAt} onRetry={flush} />
      </div>
      <textarea id="save-status-note" className={s.textarea} rows={4} value={text} onChange={(e) => edit(e.target.value)} />
      <div className={s.demoOptions}>
        <label>
          <input type="checkbox" checked={offline} onChange={(e) => toggleOffline(e.target.checked)} />
          <span>Simulate offline</span>
        </label>
        <label>
          <input type="checkbox" checked={failNext} onChange={(e) => toggleFail(e.target.checked)} />
          <span>Fail the next save</span>
        </label>
        <span className={s.demoSample}>Sample draft. Autosave is simulated.</span>
      </div>
    </div>
  )
}

