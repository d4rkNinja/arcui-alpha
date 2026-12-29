'use client'
import { animate, AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Plus, ShoppingBag } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  type Ref,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import { collapse, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing, scale } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx, money } from '../../../utilities/cx'
import { AnimatedCounter } from '../../data-display/animated-counter/animated-counter'
import { QuantityStepper } from '../../inputs/quantity-stepper/quantity-stepper'
import { Popover, PopoverContent, PopoverTrigger } from '../../overlays/popover/popover'
import { Button } from '../button/button'
import { storeArt } from './add-to-cart-art'
import s from './add-to-cart.module.css'

/** What a press reports to the wrapper and to `onAdd`. */
export type CartFlyAddOptions = { name?: string; image?: string; source?: HTMLElement | null; quantity: number }

type Flight = { id: number; src?: string; rect: DOMRect; radius: number; quantity: number }

type Ctx = {
  shown: number
  announcement: string
  cartRef: RefObject<HTMLElement | null>
  catchRef: RefObject<(() => void) | null>
  add: (options: CartFlyAddOptions) => void
}
const CartFlyContext = createContext<Ctx | null>(null)
const useCartFly = () => {
  const ctx = useContext(CartFlyContext)
  if (!ctx) throw new Error('CartFlyButton and CartFlyCart must be used inside CartFly')
  return ctx
}

const defaultCountLabel = (n: number) => (n === 0 ? 'empty' : n === 1 ? '1 item' : `${n} items`)
const bezier = (t: number, a: number, b: number, c: number, d: number) => {
  const u = 1 - t
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const CHIP = 28

/** The copy in the air: one fixed layer moved by a single transform per frame, cropped by clip-path. */
function FlyingCopy({ flight, cart, onLand, onDone }: { flight: Flight; cart: HTMLElement; onLand: (f: Flight) => void; onDone: (f: Flight) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const land = useRef(onLand)
  const done = useRef(onDone)
  useEffect(() => {
    land.current = onLand
    done.current = onDone
  })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const { rect, radius } = flight
    const target = cart.getBoundingClientRect()
    const sx = rect.left + rect.width / 2
    const sy = rect.top + rect.height / 2
    const ex = target.left + target.width / 2
    const ey = target.top + target.height / 2
    const side = Math.min(rect.width, rect.height)
    const endScale = CHIP / side
    const cropX = Math.max(0, (rect.width - side) / 2)
    const cropY = Math.max(0, (rect.height - side) / 2)
    const dist = Math.hypot(ex - sx, ey - sy)
    const lift = Math.min(160, 56 + dist * 0.18)
    const tilt = ex >= sx ? 1 : -1
    let landed = false
    const controls = animate(0, 1, {
      duration: duration.considered * 2 * (1 + Math.min(dist, 900) / 3200),
      ease: easing.inOut,
      onUpdate: (t) => {
        const x = bezier(t, sx, sx + (ex - sx) * 0.1, ex, ex)
        const y = bezier(t, sy, sy - lift, ey - lift * 0.8, ey)
        const shrink = 1 - (1 - t) * (1 - t)
        const scale = lerp(t < 0.12 ? 1 + 0.04 * (t / 0.12) : 1.04, endScale, shrink)
        const crop = Math.min(1, t * 2)
        const round = lerp(radius, side / 2, crop)
        el.style.transform = `translate3d(${x - sx}px, ${y - sy}px, 0) rotate(${Math.sin(t * Math.PI) * 7 * tilt * (1 - t)}deg) scale(${scale})`
        el.style.clipPath = `inset(${cropY * crop}px ${cropX * crop}px round ${round}px)`
        if (!landed && t >= 0.93) {
          landed = true
          land.current(flight)
        }
      },
      onComplete: () => {
        if (!landed) land.current(flight)
        done.current(flight)
      },
    })
    return () => controls.stop()
  }, [flight, cart])
  const { rect } = flight
  return (
    <div
      ref={ref}
      className={s.flying}
      data-house
      aria-hidden="true"
      style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height, ...(flight.src ? { backgroundImage: `url("${flight.src}")` } : { background: 'var(--accent)' }) }}
    />
  )
}

