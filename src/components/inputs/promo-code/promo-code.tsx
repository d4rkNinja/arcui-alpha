'use client'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { CircleAlert, Loader2, Ticket, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import { InlineCounter } from '../../kit/kit'
import { breakfastArt, lanternArt, ribbonArt } from './promo-code-art'
import s from './promo-code.module.css'

/** A discount that is taken off the fair booking. */
export type PromoDiscount = { code: string; kind: 'percent' | 'fixed'; value: number; label?: string }
/** What a check returns: a discount, or the reason the code was refused. */
export type PromoResult = PromoDiscount | { error: string }
/** A code the component accepts without a server, or a refusal with its message. */
export type PromoCodeDefinition = { kind: 'percent' | 'fixed'; value: number; label?: string } | { error: string }

const sampleCodes: Record<string, PromoCodeDefinition> = {
  LIFT20: { kind: 'percent', value: 20, label: '20% off for first lift guests' },
  RIBBON8: { kind: 'fixed', value: 8, label: '8 off for ribbon makers' },
  CALM30: { error: 'CALM30 ended when calm week closed' },
}

const saving = (d: PromoDiscount | null, subtotal: number) => {
  if (!d) return 0
  const raw = d.kind === 'percent' ? (subtotal * d.value) / 100 : d.value
  return Math.round(Math.min(subtotal, raw) * 100) / 100
}

/** A promo code entry for a fair booking. The label and the Apply button share a header band. A valid code swaps the field for a stub, the header button turns into Remove, and the total counts down beside a track that fills with the share saved. */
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
  placeholder = 'Type your code',
  applyLabel = 'Apply',
  showSummary = true,
  disabled = false,
  className,
  style,
}: {
  /** Booking subtotal before the discount, in currency units. */
  subtotal?: number
  /** Delivery fee in currency units; 0 reads No charge. */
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
  /** Visible label in the header band and the name of the group. */
  label?: string
  /** Placeholder in the empty field. */
  placeholder?: string
  /** Text on the submit button in the header band. */
  applyLabel?: string
  /** Show the total, the savings track and the breakdown under the field. */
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
            resolve(!def ? { error: `${code} is not on the Harbourlight list` } : 'error' in def ? def : { code, ...def })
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
    setAnnounce('Looking up the code')
    let result: PromoResult
    try {
      result = await check(code)
    } catch {
      result = { error: 'The code desk is not answering. Try again.' }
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
    setAnnounce('Code removed from the booking')
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setText('')
      setError('')
    }
  }

  const errorId = `${uid}-error`
  const formId = `${uid}-form`
  const old = money(subtotal + shipping)
  const swap = reduced ? transitions.instant : { duration: duration.fast, ease: easing.standard }
  const grow = reduced ? { opacity: 0 } : { opacity: 0, height: 0 }
  const grown = reduced ? { opacity: 1 } : { opacity: 1, height: 'auto' }
  const collapse = reduced ? transitions.instant : transitions.collapse
  return (
    <div data-house="" role="group" aria-label={label} className={cx(s.root, className)} style={style}>
      <div className={s.head}>
        {discount ? (
          <span className={s.label}>{label}</span>
        ) : (
          <label className={s.label} htmlFor={`${uid}-input`}>{label}</label>
        )}
        <AnimatePresence initial={false} mode="popLayout">
          {!discount ? (
            <motion.button
              key="apply"
              type="submit"
              form={formId}
              className={s.headButton}
              disabled={disabled}
              aria-disabled={checking || undefined}
              onClick={(e) => checking && e.preventDefault()}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={swap}
            >
              <span className={cx(s.applyText, checking && s.hidden)}>{applyLabel}</span>
              {checking && <Loader2 className={s.spinner} size={iconSize.md} aria-hidden="true" />}
              {checking && <span className={s.srOnly}>Looking up the code</span>}
            </motion.button>
          ) : (
            <motion.button
              key="remove"
              ref={removeButton}
              type="button"
              className={s.headButton}
              aria-label={`Remove promo code ${discount.code}`}
              disabled={disabled}
              onClick={remove}
              initial={reduced ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={swap}
            >
              <X size={iconSize.sm} aria-hidden="true" />
              <span>Remove</span>
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <div className={s.body}>
        <motion.div animate={shake} className={s.shaker}>
          <AnimatePresence initial={false} mode="popLayout">
            {!discount ? (
              <motion.form
                key="entry"
                id={formId}
                className={s.field}
                data-error={error ? '' : undefined}
                onSubmit={submit}
                noValidate
                initial={reduced ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={swap}
              >
                <Ticket className={s.icon} size={iconSize.md} aria-hidden="true" />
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
              </motion.form>
            ) : (
              <motion.div
                key="applied"
                className={s.stub}
                initial={reduced ? false : { opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={reduced ? transitions.instant : transitions.enter}
              >
                <motion.span className={s.codeBlock} animate={settle}>
                  <span className={s.code}>{discount.code}</span>
                  {discount.label && <span className={s.desc}>{discount.label}</span>}
                </motion.span>
                {!showSummary && (
                  <motion.span className={s.saved} initial={reduced ? false : { opacity: 0, x: 6 }} animate={{ opacity: 1, x: 0 }} transition={reduced ? transitions.instant : transitions.enter}>
                    {`\u2212${money(off)}`}
                  </motion.span>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
        <AnimatePresence initial={false}>
          {error && (
            <motion.p key="error" id={errorId} className={s.error} initial={grow} animate={grown} exit={grow} transition={collapse}>
              <span className={s.errorInner}>
                <CircleAlert size={iconSize.sm} aria-hidden="true" />
                {error}
              </span>
            </motion.p>
          )}
        </AnimatePresence>
        {showSummary && (
          <div className={s.summary}>
            <dl className={s.totalRow}>
              <dt>Booking total</dt>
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
            <div className={s.track} aria-hidden="true">
              <motion.span className={s.fill} initial={false} animate={{ scaleX: share }} transition={reduced ? transitions.instant : transitions.collapse} />
            </div>
            <p className={s.caption}>{discount ? `${Math.round(share * 100)}% of the item total saved` : 'No code on this booking'}</p>
            <dl className={s.rows}>
              <div className={s.line}>
                <dt>Items</dt>
                <dd>{money(subtotal)}</dd>
              </div>
              <AnimatePresence initial={false}>
                {discount && (
                  <motion.div key="discount" className={cx(s.line, s.discountLine)} initial={grow} animate={grown} exit={grow} transition={collapse}>
                    <dt>Code discount</dt>
                    <dd>{`\u2212${money(off)}`}</dd>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className={s.line}>
                <dt>Delivery</dt>
                <dd>{shipping === 0 ? 'No charge' : money(shipping)}</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
      <span className={s.srOnly} role="status">{announce}</span>
    </div>
  )
}

const lines = [
  { name: 'Lantern launch pass', note: 'Evening lift, 3 people', qty: 3, price: 36, image: lanternArt },
  { name: 'Tail ribbon kit', note: 'Collect at the gate tent', qty: 2, price: 14, image: ribbonArt },
  { name: 'Pilot breakfast table', note: 'Sunday, 4 seats', qty: 4, price: 22, image: breakfastArt },
]
const demoSubtotal = lines.reduce((sum, l) => sum + l.qty * l.price, 0)
const demoMoney = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })

/** The reference state: a booking panel with the line items as a table on one side and the promo code on the other. */
export function PromoCodeDemo({ title = 'Harbourlight fair booking' }: {
  /** Heading in the header band of the panel. */
  title?: string
}) {
  return (
    <section data-house="" className={s.panel} aria-label={title}>
      <header className={s.panelHead}>
        <h3 className={s.panelTitle}>{title}</h3>
        <span className={s.panelMeta}>Sample booking</span>
      </header>
      <div className={s.split}>
        <table className={s.lines}>
          <caption className={s.srOnly}>Items in the booking</caption>
          <thead>
            <tr>
              <th scope="col">Item</th>
              <th scope="col" className={s.num}>Qty</th>
              <th scope="col" className={s.num}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.name}>
                <td>
                  <span className={s.cell}>
                    <img className={s.thumb} src={l.image} alt="" />
                    <span className={s.itemText}>
                      <span className={s.itemName}>{l.name}</span>
                      <span className={s.itemNote}>{l.note}</span>
                    </span>
                  </span>
                </td>
                <td className={s.num}>{l.qty}</td>
                <td className={s.num}>{demoMoney.format(l.qty * l.price)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className={s.aside}>
          <PromoCode subtotal={demoSubtotal} />
          <p className={s.hint}>Try LIFT20, RIBBON8 or CALM30. The code desk is simulated and runs in your browser.</p>
        </div>
      </div>
    </section>
  )
}
