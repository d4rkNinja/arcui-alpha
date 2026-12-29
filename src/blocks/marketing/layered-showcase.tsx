'use client'
import { motion, useMotionValueEvent, useScroll, useSpring, useTransform, type MotionValue } from 'motion/react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { ElasticIndicator } from '../../design-system/motion/indicator'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { layerArt, PLATE } from './layered-showcase-art'
import s from './layered-showcase.module.css'

export interface ExplodedLayer {
  id: string
  /** Name printed on the label and in the caption. */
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
  { id: 'surface', name: 'Surface', note: 'Semantic tokens', body: 'One soft panel, coloured by tokens so light and dark themes come with it.' },
  { id: 'grid', name: 'Layout grid', note: 'Four columns', body: 'Four columns on a 4px rhythm line up the title, chart and rows.' },
  { id: 'content', name: 'Content', note: 'Tabular figures', body: 'The headline figure reads first, then the week, then the rows.' },
  { id: 'controls', name: 'Controls', note: 'One primary action', body: 'A range switch and a single primary button, both reachable by keyboard.' },
  { id: 'floating', name: 'Floating layer', note: 'The only shadow', body: 'A toast sits above the screen and leaves the layout where it was.' },
]
const sampleEnds: ExplodedEnds = {
  start: { title: 'One screen', body: 'Scroll inside, or choose a layer, to take it apart.' },
  end: { title: 'One screen again', body: 'The five layers settle back into place.' },
}

// Scroll timeline, as shares of the scroll distance.
const OPEN_FROM = 0.02
const OPEN_TO = 0.2
const CLOSE_FROM = 0.8
const CLOSE_TO = 0.96
const SLICE = (CLOSE_FROM - OPEN_TO) / 5
const P = 1600
const RX = 56
const RZ = -34
const GAP = 92
const lerp = (from: number, to: number, t: number) => from + (to - from) * t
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

/** The box the fully separated stack covers on screen, used to centre and scale it. */
const APART = (() => {
  const points = [-1, 1].flatMap((sx) => [-1, 1].flatMap((sy) => [-2, 2].map((sz) => project((sx * PLATE.width) / 2, (sy * PLATE.height) / 2, sz * GAP, 1))))
  const xs = points.map((q) => q.x)
  const ys = points.map((q) => q.y)
  const left = Math.min(...xs)
  const right = Math.max(...xs)
  const top = Math.min(...ys)
  const bottom = Math.max(...ys)
  return { width: right - left, height: bottom - top, cx: (left + right) / 2, cy: (top + bottom) / 2 }
})()

interface Fit { scaleAt: (amount: number) => number; xAt: (amount: number) => number; yAt: (amount: number) => number }

function Plane({ index, spread, dim, focus }: { index: number; spread: MotionValue<number>; dim: boolean; focus: boolean }) {
  const Layer = layerArt[index]
  const z = useTransform(spread, (amount) => (index - 2) * GAP * amount)
  const opacity = useTransform(spread, (amount) => (index === 1 ? amount : 1))
  const outline = useTransform(spread, (amount) => (index === 0 ? 0 : amount))
  return (
    <motion.div className={s.plane} style={{ z, opacity }}>
      <motion.span className={s.outline} data-focus={focus ? '' : undefined} style={{ opacity: outline }} />
      <div className={s.art} data-dim={dim ? '' : undefined}><Layer /></div>
      {focus && index === 0 && <span className={s.outline} data-focus="" />}
    </motion.div>
  )
}

