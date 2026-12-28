'use client'
import { animate, AnimatePresence, motion, useMotionValue, useMotionValueEvent, useTransform, type AnimationPlaybackControls, type MotionValue } from 'motion/react'
import { Flag } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import { stationArt } from './depth-gallery-art'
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

type Station = DepthGalleryItem & { altitude: string; wind: string; headway: string }

const stations: Station[] = [
  { id: 'dellmatt', title: 'Dellmatt depot', subtitle: 'Lower terminus, valley floor', meta: 'First cabin at 07:40', image: stationArt[0], alt: 'A red cabin leaving the valley depot on a rising cable', altitude: '1,240 m', wind: '70 km/h', headway: '8 min' },
  { id: 'larch', title: 'Larch meadow pylon', subtitle: 'Tower 4, above the cattle track', meta: 'Inspected every Monday', image: stationArt[1], alt: 'A yellow cabin passing a steel lattice tower', altitude: '1,610 m', wind: '65 km/h', headway: '8 min' },
  { id: 'cloudline', title: 'Cloudline transfer', subtitle: 'Mid station, cabins change cable', meta: 'Often inside low cloud', image: stationArt[2], alt: 'Two white cabins on a cable running through banks of cloud', altitude: '1,980 m', wind: '60 km/h', headway: '10 min' },
  { id: 'marrow', title: 'Marrow glacier span', subtitle: 'The longest unsupported stretch', meta: 'Rime checks before opening', image: stationArt[3], alt: 'A blue cabin crossing a glacier on a long cable', altitude: '2,340 m', wind: '55 km/h', headway: '12 min' },
  { id: 'kestrel', title: 'Kestrel saddle', subtitle: 'Two towers on an exposed ridge', meta: 'Closes first in a crosswind', image: stationArt[4], alt: 'A red cabin hanging between two towers on a bare ridge', altitude: '2,570 m', wind: '50 km/h', headway: '12 min' },
  { id: 'ridgeback', title: 'Ridgeback summit station', subtitle: 'Upper terminus with a staffed lookout', meta: 'Last cabin down at 17:20', image: stationArt[5], alt: 'The summit station at dusk with a flag and an orange cabin arriving', altitude: '2,860 m', wind: '50 km/h', headway: '12 min' },
  { id: 'night', title: 'Night inspection run', subtitle: 'Crew only, lights on in each cabin', meta: 'Starts after the last guest', image: stationArt[6], alt: 'Two lit cabins on the cable under a night sky', altitude: '2,100 m', wind: '45 km/h', headway: '20 min' },
  { id: 'shed', title: 'Cabin shed', subtitle: 'Parking and repair bay at the depot', meta: 'Twelve cabins fit inside', image: stationArt[7], alt: 'A grey cabin parked in the maintenance shed at sunset', altitude: '1,240 m', wind: 'Not rated', headway: 'Not in service' },
]
const sample: DepthGalleryItem[] = stations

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
  const x = useTransform(d, (v) => { const c = clamp(v, -1, 1); return card * (0.72 * c + 0.34 * (v - c)) - card / 2 })
  const rotateY = useTransform(d, (v) => (reduced ? 0 : -clamp(v, -1, 1) * 46))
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
      onClick={() => onPick(i)}
      style={{ x, rotateY, scale, opacity, width: card, height: card * ASPECT, zIndex: Math.max(0, 9 - Math.abs(i - active)) }}
    >
      <span className={css.frame}>
        <motion.img className={css.image} src={item.image} alt={front ? (item.alt ?? item.title) : ''} draggable={false} style={{ x: drift, objectPosition: item.imagePosition }} />
        <motion.span className={css.haze} aria-hidden="true" style={{ opacity: haze }} />
      </span>
    </motion.div>
  )
}

/** A depth rail of pictures: drag, throw, scroll sideways or use the arrow keys. The front picture stands forward while the others turn and recede. A cable track below marks the position. */
export function DepthGallery({
  items = sample,
  label = 'Stations on the Korvane line',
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
  /** Replaces the caption beside the rail track. It changes with the front picture. */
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
  const fill = n > 1 ? active / (n - 1) : 0
  return (
    <div ref={root} data-house className={cx(css.root, className)} role="group" aria-roledescription="carousel" aria-label={label} tabIndex={0} onKeyDown={onKey}>
      <div
        ref={stage}
        className={css.stage}
        style={{ height: card * ASPECT, perspective: card * 3 }}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {items.map((it, i) => <Slide key={it.id} item={it} i={i} n={n} pos={pos} card={card} active={active} reduced={reduced} onPick={pick} />)}
      </div>
      <div className={css.track}>
        <span className={css.cable} aria-hidden="true" />
        <motion.span className={css.cableFill} aria-hidden="true" initial={false} animate={{ scaleX: fill }} transition={reduced ? transitions.instant : transitions.press} />
        {items.map((it, i) => (
          <button key={it.id} type="button" tabIndex={-1} className={css.stop} aria-label={`Show ${it.title}`} aria-current={i === active ? 'true' : undefined} onClick={() => go(i)}>
            <motion.span className={css.tick} initial={false} animate={{ scaleY: i === active ? 1.8 : 1, opacity: i === active ? 1 : 0.6 }} transition={reduced ? transitions.instant : transitions.press} data-active={i === active || undefined} />
          </button>
        ))}
      </div>
      <div className={css.caption}>
        <span className={css.index} aria-hidden="true">{String(active + 1).padStart(2, '0')}<span className={css.of}> / {String(n).padStart(2, '0')}</span></span>
        <div className={css.text}>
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
      </div>
      <span className={css.sr} role="status" aria-live="polite">{`${current.title}, ${active + 1} of ${n}`}</span>
    </div>
  )
}

/** The rail in a framed panel, with a ledger of station figures in a side column and a flag button in the header. */
export function DepthGalleryDemo() {
  const [index, setIndex] = useState(2)
  const [flagged, setFlagged] = useState<Record<string, boolean>>({})
  const station = stations[index]
  const isFlagged = !!flagged[station.id]
  return (
    <section data-house className={css.demo} aria-label="Korvane line station browser">
      <header className={css.head}>
        <h2 className={css.heading}>Korvane aerial tramway</h2>
        <button type="button" className={css.flag} aria-pressed={isFlagged} onClick={() => setFlagged((s) => ({ ...s, [station.id]: !s[station.id] }))}>
          <Flag size={iconSize.md} aria-hidden="true" />
          {isFlagged ? 'Flagged for crew' : 'Flag for crew'}
        </button>
      </header>
      <div className={css.body}>
        <DepthGallery items={stations} index={index} onIndexChange={setIndex} />
        <aside className={css.ledgerCard} aria-label="Selected station facts">
          <h3 className={css.ledgerTitle}>Station facts</h3>
          <dl className={css.ledger}>
            <div><dt>Altitude</dt><dd>{station.altitude}</dd></div>
            <div><dt>Wind limit</dt><dd>{station.wind}</dd></div>
            <div><dt>Cabin interval</dt><dd>{station.headway}</dd></div>
          </dl>
        </aside>
      </div>
      <p className={css.sampleNote}>Sample station data. Flagging is local to this preview.</p>
    </section>
  )
}
