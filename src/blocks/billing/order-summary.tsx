'use client'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { Lock, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { collapse, fade, pop } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { money } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import { InlineCounter } from '../../components/kit/kit'
import { teaTinArt } from './order-summary-art'
import s from './order-summary.module.css'

export interface OrderSummaryItem {
  /** Name of the tea or set, cut to one line when long. */
  name: string
  /** Short line under the name, such as the pouch size or estate. */
  description?: string
  /** Price before any saving. */
  price: number
  /** Note under the price, such as per shipment. */
  period?: string
}

export interface OrderSummaryLine {
  /** Stable key. */
  id: string
  /** Line label. */
  label: string
  /** Amount added to the subtotal. Negative for a saving. */
  amount: number
}

export interface OrderSummaryProps {
  /** The tea being ordered. */
  item?: OrderSummaryItem
  /** Automatic lines such as a standing order saving. */
  adjustments?: OrderSummaryLine[]
  /** Duty and tax rate applied to the reduced subtotal. */
  taxRate?: number
  /** Label for the duty line, without the rate. */
  taxLabel?: string
  /** Codes the sample accepts, as code to percent off the subtotal. */
  codes?: Record<string, number>
  /** Placeholder for the code field. */
  placeholder?: string
  /** Heading, also the section name. */
  title?: string
  /** Currency code for formatting. */
  currency?: string
  /** Pay button label built from the formatted total. */
  payLabel?: (total: string) => string
  /** Note beside the lock under the order. */
  secureNote?: string
  /** Called on pay. Resolve to show success, reject to show an error. Without it a payment is simulated. */
  onPay?: () => Promise<void>
}

const sampleItem: OrderSummaryItem = { name: 'Spring flush sampler', description: 'Six 40 g pouches from three estates', price: 84, period: 'per shipment' }
const sampleAdjustments: OrderSummaryLine[] = [{ id: 'standing', label: 'Standing order saving', amount: -12 }]
const sampleCodes: Record<string, number> = { SAVE10: 10, FIRSTFLUSH: 15 }

type PayState = 'idle' | 'pending' | 'done' | 'error'
type Coupon = { code: string; percent: number }

const signed = (value: number, currency: string) => (value < 0 ? `\u2212${money(-value, currency, 2)}` : money(value, currency, 2))

/** Order ledger for a tea shipment: the product beside a gift code field, saving and duty lines with dotted leaders, and a footer that holds the rolling total and the pay button. Payment is simulated unless onPay is given. */
export function OrderSummary({
  item = sampleItem,
  adjustments = sampleAdjustments,
  taxRate = 0.07,
  taxLabel = 'Import duty and tax',
  codes = sampleCodes,
  placeholder = 'Try SAVE10',
  title = 'Your tea parcel',
  currency = 'USD',
  payLabel = (total) => `Pay ${total}`,
  secureNote = 'Sample checkout. Nothing is charged.',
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
      setError('We do not recognise that code.')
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
    <section data-house className={s.root} aria-labelledby={`${uid}-title`}>
      <header className={s.band}>
        <h3 id={`${uid}-title`} className={s.title}>{title}</h3>
        <span className={s.chipSample}>Sample order</span>
      </header>

      <div className={s.grid}>
        <div className={s.main}>
          <div className={s.product}>
            <img className={s.art} src={teaTinArt} alt="" width="48" height="48" />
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
            <label className={s.promoLabel} htmlFor={`${uid}-code`}>Promo code</label>
            <AnimatePresence mode="popLayout" initial={false}>
              {coupon ? (
                <motion.div key="chip" className={s.chipRow} {...(reduced ? fade : pop)}>
                  <span className={s.chip}>
                    {coupon.code}
                    <button type="button" className={s.chipRemove} aria-label={`Remove code ${coupon.code}`} onClick={remove}><X size={iconSize.xs} aria-hidden="true" /></button>
                  </span>
                  <span className={s.success}>{coupon.percent}% off</span>
                </motion.div>
              ) : (
                <motion.form key="form" onSubmit={apply} noValidate {...(reduced ? fade : pop)}>
                  <div ref={shakeScope} className={s.field} data-invalid={error ? '' : undefined}>
                    <input
                      id={`${uid}-code`}
                      ref={field}
                      className={s.input}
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
        </div>

        <div className={s.lines}>
          <Line label="Tea before savings" value={money(subtotal, currency, 2)} />
          {adjustments.map((line) => <Line key={line.id} label={line.label} value={signed(line.amount, currency)} tone={line.amount < 0 ? 'success' : undefined} />)}
          <AnimatePresence initial={false}>
            {coupon && (
              <motion.div key="coupon" className={s.collapse} {...(reduced ? { ...fade, exit: { opacity: 0 } } : collapse)}>
                <Line label={`Code ${coupon.code}`} value={signed(-couponAmount, currency)} tone="success" />
              </motion.div>
            )}
          </AnimatePresence>
          <Line label={`${taxLabel} (${Math.round(taxRate * 1000) / 10}%)`} value={money(tax, currency, 2)} />
        </div>
      </div>

      <footer className={s.foot}>
        <div className={s.totalBlock}>
          <span className={s.totalLabel}>Total</span>
          <span className={s.total}>
            <span className={s.srOnly}>{totalText}</span>
            <span aria-hidden="true"><InlineCounter value={total} prefix="$" decimals={2} /></span>
          </span>
        </div>
        <Button className={s.pay} aria-live="polite" loading={pay === 'pending'} disabled={pay === 'done'} onClick={run}>
          {pay === 'idle' && <Lock size={iconSize.sm} aria-hidden="true" />}
          {label}
        </Button>
        {pay === 'error' && <p role="alert" className={s.footError}>Payment failed. Your card was not charged.</p>}
        <p className={s.secure}><Lock size={iconSize.xs} aria-hidden="true" />{secureNote}</p>
      </footer>
    </section>
  )
}

function Line({ label, value, tone }: { label: string; value: ReactNode; tone?: 'success' }) {
  return (
    <div className={s.line}>
      <span className={s.lineLabel}>{label}</span>
      <span className={s.leader} aria-hidden="true" />
      <span className={s.lineValue} data-tone={tone}>{value}</span>
    </div>
  )
}

export default OrderSummary
