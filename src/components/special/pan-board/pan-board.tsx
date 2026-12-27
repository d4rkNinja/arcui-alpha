'use client'
import { motion } from 'motion/react'
import { Maximize2 } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { iconSize, duration, easing, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, seeded } from '../../../utilities/cx'
import { moodboardPhotos, type MoodboardPhoto } from './pan-board-art'
import s from './pan-board.module.css'

export type { MoodboardPhoto }

export interface PanBoardProps {
  /** Pictures to scatter on the noticeboard. They repeat in a pattern that never places a picture beside a copy of itself. */
  photos?: MoodboardPhoto[]
  /** Grid cell size in px. Each cell holds one picture. Defaults to a quarter of the board width, between 130 and 240. */
  cellSize?: number
  /** Called when a picture opens or closes. */
  onFocusChange?: (photo: MoodboardPhoto | null) => void
  /** Accessible name for the board and its panel title. */
  label?: string
  /** CSS aspect ratio of the board area. */
  aspectRatio?: string
  /** Extra class on the root panel. */
  className?: string
  /** Inline styles on the root panel. */
  style?: CSSProperties
}

interface Spec {
  key: string
  cx: number
  cy: number
  photo: MoodboardPhoto
  wx: number
  wy: number
  w: number
  h: number
  depth: number
}

interface Rect {
  left: number
  top: number
  width: number
  height: number
}

interface Opened {
  key: string
  photo: MoodboardPhoto
  from: Rect
  closing: boolean
}

const mod = (n: number, m: number) => ((n % m) + m) % m

/** Each row drifts half a cell to the right of the row above it, so the lattice runs on a diagonal. */
const DRIFT = 0.5

function specFor(cx: number, cy: number, cell: number, photos: MoodboardPhoto[]): Spec {
  const count = photos.length
  const photo = photos[mod(cx + cy * 5, count)]
  const r = seeded(Math.abs(Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663)) + 1)
  const pick = r()
  const size = cell * (pick < 0.34 ? 0.58 : pick < 0.7 ? 0.78 : 0.94)
  const ratio = photo.width / photo.height
  const w = ratio >= 1 ? size : size * ratio
  const h = ratio >= 1 ? size / ratio : size
  return {
    key: `${cx},${cy}`,
    cx,
    cy,
    photo,
    wx: (cx + cy * DRIFT) * cell + (cell - w) * r(),
    wy: cy * cell + (cell - h) * r(),
    w,
    h,
    depth: 0.25 + r() * 0.55,
  }
}

