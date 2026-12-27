'use client'
import { AnimatePresence, motion } from 'motion/react'
import { Check, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { duration, easing, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { seeded } from '../../../utilities/cx'
import s from './success-burst.module.css'

export type CelebrateStatus = 'idle' | 'pending' | 'success' | 'error'

export interface SuccessBurstProps {
  /** The resting label. */
  label?: ReactNode
  /** Label after success, shown with a check. */
  doneLabel?: ReactNode
  /** Label while the action runs, shown with a spinner. */
  pendingLabel?: ReactNode
  /** Label after a failure. */
  errorLabel?: ReactNode
  /** Runs on press. A promise shows the pending state; a rejection shows the error label without a burst. */
  onRun?: () => Promise<unknown> | unknown
  /** Controlled status. Moving to success plays the burst. */
  status?: CelebrateStatus
  /** Called on every status change, including the reset to idle. */
  onStatusChange?: (status: CelebrateStatus) => void
  /** Milliseconds before returning to rest. 0 stays done. */
  resetAfter?: number
  /** Shortest time in ms between two bursts. */
  cooldown?: number
  /** Pennant colours (any CSS colour). Defaults to the accent in three tones, a signal yellow, a sea blue and ink. */
  colors?: string[]
  /** Pieces per burst. */
  particles?: number
  /** Extra class on the wrapper. */
  className?: string
}

interface Piece {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  shape: 0 | 1 | 2
  color: string
  flip: number
  flipSpeed: number
  angle: number
  spin: number
  life: number
  age: number
  phase: number
}

const MAX_PIECES = 180
const SIDE = 150
const UP = 190
const DOWN = 120

/** A confirm button for a milestone, such as clearing a ferry to sail. A success sends a short spray of signal pennants from the button edges and fills a thin progress track under it. */
export function SuccessBurst({
  label = 'Clear to sail',
  doneLabel = 'Cleared to sail',
  pendingLabel = 'Checking the manifest',
  errorLabel = 'Try again',
  onRun,
  status,
  onStatusChange,
  resetAfter = 2400,
  cooldown = 1200,
  colors,
  particles = 44,
  className,
}: SuccessBurstProps) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState<CelebrateStatus>('idle')
  const current = status ?? inner
  const [burst, setBurst] = useState(0)
  const rootRef = useRef<HTMLSpanElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const piecesRef = useRef<Piece[]>([])
  const frameRef = useRef(0)
  const lastBurst = useRef(-Infinity)
  const previous = useRef<CelebrateStatus>(current)
  const alive = useRef(true)
  const config = useRef({ colors, particles })
  useEffect(() => {
    config.current = { colors, particles }
  })
  const simulate = useTimeout()
  const rest = useTimeout()

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
      cancelAnimationFrame(frameRef.current)
    }
  }, [])

  const resolve = useCallback((css: string) => {
    const root = rootRef.current
    if (!root) return css
    const probe = document.createElement('i')
    probe.style.color = css
    root.appendChild(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    return value
  }, [])

  const launch = useCallback(() => {
    const canvas = canvasRef.current
    const button = buttonRef.current
    if (!canvas || !button) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const bw = button.offsetWidth
    const bh = button.offsetHeight
    const width = bw + SIDE * 2
    const height = bh + UP + DOWN
    canvas.width = width * dpr
    canvas.height = height * dpr
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    canvas.style.left = `${-SIDE}px`
    canvas.style.top = `${-UP}px`
    const { colors, particles } = config.current
    const palette = (colors ?? [
      'var(--accent)',
      'color-mix(in oklab, var(--accent) 65%, var(--background))',
      'color-mix(in oklab, var(--accent) 70%, var(--foreground))',
      'var(--warning)',
      'var(--tone-sky)',
      'var(--foreground)',
    ]).map(resolve)
    const random = seeded(burst * 97 + 13)
    const count = Math.min(particles, Math.max(0, MAX_PIECES - piecesRef.current.length))
    const cx0 = SIDE + bw / 2
    const cy0 = UP + bh / 2
    for (let i = 0; i < count; i += 1) {
      const theta = random() * Math.PI * 2
      const c = Math.cos(theta)
      const sn = Math.sin(theta)
      // Point on a squircle that follows the button's rounded outline.
      const px = cx0 + (bw / 2) * Math.sign(c) * Math.abs(c) ** 0.5
      const py = cy0 + (bh / 2) * Math.sign(sn) * Math.abs(sn) ** 0.5
      const speed = 220 + random() * 380
      piecesRef.current.push({
        x: px,
        y: py,
        vx: c * speed,
        vy: sn * speed * 0.8 - 200 - random() * 160,
        size: 5 + random() * 5,
        shape: (Math.floor(random() * 3) % 3) as 0 | 1 | 2,
        color: palette[Math.floor(random() * palette.length)],
        flip: random() * Math.PI * 2,
        flipSpeed: 6 + random() * 8,
        angle: random() * Math.PI * 2,
        spin: (random() - 0.5) * 10,
        life: 1.1 + random() * 0.8,
        age: 0,
        phase: random() * Math.PI * 2,
      })
    }
    cancelAnimationFrame(frameRef.current)
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)
      const live: Piece[] = []
      for (const p of piecesRef.current) {
        p.age += dt
        if (p.age >= p.life) continue
        p.vy += 900 * dt
        const drag = Math.exp(-1.7 * dt)
        p.vx = p.vx * drag + Math.sin(p.age * 7 + p.phase) * 40 * dt
        p.vy *= drag
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.angle += p.spin * dt
        p.flip += p.flipSpeed * dt
        const fade = Math.min(1, (p.life - p.age) / (p.life * 0.35))
        ctx.save()
        ctx.globalAlpha = Math.max(0, fade)
        ctx.translate(p.x, p.y)
        ctx.rotate(p.angle)
        ctx.fillStyle = p.color
        if (p.shape === 2) {
          // A swallow-tail pennant.
          const half = p.size
          ctx.beginPath()
          ctx.moveTo(-half, -half / 2)
          ctx.lineTo(half, 0)
          ctx.lineTo(-half, half / 2)
          ctx.lineTo(-half / 2, 0)
          ctx.closePath()
          ctx.fill()
        } else {
          const squash = Math.cos(p.flip)
          const w = p.shape === 0 ? p.size * 1.8 : p.size
          const h = p.shape === 0 ? p.size * 0.5 : p.size
          ctx.scale(1, squash)
          ctx.fillRect(-w / 2, -h / 2, w, h)
        }
        ctx.restore()
        live.push(p)
      }
      piecesRef.current = live
      if (live.length > 0) frameRef.current = requestAnimationFrame(tick)
      else {
        ctx.clearRect(0, 0, width, height)
        setBurst((b) => (b < 0 ? b : -Math.abs(b)))
      }
    }
    frameRef.current = requestAnimationFrame(tick)
  }, [burst, resolve])

  // The canvas only exists while pieces are alive: burst > 0 mounts it, the loop sets it negative when done.
  useEffect(() => {
    if (burst > 0) launch()
  }, [burst, launch])

  useEffect(() => {
    if (previous.current === current) return
    previous.current = current
    onStatusChange?.(current)
    if (current === 'success') {
      const now = performance.now()
      if (!reduced && now - lastBurst.current >= cooldown) {
        lastBurst.current = now
        setBurst((b) => Math.abs(b) + 1)
      }
      if (resetAfter > 0) {
        rest(() => {
          if (!alive.current) return
          if (status === undefined) setInner('idle')
          else onStatusChange?.('idle')
        }, resetAfter)
      }
    }
  }, [current, cooldown, onStatusChange, reduced, resetAfter, rest, status])

  const press = async () => {
    if (current === 'pending' || current === 'success') return
    if (status !== undefined && !onRun) return
    setInner('pending')
    try {
      if (onRun) await onRun()
      else await new Promise<void>((resolveTask) => simulate(resolveTask, 900))
      if (alive.current) setInner('success')
    } catch {
      if (alive.current) setInner('error')
    }
  }

  const text: ReactNode = current === 'success' ? doneLabel : current === 'error' ? errorLabel : current === 'pending' ? (pendingLabel ?? label) : label
  const icon = current === 'success' ? <Check size={16} aria-hidden="true" /> : current === 'pending' ? <Loader2 size={16} className={s.spinner} aria-hidden="true" /> : null
  const enterFrom = reduced ? { opacity: 0 } : { opacity: 0, y: 8, filter: 'blur(4px)' }
  const enterTo = reduced ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }
  const exitTo = reduced ? { opacity: 0 } : { opacity: 0, y: -8, filter: 'blur(4px)' }
  const fadeTime = { duration: duration.standard, ease: easing.enter }

  return (
    <span ref={rootRef} data-house="" className={[s.root, className].filter(Boolean).join(' ')}>
      <motion.span className={s.kick} animate={{ scale: !reduced && current === 'success' ? [1, 1.07, 1] : 1 }} transition={{ duration: duration.considered, ease: easing.enter }}>
        <motion.button
          ref={buttonRef}
          type="button"
          className={s.button}
          data-status={current}
          aria-busy={current === 'pending'}
          layout={!reduced}
          transition={spring.snappy}
          whileTap={reduced || current === 'pending' || current === 'success' ? undefined : { scale: 0.97 }}
          onClick={press}
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={current} className={s.label} layout={!reduced ? 'position' : false} initial={enterFrom} animate={enterTo} exit={exitTo} transition={fadeTime}>
              {icon}
              {text}
            </motion.span>
          </AnimatePresence>
        </motion.button>
      </motion.span>
      <span className={s.track} data-status={current} aria-hidden="true">
        <span className={s.fill} />
      </span>
      {burst > 0 && <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" />}
      <span className={s.live} role="status" aria-live="polite">{current === 'success' ? doneLabel : current === 'error' ? errorLabel : ''}</span>
    </span>
  )
}

/** The button inside a departure sheet: a framed panel with the crossing facts in a left column and the confirm action beside them. The facts are sample data. */
export function SuccessBurstDemo(props: SuccessBurstProps) {
  return (
    <section className={s.demo} data-house="" aria-label="Evening crossing">
      <header className={s.head}>
        <h3 className={s.title}>Evening crossing</h3>
        <span className={s.chip}>Sample data</span>
      </header>
      <div className={s.body}>
        <dl className={s.facts}>
          <div className={s.fact}><dt>Vessel</dt><dd>MV Selkie</dd></div>
          <div className={s.fact}><dt>Route</dt><dd>Marrow Quay to Gannet Isle</dd></div>
          <div className={s.fact}><dt>Departs</dt><dd>18:40</dd></div>
          <div className={s.fact}><dt>Checked in</dt><dd>112 of 140 seats</dd></div>
        </dl>
        <div className={s.action}>
          <SuccessBurst {...props} />
          <p className={s.note}>Clearing the crossing opens the gangway and files the passenger list.</p>
        </div>
      </div>
    </section>
  )
}

