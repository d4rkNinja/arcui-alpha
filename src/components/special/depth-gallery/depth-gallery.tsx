'use client'
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useTransform, type AnimationPlaybackControls, type MotionValue } from 'motion/react'
import { Bookmark, BookmarkCheck } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import { hikeArt } from './depth-gallery-art'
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

const hikes: (DepthGalleryItem & { trip: string; climb: string; light: string })[] = [
  { id: 'seceda', title: 'Seceda ridgeline', subtitle: 'Val Gardena, Italy', image: hikeArt[0], trip: '4.1 mi', climb: '1,120 ft', light: 'Morning' },
  { id: 'sorapis', title: 'Lago di Sorapis', subtitle: 'Cortina d’Ampezzo, Italy', image: hikeArt[1], trip: '7.4 mi', climb: '1,640 ft', light: 'Midday' },
  { id: 'limides', title: 'Lago Limides', subtitle: 'Cortina d’Ampezzo, Italy', image: hikeArt[2], trip: '2.6 mi', climb: '750 ft', light: 'Sunset' },
  { id: 'siusi', title: 'Alpe di Siusi', subtitle: 'South Tyrol, Italy', image: hikeArt[3], trip: '5.8 mi', climb: '620 ft', light: 'Morning' },
  { id: 'giau', title: 'Passo Giau', subtitle: 'Belluno, Italy', image: hikeArt[4], trip: '3.3 mi', climb: '900 ft', light: 'Overcast' },
  { id: 'torri', title: 'Cinque Torri', subtitle: 'Cortina d’Ampezzo, Italy', image: hikeArt[5], trip: '4.9 mi', climb: '1,010 ft', light: 'Dusk' },
  { id: 'tre-cime', title: 'Tre Cime loop', subtitle: 'Auronzo, Italy', image: hikeArt[6], trip: '6.2 mi', climb: '1,280 ft', light: 'Golden hour' },
  { id: 'travenanzes', title: 'Val Travenanzes', subtitle: 'Cortina d’Ampezzo, Italy', image: hikeArt[7], trip: '9.0 mi', climb: '2,050 ft', light: 'Afternoon' },
]
const sample: DepthGalleryItem[] = hikes

const ASPECT = 1.25

function Slide({ item, i, n, pos, card, active, reduced, onPick }: {
  item: DepthGalleryItem
  i: number
  n: number
  pos: MotionValue<number>
  card: number
  active: number
  reduced: boolean
  onPick: (i: number) => void
}) {
  const d = useTransform(pos, (p) => i - p)
  const x = useTransform(d, (v) => { const c = clamp(v, -1, 1); return card * (0.72 * c + 0.34 * (v - c)) })
  const rotateY = useTransform(d, (v) => (reduced ? 0 : -clamp(v, -1, 1) * 46))
  const scale = useTransform(d, (v) => 1 - Math.min(Math.abs(v), 3) * 0.09)
  const opacity = useTransform(d, (v) => clamp(3.2 - Math.abs(v), 0, 1))
  const shade = useTransform(d, (v) => Math.min(Math.abs(v), 2) * 0.2)
  const drift = useTransform(d, (v) => (reduced ? 0 : clamp(v, -2, 2) * -card * 0.05))
  const front = i === active
  return (
    <motion.div
      className={css.slide}
      role="group"
      aria-roledescription="slide"
      aria-label={`${i + 1} of ${n}: ${item.title}`}
      aria-hidden={!front}
      onClick={() => onPick(i)}
      style={{ x, rotateY, scale, opacity, width: card, height: card * ASPECT, marginLeft: -card / 2, zIndex: Math.max(0, 9 - Math.abs(i - active)) }}
    >
      <span className={css.ground} aria-hidden="true" />
      <span className={css.frame}>
        <motion.img className={css.image} src={item.image} alt={front ? (item.alt ?? item.title) : ''} draggable={false} style={{ x: drift, objectPosition: item.imagePosition }} />
        <motion.span className={css.shade} aria-hidden="true" style={{ opacity: shade }} />
      </span>
      <span className={css.reflection} aria-hidden="true"><img src={item.image} alt="" draggable={false} style={{ objectPosition: item.imagePosition }} /></span>
    </motion.div>
  )
}

