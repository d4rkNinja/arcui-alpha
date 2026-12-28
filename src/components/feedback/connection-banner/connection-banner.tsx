'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { Check, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import s from './connection-banner.module.css'

type Phase = 'online' | 'offline' | 'retrying' | 'back'

export interface ConnectionBannerProps {
  /** Overrides the browser's connection state. Leave it out to follow the online and offline events. */
  online?: boolean
  /** Checks the connection. Resolve true once it is back. Defaults to reading navigator.onLine. */
  onRetry?: () => Promise<boolean | void> | boolean | void
  /** Seconds between automatic attempts. */
  retryEvery?: number
  /** Milliseconds "Back online" stays before the banner collapses. */
  backDuration?: number
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** A banner that slides in when the browser goes offline, retries with a countdown, then confirms "Back online" and collapses. */
export function ConnectionBanner({ online, onRetry, retryEvery = 10, backDuration = 2400, className, style }: ConnectionBannerProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const [browser, setBrowser] = useState(true)
  const [phase, setPhase] = useState<Phase>('online')
  const [seconds, setSeconds] = useState(retryEvery)
  const connected = online ?? browser
  const first = useRef(true)
  const alive = useRef(true)
  const trying = useRef(false)

  useEffect(() => {
    alive.current = true
    setBrowser(navigator.onLine)
    const up = () => setBrowser(true)
    const down = () => setBrowser(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      alive.current = false
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  const recovered = useCallback(() => {
    setPhase('back')
    later(() => setPhase((p) => (p === 'back' ? 'online' : p)), backDuration)
  }, [later, backDuration])

  useEffect(() => {
    if (first.current) {
      first.current = false
      if (connected) return
    }
    if (!connected) {
      setSeconds(retryEvery)
      setPhase('offline')
    } else {
      setPhase((p) => {
        if (p === 'online') return p
        return 'back'
      })
      later(() => setPhase((p) => (p === 'back' ? 'online' : p)), backDuration)
    }
  }, [connected, retryEvery, backDuration, later])

  const attempt = useCallback(async () => {
    if (trying.current) return
    trying.current = true
    setPhase('retrying')
    try {
      const [result] = await Promise.all([Promise.resolve(onRetry ? onRetry() : navigator.onLine), new Promise<void>((resolve) => window.setTimeout(resolve, 900))])
      if (!alive.current) return
      if (result === true) recovered()
      else {
        setSeconds(retryEvery)
        setPhase('offline')
      }
    } catch {
      if (!alive.current) return
      setSeconds(retryEvery)
      setPhase('offline')
    } finally {
      trying.current = false
    }
  }, [onRetry, recovered, retryEvery])

  useInterval(() => {
    if (seconds <= 1) {
      setSeconds(0)
      void attempt()
    } else setSeconds(seconds - 1)
  }, phase === 'offline' ? 1000 : null)

  const open = phase !== 'online'
  const good = phase === 'back'
  const text = phase === 'back' ? 'Back online' : phase === 'retrying' ? 'Reconnecting' : `You're offline. Reconnecting in ${seconds}s`

  return (
    <div className={cx(s.root, className)} style={style}>
      <div className={s.live} role="status" aria-live="polite">
        {phase === 'back' ? 'Back online' : phase === 'retrying' ? 'Reconnecting' : phase === 'offline' ? "You're offline" : ''}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key="banner"
            className={s.collapse}
            initial={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduced ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={reduced ? { duration: 0 } : transitions.collapse}
          >
            <div className={cx(s.banner, good && s.good)}>
              <span className={s.icon} aria-hidden>
                {good ? <Check size={iconSize.md} /> : phase === 'retrying' ? <span className={s.spinner} /> : <WifiOff size={iconSize.md} />}
              </span>
              <span className={s.text} aria-hidden>
                {text}
              </span>
              {!good && (
                <button type="button" className={s.retry} onClick={() => void attempt()} disabled={phase === 'retrying'}>
                  Retry
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A project board whose connection banner is already resting in its offline state. The first retry fails and the second succeeds. */
export function ConnectionBannerDemo() {
  const [offline, setOffline] = useState(true)
  const attempts = useRef(0)

  const goOffline = () => {
    attempts.current = 0
    setOffline(true)
  }
  const retry = () => {
    attempts.current += 1
    if (attempts.current < 2) return false
    setOffline(false)
    return true
  }

  return (
    <div className={s.demo}>
      <header className={s.windowBar}>
        <h3 className={s.pageTitle}>Project board</h3>
        <span>Sample board</span>
      </header>
      <ConnectionBanner online={!offline} onRetry={retry} retryEvery={12} />
      <div className={s.page}>
        <div className={s.boardRows} aria-hidden="true">
          <div className={s.boardRow}><span>Brand audit</span><strong>In review</strong></div>
          <div className={s.boardRow}><span>Checkout copy</span><strong>Drafting</strong></div>
          <div className={s.boardRow}><span>Release checklist</span><strong>Ready</strong></div>
        </div>
        <div className={s.pageFoot}>
          <p className={s.pageText}>Retries are simulated. The first one fails and the second reconnects.</p>
          <button type="button" className={s.simulate} onClick={goOffline} disabled={offline}>
            {offline ? 'Offline simulation active' : 'Simulate going offline'}
          </button>
        </div>
      </div>
    </div>
  )
}
