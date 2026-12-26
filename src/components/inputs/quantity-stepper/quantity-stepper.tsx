'use client'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Minus, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx, money } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { menuArt } from './quantity-stepper-art'
import s from './quantity-stepper.module.css'

type Reason = 'min' | 'max'

/** An Add button that grows into a quantity stepper while its plus stays under the finger. Presses past a limit are refused with a shake. */
export function QuantityStepper({
  label = 'Notebook',
  value,
  defaultValue = 0,
  onChange,
  onValueChange,
  min = 1,
  max = 10,
  step = 1,
  removable = true,
  addLabel = 'Add',
  limitMessage = (reason, limit) => (reason === 'max' ? `Limit ${limit}` : `Minimum ${limit}`),
  onRefuse,
  size = 'md',
  disabled = false,
  className,
  style,
}: {
  /** Product name, used in accessible names such as Add Notebook. */
  label?: string
  /** Quantity, controlled. 0 shows the Add button. */
  value?: number
  /** Quantity at first render when uncontrolled. */
  defaultValue?: number
  /** Called with every new quantity, including 0 when the item is removed. */
  onChange?: (value: number) => void
  /** Same as onChange, named like the other value props. */
  onValueChange?: (value: number) => void
  /** Smallest quantity in the cart. Add jumps straight to it, and minus at it removes the item. */
  min?: number
  /** Largest quantity. The value slot reserves room for this many digits. */
  max?: number
  /** Amount each press adds or removes. Page Up and Page Down move five steps. */
  step?: number
  /** Whether minus at the minimum removes the item. When false the press is refused. */
  removable?: boolean
  /** Text on the collapsed button. */
  addLabel?: string
  /** Note shown above the pill and announced when a press is refused. */
  limitMessage?: (reason: Reason, limit: number) => string
  /** Called when a press is refused, for example to log a stock limit. */
  onRefuse?: (reason: Reason) => void
  /** Control height: 28px for dense lists or 32px. */
  size?: 'sm' | 'md'
  /** Disables every control, for example while the cart is saving. */
  disabled?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const later = useTimeout()
  const shake = useAnimationControls()
  const [inner, setInner] = useState(defaultValue)
  const [note, setNote] = useState('')
  const count = value ?? inner
  const root = useRef<HTMLDivElement>(null)
  const spin = useRef<HTMLDivElement>(null)
  const addBtn = useRef<HTMLButtonElement>(null)
  const refocus = useRef(false)
  const prev = useRef(count)

  useEffect(() => {
    const before = prev.current
    prev.current = count
    if (!refocus.current) return
    refocus.current = false
    if (before === 0 && count > 0) spin.current?.focus()
    else if (before > 0 && count === 0) addBtn.current?.focus()
  }, [count])

  const refuse = (reason: Reason) => {
    setNote(limitMessage(reason, reason === 'max' ? max : min))
    later(() => setNote(''), 2200)
    onRefuse?.(reason)
    if (!reduced) void shake.start({ x: [0, -5, 5, -3, 3, 0], transition: { duration: duration.considered, ease: easing.standard } })
  }
  const commit = (next: number) => {
    refocus.current = !!root.current?.contains(document.activeElement)
    setInner(next)
    onChange?.(next)
    onValueChange?.(next)
  }
  const set = (target: number) => {
    if (disabled) return
    if (count === 0) {
      if (target > 0) commit(Math.min(max, Math.max(min, target)))
      return
    }
    if (target > max) return count >= max ? refuse('max') : commit(max)
    if (target < min) {
      if (!removable) return refuse('min')
      return commit(0)
    }
    commit(target)
  }
  const remove = () => (removable ? commit(0) : refuse('min'))

  const onKey = (e: KeyboardEvent) => {
    const keys: Record<string, () => void> = {
      ArrowUp: () => set(count + step),
      ArrowRight: () => set(count + step),
      ArrowDown: () => set(count - step),
      ArrowLeft: () => set(count - step),
      PageUp: () => set(count + step * 5),
      PageDown: () => set(count - step * 5),
      Home: () => set(min),
      End: () => set(max),
      Delete: remove,
      Backspace: remove,
    }
    const run = keys[e.key]
    if (!run) return
    e.preventDefault()
    run()
  }

  const atMin = count <= min
  const slot = `${String(max).length}ch`
  return (
    <div ref={root} role="group" aria-label={label} className={cx(s.root, className)} style={style} data-size={size}>
      <span role="status" aria-label={String(count)} className={s.note}>
        <AnimatePresence initial={false}>
          {note && (
            <motion.span key={note} className={s.noteText} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }} transition={reduced ? transitions.instant : transitions.enter}>
              {note}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <motion.div animate={shake} className={s.shaker}>
        <motion.div layout={!reduced} transition={transitions.layout} className={s.pill} data-open={count > 0 || undefined} style={{ borderRadius: 'var(--radius-pill)' }}>
          <AnimatePresence initial={false}>
            {count > 0 && (
              <motion.button
                key="minus"
                type="button"
                tabIndex={-1}
                className={cx(s.iconButton, atMin && removable && s.danger)}
                aria-label={atMin && removable ? 'Remove' : 'Decrease'}
                disabled={disabled}
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
                transition={reduced ? transitions.instant : transitions.spring}
                onClick={() => set(count - step)}
              >
                <AnimatePresence initial={false} mode="popLayout">
                  <motion.span key={atMin && removable ? 'trash' : 'minus'} className={s.glyph} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                    {atMin && removable ? <Trash2 size={16} aria-hidden="true" /> : <Minus size={16} aria-hidden="true" />}
                  </motion.span>
                </AnimatePresence>
              </motion.button>
            )}
            {count > 0 && (
              <motion.div
                key="value"
                ref={spin}
                role="spinbutton"
                tabIndex={0}
                aria-label={`Quantity of ${label}`}
                aria-valuenow={count}
                aria-valuemin={min}
                aria-valuemax={max}
                aria-disabled={disabled || undefined}
                className={s.value}
                style={{ minWidth: slot }}
                initial={reduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, x: 8 }}
                transition={reduced ? transitions.instant : transitions.spring}
                onKeyDown={onKey}
              >
                <InlineCounter value={count} />
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button
            ref={addBtn}
            layout="position"
            type="button"
            className={cx(s.plus, count === 0 && s.addButton)}
            aria-label={count === 0 ? `${addLabel} ${label}` : 'Increase'}
            tabIndex={count === 0 ? 0 : -1}
            disabled={disabled}
            whileTap={reduced ? undefined : { scale: 0.94 }}
            transition={transitions.press}
            onClick={() => set(count === 0 ? min : count + step)}
          >
            <AnimatePresence initial={false}>
              {count === 0 && (
                <motion.span key="add" className={s.addText} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
                  {addLabel}
                </motion.span>
              )}
            </AnimatePresence>
            <Plus size={16} aria-hidden="true" />
          </motion.button>
        </motion.div>
      </motion.div>
    </div>
  )
}

type Dish = { id: string; name: string; note: string; price: number; image: string }
const dishes: Dish[] = [
  { id: 'salmon', name: 'Seared salmon', note: 'Charred lemon', price: 24, image: menuArt.salmon },
  { id: 'plate', name: 'Tasting plate', note: 'Five courses', price: 38, image: menuArt.plate },
  { id: 'wine', name: 'House red', note: '500 ml', price: 22, image: menuArt.wine },
]

/** The reference state: a menu where each row grows its own stepper, with one salmon already in the order. */
export function QuantityStepperDemo({
  title = 'Tonight\u2019s menu',
  subtitle = 'Ready in 25 min',
  items = dishes,
}: {
  /** Heading of the card. */
  title?: string
  /** Quiet text at the end of the header. */
  subtitle?: string
  /** Sample dishes shown as rows. */
  items?: Dish[]
}) {
  const [order, setOrder] = useState<Record<string, number>>({ [items[0]?.id ?? '']: 1 })
  const lines = items.reduce((n, d) => n + (order[d.id] ?? 0), 0)
  const total = items.reduce((sum, d) => sum + d.price * (order[d.id] ?? 0), 0)
  return (
    <section className={s.card} aria-label={title}>
      <header className={s.cardHeader}>
        <h3 className={s.cardTitle}>{title}</h3>
        <span className={s.cardNote}>{subtitle}</span>
      </header>
      <ul className={s.rows}>
        {items.map((d) => (
          <li key={d.id} className={s.row}>
            <img className={s.thumb} src={d.image} alt="" />
            <div className={s.rowText}>
              <span className={s.dish}>{d.name}</span>
              <span className={s.dishNote}>{d.note}</span>
              <span className={s.dishPrice}>{money(d.price)}</span>
            </div>
            <QuantityStepper label={d.name} max={5} value={order[d.id] ?? 0} onChange={(n) => setOrder((o) => ({ ...o, [d.id]: n }))} />
          </li>
        ))}
      </ul>
      <footer className={s.cardFooter}>
        <span className={s.cardNote} role="status">{lines === 1 ? '1 item' : `${lines} items`}</span>
        <span className={s.total}><InlineCounter value={total} prefix="$" /></span>
      </footer>
    </section>
  )
}