/** Holds the cart count and every copy in the air. Put one CartFlyCart and any number of CartFlyButton parts inside it. */
export function CartFly({
  count,
  defaultCount = 0,
  onCountChange,
  onAdd,
  announce,
  countLabel = defaultCountLabel,
  children,
  className,
  style,
}: {
  /** Items in the cart, controlled. Pair it with `onCountChange`. */
  count?: number
  /** Items in the cart at first render when uncontrolled. */
  defaultCount?: number
  /** Called with the new total the moment an item is added, before its copy lands. */
  onCountChange?: (count: number) => void
  /** Called once per add, as the copy leaves. */
  onAdd?: (options: CartFlyAddOptions) => void
  /** Text for the polite live region after an add. */
  announce?: (name: string | undefined, count: number) => string
  /** Spoken count, used in the announcement. */
  countLabel?: (count: number) => string
  /** Your layout, containing the cart and the buttons. */
  children?: ReactNode
  /** Class on the wrapper. It renders with display: contents. */
  className?: string
  /** Inline styles on the wrapper. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const [inner, setInner] = useState(defaultCount)
  const total = count ?? inner
  const [inflight, setInflight] = useState(0)
  const [flights, setFlights] = useState<Flight[]>([])
  const [announcement, setAnnouncement] = useState('')
  const cartRef = useRef<HTMLElement | null>(null)
  const catchRef = useRef<(() => void) | null>(null)
  const nextId = useRef(0)
  const totalRef = useRef(total)
  useEffect(() => {
    totalRef.current = total
  })

  const add = useCallback(
    (options: CartFlyAddOptions) => {
      const next = totalRef.current + options.quantity
      totalRef.current = next
      setInner(next)
      onCountChange?.(next)
      onAdd?.(options)
      setAnnouncement(announce ? announce(options.name, next) : `${options.name ? `${options.name} added to cart. ` : 'Added to cart. '}${countLabel(next)} in cart.`)
      const cart = cartRef.current
      const source = options.source
      const onScreen = (r: DOMRect) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < window.innerHeight && r.left < window.innerWidth
      if (reduced || !cart || !source || !onScreen(cart.getBoundingClientRect()) || !onScreen(source.getBoundingClientRect())) {
        catchRef.current?.()
        return
      }
      const rect = source.getBoundingClientRect()
      const radius = parseFloat(getComputedStyle(source).borderTopLeftRadius) || 0
      setInflight((n) => n + options.quantity)
      setFlights((f) => [...f, { id: nextId.current++, src: options.image, rect, radius, quantity: options.quantity }])
    },
    [announce, countLabel, onAdd, onCountChange, reduced],
  )
  const onLand = useCallback((f: Flight) => {
    setInflight((n) => Math.max(0, n - f.quantity))
    catchRef.current?.()
  }, [])
  const onDone = useCallback((f: Flight) => setFlights((list) => list.filter((x) => x.id !== f.id)), [])
  const shown = Math.max(0, total - inflight)

  return (
    <CartFlyContext.Provider value={{ shown, announcement, cartRef, catchRef, add }}>
      <div className={className} style={{ display: 'contents', ...style }} data-house>
        {children}
        <span className={s.srOnly} role="status">{announcement}</span>
        {typeof document !== 'undefined' && cartRef.current && flights.length > 0
          ? createPortal(flights.map((f) => <FlyingCopy key={f.id} flight={f} cart={cartRef.current as HTMLElement} onLand={onLand} onDone={onDone} />), document.body)
          : null}
      </div>
    </CartFlyContext.Provider>
  )
}

/** The cart that catches every copy: the bag dips, squashes and rocks, and the badge pops with a rolling count. */
export function CartFlyCart({
  label,
  ariaLabel,
  icon,
  onClick,
  buttonProps,
  ref,
  className,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'className'> & {
  /** Visible text beside the icon, such as Bag. */
  label?: ReactNode
  /** Accessible name. Keep the count in it when you override it. */
  ariaLabel?: string
  /** Icon at 20px. It squashes from near its base, so a bag or basket reads best. */
  icon?: ReactNode
  /** Makes the cart a button, for example to open a drawer. Without it the cart renders as content with role img. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void
  /** Extra attributes for the button, such as aria-expanded and aria-controls for a drawer. */
  buttonProps?: ButtonHTMLAttributes<HTMLButtonElement>
  /** The button, for returning focus when a drawer closes. */
  ref?: Ref<HTMLButtonElement>
  /** Class on the cart. */
  className?: string
}) {
  const { shown, cartRef, catchRef } = useCartFly()
  const reduced = useReducedMotion()
  const bag = useAnimationControls()
  const rock = useRef(1)
  useEffect(() => {
    const ref2 = catchRef
    ref2.current = () => {
      if (reduced) return
      rock.current = -rock.current
      void bag.start({
        scaleY: [1, 0.84, 1.04, 1],
        scaleX: [1, 1.1, 0.98, 1],
        y: [0, 2, -1, 0],
        rotate: [0, 4 * rock.current, -2 * rock.current, 0],
        transition: { duration: duration.considered * 2, ease: easing.standard, times: [0, 0.3, 0.65, 1] },
      })
    }
    return () => {
      ref2.current = null
    }
  }, [bag, catchRef, reduced])

  const name = ariaLabel ?? (typeof label === 'string' && label ? `${label}, ${defaultCountLabel(shown)}` : `Cart, ${defaultCountLabel(shown)}`)
  const body = <CartBody shown={shown} bag={bag} reduced={!!reduced} icon={icon} label={label} />
  // One stable callback: an inline one would detach and reattach on every render while a popover owns the ref.
  const setRefs = useCallback((node: HTMLButtonElement | null) => {
    cartRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }, [cartRef, ref])
  if (onClick) {
    return (
      <Button
        {...rest}
        {...buttonProps}
        ref={setRefs}
        type="button"
        variant="ghost"
        className={cx(s.cart, s.cartButton, className)}
        aria-label={name}
        onClick={onClick}
      >
        {body}
      </Button>
    )
  }
  return (
    <span ref={(node) => { cartRef.current = node }} className={cx(s.cart, className)} role="img" aria-label={name}>
      {body}
    </span>
  )
}

function CartBody({ shown, bag, reduced, icon, label }: { shown: number; bag: ReturnType<typeof useAnimationControls>; reduced: boolean; icon?: ReactNode; label?: ReactNode }) {
  return (
    <>
      <span className={s.bagWrap} aria-hidden="true">
        <motion.span className={s.bag} animate={bag} initial={false}>
          {icon ?? <ShoppingBag size={iconSize.lg} strokeWidth={1.6} />}
        </motion.span>
        <AnimatePresence initial={false}>
          {shown > 0 && (
            <motion.span
              key="badge"
              className={s.badge}
              initial={reduced ? { opacity: 0 } : { opacity: 0, scale: scale.enter }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, scale: scale.enter }}
              transition={reduced ? transitions.instant : transitions.gesture}
            >
              <AnimatedCounter value={shown} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {label ? <span className={s.cartLabel}>{label}</span> : null}
    </>
  )
}

/** The resting and confirming faces share one grid cell, so the button keeps the width of the wider one. */
function Faces({ label, addedLabel, on, added, reduced }: { label: string; addedLabel: string; on: boolean; added: number; reduced: boolean }) {
  return (
    <span className={s.faces}>
      <span className={cx(s.face, s.rest)} aria-hidden="true">
        <Plus size={iconSize.md} />
        {label}
      </span>
      <span className={cx(s.face, s.done)} aria-hidden="true">
        <svg viewBox="0 0 24 24" width={iconSize.md} height={iconSize.md} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {on && !reduced ? (
            <motion.path key={added} d="M5 13l4 4L19 7" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: duration.considered, ease: easing.enter }} />
          ) : (
            <path d="M5 13l4 4L19 7" />
          )}
        </svg>
        {addedLabel}
      </span>
    </span>
  )
}

/** Adds to the cart on press, confirms in place without changing width and launches a copy of the product photo. */
export function CartFlyButton({
  name,
  image,
  sourceRef,
  quantity = 1,
  label = 'Add',
  addedLabel = 'Added',
  confirmFor = 1600,
  variant = 'secondary',
  onAdd,
  disabled = false,
  className,
  style,
}: {
  /** Product name, used in the accessible name and the announcement. */
  name?: string
  /** Image URL for the copy. Defaults to the currentSrc of the image inside the source. */
  image?: string
  /** Element the copy starts from. Defaults to the [data-cart-fly-source] inside the closest [data-cart-fly-item], then to the button. */
  sourceRef?: RefObject<HTMLElement | null>
  /** Items each press adds. */
  quantity?: number
  /** Text at rest. */
  label?: string
  /** Text while confirming. */
  addedLabel?: string
  /** How long the confirmation stays, in ms. */
  confirmFor?: number
  /** A filled button, or a quiet bordered one for dense grids. */
  variant?: 'primary' | 'secondary'
  /** Called after each press, for updating your own cart lines. */
  onAdd?: () => void
  /** Disables the button, for example when the product is sold out. */
  disabled?: boolean
  /** Class on the button. */
  className?: string
  /** Inline styles on the button. */
  style?: CSSProperties
}) {
  const { add } = useCartFly()
  const reduced = useReducedMotion()
  const later = useTimeout()
  const node = useRef<HTMLButtonElement>(null)
  const [added, setAdded] = useState(0)
  const [on, setOn] = useState(false)
  const press = () => {
    const el = node.current
    const item = el?.closest('[data-cart-fly-item]')
    const source = sourceRef?.current ?? item?.querySelector<HTMLElement>('[data-cart-fly-source]') ?? el
    const img = source instanceof HTMLImageElement ? source : source?.querySelector('img')
    add({ name, image: image ?? (img ? img.currentSrc || img.src : undefined), source, quantity })
    onAdd?.()
    setAdded((n) => n + 1)
    setOn(true)
    later(() => setOn(false), confirmFor)
  }
  return (
    <Button
      ref={node}
      type="button"
      variant={variant}
      className={cx(s.add, className)}
      style={style}
      data-added={on || undefined}
      disabled={disabled}
      aria-label={name ? `${label}, ${name}` : label}
      onClick={press}
    >
      <Faces label={label} addedLabel={addedLabel} on={on} added={added} reduced={!!reduced} />
    </Button>
  )
}

const products = [
  { id: 'lamp', name: 'Desk lamp', note: 'Aluminium', price: '$89', image: storeArt.lamp, alt: 'Silver desk lamp with an angled shade' },
  { id: 'bottle', name: 'Water bottle', note: 'Insulated, 750 ml', price: '$32', image: storeArt.bottle, alt: 'Blue insulated water bottle with a dark cap' },
  { id: 'mug', name: 'Coffee mug', note: 'Stoneware', price: '$24', image: storeArt.mug, alt: 'White stoneware mug of coffee' },
  { id: 'headphones', name: 'Headphones', note: 'Wireless', price: '$149', image: storeArt.headphones, alt: 'Charcoal over-ear headphones' },
]

const amount = (price: string) => parseFloat(price.replace(/[^\d.]/g, '')) || 0

/** A small product grid: each add confirms in place and sends a copy of the photo to the bag, which opens to edit quantities and check out. */
export function CartFlyShop({
  title = 'Desk essentials',
  items = products,
  label = 'Bag',
}: {
  /** Heading above the grid. */
  title?: string
  /** Sample products shown in the grid. */
  items?: { id: string; name: string; note: string; price: string; image: string; alt: string }[]
  /** Visible text beside the bag icon. */
  label?: string
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const content = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Record<string, number>>({})
  const [order, setOrder] = useState<'idle' | 'loading' | 'success'>('idle')
  const [open, setOpen] = useState(false)
  const inBag = items.filter((p) => lines[p.id])
  const count = inBag.reduce((sum, p) => sum + lines[p.id]!, 0)
  const total = inBag.reduce((sum, p) => sum + lines[p.id]! * amount(p.price), 0)
  const setQuantity = (id: string, quantity: number) => {
    setLines(({ [id]: _previous, ...all }) => (quantity > 0 ? { ...all, [id]: quantity } : all))
    // The removed line takes its focused button with it, so focus stays in the panel.
    if (quantity === 0) content.current?.focus()
  }
  const checkout = () => {
    if (order !== 'idle') return
    setOrder('loading')
    later(() => {
      setOrder('success')
      later(() => {
        setLines({})
        setOpen(false)
        setOrder('idle')
      }, 1200)
    }, 900)
  }
  const fold = reduced ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } }, transition: { duration: 0 } } : collapse
  return (
    <CartFly count={count}>
      <section className={s.shop} data-house aria-label={title}>
        <header className={s.shopHeader}>
          <div className={s.heading}>
            <h3 className={s.shopTitle}>{title}</h3>
            <p className={s.shopNote}>Sample store, nothing is charged</p>
          </div>
          <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
              <CartFlyCart label={label} onClick={() => {}} className={s.bagButton} />
            </PopoverTrigger>
            <PopoverContent ref={content} align="end" className={s.bagPanel} aria-label={`Your ${label.toLowerCase()}`} tabIndex={-1}>
              {inBag.length === 0 ? (
                <div className={s.empty}>
                  <ShoppingBag size={iconSize.xl} strokeWidth={1.5} aria-hidden="true" />
                  <p>Your {label.toLowerCase()} is empty</p>
                  <span>Add something and it lands here.</span>
                </div>
              ) : (
                <>
                  <ul className={s.lines} aria-label={`In the ${label.toLowerCase()}`}>
                    <AnimatePresence initial={false}>
                      {inBag.map((p) => (
                        <motion.li key={p.id} className={s.lineClip} {...fold}>
                          <div className={s.line}>
                            <img className={s.thumb} src={p.image} alt="" />
                            <div className={s.lineText}>
                              <span className={s.lineName}>{p.name}</span>
                              <span className={s.linePrice}>{money(lines[p.id]! * amount(p.price))}</span>
                            </div>
                            <QuantityStepper size="sm" label={p.name} value={lines[p.id]!} onValueChange={(q) => setQuantity(p.id, q)} />
                          </div>
                        </motion.li>
                      ))}
                    </AnimatePresence>
                  </ul>
                  <div className={s.subtotal}>
                    <span>Subtotal</span>
                    <span className={s.total}><AnimatedCounter value={total} prefix="$" /></span>
                  </div>
                  <div className={s.bagActions}>
                    <Button type="button" variant="ghost" onClick={() => { setLines({}); content.current?.focus() }} disabled={order !== 'idle'}>Clear bag</Button>
                    <Button type="button" className={s.checkout} status={order} successLabel="Order placed" onClick={checkout}>Check out</Button>
                  </div>
                </>
              )}
            </PopoverContent>
          </Popover>
        </header>
        <ul className={s.list}>
          {items.map((p) => (
            <li key={p.id} className={s.product} data-cart-fly-item>
              <img data-cart-fly-source className={s.photo} src={p.image} alt={p.alt} />
              <div className={s.meta}>
                <span className={s.name}>{p.name}</span>
                <span className={s.note}>{p.note}</span>
                <span className={s.price}>{p.price}</span>
              </div>
              <div className={s.buy}>
                <CartFlyButton name={p.name} onAdd={() => setLines((all) => ({ ...all, [p.id]: Math.min(10, (all[p.id] ?? 0) + 1) }))} />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </CartFly>
  )
}

/** One add button with a counting bag beside it, for places that only need a single add. */
export function AddToCart({ product = 'Desk lamp', onAdd }: {
  /** Product name used in the accessible name. */
  product?: string
  /** Called with the new count after each add. */
  onAdd?: (count: number) => void
}) {
  const count = useRef(0)
  return (
    <CartFly>
      <div className={s.inline} data-house>
        <span className={s.inlineButton}>
          <CartFlyButton name={product} label="Add to bag" variant="primary" onAdd={() => onAdd?.(++count.current)} />
        </span>
        <CartFlyCart label="Bag" />
      </div>
    </CartFly>
  )
}

/** The reference state: a four product grid with the bag in the header. */
export function AddToCartDemo() {
  return <CartFlyShop />
}
