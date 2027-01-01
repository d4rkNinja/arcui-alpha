'use client'
import { animate, motion, useMotionValue, useTransform, useVelocity } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { floorPlan } from './zoom-lens-art'
import styles from './zoom-lens.module.css'

export interface ZoomLensProps {
  /** The content to inspect. It renders once as the page and again, inert and aria-hidden, inside the lens. */
  children?: ReactNode
  /** Controlled zoom factor. */
  zoom?: number
  /** Initial zoom when uncontrolled. */
  defaultZoom?: number
  /** Called when scroll, pinch or keys change the zoom. */
  onZoomChange?: (zoom: number) => void
  /** Lowest zoom. */
  minZoom?: number
  /** Highest zoom. */
  maxZoom?: number
  /** Lens diameter in px. It never takes more than about half the width of the content. */
  size?: number
  /** Lens radius in px. Older way to set size; size wins when both are given. */
  radius?: number
  /** follow trails the mouse and hides on leave; drag keeps the lens out to drag and throw; auto follows a mouse and drags on touch screens. */
  mode?: 'auto' | 'follow' | 'drag'
  /** Resting position before anyone moves the lens, as fractions of the content box. */
  defaultPosition?: { x: number; y: number }
  /** Show zoom presets under the content. */
  showControls?: boolean
  /** Accessible name. The current zoom is appended. */
  label?: string
  /** Extra class on the root. */
  className?: string
  /** Inline styles on the root. */
  style?: CSSProperties
}

function SamplePlan() {
  return (
    <figure className={styles.card}>
      <img className={styles.photo} src={floorPlan} alt="Floor plan of level 3 with two meeting rooms, two phone booths, a kitchen, a library and desks 301 to 340" width={600} height={400} draggable={false} />
      <figcaption className={styles.caption}>
        <span className={styles.captionTitle}>Level 3 floor plan</span>
        <span className={styles.captionKey}>Harbor House, sample drawing</span>
      </figcaption>
    </figure>
  )
}

const RIM = 1.16
const PRESETS = [2, 3, 4]