/** A depth rail: drag, throw, scroll or use the arrow keys. The front card stands forward while the rest turn and recede. */
export function DepthGallery({
  items = sample,
  label = 'Hikes for this fall',
  index,
  defaultIndex = 2,
  onIndexChange,
  renderCaption,
  className,
}: {
  /** Cards in order. */
  items?: DepthGalleryItem[]
  /** Accessible name of the carousel. */
  label?: string
  /** Controlled front card. Pair with onIndexChange. */
  index?: number
  /** Initial front card when uncontrolled. */
  defaultIndex?: number
  /** Called when a different card settles in front, and while a drag passes over one. */
  onIndexChange?: (index: number) => void
  /** Replaces the caption under the rail. It changes with the front card. */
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
  const [width, setWidth] = useState(544)
  const root = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const run = useRef<AnimationPlaybackControls | undefined>(undefined)
  const activeRef = useRef(start)
  const later = useTimeout()
  const press = useRef<{ x: number; pos: number; last: number; time: number; v: number; moved: boolean } | null>(null)
  const moved = useRef(false)
  const card = Math.round(clamp(width * 0.345, 168, 272))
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
    else run.current = animate(pos, t, { type: 'spring', stiffness: spring.gentle.stiffness, damping: spring.gentle.damping, velocity })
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
    if (!p) return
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
    const projected = pos.get() + p.v * 0.18
    let target = Math.round(projected)
    if (target === Math.round(p.pos) && Math.abs(p.v) > 1) target += p.v > 0 ? 1 : -1
    settle(target, p.v)
  }
  const pick = (i: number) => { if (!moved.current && i !== active) go(i) }

  if (n === 0) return null
  const current = items[active]
  const shift = reduced ? transitions.instant : transitions.enter
  return (
    <div ref={root} className={cx(css.root, className)} role="group" aria-roledescription="carousel" aria-label={label} tabIndex={0} onKeyDown={onKey}>
      <div
        ref={stage}
        className={css.stage}
        style={{ height: card * ASPECT + card * 0.36, perspective: card * 3 }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {items.map((it, i) => <Slide key={it.id} item={it} i={i} n={n} pos={pos} card={card} active={active} reduced={reduced} onPick={pick} />)}
      </div>
      <div className={css.caption}>
        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={current.id} custom={dir} variants={{ in: (d: number) => ({ opacity: 0, y: reduced ? 0 : d * 10 }), at: { opacity: 1, y: 0 }, out: { opacity: 0 } }} initial="in" animate="at" exit="out" transition={shift}>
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
      <div className={css.dots}>
        {items.map((it, i) => (
          <button key={it.id} type="button" tabIndex={-1} className={css.dot} aria-label={`Show ${it.title}`} aria-current={i === active ? 'true' : undefined} onClick={() => go(i)}>
            <motion.span className={css.pip} animate={{ width: i === active ? 20 : 6, opacity: i === active ? 1 : 0.55 }} transition={transitions.press} data-active={i === active || undefined} />
          </button>
        ))}
      </div>
      <span className={css.sr} role="status" aria-live="polite">{`${current.title}, ${active + 1} of ${n}`}</span>
    </div>
  )
}

/** The rail with a hike summary and a save button, as in the preview. */
export function DepthGalleryDemo() {
  const [index, setIndex] = useState(2)
  const [saved, setSaved] = useState<Record<string, boolean>>({})
  const hike = hikes[index]
  const isSaved = !!saved[hike.id]
  return (
    <div className={css.demo}>
      <DepthGallery items={hikes} index={index} onIndexChange={setIndex} />
      <div className={css.footer}>
        <dl className={css.stats}>
          <div><dt>Round trip</dt><dd>{hike.trip}</dd></div>
          <div><dt>Elevation</dt><dd>{hike.climb}</dd></div>
          <div><dt>Best light</dt><dd>{hike.light}</dd></div>
        </dl>
        <button type="button" className={css.save} aria-pressed={isSaved} onClick={() => setSaved((s) => ({ ...s, [hike.id]: !s[hike.id] }))}>
          {isSaved ? <BookmarkCheck size={16} aria-hidden="true" /> : <Bookmark size={16} aria-hidden="true" />}
          {isSaved ? 'Saved' : 'Save hike'}
        </button>
      </div>
    </div>
  )
}
