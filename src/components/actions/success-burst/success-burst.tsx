'use client'
import { motion } from 'motion/react'
import { Check, Loader2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { seeded } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Button } from '../button/button'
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
  /** Confetti colours (any CSS colour). Defaults to the accent in three tones, amber, sky and ink. */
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
const SIDE = 180
const UP = 200
const DOWN = 160

/** A button for a milestone, such as publishing a site. On success a short spray of confetti leaves its edges while the label turns to done. */
export function SuccessBurst({
  label = 'Publish site',
  doneLabel = 'Published',
  pendingLabel = 'Publishing',
  errorLabel = 'Try again',
  onRun,
  status,
  onStatusChange,
  resetAfter = 2400,
  cooldown = 1200,
  colors,
  particles = 56,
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
    const at = button.getBoundingClientRect()
    canvas.style.left = `${at.left - SIDE}px`
    canvas.style.top = `${at.top - UP}px`
    const { colors, particles } = config.current
    const palette = (colors ?? [
      'var(--accent)',
      'color-mix(in oklab, var(--accent) 65%, var(--background))',
      'color-mix(in oklab, var(--accent) 70%, var(--foreground))',
      'var(--tone-amber)',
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
        size: 7 + random() * 7,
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
          ctx.beginPath()
          ctx.arc(0, 0, p.size / 2.4, 0, Math.PI * 2)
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

  return (
    <span ref={rootRef} data-house="" className={[s.root, className].filter(Boolean).join(' ')}>
      <motion.span className={s.kick} animate={{ scale: !reduced && current === 'success' ? [1, 1.07, 1] : 1 }} transition={{ duration: duration.considered, ease: easing.enter }}>
        <Button
          ref={buttonRef}
          type="button"
          size="lg"
          variant={current === 'error' ? 'danger' : 'primary'}
          className={s.button}
          data-status={current}
          status={current === 'success' || current === 'error' ? current : 'idle'}
          successLabel={doneLabel}
          errorLabel={errorLabel}
          aria-busy={current === 'pending'}
          onClick={press}
        >
          {current === 'pending' ? <><Loader2 size={iconSize.md} className={s.spinner} aria-hidden="true" />{pendingLabel ?? label}</> : label}
        </Button>
      </motion.span>
      {burst > 0 && createPortal(<canvas ref={canvasRef} className={s.canvas} aria-hidden="true" />, document.body)}
      <span className={s.live} role="status">{current === 'success' ? doneLabel : current === 'error' ? errorLabel : ''}</span>
    </span>
  )
}

const checks = ['12 pages built', 'Links checked', 'Domain connected']

/** A site ready to go out, with the publish button under its checks. Publishing is simulated and can be made to fail. */
export function SuccessBurstDemo(props: SuccessBurstProps) {
  const [result, setResult] = useState('success')
  const later = useTimeout()
  const run = () => new Promise<void>((resolve, reject) => later(() => (result === 'success' ? resolve() : reject(new Error('Simulated failure'))), 1100))
  return (
    <div className={s.demo}>
      <section className={s.card} data-house="" aria-label="Release">
        <header className={s.head}>
          <h3 className={s.title}>Marketing site</h3>
          <p className={s.note}>Sample release, nothing goes online</p>
        </header>
        <ul className={s.checks}>
          {checks.map((check) => (
            <li key={check}><span aria-hidden="true"><Check size={iconSize.sm} /></span>{check}</li>
          ))}
        </ul>
        <SuccessBurst key={result} onRun={run} {...props} />
      </section>
      <SegmentedControl label="Simulated result" options={[{ value: 'success', label: 'Succeeds' }, { value: 'failure', label: 'Fails' }]} value={result} onValueChange={setResult} />
    </div>
  )
}
