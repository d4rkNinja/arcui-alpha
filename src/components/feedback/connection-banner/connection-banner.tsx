'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Wifi, WifiOff } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { collapse, fade, shake, success, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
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
  /** What happens to the person's work while disconnected. Defaults to "Edits stay on this device for now." */
  offlineNote?: string
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** A banner that opens when the connection drops, counts down to the next attempt on a ring, then confirms "Back online" and folds away. */
export function ConnectionBanner({ online, onRetry, retryEvery = 10, backDuration = 2400, offlineNote = 'Edits stay on this device for now.', className, style }: ConnectionBannerProps) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const [browser, setBrowser] = useState(true)
  const [phase, setPhase] = useState<Phase>('online')
  const [seconds, setSeconds] = useState(retryEvery)
  const connected = online ?? browser
  const first = useRef(true)
  const alive = useRef(true)
  const trying = useRef(false)
  const [failed, setFailed] = useState(0)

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
      setFailed(0)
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
        setFailed((n) => n + 1)
        setSeconds(retryEvery)
        setPhase('offline')
      }
    } catch {
      if (!alive.current) return
      setFailed((n) => n + 1)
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
  const retrying = phase === 'retrying'
  const title = good ? 'Back online' : retrying ? 'Reconnecting' : failed > 0 ? 'Still offline' : 'You’re offline'
  const announce = phase === 'back' ? 'Back online' : retrying ? 'Reconnecting' : phase === 'offline' ? title : ''

  return (
    <div className={cx(s.root, className)} style={style}>
      <div className={s.live} role="status" aria-live="polite">{announce}</div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="banner" className={s.collapse} {...(reduced ? fade : collapse)}>
            <motion.div
              className={cx(s.banner, good && s.good)}
              key={`try-${failed}`}
              initial={false}
              animate={failed > 0 && !reduced ? shake.animate : { x: 0 }}
              transition={shake.transition}
            >
              <span className={s.icon} aria-hidden="true">
                <svg className={s.ring} viewBox="0 0 40 40">
                  <circle className={s.track} cx="20" cy="20" r="18" />
                  <motion.circle
                    className={s.meter}
                    cx="20"
                    cy="20"
                    r="18"
                    initial={false}
                    animate={{ pathLength: good ? 1 : retrying ? 0.25 : Math.max(0, (seconds - 1) / retryEvery), rotate: retrying && !reduced ? 360 : 0 }}
                    transition={reduced ? { duration: 0 } : { pathLength: { duration: good || retrying ? duration.considered : 1, ease: 'linear' }, rotate: retrying ? { duration: duration.ambient / 2, ease: 'linear', repeat: Infinity } : { duration: 0 } }}
                  />
                </svg>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={good ? 'good' : retrying ? 'try' : 'off'} className={s.glyph} {...(reduced ? fade : success)} exit={fade.exit}>
                    {good ? <Check size={iconSize.md} /> : retrying ? <Wifi size={iconSize.md} /> : <WifiOff size={iconSize.md} />}
                  </motion.span>
                </AnimatePresence>
              </span>
              <span className={s.copy}>
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span key={title} className={s.title} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.instant }} transition={{ ...transitions.enter, delay: duration.instant }}>{title}</motion.span>
                </AnimatePresence>
                <span className={s.detail}>
                  {good ? 'Your connection is restored.' : (
                    <>
                      {offlineNote}{' '}
                      {phase === 'offline' && (
                        <span className={s.next}>
                          Next try in <AnimatedCounter value={seconds} suffix="s" transition={reduced ? { duration: 0 } : transitions.number} />
                        </span>
                      )}
                    </>
                  )}
                </span>
              </span>
              <AnimatePresence initial={false}>
                {!good && (
                  <motion.span key="retry" className={s.action} {...fade}>
                    <Button variant="secondary" size="sm" status={retrying ? 'loading' : 'idle'} onClick={() => void attempt()}>Retry now</Button>
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

/** The banner starting offline. The first retry fails and the second reconnects, and the button drops or restores the sample connection. */
export function ConnectionBannerDemo() {
  const [offline, setOffline] = useState(true)
  const attempts = useRef(0)

  const toggle = () => {
    attempts.current = 0
    setOffline((value) => !value)
  }
  const retry = () => {
    attempts.current += 1
    if (attempts.current < 2) return false
    setOffline(false)
    return true
  }

  return (
    <div className={s.demo} data-house="">
      <div className={s.slot}>
        <ConnectionBanner online={!offline} onRetry={retry} retryEvery={15} />
      </div>
      <Button variant="ghost" size="sm" onClick={toggle}>{offline ? 'Restore connection' : 'Drop connection'}</Button>
      <p className={s.note}>The connection is simulated. The first retry fails.</p>
    </div>
  )
}
