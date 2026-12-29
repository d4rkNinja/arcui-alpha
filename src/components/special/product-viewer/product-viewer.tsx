'use client'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type PanInfo, type Transition } from 'motion/react'
import { Check, ChevronLeft, ChevronRight, Maximize2, ShoppingBag, X } from 'lucide-react'
import { createElement, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, spring } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { ElasticIndicator } from '../../../design-system/motion/indicator'
import { Button } from '../../actions/button/button'
import AnimatedCounter from '../../data-display/animated-counter/animated-counter'
import { FINISH_SWATCHES, LAMP_GLOW, LAMP_SCENE } from './product-viewer-art'
import styles from './product-viewer.module.css'

export interface ProductViewerColor {
  /** Stable id. */
  value: string
  /** Finish name shown in the list and beside the heading. */
  label: string
  /** CSS colour of the chip and of the product in the generated artwork. */
  swatch: string
}

export interface ProductViewerSize {
  /** Stable id. */
  value: string
  /** Name of the size in the list. */
  label: string
  /** Price in whole dollars. */
  price: number
  /** True when unavailable in every finish, or a list of finish values. */
  soldOut?: boolean | string[]
}

export interface ProductViewerProps {
  /** Product name. It also names the photo strip and the large view. */
  name?: string
  /** Finishes with their chip colour. */
  colors?: ProductViewerColor[]
  /** Sizes with prices and sold out flags. */
  sizes?: ProductViewerSize[]
  /** Size whose price shows before one is chosen. */
  defaultPriceSize?: string
  /** Finish selected at first. */
  defaultColor?: string
  /** Magnification of the hover lens and of the large view zoom. */
  zoom?: number
  /** Turns the hover lens on or off. */
  magnifier?: boolean
  /** Width over height of the main photo. */
  aspectRatio?: number
  /** Called when an item is added to the bag. */
  onAdd?: (item: { color: string; size: string }) => void
  /** Class on the root. */
  className?: string
}

const STILL: Transition = { type: false }

const COLORS: ProductViewerColor[] = [
  { value: 'pine', label: 'Pine', swatch: FINISH_SWATCHES.pine },
  { value: 'clay', label: 'Clay', swatch: FINISH_SWATCHES.clay },
  { value: 'graphite', label: 'Graphite', swatch: FINISH_SWATCHES.graphite },
]
const SIZES: ProductViewerSize[] = [
  { value: 'small', label: 'Small', price: 89 },
  { value: 'medium', label: 'Medium', price: 129 },
  { value: 'large', label: 'Large', price: 169, soldOut: ['clay'] },
  { value: 'floor', label: 'Floor', price: 249, soldOut: true },
]
const VIEWS = [
  { box: '0 0 400 500', label: 'On the sideboard' },
  { box: '96 108 208 208', label: 'Shade' },
  { box: '110 270 180 180', label: 'Stem and base' },
]

/** Whether an offer is unavailable in a given finish. */
export function isSoldOut(size: ProductViewerSize, color: string): boolean {
  return size.soldOut === true || (Array.isArray(size.soldOut) && size.soldOut.includes(color))
}

