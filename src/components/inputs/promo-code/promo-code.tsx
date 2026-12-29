'use client'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Check, CircleAlert, Keyboard, Loader2, Mouse, Tag, X, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { swap as roll, transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing, scale } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import s from './promo-code.module.css'

/** A discount that is taken off the order. */
export type PromoDiscount = { code: string; kind: 'percent' | 'fixed'; value: number; label?: string }
/** What a check returns: a discount, or the reason the code was refused. */
export type PromoResult = PromoDiscount | { error: string }
/** A code the component accepts without a server, or a refusal with its message. */
export type PromoCodeDefinition = { kind: 'percent' | 'fixed'; value: number; label?: string } | { error: string }

const sampleCodes: Record<string, PromoCodeDefinition> = {
  SAVE20: { kind: 'percent', value: 20, label: '20% off your order' },
  TEAM10: { kind: 'fixed', value: 10, label: '$10 off team orders' },
  SPRING24: { error: 'SPRING24 expired on May 31' },
}

const saving = (d: PromoDiscount | null, subtotal: number) => {
  if (!d) return 0
  const raw = d.kind === 'percent' ? (subtotal * d.value) / 100 : d.value
  return Math.round(Math.min(subtotal, raw) * 100) / 100
}

/** A promo code field with Apply inside it. A valid code is stamped into the field as a removable chip with its saving, the discount line opens and the total rolls down; a refused code shakes the field and says why. */
export function PromoCode({
  subtotal = 224,
  shipping = 0,
  applied,
  defaultApplied = null,
  onAppliedChange,
  validate,
  codes = sampleCodes,
  latency = 650,
  currency = 'USD',
  locale = 'en-US',
  label = 'Promo code',
  placeholder = 'Enter code',
  applyLabel = 'Apply',
  shippingLabel = 'Shipping',
  showSummary = true,
  disabled = false,
  className,
  style,
}: {
  /** Order subtotal before the discount, in currency units. */
  subtotal?: number
  /** Shipping fee in currency units; 0 reads Free. */
  shipping?: number
  /** The applied discount, controlled. Pair it with onAppliedChange. */
  applied?: PromoDiscount | null
  /** Discount applied at first render when uncontrolled. */
  defaultApplied?: PromoDiscount | null
  /** Called with the discount when a code is accepted, and with null when it is removed. */
  onAppliedChange?: (discount: PromoDiscount | null) => void
  /** Checks a code, usually on your server. Resolve a discount or { error } with the message to show. */
  validate?: (code: string) => PromoResult | Promise<PromoResult>
  /** Codes accepted when validate is not set, keyed by upper case code. */
  codes?: Record<string, PromoCodeDefinition>
  /** Simulated check time for local codes, in ms. Ignored with validate. */
  latency?: number
  /** ISO currency code for every amount. */
  currency?: string
  /** Formatting locale. Fixed by default so server and client render the same text. */
  locale?: string
  /** Visible label above the field and the name of the group. */
  label?: string
  /** Placeholder in the empty field. */
  placeholder?: string
  /** Text on the submit button inside the field. */
  applyLabel?: string
  /** Name of the fee line in the breakdown, for example Delivery. */
  shippingLabel?: string
  /** Show the breakdown and total under the field. */
  showSummary?: boolean
  /** Disables the field, Apply and the Remove button. */
  disabled?: boolean
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}) {
  const reduced = useReducedMotion()
  const uid = useId()
  const shake = useAnimationControls()
  const input = useRef<HTMLInputElement>(null)
  const removeButton = useRef<HTMLButtonElement>(null)
  const token = useRef(0)
  const wasFocused = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const [inner, setInner] = useState<PromoDiscount | null>(defaultApplied)
  const [text, setText] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState('')
  const [announce, setAnnounce] = useState('')
  const discount = applied === undefined ? inner : applied

  const fmt = new Intl.NumberFormat(locale, { style: 'currency', currency })
  const symbol = fmt.formatToParts(0).find((p) => p.type === 'currency')?.value ?? ''
  const money = (n: number) => fmt.format(n)
  const off = saving(discount, subtotal)
  const total = Math.round((subtotal - off + shipping) * 100) / 100
  const share = subtotal > 0 ? Math.min(1, off / subtotal) : 0

  const settle = useAnimationControls()
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    if (discount && !reduced) void settle.start({ scale: [1, 0.985, 1], transition: { duration: duration.considered, ease: easing.standard } })
  }, [discount, reduced, settle])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!wasFocused.current) return
    wasFocused.current = false
    if (discount) removeButton.current?.focus()
    else input.current?.focus()
  }, [discount])

  const setDiscount = (next: PromoDiscount | null) => {
    wasFocused.current = !!document.activeElement && (document.activeElement === input.current || document.activeElement === removeButton.current)
    setInner(next)
    onAppliedChange?.(next)
  }
  const refuse = (message: string) => {
    setError(message)
    setAnnounce(message)
    if (!reduced) void shake.start({ x: [0, -6, 6, -4, 4, -2, 0], transition: { duration: duration.considered, ease: easing.standard } })
    input.current?.select()
  }
  const check = (code: string): Promise<PromoResult> =>
    validate
      ? Promise.resolve(validate(code))
      : new Promise<PromoResult>((resolve) => {
          timer.current = window.setTimeout(() => {
            const def = codes[code]
            resolve(!def ? { error: `${code} is not a valid code` } : 'error' in def ? def : { code, ...def })
          }, latency)
        })
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const code = text.replace(/\s+/g, '').toUpperCase()
    if (checking || disabled) return
    if (!code) return refuse('Enter a code first')
    const mine = ++token.current
    setError('')
    setChecking(true)
    setAnnounce('Checking the code')
    let result: PromoResult
    try {
      result = await check(code)
    } catch {
      result = { error: 'Could not check the code. Try again.' }
    }
    if (mine !== token.current) return
    setChecking(false)
    if ('error' in result) return refuse(result.error)
    setText('')
    const next = saving(result, subtotal)
    setDiscount(result)
    setAnnounce(`${result.code} accepted, ${money(next)} off. New total ${money(subtotal - next + shipping)}.`)
  }
  const remove = () => {
    token.current++
    setDiscount(null)
    setAnnounce('Code removed')
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setText('')
      setError('')
    }
  }

  const errorId = `${uid}-error`
  const old = money(subtotal + shipping)
  const swap = reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }
  const grow = reduced ? { opacity: 0 } : { opacity: 0, height: 0 }
  const grown = reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }
  const collapse = reduced ? transitions.instant : transitions.collapse
  return (
    <div data-house="" role="group" aria-label={label} className={cx(s.root, className)} style={style}>
      {discount ? <span className={s.label}>{label}</span> : <label className={s.label} htmlFor={`${uid}-input`}>{label}</label>}
      <motion.div animate={shake} className={s.shaker}>
        <form className={s.field} data-error={error ? '' : undefined} data-applied={discount ? '' : undefined} data-disabled={disabled || undefined} onSubmit={submit} noValidate>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={discount ? 'ok' : 'tag'} className={s.icon} {...roll(1)} transition={reduced ? transitions.instant : transitions.spring}>
              {discount ? <Check size={iconSize.md} aria-hidden="true" /> : <Tag size={iconSize.md} aria-hidden="true" />}
            </motion.span>
          </AnimatePresence>
          <AnimatePresence initial={false} mode="popLayout">
            {!discount ? (
              <motion.span key="entry" className={s.entry} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={swap}>
                <input
                  ref={input}
                  id={`${uid}-input`}
                  className={s.input}
                  value={text}
                  placeholder={placeholder}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  readOnly={checking}
                  disabled={disabled}
                  aria-busy={checking || undefined}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  onChange={(e) => {
                    setText(e.target.value.replace(/\s+/g, '').toUpperCase())
                    if (error) setError('')
                  }}
                  onKeyDown={onKey}
                />
                <button type="submit" className={s.apply} data-ready={text ? '' : undefined} disabled={disabled} aria-disabled={checking || undefined} onClick={(e) => checking && e.preventDefault()}>
                  <span className={cx(s.applyText, checking && s.hidden)}>{applyLabel}</span>
                  {checking && <Loader2 className={s.spinner} size={iconSize.md} aria-hidden="true" />}
                  {checking && <span className={s.srOnly}>Checking the code</span>}
                </button>
              </motion.span>
            ) : (
              <motion.span key="applied" className={s.entry} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={swap}>
                <motion.span className={s.chip} initial={reduced ? false : { opacity: 0, scale: 2 - scale.enter }} animate={{ opacity: 1, scale: 1 }} transition={reduced ? transitions.instant : transitions.gesture}>
                  <span className={s.code}>{discount.code}</span>
                  <button ref={removeButton} type="button" className={s.remove} aria-label={`Remove promo code ${discount.code}`} disabled={disabled} onClick={remove}>
                    <X size={iconSize.sm} aria-hidden="true" />
                  </button>
                </motion.span>
                <motion.span className={s.saved} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={reduced ? transitions.instant : transitions.spring}>
                  <span className={s.srOnly}>You save </span>
                  {`\u2212${money(off)}`}
                </motion.span>
              </motion.span>
            )}
          </AnimatePresence>
        </form>
      </motion.div>
      <AnimatePresence initial={false}>
        {error ? (
          <motion.p key="error" id={errorId} className={s.error} initial={grow} animate={grown} exit={grow} transition={collapse}>
            <span className={s.errorInner}>
              <CircleAlert size={iconSize.sm} aria-hidden="true" />
              {error}
            </span>
          </motion.p>
        ) : discount?.label ? (
          <motion.p key="note" className={s.success} initial={grow} animate={grown} exit={grow} transition={collapse}>
            {discount.label}
          </motion.p>
        ) : null}
      </AnimatePresence>
      {showSummary && (
        <div className={s.summary}>
          <dl className={s.rows}>
            <div className={s.line}>
              <dt>Subtotal</dt>
              <dd>{money(subtotal)}</dd>
            </div>
            <AnimatePresence initial={false}>
              {discount && (
                <motion.div key="discount" className={cx(s.line, s.discountLine)} initial={grow} animate={grown} exit={grow} transition={collapse}>
                  <dt>Discount ({Math.round(share * 100)}%)</dt>
                  <dd>{`\u2212${money(off)}`}</dd>
                </motion.div>
              )}
            </AnimatePresence>
            <div className={s.line}>
              <dt>{shippingLabel}</dt>
              <dd>{shipping === 0 ? 'Free' : money(shipping)}</dd>
            </div>
          </dl>
          <dl className={s.totalRow}>
            <dt>Total</dt>
            <dd className={s.totalValue}>
              <AnimatePresence initial={false}>
                {discount && (
                  <motion.s key="old" className={s.old} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                    <span className={s.srOnly}>was </span>
                    {old}
                  </motion.s>
                )}
              </AnimatePresence>
              <span className={s.total}>
                <InlineCounter value={total} decimals={2} prefix={symbol} locale={locale} />
              </span>
            </dd>
          </dl>
        </div>
      )}
      <span className={s.srOnly} role="status">{announce}</span>
    </div>
  )
}

