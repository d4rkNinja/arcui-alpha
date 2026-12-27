'use client'
import { useEffect, useRef, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { plateArt } from './pointer-gallery-art'
import styles from './pointer-gallery.module.css'

export interface TrailImage {
  /** Image address. */
  src: string
  /** Description. Trail plates are decorative, so this is optional. */
  alt?: string
}

export interface PointerGalleryProps {
  /** Plates laid down in order along the trail. Plain strings are accepted; a CSS variable such as var(--series-1) paints a swatch. */
  images?: Array<TrailImage | string>
  /** Content laid over the chart table, such as a caption. Links and buttons inside stay clickable. */
  children?: ReactNode
  /** Pointer travel between plates, in px. */
  spacing?: number
  /** How long a plate stays before it fades, in ms. */
  lifetime?: number
  /** Plate width in px. */
  size?: number
  /** Plate width divided by height. */
  aspectRatio?: number
  /** Largest lean in degrees at full pointer speed. */
  maxTilt?: number
  /** How many plates can be on the table at once. */
  poolSize?: number
  /** Lays down one short curved row of plates the first time the table scrolls into view. */
  intro?: boolean
  /** Stops new plates and gives touch scrolling back to the page. */
  disabled?: boolean
  /** Extra class on the root. Give the root a height. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

const sample: TrailImage[] = Object.values(plateArt).map((src) => ({ src }))
const enterEase = `cubic-bezier(${easing.enter.join(',')})`
const MIN_GAP_MS = 40
/** Where the resting plates sit on the table, as percentages of its width and height, with a lean in degrees. */
const restingSpots = [
  { x: 22, y: 38, r: -7 },
  { x: 50, y: 30, r: 4 },
  { x: 78, y: 42, r: 9 },
  { x: 62, y: 62, r: -4 },
]

/** A chart table that lays down sky plates behind the pointer. Plates pop in, lean into the direction of travel, drift on and fade. */
export function PointerGallery({
  images = sample, children = <p className={styles.hint}>Sweep across the table to lay out the night plates.</p>, spacing = 90, lifetime = 700, size = 168,
  aspectRatio = 4 / 5, maxTilt = 10, poolSize = 14, intro = false, disabled = false, className, style,
}: PointerGalleryProps) {
  const reduced = useReducedMotion()
  const fieldRef = useRef<HTMLDivElement>(null)
  const counter = useRef<HTMLSpanElement>(null)
  const nodes = useRef<Array<HTMLDivElement | null>>([])
  const cursor = useRef(0)
  const shown = useRef(0)
  const last = useRef<{ x: number; y: number; t: number } | null>(null)
  const touched = useRef(false)
  const list = images.map((i) => (typeof i === 'string' ? { src: i } : i))

  useEffect(() => {
    for (const img of list) {
      if (!img.src.startsWith('var(')) { const pre = new Image(); pre.src = img.src }
    }
  }, [images])

  const spawn = (x: number, y: number, vx: number, vy: number) => {
    const el = nodes.current[cursor.current % poolSize]
    if (!el || list.length === 0) return
    const image = list[shown.current % list.length]
    shown.current += 1
    cursor.current += 1
    if (counter.current) counter.current.textContent = `Plate ${((shown.current - 1) % list.length) + 1} of ${list.length}`
    el.getAnimations().forEach((a) => a.cancel())
    const face = el.firstElementChild as HTMLElement | null
    if (face) {
      if (image.src.startsWith('var(')) { face.style.background = image.src; face.style.backgroundImage = '' } else { face.style.background = `center / cover url("${image.src}")` }
    }
    const speed = Math.hypot(vx, vy)
    const tilt = clamp(vx / 2, -1, 1) * maxTilt + ((shown.current % 5) - 2)
    const base = `translate(${x}px, ${y}px) translate(-50%, -50%)`
    el.style.opacity = '0'
    if (reduced) {
      el.animate([{ transform: base, opacity: 0 }, { transform: base, opacity: 1, offset: 0.2 }, { transform: base, opacity: 0 }], lifetime)
      return
    }
    const drift = clamp(speed, 0, 3) * 18
    const nx = speed > 0 ? vx / speed : 0
    const ny = speed > 0 ? vy / speed : 0
    el.animate(
      [
        { transform: `${base} scale(0.6) rotate(0deg)`, opacity: 0, easing: enterEase },
        { transform: `${base} scale(1) rotate(${tilt}deg)`, opacity: 1, offset: 0.2 },
        { transform: `translate(${x + nx * drift}px, ${y + ny * drift}px) translate(-50%, -50%) scale(0.85) rotate(${tilt}deg)`, opacity: 0 },
      ],
      lifetime,
    )
  }

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return
    touched.current = true
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    const prev = last.current
    if (!prev) { last.current = { x, y, t: e.timeStamp }; return }
    const dist = Math.hypot(x - prev.x, y - prev.y)
    const gap = reduced ? spacing * 1.5 : spacing
    if (dist < gap || e.timeStamp - prev.t < MIN_GAP_MS) return
    const dt = Math.max(1, e.timeStamp - prev.t)
    spawn(x, y, ((x - prev.x) / dt) * 4, ((y - prev.y) / dt) * 4)
    last.current = { x, y, t: e.timeStamp }
  }

  useEffect(() => {
    const field = fieldRef.current
    if (!intro || reduced || disabled || !field || typeof IntersectionObserver === 'undefined') return
    const timers: number[] = []
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((en) => en.isIntersecting) || touched.current) return
      io.disconnect()
      const w = field.clientWidth
      const h = field.clientHeight
      for (let i = 0; i < 6; i += 1) {
        const p = i / 5
        timers.push(window.setTimeout(() => {
          if (touched.current) return
          spawn(w * (0.2 + p * 0.6), h * (0.5 + Math.sin(p * Math.PI * 2) * 0.18), 1.2, Math.cos(p * Math.PI * 2) * 0.8)
        }, i * 140))
      }
    }, { threshold: 0.6 })
    io.observe(field)
    return () => { io.disconnect(); timers.forEach((t) => window.clearTimeout(t)) }
  }, [intro, reduced, disabled])

  const rootStyle = { '--photo-w': `${size}px`, '--photo-ratio': aspectRatio, ...style } as CSSProperties
  return (
    <div className={cx(styles.root, className)} style={rootStyle} data-house="">
      <div className={styles.head}>
        <span className={styles.title}>Night plates</span>
        <span ref={counter} className={styles.count} aria-hidden="true">No plates laid out</span>
      </div>
      <div
        ref={fieldRef}
        className={styles.field}
        style={{ touchAction: disabled ? 'auto' : 'none' }}
        onPointerMove={onMove}
        onPointerLeave={() => { last.current = null }}
      >
        <div className={styles.resting} aria-hidden="true">
          {list.slice(0, restingSpots.length).map((img, i) => (
            <span
              key={i}
              className={styles.placed}
              style={{ left: `${restingSpots[i].x}%`, top: `${restingSpots[i].y}%`, transform: `translate(-50%, -50%) rotate(${restingSpots[i].r}deg)`, background: img.src.startsWith('var(') ? img.src : `center / cover url("${img.src}")` }}
            />
          ))}
        </div>
        <div className={styles.pool} aria-hidden="true">
          {Array.from({ length: poolSize }, (_, i) => (
            <div key={i} ref={(n) => { nodes.current[i] = n }} className={styles.photo}>
              <span className={styles.face} />
            </div>
          ))}
        </div>
        <div className={styles.content}>{children}</div>
      </div>
    </div>
  )
}
