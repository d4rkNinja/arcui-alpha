'use client'
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { layerArt, PLATE } from './layered-showcase-art'
import s from './layered-showcase.module.css'

export interface ExplodedLayer {
  id: string
  /** Name printed on the label and in the side index. */
  name: string
  /** Short note under the name on wide stages. */
  note: string
  /** Caption shown while the layer is in focus. */
  body: string
}
export interface ExplodedEnds {
  start: { title: string; body: string }
  end: { title: string; body: string }
}

const sampleLayers: ExplodedLayer[] = [
  { id: 'frame', name: 'Timber frame', note: 'Posts and juice tray', body: 'Oak posts and a lipped tray carry the load and catch every drop.' },
  { id: 'marks', name: 'Press marks', note: 'Fill lines and widths', body: 'Painted lines show how high to stack the cloths and how wide the basket is.' },
  { id: 'cheese', name: 'Pomace cheese', note: 'Pulp in cloths', body: 'Ground apples are folded into cloths and stacked, pulp and cloth in turn, into a cheese.' },
  { id: 'screw', name: 'Screw and bar', note: 'Pressing force', body: 'The oak screw and the capstan bar press the plate down a quarter turn at a time.' },
  { id: 'juice', name: 'Fresh juice', note: 'Out of the spout', body: 'Juice runs from the tray spout into the jug, about 62 litres in each pressing.' },
]
const sampleEnds: ExplodedEnds = {
  start: { title: 'One press', body: 'Scroll to lift the layers apart.' },
  end: { title: 'One press again', body: 'Five layers settle back into a single press.' },
}

// Scroll timeline, as shares of the scroll distance.
const OPEN_FROM = 0.04
const OPEN_TO = 0.22
const CLOSE_FROM = 0.78
const CLOSE_TO = 0.94
const SLICE = (CLOSE_FROM - OPEN_TO) / 5
const P = 1400
const RX = 58
const RZ = 32
const GAP = 80
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t)

const stopOf = (p: number) => (p < OPEN_TO ? 0 : p >= CLOSE_FROM ? 6 : Math.min(5, 1 + Math.floor((p - OPEN_TO) / SLICE)))
const amountAt = (p: number) => (p < OPEN_FROM ? 0 : p < OPEN_TO ? smooth((p - OPEN_FROM) / (OPEN_TO - OPEN_FROM)) : p < CLOSE_FROM ? 1 : p < CLOSE_TO ? 1 - smooth((p - CLOSE_FROM) / (CLOSE_TO - CLOSE_FROM)) : 0)
const stopProgress = (stop: number) => (stop === 0 ? 0 : stop === 6 ? 1 : OPEN_TO + (stop - 0.5) * SLICE)

/** Projects a point of the stack through the same rotation and perspective the CSS applies. */
function project(x: number, y: number, z: number, tilt: number) {
  const rz = (RZ * tilt * Math.PI) / 180
  const rx = (RX * tilt * Math.PI) / 180
  const x1 = x * Math.cos(rz) - y * Math.sin(rz)
  const y1 = x * Math.sin(rz) + y * Math.cos(rz)
  const y2 = y1 * Math.cos(rx) - z * Math.sin(rx)
  const z2 = y1 * Math.sin(rx) + z * Math.cos(rx)
  const f = P / (P - z2)
  return { x: x1 * f, y: y2 * f }
}

interface Fit { scaleAt: (amount: number) => number; shiftAt: (amount: number) => number }

function Plane({ index, spread, dim, focus }: { index: number; spread: MotionValue<number>; dim: boolean; focus: boolean }) {
  const Layer = layerArt[index]
  const z = useTransform(spread, (a) => (index - 2) * GAP * a)
  const opacity = useTransform(spread, (a) => (index === 1 ? a : 1))
  return (
    <motion.div className={s.plane} style={{ z, opacity }}>
      <div className={s.art} data-dim={dim ? '' : undefined} data-focus={focus ? '' : undefined}><Layer /></div>
    </motion.div>
  )
}

/** A label on the left edge of one plate, joined to it by a leader line that follows the plate while it moves. */
function Tag({ index, layer, tilt, spread, fit, focus, dim, compact }: { index: number; layer: ExplodedLayer; tilt: MotionValue<number>; spread: MotionValue<number>; fit: Fit; focus: boolean; dim: boolean; compact: boolean }) {
  const at = useTransform([tilt, spread], (v: number[]) => {
    const q = project(-PLATE.width / 2, 0, (index - 2) * GAP * v[1], v[0])
    const k = fit.scaleAt(v[1])
    return [q.x * k + fit.shiftAt(v[1]), q.y * k]
  })
  const x = useTransform(at, (v) => v[0])
  const y = useTransform(at, (v) => v[1])
  return (
    <motion.div className={s.tag} style={{ x, y, opacity: spread }} data-focus={focus ? '' : undefined} data-dim={dim ? '' : undefined}>
      <span className={s.tagText}><strong>{layer.name}</strong>{!compact && <small>{layer.note}</small>}</span>
    </motion.div>
  )
}

export interface LayeredShowcaseProps {
  /** Heading of the section. */
  title?: string
  /** One or two sentences under the heading. */
  description?: string
  /** Name, note and caption for each of the five layers, bottom to top. */
  layers?: ExplodedLayer[]
  /** Layer names only, bottom to top. Overrides the names in layers. */
  names?: string[]
  /** Captions shown before the stack separates and after it comes back together. */
  ends?: ExplodedEnds
  /** "container" scrolls inside its own frame, "page" pins the stage to the viewport while the page scrolls. */
  scroll?: 'container' | 'page'
  /** Scroll distance as a multiple of the frame height. */
  length?: number
  /** Called when the stop under the reading position changes: 0 assembled, 1 to 5 the layers, 6 reassembled. */
  onStopChange?: (stop: number) => void
  /** Class on the root section. */
  className?: string
}