/** An endless noticeboard of harbour pictures you can throw with momentum, pan with the wheel or arrow keys; choosing a picture grows it to fill the board, with a caption strip along the bottom. */
export function PanBoard({ photos = moodboardPhotos, cellSize, onFocusChange, label = 'Harbour noticeboard', aspectRatio = '761 / 722', className, style }: PanBoardProps) {
  const reduced = useReducedMotion()
  const frameRef = useRef<HTMLDivElement>(null)
  const openRef = useRef<HTMLButtonElement>(null)
  const els = useRef(new Map<string, HTMLButtonElement>())
  const mounted = useRef<Spec[]>([])
  const cam = useRef({ x: 0, y: 0, fx: 0, fy: 0, vx: 0, vy: 0, goal: null as { x: number; y: number } | null, drag: false, raf: 0, last: 0 })
  const press = useRef<{ id: number; x: number; y: number; moved: boolean; samples: Array<{ t: number; x: number; y: number }> } | null>(null)
  const [size, setSize] = useState({ w: 613, h: 422 })
  const [range, setRange] = useState({ c0: -1, c1: 5, r0: -1, r1: 4 })
  const [opened, setOpened] = useState<Opened | null>(null)
  const [dragging, setDragging] = useState(false)
  const [announce, setAnnounce] = useState('')
  const [refocus, setRefocus] = useState<string | null>(null)
  const suppressUntil = useRef(0)
  const cell = cellSize ?? clamp(Math.round(size.w / 3.6), 130, 240)
  const live = useRef({ cell, size, reduced })

  const specs = useMemo(() => {
    const list: Spec[] = []
    for (let cy = range.r0; cy <= range.r1; cy += 1) {
      const from = Math.ceil(range.c0 - cy * DRIFT)
      const to = Math.floor(range.c1 - cy * DRIFT)
      for (let cx = from; cx <= to; cx += 1) list.push(specFor(cx, cy, cell, photos))
    }
    return list
  }, [range, cell, photos])

  const apply = useCallback((sp: Spec, el: HTMLElement) => {
    const c = cam.current
    el.style.transform = `translate3d(${(sp.wx + c.x + sp.depth * (c.fx - c.x)).toFixed(1)}px, ${(sp.wy + c.y + sp.depth * (c.fy - c.y)).toFixed(1)}px, 0)`
  }, [])

  const rangeFor = useCallback(() => {
    const { cell: cs, size: sz } = live.current
    const c = cam.current
    return {
      c0: Math.floor(-c.x / cs) - 1,
      c1: Math.ceil((-c.x + sz.w) / cs),
      r0: Math.floor(-c.y / cs) - 1,
      r1: Math.ceil((-c.y + sz.h) / cs),
    }
  }, [])

  const frame = useCallback(
    (now: number) => {
      const c = cam.current
      const dt = Math.min(0.05, Math.max(0.001, (now - c.last) / 1000))
      c.last = now
      if (document.hidden) {
        c.raf = 0
        return
      }
      let busy = c.drag
      if (!c.drag) {
        if (c.goal) {
          const k = 140
          const damp = 2 * Math.sqrt(k)
          c.vx += (k * (c.goal.x - c.x) - damp * c.vx) * dt
          c.vy += (k * (c.goal.y - c.y) - damp * c.vy) * dt
          c.x += c.vx * dt
          c.y += c.vy * dt
          if (Math.hypot(c.goal.x - c.x, c.goal.y - c.y) < 0.3 && Math.hypot(c.vx, c.vy) < 2) {
            c.x = c.goal.x
            c.y = c.goal.y
            c.vx = 0
            c.vy = 0
            c.goal = null
          } else busy = true
        } else if (Math.abs(c.vx) > 2 || Math.abs(c.vy) > 2) {
          // Exponential deceleration, like native scrolling.
          const decay = Math.exp(-3.2 * dt)
          c.vx *= decay
          c.vy *= decay
          c.x += c.vx * dt
          c.y += c.vy * dt
          busy = true
        } else {
          c.vx = 0
          c.vy = 0
        }
      }
      // Each photo trails the camera by its own depth: the follower eases after the camera.
      const k = 1 - Math.exp(-9 * dt)
      c.fx += (c.x - c.fx) * k
      c.fy += (c.y - c.fy) * k
      if (Math.abs(c.x - c.fx) < 0.1 && Math.abs(c.y - c.fy) < 0.1) {
        c.fx = c.x
        c.fy = c.y
      } else busy = true
      for (const sp of mounted.current) {
        const el = els.current.get(sp.key)
        if (el) apply(sp, el)
      }
      const next = rangeFor()
      setRange((p) => (p.c0 === next.c0 && p.c1 === next.c1 && p.r0 === next.r0 && p.r1 === next.r1 ? p : next))
      c.raf = busy ? requestAnimationFrame(frame) : 0
    },
    [apply, rangeFor],
  )

  const wake = useCallback(() => {
    const c = cam.current
    if (live.current.reduced) {
      if (c.goal) {
        c.x = c.goal.x
        c.y = c.goal.y
        c.goal = null
      }
      c.vx = 0
      c.vy = 0
      c.fx = c.x
      c.fy = c.y
      for (const sp of mounted.current) {
        const el = els.current.get(sp.key)
        if (el) apply(sp, el)
      }
      const next = rangeFor()
      setRange((p) => (p.c0 === next.c0 && p.c1 === next.c1 && p.r0 === next.r0 && p.r1 === next.r1 ? p : next))
      return
    }
    if (c.raf) return
    c.last = performance.now()
    c.raf = requestAnimationFrame(frame)
  }, [apply, frame, rangeFor])

  useEffect(() => {
    live.current = { cell, size, reduced }
    mounted.current = specs
  })

  useEffect(() => {
    const next = rangeFor()
    setRange((p) => (p.c0 === next.c0 && p.c1 === next.c1 && p.r0 === next.r0 && p.r1 === next.r1 ? p : next))
  }, [cell, size, rangeFor])

  useLayoutEffect(() => {
    const node = frameRef.current
    if (!node) return
    const measure = () => setSize((p) => (node.offsetWidth && (p.w !== node.offsetWidth || p.h !== node.offsetHeight) ? { w: node.offsetWidth, h: node.offsetHeight } : p))
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(node)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const node = frameRef.current
    const c = cam.current
    if (!node) return
    const onWheel = (e: WheelEvent) => {
      if (opened) return
      e.preventDefault()
      c.goal = null
      c.vx = 0
      c.vy = 0
      c.x -= e.deltaX
      c.y -= e.deltaY
      wake()
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      node.removeEventListener('wheel', onWheel)
      cancelAnimationFrame(c.raf)
      c.raf = 0
    }
  }, [opened, wake])

  const glide = (dx: number, dy: number) => {
    const c = cam.current
    const base = c.goal ?? { x: c.x, y: c.y }
    c.goal = { x: base.x + dx, y: base.y + dy }
    wake()
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (opened || (e.pointerType === 'mouse' && e.button !== 0)) return
    if ((e.target as HTMLElement).closest('[data-control]')) return
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, samples: [{ t: performance.now(), x: e.clientX, y: e.clientY }] }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current
    const c = cam.current
    if (!p || p.id !== e.pointerId) return
    if (!p.moved) {
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 5) return
      p.moved = true
      c.drag = true
      c.goal = null
      c.vx = 0
      c.vy = 0
      setDragging(true)
      e.currentTarget.setPointerCapture(e.pointerId)
      const last = p.samples[p.samples.length - 1]
      p.samples = [{ t: performance.now(), x: last.x, y: last.y }]
    }
    const last = p.samples[p.samples.length - 1]
    c.x += e.clientX - last.x
    c.y += e.clientY - last.y
    const now = performance.now()
    p.samples.push({ t: now, x: e.clientX, y: e.clientY })
    while (p.samples.length > 2 && now - p.samples[0].t > 90) p.samples.shift()
    wake()
  }

  const endPress = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = press.current
    const c = cam.current
    if (!p || p.id !== e.pointerId) return
    if (p.moved) {
      // The last 90 ms of motion become the throw.
      const a = p.samples[0]
      const b = p.samples[p.samples.length - 1]
      const span = Math.max(16, b.t - a.t) / 1000
      c.vx = reduced ? 0 : clamp((b.x - a.x) / span, -4000, 4000)
      c.vy = reduced ? 0 : clamp((b.y - a.y) / span, -4000, 4000)
      c.drag = false
      setDragging(false)
      wake()
      suppressUntil.current = performance.now() + 300
    }
    press.current = null
  }

  const onClickCapture = (e: MouseEvent) => {
    if (performance.now() < suppressUntil.current) {
      e.preventDefault()
      e.stopPropagation()
      suppressUntil.current = 0
    }
  }

  const relRect = (el: Element): Rect => {
    const f = frameRef.current?.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    return { left: r.left - (f?.left ?? 0), top: r.top - (f?.top ?? 0), width: r.width, height: r.height }
  }

  const openPhoto = (sp: Spec) => {
    const el = els.current.get(sp.key)
    if (!el) return
    cam.current.goal = null
    cam.current.vx = 0
    cam.current.vy = 0
    setOpened({ key: sp.key, photo: sp.photo, from: relRect(el), closing: false })
    setAnnounce(`${sp.photo.alt} is open`)
    onFocusChange?.(sp.photo)
  }

  const closePhoto = () => {
    if (!opened || opened.closing) return
    const el = els.current.get(opened.key)
    setOpened({ ...opened, closing: true, from: el ? relRect(el) : opened.from })
    setAnnounce('Picture closed')
    onFocusChange?.(null)
  }

  const finishClose = () => {
    if (!opened?.closing) return
    const key = opened.key
    setOpened(null)
    setRefocus(key)
  }

  useEffect(() => {
    if (!refocus) return
    els.current.get(refocus)?.focus({ preventScroll: true })
    setRefocus(null)
  }, [refocus])

  useEffect(() => {
    if (opened && !opened.closing) openRef.current?.focus({ preventScroll: true })
  }, [opened])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && opened) {
      e.preventDefault()
      closePhoto()
      return
    }
    if (opened) return
    const step: Record<string, [number, number]> = { ArrowLeft: [cell, 0], ArrowRight: [-cell, 0], ArrowUp: [0, cell], ArrowDown: [0, -cell] }
    const d = step[e.key]
    if (!d) return
    e.preventDefault()
    glide(d[0], d[1])
  }

  const bringIntoView = (sp: Spec, target: HTMLElement) => {
    if (!target.matches(':focus-visible')) return
    const c = cam.current
    const margin = cell * 0.2
    const x = sp.wx + c.x
    const y = sp.wy + c.y
    let dx = 0
    let dy = 0
    if (x < margin) dx = margin - x
    else if (x + sp.w > size.w - margin) dx = size.w - margin - (x + sp.w)
    if (y < margin) dy = margin - y
    else if (y + sp.h > size.h - margin) dy = size.h - margin - (y + sp.h)
    if (dx || dy) glide(dx, dy)
  }

  const full = { left: 0, top: 0, width: '100%', height: '100%' }
  const from = opened ? { left: opened.from.left, top: opened.from.top, width: opened.from.width, height: opened.from.height } : full
  const sheetCol = Math.round((range.c0 + range.c1) / 2)
  const sheetRow = Math.round((range.r0 + range.r1) / 2)

  return (
    <div className={[s.root, className].filter(Boolean).join(' ')} style={style} data-house="">
      <header className={s.head}>
        <h3 className={s.title}>{label}</h3>
        <span className={s.count}>{photos.length} pictures</span>
      </header>
    <div
      ref={frameRef}
      className={s.frame}
      style={{ aspectRatio }}
      role="region"
      aria-roledescription="pannable board"
      aria-label={`${label} pictures`}
      data-dragging={dragging}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endPress}
      onPointerCancel={endPress}
      onClickCapture={onClickCapture}
      onKeyDown={onKeyDown}
    >
      <motion.div className={s.board} aria-hidden={opened ? true : undefined} animate={opened && !opened.closing ? { scale: reduced ? 1 : 0.97, opacity: 0.55 } : { scale: 1, opacity: 1 }} transition={reduced ? { duration: duration.instant } : spring.smooth}>
        {specs.map((sp) => (
          <button
            key={sp.key}
            ref={(el) => {
              if (el) {
                els.current.set(sp.key, el)
                apply(sp, el)
              } else els.current.delete(sp.key)
            }}
            type="button"
            className={s.tile}
            style={{ width: sp.w, height: sp.h }}
            tabIndex={opened ? -1 : 0}
            aria-label={sp.photo.alt}
            onClick={() => openPhoto(sp)}
            onFocus={(e) => bringIntoView(sp, e.currentTarget)}
          >
            <img className={s.photo} src={sp.photo.src} alt="" width={sp.photo.width} height={sp.photo.height} draggable={false} />
          </button>
        ))}
      </motion.div>
      {opened && (
        <motion.button
          ref={openRef}
          type="button"
          className={s.open}
          aria-label={`Close ${opened.photo.alt}`}
          data-control
          initial={reduced ? { ...full, opacity: 0 } : { ...from }}
          animate={opened.closing ? (reduced ? { ...full, opacity: 0 } : { ...from }) : { ...full, opacity: 1 }}
          transition={reduced ? { duration: duration.standard, ease: easing.standard } : spring.morph}
          onAnimationComplete={finishClose}
          onClick={closePhoto}
        >
          <img className={s.openImage} src={opened.photo.src} alt="" draggable={false} />
        </motion.button>
      )}
      {opened && !opened.closing && (
        <motion.p className={s.caption} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: duration.standard, ease: easing.enter }}>
          <span>{opened.photo.alt}</span>
          <span className={s.captionHint}>Escape closes</span>
        </motion.p>
      )}
      <span className={s.live} role="status" aria-live="polite">{announce}</span>
    </div>
      <footer className={s.foot}>
        <button type="button" className={s.recenter} onClick={() => glide(-cam.current.x, -cam.current.y)}>
          <Maximize2 size={iconSize.md} aria-hidden="true" />
          Recenter
        </button>
        <span className={s.hint}>Drag, scroll or use the arrow keys to drift along the board.</span>
        <span className={s.sheet}>Sheet {sheetCol}, {sheetRow}</span>
      </footer>
    </div>
  )
}
