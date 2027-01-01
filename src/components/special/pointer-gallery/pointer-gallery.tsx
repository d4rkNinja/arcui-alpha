'use client'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { trailArt } from './pointer-gallery-art'
import styles from './pointer-gallery.module.css'

export interface TrailImage {
  /** Image address. */
  src: string
  /** Description, announced when the photo is laid down from the keyboard. */
  alt?: string
}

export interface PointerGalleryProps {
  /** Photos laid down in order along the trail. Plain strings are accepted; a CSS variable such as var(--series-1) paints a swatch. */
  images?: Array<TrailImage | string>
  /** Content in the middle of the surface, such as a headline. Links and buttons inside stay clickable. */
  children?: ReactNode
  /** Pointer travel between photos, in px. */
  spacing?: number
  /** How long a photo stays before it fades, in ms. */
  lifetime?: number
  /** Photo width in px. */
  size?: number
  /** Photo width divided by height. */
  aspectRatio?: number
  /** Largest lean in degrees at full pointer speed. */
  maxTilt?: number
  /** How many photos can be on the surface at once. */
  poolSize?: number
  /** Lays down one short curved row of photos the first time the surface scrolls into view. */
  intro?: boolean
  /** Stops new photos. */
  disabled?: boolean
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

const sample: TrailImage[] = trailArt
const enterEase = `cubic-bezier(${easing.enter.join(',')})`
const MIN_GAP_MS = 40

/** The resting state: the first five photos held like a hand of prints above a headline. They open out on hover and focus. */
function Cover({ images }: { images: TrailImage[] }) {
  return (
    <div className={styles.cover}>
      <span className={styles.fan} aria-hidden="true">
        {images.slice(0, 5).map((img, i) => (
          <span key={i} style={{ '--at': i - (Math.min(5, images.length) - 1) / 2, background: img.src.startsWith('var(') ? img.src : `center / cover url("${img.src}")` } as CSSProperties} />
        ))}
      </span>
      <h3 className={styles.title}>Studio archive</h3>
      <p className={styles.sub}>Recent covers and campaign studies</p>
    </div>
  )
}

/** A surface that leaves a trail of photos behind the pointer. Photos pop in, lean into the direction of travel, drift on and fade. */
export function PointerGallery({
  images = sample, children, spacing = 84, lifetime = 1100, size = 176,
  aspectRatio = 4 / 5, maxTilt = 10, poolSize = 14, intro = false, disabled = false, className, style,
}: PointerGalleryProps) {
  const reduced = useReducedMotion()
  const fieldRef = useRef<HTMLDivElement>(null)
  const [announce, setAnnounce] = useState('')
  const keyStep = useRef(0)
  const nodes = useRef<Array<HTMLDivElement | null>>([])
  const cursor = useRef(0)
  const shown = useRef(0)
  const last = useRef<{ x: number; y: number; t: number } | null>(null)
  const touched = useRef(false)
  const aim = useRef({ x: 0, y: 0, cx: 0, cy: 0, raf: 0 })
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
        { transform: `${base} scale(1.05) rotate(${tilt * 1.3}deg)`, opacity: 1, offset: 0.14, easing: 'ease-out' },
        { transform: `${base} scale(1) rotate(${tilt}deg)`, opacity: 1, offset: 0.26 },
        { transform: `translate(${x + nx * drift}px, ${y + ny * drift}px) translate(-50%, -50%) scale(0.85) rotate(${tilt}deg)`, opacity: 0 },
      ],
      lifetime,
    )
  }

  /** The keyboard path for the pointer gesture: each press lays the next photo along a wave. */
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled || e.target !== e.currentTarget || !['Enter', ' ', 'ArrowRight', 'ArrowLeft'].includes(e.key)) return
    e.preventDefault()
    touched.current = true
    const field = e.currentTarget
    const way = e.key === 'ArrowLeft' ? -1 : 1
    keyStep.current += way
    const p = (((keyStep.current % 7) + 7) % 7) / 6
    const image = list[shown.current % Math.max(1, list.length)]
    spawn(field.clientWidth * (0.18 + p * 0.64), field.clientHeight * (0.5 + Math.sin(p * Math.PI * 2) * 0.16), way * 1.2, 0)
    if (image) setAnnounce(image.alt ?? 'Photo laid down')
  }

  /** Eases the cover toward the pointer. One rAF loop that stops when it has arrived. */
  const glide = (field: HTMLElement) => {
    const a = aim.current
    if (a.raf || reduced) return
    const step = () => {
      a.cx += (a.x - a.cx) * 0.12
      a.cy += (a.y - a.cy) * 0.12
      field.style.setProperty('--px', a.cx.toFixed(3))
      field.style.setProperty('--py', a.cy.toFixed(3))
      a.raf = Math.abs(a.x - a.cx) + Math.abs(a.y - a.cy) > 0.002 ? requestAnimationFrame(step) : 0
    }
    a.raf = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(aim.current.raf), [])

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (disabled) return
    touched.current = true
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    e.currentTarget.dataset.touched = ''
    aim.current.x = (x / rect.width - 0.5) * 2
    aim.current.y = (y / rect.height - 0.5) * 2
    glide(e.currentTarget)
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
      <div
        ref={fieldRef}
        className={styles.field}
        role="group"
        aria-roledescription="photo trail"
        aria-label="Photo trail. Press Enter or the arrow keys to lay photos."
        tabIndex={disabled ? -1 : 0}
        onKeyDown={onKey}
        onPointerMove={onMove}
        onPointerDown={(e) => { last.current = { x: e.clientX - e.currentTarget.getBoundingClientRect().left, y: e.clientY - e.currentTarget.getBoundingClientRect().top, t: e.timeStamp - MIN_GAP_MS } }}
        onPointerLeave={(e) => { last.current = null; aim.current.x = 0; aim.current.y = 0; glide(e.currentTarget) }}
        onPointerCancel={() => { last.current = null }}
      >
        <div className={styles.content}>{children ?? <Cover images={list} />}</div>
        <div className={styles.pool} aria-hidden="true">
          {Array.from({ length: poolSize }, (_, i) => (
            <div key={i} ref={(n) => { nodes.current[i] = n }} className={styles.photo}>
              <span className={styles.face} />
            </div>
          ))}
        </div>
        {!disabled && <p className={styles.hint} aria-hidden="true">Move or drag across to reveal photos</p>}
      </div>
      <span className={styles.live} role="status">{announce}</span>
    </div>
  )
}