/** A round glass lens over any content. It trails a mouse on a spring, drags and throws on touch, bends the picture at the rim and zooms with scroll, pinch or keys. */
export function ZoomLens({
  children = <SamplePlan />, zoom, defaultZoom = 2.4, onZoomChange, minZoom = 1.4, maxZoom = 5, size: sizeProp, radius,
  mode = 'auto', defaultPosition = { x: 0.5, y: 0.5 }, showControls = false, label = 'Floor plan lens', className, style,
}: ZoomLensProps) {
  const wanted = sizeProp ?? (radius ? radius * 2 : 192)
  const reduced = useReducedMotion()
  const later = useTimeout()
  const rootRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [gutter, setGutter] = useState(0)
  const size = box.w ? Math.min(wanted, Math.round(box.w * 0.52)) : wanted
  const [coarse, setCoarse] = useState(false)
  const [hover, setHover] = useState(false)
  const [readout, setReadout] = useState(false)
  const [held, setHeld] = useState(false)
  const [innerZoom, setInnerZoom] = useState(defaultZoom)
  const z = clamp(zoom ?? innerZoom, minZoom, maxZoom)
  const modeNow = mode === 'auto' ? (coarse ? 'drag' : 'follow') : mode
  const visible = modeNow === 'drag' || hover

  const lx = useMotionValue(0)
  const ly = useMotionValue(0)
  const zv = useMotionValue(z)
  const placed = useRef(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const gesture = useRef<{ grab: { x: number; y: number } | null; start: { x: number; y: number }; moved: boolean; pinch: number; pinchZoom: number }>({ grab: null, start: { x: 0, y: 0 }, moved: false, pinch: 0, pinchZoom: z })
  const zoomRef = useRef(z)
  zoomRef.current = z

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const q = window.matchMedia('(pointer: coarse)')
    const set = () => setCoarse(q.matches)
    set()
    q.addEventListener('change', set)
    return () => q.removeEventListener('change', set)
  }, [])

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const read = () => {
      const rect = el.getBoundingClientRect()
      // The room left beside the content, so a lens hanging past the edge never scrolls the page.
      setGutter(Math.max(0, Math.floor(Math.min(rect.left, document.documentElement.clientWidth - rect.right))))
      setBox({ w: el.offsetWidth, h: el.offsetHeight })
    }
    read()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    if (box.w > 0 && !placed.current) {
      placed.current = true
      lx.set(box.w * defaultPosition.x)
      ly.set(box.h * defaultPosition.y)
    }
  }, [box, defaultPosition.x, defaultPosition.y, lx, ly])

  useEffect(() => {
    if (reduced) zv.set(z)
    else void animate(zv, z, transitions.spring)
  }, [z, reduced, zv])

  const setZoom = useCallback((next: number) => {
    const value = clamp(next, minZoom, maxZoom)
    if (value === zoomRef.current) return
    setInnerZoom(value)
    onZoomChange?.(value)
    setReadout(true)
    later(() => setReadout(false), 900)
  }, [minZoom, maxZoom, onZoomChange, later])

  const place = useCallback((x: number, y: number, smooth: boolean) => {
    const px = clamp(x, 0, box.w)
    const py = clamp(y, 0, box.h)
    if (smooth && !reduced) {
      void animate(lx, px, transitions.spring)
      void animate(ly, py, transitions.spring)
    } else {
      lx.stop(); ly.stop()
      lx.set(px); ly.set(py)
    }
  }, [box, reduced, lx, ly])

  const local = (e: { clientX: number; clientY: number }) => {
    const r = rootRef.current?.getBoundingClientRect()
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) }
  }
  const overLens = (p: { x: number; y: number }) => Math.hypot(p.x - lx.get(), p.y - ly.get()) <= size / 2

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (modeNow !== 'drag' || (e.pointerType === 'mouse' && e.button !== 0)) return
    const p = local(e)
    pointers.current.set(e.pointerId, p)
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* released */ }
    const g = gesture.current
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      g.pinch = Math.hypot(a.x - b.x, a.y - b.y)
      g.pinchZoom = zoomRef.current
      g.grab = null
      return
    }
    g.start = p
    g.moved = false
    lx.stop(); ly.stop()
    g.grab = overLens(p) ? { x: p.x - lx.get(), y: p.y - ly.get() } : null
    setHeld(g.grab !== null)
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = local(e)
    if (modeNow === 'follow') {
      if (!hover) { setHover(true); place(p.x, p.y, false) } else place(p.x, p.y, true)
      return
    }
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, p)
    const g = gesture.current
    if (pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()]
      if (g.pinch > 0) setZoom(g.pinchZoom * (Math.hypot(a.x - b.x, a.y - b.y) / g.pinch))
      return
    }
    if (Math.hypot(p.x - g.start.x, p.y - g.start.y) > 6) g.moved = true
    if (g.grab) place(p.x - g.grab.x, p.y - g.grab.y, false)
  }

  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (modeNow !== 'drag' || !pointers.current.has(e.pointerId)) return
    const p = local(e)
    pointers.current.delete(e.pointerId)
    setHeld(false)
    const g = gesture.current
    if (pointers.current.size > 0) { g.grab = null; return }
    if (g.grab && g.moved) {
      place(lx.get() + lx.getVelocity() * 0.12, ly.get() + ly.getVelocity() * 0.12, true)
    } else if (!g.moved && !g.grab) {
      place(p.x, p.y, true)
    }
    g.grab = null
    g.pinch = 0
  }

  useEffect(() => {
    const el = rootRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      const r = el.getBoundingClientRect()
      const p = { x: e.clientX - r.left, y: e.clientY - r.top }
      if (!visible || Math.hypot(p.x - lx.get(), p.y - ly.get()) > size / 2) return
      e.preventDefault()
      setZoom(zoomRef.current * Math.exp(-e.deltaY * 0.0025))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [visible, size, lx, ly, setZoom])

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 72 : 24
    const dir: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }
    if (dir[e.key]) { e.preventDefault(); setHover(true); place(lx.get() + dir[e.key][0], ly.get() + dir[e.key][1], true); return }
    if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(zoomRef.current + 0.25) }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(zoomRef.current - 0.25) }
    else if (e.key === 'Home') { e.preventDefault(); setHover(true); place(box.w / 2, box.h / 2, true) }
    else if (e.key === 'Escape' && modeNow === 'follow') setHover(false)
  }

  const left = useTransform(lx, (v) => v - size / 2)
  const top = useTransform(ly, (v) => v - size / 2)
  const lens = useTransform([lx, ly, zv], ([x, y, k]: number[]) => `translate(${size / 2 - x * k}px, ${size / 2 - y * k}px) scale(${k})`)
  const rim = useTransform([lx, ly, zv], ([x, y, k]: number[]) => `translate(${size / 2 - x * k * RIM}px, ${size / 2 - y * k * RIM}px) scale(${k * RIM})`)
  const speed = useVelocity(lx)
  const glint = useTransform(speed, (v) => clamp(-v * 0.04, -size * 0.25, size * 0.25))
  const readoutText = `${z.toFixed(1)}\u00d7`

  const copy: CSSProperties = { width: box.w, height: box.h }
  const lensView = (
    <div
      ref={rootRef}
      className={cx(styles.root, modeNow === 'drag' && styles.drag, className)}
      data-lens={visible || undefined}
      style={{ overflowClipMargin: Math.min(size / 2, gutter), ...style }}
      data-house=""
      role="group"
      aria-roledescription="magnifier"
      aria-label={`${label}, ${z.toFixed(1)}x zoom`}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onPointerEnter={(e) => { if (modeNow === 'follow') { if (!hover && e.pointerType === 'mouse') { const p = local(e); place(p.x, p.y, false) } setHover(true) } }}
      onPointerLeave={(e) => { if (modeNow === 'follow' && e.pointerType === 'mouse') setHover(false) }}
      onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) setHover(true) }}
      onBlur={() => { if (modeNow === 'follow') setHover(false) }}
      onKeyDown={onKeyDown}
    >
      <div className={styles.page}>{children}</div>
      <motion.div
        className={styles.lens}
        aria-hidden="true"
        initial={false}
        animate={{ opacity: visible ? 1 : 0, scale: reduced ? 1 : held ? 1.06 : visible ? 1 : 0.85 }}
        transition={reduced ? { duration: duration.fast } : held ? transitions.press : { duration: duration.standard, ease: easing.enter }}
        style={{ width: size, height: size, left, top }}
      >
        <motion.div className={styles.copy} style={{ ...copy, transform: lens }} inert>{children}</motion.div>
        <div className={styles.rimMask}>
          <motion.div className={styles.copy} style={{ ...copy, transform: rim }} inert>{children}</motion.div>
        </div>
        <motion.span className={styles.glint} style={{ x: reduced ? 0 : glint }} />
        <span className={styles.ring} />
        <span className={styles.readout} data-on={readout || undefined}>{readoutText}</span>
      </motion.div>
    </div>
  )
  if (!showControls) return lensView
  return (
    <div className={styles.shell}>
      {lensView}
      <div className={styles.controls}>
        <SegmentedControl
          label="Zoom level"
          options={PRESETS.map((value) => ({ value: String(value), label: `${value}×` }))}
          value={String(z)}
          onValueChange={(value) => setZoom(Number(value))}
        />
      </div>
    </div>
  )
}

/** Preview: the plan with zoom presets and a line saying how to work the lens. */
export function ZoomLensDemo() {
  return (
    <div className={styles.demo} data-house="">
      <ZoomLens showControls defaultZoom={2} mode="drag" />
      <p className={styles.demoNote}>Drag the lens or use the arrow keys. Scroll, pinch or press plus and minus to zoom.</p>
    </div>
  )
}
