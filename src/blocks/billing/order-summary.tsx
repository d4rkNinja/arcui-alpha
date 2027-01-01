'use client'
import { Lock } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { PromoCode, type PromoCodeDefinition, type PromoDiscount } from '../../components/inputs/promo-code/promo-code'
import { Collapse, InlineCounter, Mark } from '../../components/kit/kit'
import { RollingNumber } from '../../design-system/motion/rolling-number'
import { iconSize } from '../../design-system/tokens/tokens'
import { useTimeout } from '../../hooks/use-timers'
import { money } from '../../utilities/cx'
import s from './order-summary.module.css'

export interface OrderSummaryItem {
  /** Name of the product or plan. */
  name: string
  /** Short line under the name. */
  description?: string
  /** Price before any saving. */
  price: number
  /** Note under the price, such as per year. */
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
  /** The product being ordered. */
  item?: OrderSummaryItem
  /** Automatic lines such as a yearly discount. */
  adjustments?: OrderSummaryLine[]
  /** Tax rate applied to the reduced subtotal. */
  taxRate?: number
  /** Label for the tax line, without the rate. */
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
  /** Line shown once the payment succeeds, built from the formatted total. */
  paidNote?: (total: string) => string
  /** Called on pay. Resolve to show success, reject to show an error. Without it a payment is simulated. */
  onPay?: () => Promise<void>
}

const sampleItem: OrderSummaryItem = { name: 'Pro workspace, yearly', description: 'Unlimited projects and 90 days of history', price: 84, period: 'per year' }
const sampleAdjustments: OrderSummaryLine[] = [{ id: 'yearly', label: 'Yearly discount', amount: -12 }]
const sampleCodes: Record<string, number> = { SAVE10: 10, LAUNCH15: 15 }

/** The last step before payment: the item, a promo code that becomes a chip, savings and tax lines, a rolling total and one pay button. Payment is simulated unless onPay is given. */
export function OrderSummary({
  item = sampleItem,
  adjustments = sampleAdjustments,
  taxRate = 0.07,
  taxLabel = 'Sales tax',
  codes = sampleCodes,
  placeholder = 'Try SAVE10',
  title = 'Order summary',
  currency = 'USD',
  payLabel = (total) => `Pay ${total}`,
  secureNote = 'Simulated payment. Nothing is charged.',
  paidNote,
  onPay,
}: OrderSummaryProps) {
  const uid = useId()
  const alive = useRef(true)
  const later = useTimeout()
  const [discount, setDiscount] = useState<PromoDiscount | null>(null)
  const [pay, setPay] = useState<ButtonStatus>('idle')
  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  const percent = discount?.value ?? 0
  const adjusted = adjustments.reduce((sum, line) => sum + line.amount, item.price)
  const couponAmount = Math.round(item.price * percent) / 100
  const taxable = Math.max(0, adjusted - couponAmount)
  const tax = Math.round(taxable * taxRate * 100) / 100
  const total = taxable + tax
  const totalText = money(total, currency, 2)
  const symbol = money(0, currency, 2).replace(/[\d.,\s]/g, '')
  const definitions: Record<string, PromoCodeDefinition> = Object.fromEntries(Object.entries(codes).map(([code, value]) => [code, { kind: 'percent', value, label: `${value}% off` }]))
  const signed = (value: number) => (value < 0 ? `−${money(-value, currency, 2)}` : money(value, currency, 2))

  const paidText = paidNote?.(totalText) ?? (onPay ? `Payment of ${totalText} received.` : `Simulated payment of ${totalText} complete.`)

  const run = async () => {
    if (pay === 'loading' || pay === 'success') return
    setPay('loading')
    try {
      if (onPay) await onPay()
      else await new Promise<void>((resolve) => later(resolve, 1400))
      if (alive.current) setPay('success')
    } catch {
      if (alive.current) setPay('error')
    }
  }

  return (
    <section className={s.root} aria-labelledby={`${uid}-title`}>
      <h3 id={`${uid}-title`} className={s.title}>{title}</h3>

      <div className={s.product}>
        <div className={s.productText}>
          <p className={s.name}>{item.name}</p>
          {item.description && <p className={s.note}>{item.description}</p>}
        </div>
        <div className={s.productPrice}>
          <p>{money(item.price, currency, 2)}</p>
          {item.period && <p className={s.note}>{item.period}</p>}
        </div>
      </div>

      <PromoCode
        showSummary={false}
        codes={definitions}
        applied={discount}
        onAppliedChange={(next) => { setDiscount(next); if (pay === 'error') setPay('idle') }}
        subtotal={item.price}
        currency={currency}
        placeholder={placeholder}
        latency={400}
        disabled={pay === 'loading' || pay === 'success'}
      />

      <dl className={s.lines}>
        <Line label="Subtotal" value={money(item.price, currency, 2)} />
        {adjustments.map((line) => <Line key={line.id} label={line.label} value={signed(line.amount)} tone={line.amount < 0 ? 'success' : undefined} />)}
        <Collapse open={!!discount}>
          <Line label={`Code ${discount?.code ?? ''}`} value={signed(-couponAmount)} tone="success" />
        </Collapse>
        <Line label={`${taxLabel} (${Math.round(taxRate * 1000) / 10}%)`} value={<RollingNumber value={tax} format={(n) => money(n, currency, 2)} />} />
      </dl>

      <p className={s.total}>
        <span>Total</span>
        <span className={s.amount}>
          <span className={s.srOnly}>{totalText}</span>
          <span aria-hidden="true"><InlineCounter value={total} prefix={symbol} decimals={2} /></span>
        </span>
      </p>

      <div className={s.foot}>
        <Button className={s.pay} size="lg" status={pay} successLabel="Paid" errorLabel="Try again" onClick={run}>
          <Lock size={iconSize.sm} aria-hidden="true" />
          {payLabel(totalText)}
        </Button>
        <div role="alert">
          <Collapse open={pay === 'error'}>
            <p className={s.error}>Payment failed. Your card was not charged.</p>
          </Collapse>
        </div>
        <div role="status">
          <Collapse open={pay === 'success'}>
            <p className={s.paid}><Mark size="var(--icon-md)" /><span>{paidText}</span></p>
          </Collapse>
        </div>
        {pay !== 'success' && <p className={s.note}>{secureNote}</p>}
      </div>
    </section>
  )
}

function Line({ label, value, tone }: { label: string; value: ReactNode; tone?: 'success' }) {
  return (
    <div className={s.line}>
      <dt>{label}</dt>
      <dd data-tone={tone}>{value}</dd>
    </div>
  )
}

export default OrderSummary