const lines: { name: string; note: string; qty: number; price: number; icon: LucideIcon }[] = [
  { name: 'Mechanical keyboard', note: 'Low profile, graphite', qty: 1, price: 149, icon: Keyboard },
  { name: 'Wireless mouse', note: 'Silent click', qty: 2, price: 59, icon: Mouse },
]
const demoSubtotal = lines.reduce((sum, l) => sum + l.qty * l.price, 0)
const demoMoney = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** An order summary: the items, then the promo code and a total that answers it. */
export function PromoCodeDemo({ title = 'Order summary' }: {
  /** Heading of the summary card. */
  title?: string
}) {
  return (
    <section data-house="" className={s.panel} aria-label={title}>
      <h3 className={s.panelTitle}>{title}</h3>
      <ul className={s.lines} aria-label="Items in the order">
        {lines.map((l) => {
          const Icon = l.icon
          return (
            <li key={l.name} className={s.cell}>
              <span className={s.thumb} aria-hidden="true"><Icon size={iconSize.lg} /></span>
              <span className={s.itemText}>
                <span className={s.itemName}>{l.name}</span>
                <span className={s.itemNote}>{l.note}, qty {l.qty}</span>
              </span>
              <span className={s.amount}>{demoMoney.format(l.qty * l.price)}</span>
            </li>
          )
        })}
      </ul>
      <PromoCode subtotal={demoSubtotal} />
      <p className={s.hint}>Sample order. Try SAVE20, TEAM10 or SPRING24.</p>
    </section>
  )
}