/** A label to the right of the stack, joined to its plate by a leader line that follows while the plate moves. */
function Tag({ index, layer, spread, fit, column, focus }: { index: number; layer: ExplodedLayer; spread: MotionValue<number>; fit: Fit; column: number; focus: boolean }) {
  const at = useTransform(spread, (amount) => {
    const q = project(PLATE.width / 2, -PLATE.height * 0.08, (index - 2) * GAP * amount, amount)
    const k = fit.scaleAt(amount)
    return { x: q.x * k + fit.xAt(amount), y: q.y * k + fit.yAt(amount) }
  })
  const x = useTransform(at, (v) => v.x)
  const y = useTransform(at, (v) => v.y)
  const leader = useTransform(at, (v) => Math.max(0, column - v.x))
  const opacity = useTransform(spread, (amount) => Math.max(0, amount * 2 - 1))
  return (
    <motion.div className={s.tag} style={{ x, y, opacity }} data-focus={focus ? '' : undefined}>
      <motion.span className={s.leader} style={{ width: leader }} />
      <motion.span className={s.tagText} style={{ x: leader }}><strong>{layer.name}</strong><span>{layer.note}</span></motion.span>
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

/** A product screen that separates into five layers as you scroll, brings each one forward in turn, then settles back together. */
export function LayeredShowcase({
  title = 'Built in layers', description = 'Take a sample usage screen apart, from the surface to the toast on top.', layers = sampleLayers, names, ends = sampleEnds,
  scroll = 'container', length = 4, onStopChange, className,
}: LayeredShowcaseProps) {
  const reduced = useReducedMotion()
  const heading = useId()
  const frame = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const scene = useRef<HTMLDivElement>(null)
  const page = scroll === 'page'
  const [size, setSize] = useState({ w: 832, h: 480 })
  const [stop, setStop] = useState(0)
  const named = layers.map((l, i) => ({ ...l, name: names?.[i] ?? l.name }))

  useEffect(() => {
    const node = scene.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setSize({ w: entry.contentRect.width, h: entry.contentRect.height }))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const tagged = size.w >= 560
  const room = tagged ? 180 : 0
  const rest = Math.max(0.1, Math.min((size.h - 16) / PLATE.height, (size.w - 32) / PLATE.width, 1))
  const apart = Math.max(0.1, Math.min((size.h - 24) / APART.height, (size.w - room - 32) / APART.width, 1))
  const fit: Fit = {
    scaleAt: (amount) => lerp(rest, apart, amount),
    xAt: (amount) => (-APART.cx * apart - room / 2) * amount,
    yAt: (amount) => -APART.cy * apart * amount,
  }
  // Labels hang from one column just right of the widest point of the stack.
  const column = (APART.width / 2) * apart - room / 2 + 24

  const { scrollYProgress } = useScroll(page ? { target: track, offset: ['start start', 'end end'] } : { container: frame })
  const eased = useSpring(scrollYProgress, { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })
  const progress = useTransform([scrollYProgress, eased], (v: number[]) => (reduced ? v[0] : v[1]))
  const amount = useTransform(progress, (p) => (reduced ? (stopOf(p) >= 1 && stopOf(p) <= 5 ? 1 : 0) : amountAt(p)))
  const rotateX = useTransform(amount, (t) => t * RX)
  const rotateZ = useTransform(amount, (t) => t * RZ)
  const scale = useTransform(amount, (t) => fit.scaleAt(t))
  const x = useTransform(amount, (t) => fit.xAt(t))
  const y = useTransform(amount, (t) => fit.yAt(t))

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
    const behavior = reduced ? 'auto' : 'smooth'
    if (page) {
      const box = track.current
      if (!box) return
      const top = box.getBoundingClientRect().top + window.scrollY
      window.scrollTo({ top: top + p * (box.offsetHeight - window.innerHeight), behavior })
    } else {
      const node = frame.current
      if (node) node.scrollTo({ top: p * (node.scrollHeight - node.clientHeight), behavior })
    }
  }
  const stepKey = (e: KeyboardEvent<HTMLOListElement>) => {
    const next = { ArrowRight: stop + 1, ArrowLeft: stop - 1, Home: 0, End: 6 }[e.key]
    if (next === undefined) return
    e.preventDefault()
    const target = Math.max(0, Math.min(6, next))
    goTo(target)
    e.currentTarget.querySelectorAll('button')[target]?.focus()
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

      <div ref={scene} className={s.scene} aria-hidden="true" inert>
        <motion.div className={s.fit} style={{ x, y, scale }}>
          <motion.div className={s.group} style={{ rotateX, rotateZ }}>
            {layerArt.map((_, i) => <Plane key={i} index={i} spread={amount} dim={focusIndex >= 0 && focusIndex !== i} focus={focusIndex === i} />)}
          </motion.div>
        </motion.div>
        {tagged && (
          <div className={s.tags}>
            {named.map((layer, i) => <Tag key={layer.id} index={i} layer={layer} spread={amount} fit={fit} column={column} focus={focusIndex === i} />)}
          </div>
        )}
      </div>

      <div className={s.foot}>
        <div className={s.caption} aria-live="polite" aria-atomic="true">
          <p key={stop} className={s.captionBody}><strong>{caption.title}</strong><span>{caption.body}</span></p>
        </div>
        <ol className={s.stops} aria-label="Layers" onKeyDown={stepKey}>
          <ElasticIndicator selector='li:has([aria-current="step"])' className={s.current} />
          {stopNames.map((name, i) => (
            <li key={i}>
              {/* reuse-ok: each short bar is a scroll stop; no library stepper marks scroll positions. */}
              <button type="button" className={s.stopBtn} aria-label={name} title={name} aria-current={stop === i ? 'step' : undefined} onClick={() => goTo(i)} />
            </li>
          ))}
        </ol>
      </div>
    </div>
  )

  return (
    <section data-house className={cx(s.root, className)} aria-labelledby={heading} data-page={page ? '' : undefined} style={vars}>
      {page ? (
        <div ref={track} className={s.track}>{stage}</div>
      ) : (
        <div ref={frame} className={s.frame} tabIndex={0} role="region" aria-label={`${title}. Scroll to take the screen apart.`}>
          <div ref={track} className={s.track}>{stage}</div>
        </div>
      )}
      <ol className={s.sr}>
        {named.map((l) => <li key={l.id}><strong>{l.name}</strong>: {l.body}</li>)}
      </ol>
    </section>
  )
}
