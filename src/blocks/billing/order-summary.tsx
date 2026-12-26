'use client'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { Lock, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { collapse, fade, pop } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { money } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import s from './order-summary.module.css'

export interface OrderSummaryItem {
  /** Product name, truncated on one line. */
  name: string
  /** Short line under the name. */
  description?: string
  /** Price before adjustments. */
  price: number
  /** Note under the price, such as per year. */
  period?: string
}

export interface OrderSummaryLine {
  /** Stable key. */
  id: string
  /** Line label. */
  label: string
  /** Amount added to the subtotal. Negative for a discount. */
  amount: number
}

export interface OrderSummaryProps {
  /** The product being bought. */
  item?: OrderSummaryItem
  /** Automatic lines such as a yearly discount. */
  adjustments?: OrderSummaryLine[]
  /** Tax rate applied to the discounted subtotal. */
  taxRate?: number
  /** Label for the tax line, without the rate. */
  taxLabel?: string
  /** Promo codes the sample accepts, as code to percent off the subtotal. */
  codes?: Record<string, number>
  /** Placeholder for the promo field. */
  placeholder?: string
  /** Heading, also the section name. */
  title?: string
  /** Currency code for formatting. */
  currency?: string
  /** Pay button label from the formatted total. */
  payLabel?: (total: string) => string
  /** Label beside the lock under the button. */
  secureNote?: string
  /** Called on pay. Resolve to show success, reject to show an error. Without it a payment is simulated. */
  onPay?: () => Promise<void>
}

const sampleItem: OrderSummaryItem = { name: 'Field notes, yearly', description: 'Unlimited notebooks and sync', price: 96, period: 'per year' }
const sampleAdjustments: OrderSummaryLine[] = [{ id: 'yearly', label: 'Yearly discount', amount: -24 }]
const sampleCodes: Record<string, number> = { WELCOME10: 10, SAVE10: 10 }

type PayState = 'idle' | 'pending' | 'done' | 'error'
type Coupon = { code: string; percent: number }

const signed = (value: number, currency: string) => (value < 0 ? `\u2212${money(-value, currency, 2)}` : money(value, currency, 2))

/** Order summary with a promo code that becomes a chip, discount and tax lines, a rolling total and a pay button with states. Payment is simulated unless onPay is given. */
export function OrderSummary({
  item = sampleItem,
  adjustments = sampleAdjustments,
  taxRate = 0.085,
  taxLabel = 'Sales tax',
  codes = sampleCodes,
  placeholder = 'Try WELCOME10',
  title = 'Order summary',
  currency = 'USD',
  payLabel = (total) => `Pay ${total}`,
  secureNote = 'Simulated payment',
  onPay,
}: OrderSummaryProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const field = useRef<HTMLInputElement>(null)
  const alive = useRef(true)
  const later = useTimeout()
  const [code, setCode] = useState('')
  const [coupon, setCoupon] = useState<Coupon | null>(null)
  const [error, setError] = useState('')
  const [shakeScope, animate] = useAnimate<HTMLDivElement>()
  const [pay, setPay] = useState<PayState>('idle')
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const subtotal = item.price
  const adjusted = adjustments.reduce((sum, line) => sum + line.amount, subtotal)
  const couponAmount = coupon ? Math.round(subtotal * coupon.percent) / 100 : 0
  const taxable = Math.max(0, adjusted - couponAmount)
  const tax = Math.round(taxable * taxRate * 100) / 100
  const total = taxable + tax
  const totalText = money(total, currency, 2)

  const apply = (event: FormEvent) => {
    event.preventDefault()
    const entered = code.trim().toUpperCase()
    if (!entered) {
      field.current?.focus()
      return
    }
    const percent = codes[entered]
    if (percent) {
      setCoupon({ code: entered, percent })
      setError('')
      setCode('')
    } else {
      setError('That code is not valid.')
      if (!reduced && shakeScope.current) void animate(shakeScope.current, { x: [0, -6, 6, -4, 4, 0] }, { duration: duration.considered, ease: easing.standard })
    }
  }
  const remove = () => {
    setCoupon(null)
    requestAnimationFrame(() => field.current?.focus())
  }
  const run = async () => {
    if (pay === 'pending' || pay === 'done') return
    setPay('pending')
    try {
      if (onPay) await onPay()
      else await new Promise<void>((resolve) => later(resolve, 1400))
      if (alive.current) setPay('done')
    } catch {
      if (alive.current) setPay('error')
    }
  }

  const label = pay === 'pending' ? 'Processing' : pay === 'done' ? 'Paid' : pay === 'error' ? 'Try again' : payLabel(totalText)

  return (
    <section className={s.card} aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
      <div className={s.product}>
        <div className={s.productText}>
          <span className={s.name}>{item.name}</span>
          {item.description && <span className={s.note}>{item.description}</span>}
        </div>
        <div className={s.productPrice}>
          <span className={s.price}>{money(item.price, currency, 2)}</span>
          {item.period && <span className={s.note}>{item.period}</span>}
        </div>
      </div>

      <div className={s.promo}>
        <AnimatePresence mode="popLayout" initial={false}>
          {coupon ? (
            <motion.div key="chip" className={s.chipRow} {...(reduced ? fade : pop)}>
              <span className={s.chip}>
                {coupon.code}
                <button type="button" className={s.chipRemove} aria-label={`Remove code ${coupon.code}`} onClick={remove}><X size={12} aria-hidden="true" /></button>
              </span>
              <span className={s.success}>{coupon.percent}% off</span>
            </motion.div>
          ) : (
            <motion.form key="form" onSubmit={apply} noValidate {...(reduced ? fade : pop)}>
              <div ref={shakeScope} className={s.field} data-invalid={error ? '' : undefined}>
                <input
                  ref={field}
                  className={s.input}
                  aria-label="Promo code"
                  placeholder={placeholder}
                  value={code}
                  autoComplete="off"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${uid}-error` : undefined}
                  onChange={(e) => {
                    setCode(e.target.value)
                    if (error) setError('')
                  }}
                />
                <button type="submit" className={s.apply}>Apply</button>
              </div>
              {error && <p id={`${uid}-error`} role="alert" className={s.error}>{error}</p>}
            </motion.form>
          )}
        </AnimatePresence>
      </div>

      <div className={s.lines}>
        <Line label="Subtotal" value={money(subtotal, currency, 2)} />
        {adjustments.map((line) => <Line key={line.id} label={line.label} value={signed(line.amount, currency)} tone={line.amount < 0 ? 'success' : undefined} />)}
        <AnimatePresence initial={false}>
          {coupon && (
            <motion.div key="coupon" className={s.collapse} {...(reduced ? { ...fade, exit: { opacity: 0 } } : collapse)}>
              <Line label={`Promo ${coupon.code}`} value={signed(-couponAmount, currency)} tone="success" />
            </motion.div>
          )}
        </AnimatePresence>
        <Line label={`${taxLabel} (${Math.round(taxRate * 1000) / 10}%)`} value={money(tax, currency, 2)} />
      </div>

      <div className={s.totalRow}>
        <span className={s.totalLabel}>Total</span>
        <span className={s.total}>
          <span className={s.srOnly}>{totalText}</span>
          <span aria-hidden="true"><InlineCounter value={total} prefix="$" decimals={2} /></span>
        </span>
      </div>

      <Button className={s.pay} aria-live="polite" loading={pay === 'pending'} disabled={pay === 'done'} onClick={run}>
        {pay === 'idle' && <Lock size={14} aria-hidden="true" />}
        {label}
      </Button>
      {pay === 'error' && <p role="alert" className={s.error}>The payment did not go through. Nothing was charged.</p>}
      <p className={s.secure}><Lock size={12} aria-hidden="true" />{secureNote}</p>
    </section>
  )
}

function Line({ label, value, tone }: { label: string; value: ReactNode; tone?: 'success' }) {
  return (
    <div className={s.line}>
      <span className={s.lineLabel}>{label}</span>
      <span className={s.lineValue} data-tone={tone}>{value}</span>
    </div>
  )
}

export default OrderSummary