/** Product artwork. The lamp takes its colour from the selected finish; the light and shade ride on top. */
function Scene({ swatch, box, className, fit = 'slice' }: { swatch: string; box: string; className?: string; fit?: 'slice' | 'meet' }) {
  const id = useId()
  const paint: Record<string, string> = { shade: `url(#${id}-shade)`, glow: `url(#${id}-glow)` }
  return (
    <svg className={cx(styles.scene, className)} viewBox={box} preserveAspectRatio={`xMidYMid ${fit}`} style={{ ['--wood' as string]: swatch }} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-shade`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="white" stopOpacity=".28" />
          <stop offset=".45" stopColor="white" stopOpacity="0" />
          <stop offset="1" stopColor="black" stopOpacity=".34" />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={LAMP_GLOW} stopOpacity=".95" />
          <stop offset="1" stopColor={LAMP_GLOW} stopOpacity="0" />
        </radialGradient>
      </defs>
      {LAMP_SCENE.map((s, i) =>
        createElement(s.tag, {
          key: i,
          ...s.attrs,
          style: { fill: s.fill && (paint[s.fill] ?? s.fill), stroke: s.stroke, strokeWidth: s.strokeWidth, opacity: s.opacity, strokeLinecap: 'round' as const },
        }),
      )}
    </svg>
  )
}

/** A product gallery with a hover magnifier, gliding thumbnails, swipe, a large view with zoom, and finish and size pickers. */
export function ProductViewer({
  name = 'Dome table lamp',
  colors = COLORS,
  sizes = SIZES,
  defaultPriceSize = 'medium',
  defaultColor,
  zoom = 2.4,
  magnifier = true,
  aspectRatio = 1,
  onAdd,
  className,
}: ProductViewerProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [color, setColor] = useState(defaultColor ?? colors[0].value)
  const [size, setSize] = useState<string | null>(null)
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  const [lens, setLens] = useState(false)
  const [bag, setBag] = useState(0)
  const [status, setStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const timer = useRef(0)
  const [stage, setStage] = useState({ w: 400, h: 400 })
  const stageRef = useRef<HTMLDivElement>(null)
  const dragged = useRef(false)
  const current = colors.find((c) => c.value === color) ?? colors[0]
  const priceSize = sizes.find((s) => s.value === (size ?? defaultPriceSize)) ?? sizes[0]
  const soldOutNow = sizes.filter((s) => isSoldOut(s, color))
  const R = 56

  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const sx = useSpring(px, spring.responsive)
  const sy = useSpring(py, spring.responsive)
  const lx = reduced ? px : sx
  const ly = reduced ? py : sy
  const lensX = useTransform(lx, (v) => v - R)
  const lensY = useTransform(ly, (v) => v - R)
  const innerX = useTransform(lx, (v) => R - v * zoom)
  const innerY = useTransform(ly, (v) => R - v * zoom)

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setStage({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const step = (dir: number) => setIndex((i) => (i + dir + VIEWS.length) % VIEWS.length)

  const chooseColor = (value: string) => {
    setColor(value)
    setStatus('idle')
    const sel = sizes.find((s) => s.value === size)
    if (sel && isSoldOut(sel, value)) setSize(null)
  }

  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !magnifier) return
    const r = e.currentTarget.getBoundingClientRect()
    px.set(e.clientX - r.left)
    py.set(e.clientY - r.top)
    if (!lens) {
      if (!reduced) { sx.jump(e.clientX - r.left); sy.jump(e.clientY - r.top) }
      setLens(true)
    }
  }
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (Math.abs(info.offset.x) > 48 || Math.abs(info.velocity.x) > 500) { dragged.current = true; step(info.offset.x < 0 ? 1 : -1) }
    window.setTimeout(() => { dragged.current = false }, 0)
  }
  const onPhotoKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
  }

  const addToBag = () => {
    window.clearTimeout(timer.current)
    if (!size) {
      setStatus('error')
    } else {
      setStatus('success')
      setBag((n) => n + 1)
      onAdd?.({ color, size })
    }
    timer.current = window.setTimeout(() => setStatus('idle'), 1800)
  }
  const pickSize = (value: string) => {
    setSize(value)
    setStatus('idle')
  }

  /** Roving radiogroup keys: arrows move and select, skipping unavailable options. */
  const rove = <T,>(e: KeyboardEvent<HTMLElement>, items: T[], at: number, ok: (item: T) => boolean, pick: (item: T) => void) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    const edge = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : null
    if (!dir && edge === null) return
    e.preventDefault()
    let i = edge ?? at
    for (let n = 0; n < items.length; n++) {
      i = edge !== null ? (n === 0 ? edge : i + (edge === 0 ? 1 : -1)) : (i + dir + items.length) % items.length
      if (i < 0 || i >= items.length) return
      if (ok(items[i])) { pick(items[i]); const group = e.currentTarget.parentElement; group?.querySelectorAll<HTMLElement>('[role]')[i]?.focus(); return }
    }
  }

  const photoFade = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: STILL }
    : { initial: { opacity: 0, scale: 0.985 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0 }, transition: transitions.enter }

  const label = `${name}, ${current.label.toLowerCase()}`
  const soldOutLine = soldOutNow.length ? `Sold out in ${current.label.toLowerCase()}: ${soldOutNow.map((s) => s.label).join(', ')}` : '\u00a0'

  return (
    <div className={cx(styles.root, className)} data-house>
      <div className={styles.body}>
        <div className={styles.media}>
          <div
            ref={stageRef}
            className={styles.stage}
            style={{ aspectRatio }}
            onPointerMove={onMove}
            onPointerLeave={() => setLens(false)}
          >
            <AnimatePresence initial={false}>
              <motion.div
                key={`${color}-${index}`}
                className={styles.photo}
                {...photoFade}
                drag={reduced ? false : 'x'}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.2}
                dragSnapToOrigin
                onDragEnd={onDragEnd}
              >
                <Scene swatch={current.swatch} box={VIEWS[index].box} />
              </motion.div>
            </AnimatePresence>
            <button
              type="button"
              className={styles.open}
              aria-label={`${label}, ${VIEWS[index].label.toLowerCase()}, photo ${index + 1} of ${VIEWS.length}. Open the large view`}
              onKeyDown={onPhotoKey}
              onClick={() => { if (!dragged.current) setOpen(true) }}
            />
            <span className={styles.expand} aria-hidden="true"><Maximize2 size={iconSize.md} /></span>
            {magnifier && (
              <motion.div
                className={styles.lens}
                aria-hidden="true"
                style={{ x: lensX, y: lensY, width: R * 2, height: R * 2 }}
                initial={false}
                animate={{ opacity: lens ? 1 : 0, scale: lens ? 1 : 0.9 }}
                transition={reduced ? STILL : transitions.spring}
              >
                <motion.div className={styles.lensInner} style={{ x: innerX, y: innerY, width: stage.w * zoom, height: stage.h * zoom }}>
                  <Scene swatch={current.swatch} box={VIEWS[index].box} />
                </motion.div>
              </motion.div>
            )}
          </div>
          <div className={styles.strip} role="tablist" aria-label={`${name} photos`}>
            {VIEWS.map((v, i) => (
              <button
                key={v.label}
                type="button"
                role="tab"
                aria-selected={index === i}
                aria-label={v.label}
                tabIndex={index === i ? 0 : -1}
                className={styles.thumb}
                onClick={() => setIndex(i)}
                onKeyDown={(e) => rove(e, VIEWS, i, () => true, (item) => setIndex(VIEWS.indexOf(item)))}
              >
                <Scene swatch={current.swatch} box={v.box} />
              </button>
            ))}
            <ElasticIndicator selector='[aria-selected="true"]' className={styles.ring} />
          </div>
        </div>

        <div className={styles.panel}>
          <div className={styles.titleRow}>
            <h3 className={styles.name}>{name}</h3>
            <span className={styles.bag} role="status" aria-label={`In bag, ${bag} ${bag === 1 ? 'item' : 'items'}`}>
              <ShoppingBag size={iconSize.md} aria-hidden="true" />
              <span aria-hidden="true"><AnimatedCounter value={bag} /></span>
            </span>
          </div>
          <p className={styles.price}>
            <span className={styles.amount}><AnimatedCounter value={priceSize.price} prefix="$" /></span>
            <span className={styles.set}>{priceSize.label}</span>
          </p>

          <div className={styles.field}>
            <div className={styles.fieldHead} id={`${uid}-color`}>
              <span className={styles.fieldName}>Color</span>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={current.value} className={styles.fieldValue} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? STILL : transitions.instant}>{current.label}</motion.span>
              </AnimatePresence>
            </div>
            <div className={styles.swatches} role="radiogroup" aria-labelledby={`${uid}-color`}>
              {colors.map((c, i) => (
                <button
                  key={c.value}
                  type="button"
                  role="radio"
                  aria-checked={color === c.value}
                  tabIndex={color === c.value ? 0 : -1}
                  className={styles.swatch}
                  title={c.label}
                  onClick={() => chooseColor(c.value)}
                  onKeyDown={(e) => rove(e, colors, i, () => true, (item) => chooseColor(item.value))}
                >
                  <span className={styles.chip} style={{ background: c.swatch }} aria-hidden="true">{color === c.value && <Check size={iconSize.md} />}</span>
                  <span className={styles.srOnly}>{c.label}</span>
                </button>
              ))}
              <ElasticIndicator selector='[aria-checked="true"]' className={styles.swatchRing} />
            </div>
          </div>

          <div className={styles.field}>
            <div className={styles.fieldHead} id={`${uid}-size`}>
              <span className={styles.fieldName}>Size</span>
              <span className={styles.fieldValue}>{sizes.find((s) => s.value === size)?.label ?? 'Select a size'}</span>
            </div>
            <div className={styles.sizes} role="radiogroup" aria-labelledby={`${uid}-size`}>
              {sizes.map((s, i) => {
                const out = isSoldOut(s, color)
                const first = size ? size === s.value : sizes.findIndex((x) => !isSoldOut(x, color)) === i
                return (
                  <button
                    key={s.value}
                    type="button"
                    role="radio"
                    aria-checked={size === s.value}
                    aria-disabled={out || undefined}
                    aria-label={out ? `${s.label}, sold out` : `${s.label}, $${s.price}`}
                    tabIndex={first ? 0 : -1}
                    className={cx(styles.choice, out && styles.out)}
                    onClick={() => { if (!out) pickSize(s.value) }}
                    onKeyDown={(e) => rove(e, sizes, i, (item) => !isSoldOut(item, color), (item) => pickSize(item.value))}
                  >
                    {s.label}
                  </button>
                )
              })}
              <ElasticIndicator selector='[aria-checked="true"]' className={styles.sizeRing} />
            </div>
          </div>

          <div className={styles.actions}>
            <Button size="lg" className={styles.add} status={status} successLabel="Added to bag" errorLabel="Select a size first" onClick={addToBag}>Add to bag</Button>
            <p className={styles.foot}>{soldOutLine}</p>
          </div>
        </div>
      </div>

      <Viewer open={open} onOpenChange={setOpen} index={index} step={step} setIndex={setIndex} swatch={current.swatch} label={label} zoom={zoom} reduced={reduced} />
    </div>
  )
}

function Viewer({ open, onOpenChange, index, step, setIndex, swatch, label, zoom, reduced }: {
  open: boolean
  onOpenChange: (open: boolean) => void
  index: number
  step: (dir: number) => void
  setIndex: (i: number) => void
  swatch: string
  label: string
  zoom: number
  reduced: boolean
}): ReactNode {
  const [zoomed, setZoomed] = useState(false)
  const [origin, setOrigin] = useState({ x: 50, y: 50 })
  const content = useRef<HTMLDivElement>(null)
  const close = (next: boolean) => { if (!next) setZoomed(false); onOpenChange(next) }
  const pan = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
  }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
  }
  return (
    <DialogPrimitive.Root open={open} onOpenChange={close}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className={styles.scrim} data-house />
        <DialogPrimitive.Content
          ref={content}
          className={styles.viewer}
          data-house
          aria-describedby={undefined}
          onKeyDown={onKey}
          onEscapeKeyDown={(e) => { if (zoomed) { e.preventDefault(); setZoomed(false) } }}
          onOpenAutoFocus={(e) => { e.preventDefault(); content.current?.querySelector<HTMLElement>('[data-close]')?.focus() }}
        >
          <div className={styles.vhead}>
            <DialogPrimitive.Title className={styles.vtitle}>{label}</DialogPrimitive.Title>
            <div className={styles.pager} role="group" aria-label="Photos">
              {VIEWS.map((v, i) => (
                <button key={v.label} type="button" className={cx(styles.pip, index === i && styles.pipOn)} aria-label={`Photo ${i + 1}`} aria-current={index === i} onClick={() => setIndex(i)}>{i + 1}</button>
              ))}
            </div>
            <DialogPrimitive.Close className={styles.close} data-close><X size={iconSize.md} aria-hidden="true" />Close</DialogPrimitive.Close>
          </div>
          <p className={styles.hint}>{VIEWS[index].label}. {zoomed ? 'Move to pan, select to zoom out.' : 'Select the photo to zoom in.'}</p>
          <div className={styles.viewport} onPointerMove={zoomed ? pan : undefined}>
            <button type="button" className={cx(styles.zoomBtn, zoomed && styles.zoomed)} aria-label={zoomed ? 'Zoom out' : 'Zoom in'} aria-pressed={zoomed} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); setZoomed(!zoomed) }}>
              <motion.div className={styles.zoomLayer} animate={{ scale: zoomed ? zoom : 1 }} transition={reduced ? STILL : transitions.spring} style={{ transformOrigin: `${origin.x}% ${origin.y}%` }}>
                <Scene swatch={swatch} box={VIEWS[index].box} fit="meet" />
              </motion.div>
            </button>
            <button type="button" className={cx(styles.nav, styles.navPrev)} aria-label="Previous photo" onClick={() => step(-1)}><ChevronLeft size={iconSize.lg} aria-hidden="true" /></button>
            <button type="button" className={cx(styles.nav, styles.navNext)} aria-label="Next photo" onClick={() => step(1)}><ChevronRight size={iconSize.lg} aria-hidden="true" /></button>
          </div>
          <p className={styles.srOnly} role="status" aria-live="polite">Photo {index + 1} of {VIEWS.length}, {VIEWS[index].label}</p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}

export function ProductViewerDemo() {
  return (
    <div data-house className={styles.demo}>
      <ProductViewer />
      <p className={styles.demoNote}>Sample product. The bag stays in this preview.</p>
    </div>
  )
}