/** Scroll to lift a cider press apart into five 3D layers, bring each layer into focus from a side index, then settle the stack again. */
export function LayeredShowcase({
  title = 'Inside the press', description = 'Take a cider press apart one layer at a time, from the oak frame to the first juice.', layers = sampleLayers, names, ends = sampleEnds,
  scroll = 'container', length = 4, onStopChange, className,
}: LayeredShowcaseProps) {
  const reduced = useReducedMotion()
  const heading = useId()
  const frame = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const page = scroll === 'page'
  const [size, setSize] = useState({ w: 540, h: 520 })
  const [stop, setStop] = useState(0)
  const named = layers.map((l, i) => ({ ...l, name: names?.[i] ?? l.name }))

  useEffect(() => {
    const node = scene.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const compact = size.w < 560
  const room = compact ? 84 : 150
  const fit: Fit = {
    scaleAt: (a) => lerp(Math.min(size.h / (PLATE.height + 30), size.w / (PLATE.width + 24), 1.1), Math.min(size.h / 680, (size.w - room) / 580, 1.1), a),
    shiftAt: (a) => (room / 2) * a,
  }

  const { scrollYProgress } = useScroll(page ? { target: track, offset: ['start start', 'end end'] } : { container: frame })
  const eased = useSpring(scrollYProgress, { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })
  const progress = useTransform([scrollYProgress, eased], (v: number[]) => (reduced ? v[0] : v[1]))
  const amount = useTransform(progress, (p) => (reduced ? (stopOf(p) >= 1 && stopOf(p) <= 5 ? 1 : 0) : amountAt(p)))
  const tilt = amount
  const spread = amount
  const rotateX = useTransform(tilt, (t) => t * RX)
  const rotateZ = useTransform(tilt, (t) => t * RZ)
  const scale = useTransform(spread, (a) => fit.scaleAt(a))
  const shift = useTransform(spread, (a) => fit.shiftAt(a))

  const stopRef = useRef(0)
  useMotionValueEvent(progress, 'change', (p) => {
    const next = stopOf(p)
    if (next === stopRef.current) return
    stopRef.current = next
    setStop(next)
    onStopChange?.(next)
  })

  const goTo = (target: number) => {
    const p = stopProgress(target)
    if (page) {
      const box = track.current
      if (!box) return
      const top = box.getBoundingClientRect().top + window.scrollY
      window.scrollTo({ top: top + p * (box.offsetHeight - window.innerHeight), behavior: reduced ? 'auto' : 'smooth' })
    } else {
      const node = frame.current
      if (node) node.scrollTo({ top: p * (node.scrollHeight - node.clientHeight), behavior: reduced ? 'auto' : 'smooth' })
    }
  }

  const caption = stop === 0 ? ends.start : stop === 6 ? ends.end : { title: named[stop - 1].name, body: named[stop - 1].body }
  const stopNames = [ends.start.title, ...named.map((l) => l.name), ends.end.title]
  const focusIndex = stop >= 1 && stop <= 5 ? stop - 1 : -1
  const vars = { ['--len' as string]: length } as CSSProperties

  const stage = (
    <div className={s.stage}>
      <header className={s.head}>
        <h3 id={heading} className={s.title}>{title}</h3>
        {description && <p className={s.desc}>{description}</p>}
      </header>

      <div className={s.body}>
        <div ref={scene} className={s.scene} aria-hidden="true">
          <motion.div className={s.fit} style={{ scale, x: shift, width: PLATE.width, height: PLATE.height }}>
            <motion.div className={s.group} style={{ rotateX, rotateZ }}>
              {layerArt.map((_, i) => <Plane key={i} index={i} spread={spread} dim={focusIndex >= 0 && focusIndex !== i} focus={focusIndex === i} />)}
            </motion.div>
          </motion.div>
          <div className={s.tags}>
            {named.map((layer, i) => <Tag key={layer.id} index={i} layer={layer} tilt={tilt} spread={spread} fit={fit} focus={focusIndex === i} dim={focusIndex >= 0 && focusIndex !== i} compact={compact} />)}
          </div>
        </div>

        <aside className={s.margin}>
          <div className={s.caption} aria-live="polite" aria-atomic="true">
            <p key={stop} className={s.captionBody}><strong>{caption.title}</strong><span>{caption.body}</span></p>
          </div>
          <ol className={s.stops} aria-label="Layers">
            {stopNames.map((name, i) => (
              <li key={i}>
                {/* reuse-ok: each numbered layer row is one hit area with a current-step edge; StepRail tracks task status, not scroll stops. */}
                <button type="button" className={s.stopBtn} data-end={i === 0 || i === 6 ? '' : undefined} aria-current={stop === i ? 'step' : undefined} onClick={() => goTo(i)}>{name}</button>
              </li>
            ))}
          </ol>
        </aside>
      </div>
    </div>
  )

  return (
    <section data-house className={cx(s.root, className)} aria-labelledby={heading} data-page={page ? '' : undefined} style={vars}>
      {page ? (
        <div ref={track} className={s.track}>{stage}</div>
      ) : (
        <div ref={frame} className={s.frame} tabIndex={0} role="region" aria-label={`${title}. Scroll to lift the layers apart.`}>
          <div ref={track} className={s.track}>{stage}</div>
        </div>
      )}
      <ol className={s.sr}>
        {named.map((l) => <li key={l.id}><strong>{l.name}</strong>: {l.body}</li>)}
      </ol>
    </section>
  )
}
