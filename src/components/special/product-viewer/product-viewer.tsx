'use client'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type PanInfo } from 'motion/react'
import { ChevronLeft, ChevronRight, Maximize2, ShoppingBag, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { spring } from '../../../design-system/tokens/tokens'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import styles from './product-viewer.module.css'

export interface ProductViewerColor {
  /** Stable id. */
  value: string
  /** Name shown beside "Color". */
  label: string
  /** CSS color of the swatch and of the duvet in the generated artwork. */
  swatch: string
}

export interface ProductViewerSize {
  /** Stable id. */
  value: string
  /** Text on the button. */
  label: string
  /** Price in whole dollars. */
  price: number
  /** True when sold out in every color, or a list of color values. */
  soldOut?: boolean | string[]
}

export interface ProductViewerProps {
  /** Product name, also names the gallery and its viewer. */
  name?: string
  /** Colors with their swatch. */
  colors?: ProductViewerColor[]
  /** Sizes with prices and sold out flags. */
  sizes?: ProductViewerSize[]
  /** Size that sets the price before one is chosen. */
  defaultPriceSize?: string
  /** Starting color value. */
  defaultColor?: string
  /** Magnification of the hover lens and of the fullscreen zoom. */
  zoom?: number
  /** Turns the hover lens on or off. */
  magnifier?: boolean
  /** Aspect ratio of the main photo, width / height. */
  aspectRatio?: number
  /** Called when a size is added to the bag. */
  onAdd?: (item: { color: string; size: string }) => void
  /** Class on the root. */
  className?: string
}

const COLORS: ProductViewerColor[] = [
  { value: 'oat', label: 'Oat', swatch: 'color-mix(in oklab, var(--tone-amber) 22%, white)' },
  { value: 'moss', label: 'Moss', swatch: 'color-mix(in oklab, var(--success) 55%, black)' },
  { value: 'walnut', label: 'Walnut', swatch: 'color-mix(in oklab, var(--warning) 45%, black)' },
]
const SIZES: ProductViewerSize[] = [
  { value: 'twin', label: 'Twin', price: 198, soldOut: ['walnut'] },
  { value: 'full', label: 'Full', price: 228 },
  { value: 'queen', label: 'Queen', price: 248 },
  { value: 'king', label: 'King', price: 278 },
  { value: 'cal-king', label: 'Cal king', price: 288, soldOut: true },
]
const VIEWS = [
  { box: '0 0 400 500', label: 'Bedroom view' },
  { box: '80 190 250 313', label: 'Pillows and duvet' },
  { box: '130 330 130 163', label: 'Fabric detail' },
]

/** Whether a size is sold out in a given color. */
export function isSoldOut(size: ProductViewerSize, color: string): boolean {
  return size.soldOut === true || (Array.isArray(size.soldOut) && size.soldOut.includes(color))
}

/** Generated bedroom artwork. The duvet takes its color from the selected variant. */
function Scene({ swatch, box, className }: { swatch: string; box: string; className?: string }) {
  return (
    <svg className={cx(styles.scene, className)} viewBox={box} preserveAspectRatio="xMidYMid slice" style={{ ['--duvet' as string]: swatch }} aria-hidden="true">
      <rect className={styles.wall} width="400" height="500" />
      <polygon className={styles.sun} points="120,0 190,0 330,330 200,330" />
      <polygon className={styles.sun} points="230,0 262,0 400,300 360,300" />
      <g className={styles.leaves}>
        <ellipse cx="150" cy="120" rx="22" ry="8" /><ellipse cx="180" cy="150" rx="26" ry="9" /><ellipse cx="212" cy="130" rx="20" ry="7" />
        <ellipse cx="250" cy="170" rx="28" ry="9" /><ellipse cx="290" cy="150" rx="22" ry="8" /><ellipse cx="320" cy="200" rx="26" ry="9" />
      </g>
      <rect className={styles.frame} x="0" y="30" width="50" height="230" />
      <rect className={styles.glass} x="0" y="38" width="38" height="214" />
      <path className={styles.sill} d="M0 262h74v10H0z" />
      <ellipse className={styles.bowl} cx="52" cy="258" rx="26" ry="9" />
      <path className={styles.branch} d="M400 130c-30 10-50 40-80 52M372 150c-6-16-2-28 6-34M350 164c0-14 8-24 18-28" />
      <g className={styles.buds}><circle cx="378" cy="116" r="4" /><circle cx="366" cy="136" r="3" /><circle cx="334" cy="176" r="4" /></g>
      <rect className={styles.floor} y="395" width="400" height="105" />
      <path className={styles.rug} d="M10 500 60 440h300l40 60z" />
      <path className={styles.rugLines} d="M40 460h320M28 476h344M18 490h364" />
      <rect className={styles.stand} x="340" y="280" width="60" height="112" />
      <rect className={styles.lampBase} x="364" y="222" width="14" height="60" rx="4" />
      <path className={styles.lampShade} d="M340 224c0-30 18-46 31-46s31 16 31 46z" />
      <rect className={styles.bedFrame} x="26" y="345" width="344" height="52" rx="4" />
      <rect className={styles.bedShade} x="26" y="380" width="344" height="17" rx="4" />
      <path className={styles.headboard} d="M270 250c20-20 70-20 84 0v110H270z" />
      <path className={styles.duvet} d="M10 330c50-36 120-50 190-50 80 0 150 20 192 56 6 8 4 22-4 28l-24 14H60c-30 0-52-16-50-48z" />
      <path className={styles.duvetLo} d="M10 345c40 14 90 22 140 22 90 0 180-8 238-30l-6 40-24 14H60c-30 0-52-16-50-46z" />
      <path className={styles.duvetHi} d="M70 318c60-26 130-30 200-18 30 6 60 16 84 32-60-14-120-18-180-12-40 4-80 6-104-2z" />
      <path className={styles.fold} d="M60 346c50-20 100-22 150-12M180 352c60-10 120-8 170 10M110 318c40-10 80-10 120-4" />
      <g className={styles.pillow}>
        <path d="M110 262c20-14 80-18 120-10l6 36c-40 12-100 10-130-2z" />
        <path d="M250 254c30-12 80-12 110 4l-4 36c-30 10-80 10-112-2z" />
        <path className={styles.pillowFront} d="M160 282c20-10 70-14 100-6l4 32c-34 10-84 8-108-2z" />
      </g>
    </svg>
  )
}

/** Product media: a hover lens, a thumbnail rail, swipe, a fullscreen viewer, and color and size pickers. */
export function ProductViewer({
  name = 'Washed linen duvet set',
  colors = COLORS,
  sizes = SIZES,
  defaultPriceSize = 'queen',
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
  const [note, setNote] = useState('')
  const [stage, setStage] = useState({ w: 400, h: 500 })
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

  const step = (dir: number) => setIndex((i) => (i + dir + VIEWS.length) % VIEWS.length)

  const chooseColor = (value: string) => {
    setColor(value)
    setNote('')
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
    if (!size) { setNote('Select a size first.'); return }
    setNote('')
    setBag((n) => n + 1)
    onAdd?.({ color, size })
  }

  /** Roving radiogroup keys: arrows move and select, skipping disabled options. */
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
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : { initial: { opacity: 0, filter: 'blur(6px)' }, animate: { opacity: 1, filter: 'blur(0px)' }, exit: { opacity: 0 }, transition: transitions.enter }

  const label = `${name}, ${current.label.toLowerCase()}`

  return (
    <div className={cx(styles.root, className)}>
      <div className={styles.gallery}>
        <div className={styles.rail} role="tablist" aria-label={`${name} photos`} aria-orientation="vertical">
          {VIEWS.map((v, i) => (
            <button
              key={v.label}
              type="button"
              role="tab"
              aria-selected={index === i}
              aria-label={`${v.label}, photo ${i + 1} of ${VIEWS.length}`}
              tabIndex={index === i ? 0 : -1}
              className={styles.thumb}
              onClick={() => setIndex(i)}
              onKeyDown={(e) => rove(e, VIEWS, i, () => true, (item) => setIndex(VIEWS.indexOf(item)))}
            >
              {index === i && <motion.span layoutId={`${uid}-thumb`} className={styles.thumbRing} transition={reduced ? { duration: 0 } : transitions.layout} />}
              <Scene swatch={current.swatch} box={v.box} className={styles.thumbArt} />
            </button>
          ))}
        </div>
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
            aria-label={`${label}, ${VIEWS[index].label.toLowerCase()}, photo ${index + 1} of ${VIEWS.length}. Open fullscreen`}
            onKeyDown={onPhotoKey}
            onClick={() => { if (!dragged.current) setOpen(true) }}
          />
          <span className={styles.expand} aria-hidden="true"><Maximize2 size={16} /></span>
          <div className={styles.dots} aria-hidden="true">{VIEWS.map((v, i) => <span key={v.label} className={cx(styles.dot, index === i && styles.dotOn)} />)}</div>
          {magnifier && (
            <motion.div
              className={styles.lens}
              aria-hidden="true"
              style={{ x: lensX, y: lensY, width: R * 2, height: R * 2 }}
              initial={false}
              animate={{ opacity: lens ? 1 : 0, scale: lens ? 1 : 0.9 }}
              transition={reduced ? { duration: 0 } : transitions.spring}
            >
              <motion.div className={styles.lensInner} style={{ x: innerX, y: innerY, width: stage.w * zoom, height: stage.h * zoom }}>
                <Scene swatch={current.swatch} box={VIEWS[index].box} />
              </motion.div>
            </motion.div>
          )}
        </div>
      </div>

      <div className={styles.titleRow}>
        <h3 className={styles.name}>{name}</h3>
        <span className={styles.bag} role="status" aria-label={`Bag, ${bag} ${bag === 1 ? 'item' : 'items'}`}>
          <ShoppingBag size={14} aria-hidden="true" />
          <InlineCounter value={bag} label="Items in bag" />
        </span>
      </div>
      <p className={styles.price}>
        <span className={styles.amount}><InlineCounter value={priceSize.price} prefix="$" /></span>
        <span className={styles.set}>{priceSize.label} set</span>
      </p>

      <div className={styles.field}>
        <div className={styles.fieldHead} id={`${uid}-color`}>
          <span className={styles.fieldName}>Color</span>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={current.value} className={styles.fieldValue} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.instant}>{current.label}</motion.span>
          </AnimatePresence>
        </div>
        <div className={styles.swatches} role="radiogroup" aria-labelledby={`${uid}-color`}>
          {colors.map((c, i) => (
            <button
              key={c.value}
              type="button"
              role="radio"
              aria-checked={color === c.value}
              aria-label={c.label}
              tabIndex={color === c.value ? 0 : -1}
              className={styles.swatch}
              onClick={() => chooseColor(c.value)}
              onKeyDown={(e) => rove(e, colors, i, () => true, (item) => chooseColor(item.value))}
            >
              {color === c.value && <motion.span layoutId={`${uid}-swatch`} className={styles.swatchRing} transition={reduced ? { duration: 0 } : transitions.layout} />}
              <span className={styles.swatchFill} style={{ background: c.swatch }} />
            </button>
          ))}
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
                tabIndex={first ? 0 : -1}
                className={cx(styles.size, out && styles.out)}
                onClick={() => { if (!out) { setSize(s.value); setNote('') } }}
                onKeyDown={(e) => rove(e, sizes, i, (item) => !isSoldOut(item, color), (item) => setSize(item.value))}
              >
                {size === s.value && <motion.span layoutId={`${uid}-size-on`} className={styles.sizeOn} transition={reduced ? { duration: 0 } : transitions.layout} />}
                <span className={styles.sizeText}>{s.label}{out ? <span className={styles.srOnly}>, sold out</span> : null}</span>
              </button>
            )
          })}
        </div>
      </div>

      <button type="button" className={styles.add} onClick={addToBag}>Add to bag</button>
      <p className={cx(styles.foot, note && styles.footNote)} role={note ? 'alert' : undefined}>
        {note || (soldOutNow.length ? `Sold out \u00b7 ${soldOutNow.map((s) => s.label).join(', ')}` : '\u00a0')}
      </p>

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
        <DialogPrimitive.Overlay className={styles.scrim} />
        <DialogPrimitive.Content className={styles.viewer} aria-describedby={undefined} onKeyDown={onKey} onEscapeKeyDown={(e) => { if (zoomed) { e.preventDefault(); setZoomed(false) } }} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).querySelector<HTMLElement>('[data-close]')?.focus() }}>
          <DialogPrimitive.Title className={styles.srOnly}>{label}</DialogPrimitive.Title>
          <DialogPrimitive.Close className={styles.close} aria-label="Close viewer" data-close><X size={18} aria-hidden="true" /></DialogPrimitive.Close>
          <p className={styles.hint}>{zoomed ? 'Move to pan, click to zoom out' : 'Click the photo to zoom'}</p>
          <div className={styles.viewport} onPointerMove={zoomed ? pan : undefined}>
            <button type="button" className={cx(styles.zoomBtn, zoomed && styles.zoomed)} aria-label={zoomed ? 'Zoom out' : 'Zoom in'} aria-pressed={zoomed} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setOrigin({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }); setZoomed(!zoomed) }}>
              <motion.div className={styles.zoomLayer} animate={{ scale: zoomed ? zoom : 1 }} transition={reduced ? { duration: 0 } : transitions.spring} style={{ transformOrigin: `${origin.x}% ${origin.y}%` }}>
                <Scene swatch={swatch} box={VIEWS[index].box} />
              </motion.div>
            </button>
          </div>
          <div className={styles.controls}>
            <button type="button" className={styles.nav} aria-label="Previous photo" onClick={() => step(-1)}><ChevronLeft size={18} aria-hidden="true" /></button>
            <div className={styles.pager} role="group" aria-label="Photos">
              {VIEWS.map((v, i) => <button key={v.label} type="button" className={styles.pip} aria-label={`Photo ${i + 1}`} aria-current={index === i} onClick={() => setIndex(i)}><span className={cx(styles.pipDot, index === i && styles.pipOn)} /></button>)}
            </div>
            <button type="button" className={styles.nav} aria-label="Next photo" onClick={() => step(1)}><ChevronRight size={18} aria-hidden="true" /></button>
          </div>
          <p className={styles.srOnly} role="status" aria-live="polite">Photo {index + 1} of {VIEWS.length}</p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
