'use client'
import { useState, type FormEvent } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { Input } from '../../components/inputs/input/input'
import { MoneyInput } from '../../components/inputs/money-input/money-input'
import { Textarea } from '../../components/inputs/textarea/textarea'
import { Dialog, DialogContent } from '../../components/overlays/dialog/dialog'
import { useTimeout } from '../../hooks/use-timers'
import { money, totals, type Invoice, type InvoiceClient } from './invoice-studio-data'
import css from './invoice-studio.module.css'

export type SendDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Invoice
  client: InvoiceClient
  sender: string
  onSend: (message: { to: string; message: string }) => void
}

function SendForm({ invoice, client, sender, onSend, onOpenChange }: Omit<SendDialogProps, 'open'>) {
  const [to, setTo] = useState(client.email)
  const [message, setMessage] = useState(`Hi ${client.contact.split(' ')[0]},\n\nHere is invoice ${invoice.number} for ${money(totals(invoice).balance)}.\n\nThank you,\n${sender}`)
  const [error, setError] = useState('')
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const later = useTimeout()
  const submit = (event?: FormEvent) => {
    event?.preventDefault()
    if (status !== 'idle') return
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) return setError('Enter an email address, like name@company.com.')
    setStatus('loading')
    later(() => {
      setStatus('success')
      later(() => { onSend({ to: to.trim(), message }); onOpenChange(false) }, 800)
    }, 900)
  }
  return (
    <form className={css.form} onSubmit={submit} noValidate onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit() }}>
      <Input label="To" type="email" value={to} error={error} onChange={(e) => { setTo(e.target.value); setError('') }} />
      <Textarea label="Message" rows={6} value={message} onChange={(e) => setMessage(e.target.value)} />
      <div className={css.formFoot}>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="submit" status={status} successLabel="Sent">Send invoice</Button>
      </div>
    </form>
  )
}

export function SendDialog({ open, ...props }: SendDialogProps) {
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent title={`Send ${props.invoice.number}`} description="Demo: the status changes here and no email is sent.">
        <SendForm {...props} />
      </DialogContent>
    </Dialog>
  )
}

export type PaymentDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  invoice: Invoice
  onRecord: (amount: number) => void
}

function PaymentForm({ invoice, onRecord, onOpenChange }: Omit<PaymentDialogProps, 'open'>) {
  const { balance } = totals(invoice)
  const [amount, setAmount] = useState<number | null>(balance)
  const [error, setError] = useState('')
  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!amount || amount <= 0) return setError('Enter the amount you received.')
    if (amount > balance) return setError(`That is more than the ${money(balance)} still owed.`)
    onRecord(amount)
    onOpenChange(false)
  }
  return (
    <form className={css.form} onSubmit={submit} noValidate>
      <MoneyInput label="Amount received" currency="GBP" locale="en-GB" quickAdd={[]} value={amount === null ? null : Math.round(amount * 100)} onValueChange={(_, details) => { setAmount(details.major); setError('') }} error={error || undefined} description={`${money(balance)} is still owed. A smaller amount leaves the invoice open.`} />
      <div className={css.formFoot}>
        <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>Cancel</Button>
        <Button type="submit">Record payment</Button>
      </div>
    </form>
  )
}

export function PaymentDialog({ open, ...props }: PaymentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent title="Record a payment" description={props.invoice.number} size="sm">
        <PaymentForm {...props} />
      </DialogContent>
    </Dialog>
  )
}
