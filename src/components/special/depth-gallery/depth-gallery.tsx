'use client'
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useSpring, useTransform, type AnimationPlaybackControls, type MotionValue } from 'motion/react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Bookmark } from 'lucide-react'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { defocus, transitions } from '../../../design-system/motion/presets'
import { blur, duration, iconSize, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
import { sceneArt } from './depth-gallery-art'
import css from './depth-gallery.module.css'

export type DepthGalleryItem = {
  id: string
  title: string
  subtitle?: string
  meta?: string
  image: string
  /** CSS object-position for the image, such as "50% 30%". */
  imagePosition?: string
  /** Alt text. Defaults to the title. */
  alt?: string
}

const sample: DepthGalleryItem[] = [
  { id: 'aldra', title: 'Aldra Lake', subtitle: 'Northern range', meta: '6.4 km loop', image: sceneArt[0]!, alt: 'Snow peaks at dusk reflected in a still lake' },
  { id: 'tarn', title: 'Pine Tarn', subtitle: 'Upper valley', meta: '4.1 km return', image: sceneArt[1]!, alt: 'Forested slopes under a bright blue sky' },
  { id: 'mesa', title: 'Copper Basin', subtitle: 'Southern plateau', meta: '9.8 km loop', image: sceneArt[2]!, alt: 'Red ridges at sunset above calm water' },
  { id: 'night', title: 'Moonwater', subtitle: 'Eastern pass', meta: '3.2 km return', image: sceneArt[3]!, alt: 'Blue mountains under a full moon' },
  { id: 'fern', title: 'Fern Hollow', subtitle: 'Coastal hills', meta: '5.5 km loop', image: sceneArt[4]!, alt: 'Green hills in morning haze' },
  { id: 'heather', title: 'Heather Sound', subtitle: 'Western isles', meta: '7.3 km return', image: sceneArt[5]!, alt: 'Violet mountains and a pink evening sky' },
  { id: 'slate', title: 'Slate Fjord', subtitle: 'Far north', meta: '8.0 km loop', image: sceneArt[6]!, alt: 'Grey peaks in pale winter light' },
]

const ASPECT = 1.25

function Slide({ item, i, n, pos, card, active, reduced, look, onPick }: {
  item: DepthGalleryItem
  i: number
  n: number
  pos: MotionValue<number>
  card: number
  active: number
  reduced: boolean
  /** Pointer position over the rail, -0.5 to 0.5 on each axis, already sprung. */
  look: { x: MotionValue<number>; y: MotionValue<number> }
  onPick: (i: number) => void
}) {
  const d = useTransform(pos, (p) => i - p)
  const x = useTransform(d, (v) => { const c = clamp(v, -1, 1); return card * (0.72 * c + 0.34 * (v - c)) - card / 2 })
  // The picture in front also leans a few degrees toward the pointer, so the rail reads as a surface in depth.
  const rotateY = useTransform([d, look.x], ([v, lx]: number[]) => (reduced ? 0 : -clamp(v ?? 0, -1, 1) * 46 + (1 - Math.min(Math.abs(v ?? 0), 1)) * (lx ?? 0) * 10))
  const rotateX = useTransform([d, look.y], ([v, ly]: number[]) => (reduced ? 0 : (1 - Math.min(Math.abs(v ?? 0), 1)) * (ly ?? 0) * -8))
  const scale = useTransform(d, (v) => 1 - Math.min(Math.abs(v), 3) * 0.09)
  const opacity = useTransform(d, (v) => clamp(3.2 - Math.abs(v), 0, 1))
  const haze = useTransform(d, (v) => Math.min(Math.abs(v), 2) * 0.22)
  const drift = useTransform(d, (v) => (reduced ? 0 : clamp(v, -2, 2) * -card * 0.05))
  const front = i === active
  return (
    <motion.div
      className={css.slide}
      role="group"
      aria-roledescription="slide"
      aria-label={`${i + 1} of ${n}: ${item.title}`}
      aria-hidden={!front}
      data-front={front || undefined}
      onClick={() => onPick(i)}
      style={{ x, rotateY, rotateX, scale, opacity, width: card, height: card * ASPECT, zIndex: Math.max(0, 9 - Math.abs(i - active)) }}
    >
      <span className={css.shadow} aria-hidden="true" />
      <span className={css.frame}>
        <motion.img className={css.image} src={item.image} alt={front ? (item.alt ?? item.title) : ''} draggable={false} style={{ x: drift, objectPosition: item.imagePosition }} />
        <motion.span className={css.haze} aria-hidden="true" style={{ opacity: haze }} />
      </span>
      <span className={css.reflection} aria-hidden="true">
        <motion.img className={css.image} src={item.image} alt="" draggable={false} style={{ x: drift, objectPosition: item.imagePosition }} />
      </span>
    </motion.div>
  )
}

/** A depth rail of pictures: drag, throw, scroll sideways or use the arrow keys. The front picture stands forward while the others turn and recede, each with a soft grounded shadow and a quiet reflection. */
export function DepthGallery({
  items = sample,
  label = 'Places',
  index,
  defaultIndex = 2,
  onIndexChange,
  renderCaption,
  className,
}: {
  /** Pictures in order. */
  items?: DepthGalleryItem[]
  /** Accessible name of the rail. */
  label?: string
  /** Controlled front picture. Pair with onIndexChange. */
  index?: number
  /** Initial front picture when uncontrolled. */
  defaultIndex?: number
  /** Called when a different picture settles in front, and while a drag passes over one. */
  onIndexChange?: (index: number) => void
  /** Replaces the caption under the rail. It changes with the front picture. */
  renderCaption?: (item: DepthGalleryItem, index: number) => ReactNode
  /** Extra class on the root. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const n = items.length
  const start = clamp(index ?? defaultIndex, 0, Math.max(0, n - 1))
  const pos = useMotionValue(start)
  const [active, setActive] = useState(start)
  const [dir, setDir] = useState(1)
  const [width, setWidth] = useState(640)
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const run = useRef<AnimationPlaybackControls | undefined>(undefined)
  const activeRef = useRef(start)
  const later = useTimeout()
  const aimX = useMotionValue(0)
  const aimY = useMotionValue(0)
  const lookX = useSpring(aimX, spring.gentle)
  const lookY = useSpring(aimY, spring.gentle)
  const press = useRef<{ x: number; pos: number; last: number; time: number; v: number; moved: boolean } | null>(null)
  const moved = useRef(false)
  const card = Math.round(clamp(width * 0.46, 168, 272))
  const step = card * 0.62

  useLayoutEffect(() => {
    const el = root.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const settle = (target: number, velocity = 0) => {
    const t = clamp(Math.round(target), 0, n - 1)
    run.current?.stop()
    if (reduced) pos.set(t)
    else run.current = animate(pos, t, { ...spring.gentle, velocity })
  }
  useEffect(() => () => run.current?.stop(), [])
  useMotionValueEvent(pos, 'change', (v) => {
    const a = clamp(Math.round(v), 0, n - 1)
    if (a === activeRef.current) return
    setDir(a > activeRef.current ? 1 : -1)
    activeRef.current = a
    setActive(a)
    onIndexChange?.(a)
  })
  useEffect(() => {
    if (index !== undefined && index !== activeRef.current) settle(index)
  })

  useEffect(() => {
    const el = stage.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      e.preventDefault()
      run.current?.stop()
      pos.set(clamp(pos.get() + e.deltaX / (step * 1.4), -0.3, n - 0.7))
      later(() => settle(pos.get()), 140)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  })

  const go = (i: number) => settle(i)
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(active + 1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(active - 1) }
    else if (e.key === 'Home') { e.preventDefault(); go(0) }
    else if (e.key === 'End') { e.preventDefault(); go(n - 1) }
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    moved.current = false
    run.current?.stop()
    press.current = { x: e.clientX, pos: pos.get(), last: e.clientX, time: e.timeStamp, v: 0, moved: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const p = press.current
    if (!p) {
      if (e.pointerType === 'mouse' && !reduced) {
        const r = e.currentTarget.getBoundingClientRect()
        aimX.set(clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5))
        aimY.set(clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5))
      }
      return
    }
    const dx = e.clientX - p.x
    if (!p.moved && Math.abs(dx) < 5) return
    if (!p.moved) { p.moved = true; moved.current = true; e.currentTarget.setPointerCapture(e.pointerId) }
    const dt = Math.max(1, e.timeStamp - p.time)
    p.v = ((p.last - e.clientX) / step / dt) * 1000
    p.last = e.clientX
    p.time = e.timeStamp
    const raw = p.pos - dx / step
    const over = raw < 0 ? raw : raw > n - 1 ? raw - (n - 1) : 0
    pos.set(raw - over * 0.65)
  }
  const onUp = () => {
    const p = press.current
    press.current = null
    if (!p?.moved) return
    const projected = pos.get() + clamp(p.v * 0.18, -3, 3)
    let target = Math.round(projected)
    if (target === Math.round(p.pos) && Math.abs(p.v) > 1) target += p.v > 0 ? 1 : -1
    settle(target, p.v)
  }
  const pick = (i: number) => { if (!moved.current && i !== active) go(i) }

  if (n === 0) return null
  const current = items[active]
  const shift = reduced ? transitions.instant : { ...transitions.enter, delay: duration.instant }
  return (
    <div ref={root} data-house className={cx(css.root, className)} role="group" aria-roledescription="carousel" aria-label={label} tabIndex={0} onKeyDown={onKey}>
      <div
        ref={stage}
        className={css.stage}
        style={{ height: card * ASPECT + card * 0.24, perspective: card * 3 }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={() => { aimX.set(0); aimY.set(0) }}
      >
        {items.map((it, i) => <Slide key={it.id} item={it} i={i} n={n} pos={pos} card={card} active={active} reduced={reduced} look={{ x: lookX, y: lookY }} onPick={pick} />)}
      </div>
      <div className={css.track}>
        <ElasticIndicator selector='[aria-current="true"] > span' className={css.indicator} />
        {items.map((it, i) => (
          <button key={it.id} type="button" tabIndex={-1} className={css.stop} aria-label={`Show ${it.title}`} aria-current={i === active ? 'true' : undefined} onClick={() => go(i)}>
            <span className={css.tick} />
          </button>
        ))}
      </div>
      <div className={css.caption}>
        {/* popLayout: the old words fade out over the same spot, so the caption is never blank between places. */}
          <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div key={current.id} custom={dir} className={css.captionInner} variants={{ in: (d: number) => ({ opacity: 0, y: reduced ? 0 : d * 10, filter: defocus(blur.soft) }), at: { opacity: 1, y: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }, out: { opacity: 0, transition: transitions.instant } }} initial="in" animate="at" exit="out" transition={shift}>
            {renderCaption ? renderCaption(current, active) : (
              <>
                <div className={css.title}>{current.title}</div>
                {current.subtitle && <div className={css.subtitle}>{current.subtitle}</div>}
                {current.meta && <div className={css.meta}>{current.meta}</div>}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <span className={css.sr} role="status" aria-live="polite">{`${current.title}, ${active + 1} of ${n}`}</span>
    </div>
  )
}

/** The rail with a save action for the picture in front. */
export function DepthGalleryDemo() {
  const [front, setFront] = useState(2)
  const [saved, setSaved] = useState<string[]>([])
  const item = sample[front]!
  const kept = saved.includes(item.id)
  return (
    <div className={css.demo} data-house="">
      <DepthGallery onIndexChange={setFront} />
      <Button variant={kept ? 'soft' : 'primary'} className={css.save} aria-pressed={kept} onClick={() => setSaved((all) => (kept ? all.filter((id) => id !== item.id) : [...all, item.id]))}>
        <Bookmark size={iconSize.sm} fill={kept ? 'currentColor' : 'none'} aria-hidden="true" />
        {kept ? 'Saved' : 'Save place'}
      </Button>
      <p className={css.sampleNote}>Sample places. Saving stays on this page.</p>
    </div>
  )
}
