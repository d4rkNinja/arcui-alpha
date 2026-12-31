'use client'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Cable, Headphones, Laptop, Minus, Plus, Trash2, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { swap, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing, scale } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx, money } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import Button, { type ButtonStatus } from '../../actions/button/button'
import s from './quantity-stepper.module.css'

type Reason = 'min' | 'max'

/** An Add button that widens into a quantity stepper with the plus staying under the finger. A press past a limit is refused with a shake and a short note. */
export function QuantityStepper({
  label = 'Laptop stand',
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
  /** Name of what is being counted. It becomes part of accessible names such as Add Laptop stand. */
  label?: string
  /** Quantity, controlled. 0 shows the Add button. */
  value?: number
  /** Quantity at first render when uncontrolled. */
  defaultValue?: number
  /** Called with every new quantity, including 0 when the item is removed. */
  onChange?: (value: number) => void
  /** Same as onChange, named like the other value props. */
  onValueChange?: (value: number) => void
  /** Smallest quantity once added. Add jumps straight to it, and minus at it removes the line. */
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
  /** Called when a press is refused, for example to record a stock limit. */
  onRefuse?: (reason: Reason) => void
  /** Control height: sm for dense lists, md for product and order rows. */
  size?: 'sm' | 'md'
  /** Disables every control, for example while the order is being saved. */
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
    setNote('')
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
  const atMax = count >= max
  const slot = `${String(max).length}ch`
  const trash = atMin && removable
  const move = reduced ? transitions.instant : transitions.morph
  const collapsed = { width: 0, opacity: 0 }
  const expanded = { width: 'auto', opacity: 1 }
  return (
    <div ref={root} role="group" aria-label={label} className={cx(s.root, className)} style={style} data-house data-size={size}>
      <span role="status" aria-label={String(count)} className={s.note}>
        <AnimatePresence initial={false}>
          {note && (
            <motion.span key={note} className={s.noteText} {...swap(1)} transition={reduced ? transitions.instant : transitions.spring}>
              {note}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      <motion.div animate={shake} className={s.shaker}>
        <div className={s.pill} data-open={count > 0 || undefined} data-disabled={disabled || undefined}>
          <AnimatePresence initial={false}>
            {count > 0 && (
              <motion.div key="lead" className={s.lead} initial={collapsed} animate={expanded} exit={collapsed} transition={move}>
                <motion.button
                  type="button"
                  tabIndex={-1}
                  className={cx(s.button, trash && s.danger)}
                  aria-label={trash ? 'Remove' : 'Decrease'}
                  disabled={disabled}
                  whileTap={reduced ? undefined : { scale: scale['press-icon'] }}
                  transition={transitions.press}
                  onClick={() => set(count - step)}
                >
                  <AnimatePresence initial={false} mode="popLayout">
                    <motion.span key={trash ? 'trash' : 'minus'} className={s.glyph} {...swap(trash ? -1 : 1)}>
                      {trash ? <Trash2 size={iconSize.md} aria-hidden="true" /> : <Minus size={iconSize.md} aria-hidden="true" />}
                    </motion.span>
                  </AnimatePresence>
                </motion.button>
                <div
                  ref={spin}
                  role="spinbutton"
                  tabIndex={0}
                  aria-label={`Quantity of ${label}`}
                  aria-valuenow={count}
                  aria-valuemin={min}
                  aria-valuemax={max}
                  aria-disabled={disabled || undefined}
                  className={s.value}
                  style={{ minWidth: `calc(${slot} + var(--space-4))` }}
                  onKeyDown={onKey}
                >
                  <InlineCounter value={count} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <motion.button
            ref={addBtn}
            type="button"
            className={cx(s.button, count === 0 && s.addButton)}
            aria-label={count === 0 ? `${addLabel} ${label}` : 'Increase'}
            aria-disabled={count > 0 && atMax ? true : undefined}
            tabIndex={count === 0 ? 0 : -1}
            disabled={disabled}
            whileTap={reduced ? undefined : { scale: scale.press }}
            transition={transitions.press}
            onClick={() => set(count === 0 ? min : count + step)}
          >
            <AnimatePresence initial={false}>
              {count === 0 && (
                <motion.span key="add" className={s.addText} aria-hidden="true" initial={collapsed} animate={expanded} exit={collapsed} transition={move}>
                  <span>{addLabel}</span>
                </motion.span>
              )}
            </AnimatePresence>
            <Plus size={iconSize.md} aria-hidden="true" />
          </motion.button>
        </div>
      </motion.div>
    </div>
  )
}

type Item = { id: string; name: string; note: string; price: number; icon: LucideIcon }
const kit: Item[] = [
  { id: 'stand', name: 'Laptop stand', note: 'Aluminium, folds flat', price: 39, icon: Laptop },
  { id: 'dock', name: 'USB-C dock', note: '9 ports, 100 W charging', price: 129, icon: Cable },
  { id: 'headset', name: 'Wireless headset', note: 'Noise cancelling', price: 89, icon: Headphones },
]

/** An equipment order for a new starter: each row ends in the stepper and the total rolls in the footer. One stand is already added. */
export function QuantityStepperDemo({
  title = 'New starter kit',
  subtitle = 'Sample order. Up to 5 of each.',
  items = kit,
}: {
  /** Heading of the order. */
  title?: string
  /** Quiet line under the heading. */
  subtitle?: string
  /** Sample equipment shown as rows. */
  items?: Item[]
}) {
  const [order, setOrder] = useState<Record<string, number>>({ [items[0]?.id ?? '']: 1 })
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  // Quantities are locked while the order is on its way, so what was sent is what is shown.
  const place = () => {
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => setStatus('idle'), 1700)
    }, 900)
  }
  const lines = items.reduce((n, d) => n + (order[d.id] ?? 0), 0)
  const total = items.reduce((sum, d) => sum + d.price * (order[d.id] ?? 0), 0)
  return (
    <section className={s.card} data-house aria-label={title}>
      <header>
        <h3 className={s.cardTitle}>{title}</h3>
        <p className={s.cardNote}>{subtitle}</p>
      </header>
      <ul className={s.rows}>
        {items.map((d) => {
          const qty = order[d.id] ?? 0
          const Icon = d.icon
          return (
            <li key={d.id} className={s.row}>
              <span className={s.thumb} data-added={qty > 0 || undefined} aria-hidden="true"><Icon size={iconSize.lg} /></span>
              <div className={s.rowCopy}>
                <span className={s.name}>{d.name}</span>
                <span className={s.rowNote}>{d.note}</span>
                <span className={s.price}>{money(d.price)}</span>
              </div>
              <div className={s.stepCell}>
                <QuantityStepper label={d.name} max={5} value={qty} disabled={status !== 'idle'} onChange={(n) => setOrder((o) => ({ ...o, [d.id]: n }))} />
              </div>
            </li>
          )
        })}
      </ul>
      <footer className={s.cardFooter}>
        <span className={s.cardNote} role="status">{lines === 1 ? '1 item' : `${lines} items`}</span>
        <span className={s.total}><span className={s.cardNote}>Total</span> <InlineCounter value={total} prefix="$" /></span>
        <Button className={s.place} status={status} successLabel="Order placed" disabled={!lines} onClick={place}>Place order</Button>
      </footer>
    </section>
  )
}
