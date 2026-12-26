'use client'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { CircleAlert, Loader2, Tag, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { art } from '../../../utilities/art'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import s from './promo-code.module.css'

/** A discount that is applied to the order. */
export type PromoDiscount = { code: string; kind: 'percent' | 'fixed'; value: number; label?: string }
/** What a check returns: a discount, or the reason the code was refused. */
export type PromoResult = PromoDiscount | { error: string }
/** A code the component accepts without a server, or a refusal with its message. */
export type PromoCodeDefinition = { kind: 'percent' | 'fixed'; value: number; label?: string } | { error: string }

const sampleCodes: Record<string, PromoCodeDefinition> = {
  WELCOME15: { kind: 'percent', value: 15, label: '15% off your first order' },
  STUDIO20: { kind: 'fixed', value: 20, label: '$20 off studio orders' },
  SUMMER24: { error: 'SUMMER24 expired on August 31' },
}

const saving = (d: PromoDiscount | null, subtotal: number) => {
  if (!d) return 0
  const raw = d.kind === 'percent' ? (subtotal * d.value) / 100 : d.value
  return Math.round(Math.min(subtotal, raw) * 100) / 100
}

/** A promo code field for a checkout summary. A valid code is stamped into the field as a removable chip and the total rolls down. */
export function PromoCode({
  subtotal = 254,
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
  showSummary = true,
  disabled = false,
  className,
  style,
}: {
  /** Order subtotal before the discount, in currency units. */
  subtotal?: number
  /** Shipping in currency units; 0 reads Free. */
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
  /** Simulated check time for codes, in ms. Ignored with validate. */
  latency?: number
  /** ISO currency code for every amount. */
  currency?: string
  /** Formatting locale. Fixed by default so server and client render the same text. */
  locale?: string
  /** Visible label of the field and the name of the group. */
  label?: string
  /** Placeholder in the empty field. */
  placeholder?: string
  /** Text on the submit button. */
  applyLabel?: string
  /** Show the subtotal, shipping and total lines under the field. */
  showSummary?: boolean
  /** Disables the field, Apply and the chip's remove button. */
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
  const chipRemove = useRef<HTMLButtonElement>(null)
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

  const press = useAnimationControls()
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    if (discount && !reduced) void press.start({ scale: [1, 0.985, 1], transition: { duration: duration.considered, ease: easing.standard } })
  }, [discount, reduced, press])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  useEffect(() => {
    if (!wasFocused.current) return
    wasFocused.current = false
    if (discount) chipRemove.current?.focus()
    else input.current?.focus()
  }, [discount])

  const setDiscount = (next: PromoDiscount | null) => {
    wasFocused.current = !!document.activeElement && (document.activeElement === input.current || document.activeElement === chipRemove.current)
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
    if (!code) return refuse('Enter a code to apply')
    const mine = ++token.current
    setError('')
    setChecking(true)
    setAnnounce('Checking code')
    let result: PromoResult
    try {
      result = await check(code)
    } catch {
      result = { error: 'We could not check that code. Try again.' }
    }
    if (mine !== token.current) return
    setChecking(false)
    if ('error' in result) return refuse(result.error)
    setText('')
    const next = saving(result, subtotal)
    setDiscount(result)
    setAnnounce(`${result.code} applied, you save ${money(next)}. New total ${money(subtotal - next + shipping)}.`)
  }
  const remove = () => {
    token.current++
    setDiscount(null)
    setAnnounce('Promo code removed')
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setText('')
      setError('')
    }
  }

  const errorId = `${uid}-error`
  const old = money(subtotal + shipping)
  return (
    <div role="group" aria-label={label} className={cx(s.root, className)} style={style}>
      <label className={s.label} htmlFor={`${uid}-input`}>{label}</label>
      <motion.div animate={shake} className={s.shaker}>
        <motion.form
          className={s.field}
          data-error={error ? '' : undefined}
          data-applied={discount ? '' : undefined}
          onSubmit={submit}
          noValidate
          animate={press}
        >
          <Tag className={s.tag} size={16} aria-hidden="true" />
          <AnimatePresence initial={false} mode="popLayout">
            {!discount ? (
              <motion.div key="entry" className={s.entry} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }}>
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
                <button type="submit" className={s.apply} disabled={disabled} aria-disabled={checking || undefined} onClick={(e) => checking && e.preventDefault()}>
                  <span className={cx(s.applyText, checking && s.hidden)}>{applyLabel}</span>
                  {checking && <Loader2 className={s.spinner} size={16} aria-hidden="true" />}
                  {checking && <span className={s.srOnly}>Checking code</span>}
                </button>
              </motion.div>
            ) : (
              <motion.div key="applied" className={s.stamped} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }}>
                <motion.span className={s.chip} initial={reduced ? false : { scale: 1.18 }} animate={{ scale: 1 }} transition={transitions.gesture}>
                  <span className={s.chipCode}>{discount.code}</span>
                  <button ref={chipRemove} type="button" className={s.remove} aria-label={`Remove promo code ${discount.code}`} disabled={disabled} onClick={remove}>
                    <X size={14} aria-hidden="true" />
                  </button>
                </motion.span>
                {discount.label && (
                  <motion.span className={s.desc} initial={reduced ? false : { opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                    {discount.label}
                  </motion.span>
                )}
                <motion.span className={s.saved} initial={reduced ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                  {`\u2212${money(off)}`}
                </motion.span>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.form>
      </motion.div>
      <AnimatePresence initial={false}>
        {error && (
          <motion.p
            key="error"
            id={errorId}
            className={s.error}
            initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={reduced ? transitions.instant : transitions.collapse}
          >
            <span className={s.errorInner}>
              <CircleAlert size={14} aria-hidden="true" />
              {error}
            </span>
          </motion.p>
        )}
      </AnimatePresence>
      {showSummary && (
        <dl className={s.summary}>
          <div className={s.line}>
            <dt>Subtotal</dt>
            <dd>{money(subtotal)}</dd>
          </div>
          <AnimatePresence initial={false}>
            {discount && (
              <motion.div key="discount" className={cx(s.line, s.discountLine)} initial={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }} animate={reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }} exit={reduced ? { opacity: 0 } : { opacity: 0, height: 0 }} transition={reduced ? transitions.instant : transitions.collapse}>
                <dt>Discount</dt>
                <dd>{`\u2212${money(off)}`}</dd>
              </motion.div>
            )}
          </AnimatePresence>
          <div className={s.line}>
            <dt>Shipping</dt>
            <dd>{shipping === 0 ? 'Free' : money(shipping)}</dd>
          </div>
          <div className={cx(s.line, s.totalLine)}>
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
          </div>
        </dl>
      )}
      <span className={s.srOnly} role="status">{announce}</span>
    </div>
  )
}

const lines = [
  { name: 'Ceramic table lamp', note: 'Linen shade, qty 1', price: '$142.00', image: art.lamp },
  { name: 'Nesting bowls', note: 'Glazed stoneware, qty 2', price: '$112.00', image: art.vase },
]

/** The reference state: an order summary card with two lines and a promo code field above the totals. */
export function PromoCodeDemo({ title = 'Order summary' }: {
  /** Heading of the card. */
  title?: string
}) {
  return (
    <section className={s.card} aria-label={title}>
      <h3 className={s.cardTitle}>{title}</h3>
      <ul className={s.items}>
        {lines.map((l) => (
          <li key={l.name} className={s.item}>
            <img className={s.thumb} src={l.image} alt="" />
            <div className={s.itemText}>
              <span className={s.itemName}>{l.name}</span>
              <span className={s.itemNote}>{l.note}</span>
            </div>
            <span className={s.itemPrice}>{l.price}</span>
          </li>
        ))}
      </ul>
      <PromoCode />
      <p className={s.hint}>Try WELCOME15, STUDIO20 or SUMMER24. Codes are checked in the browser.</p>
    </section>
  )
}
