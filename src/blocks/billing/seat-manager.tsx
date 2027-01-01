'use client'
import { Check, CircleAlert, Mail } from 'lucide-react'
import { motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { Button, type ButtonStatus } from '../../components/actions/button/button'
import { AvatarGroup } from '../../components/data-display/avatar-group/avatar-group'
import { Badge } from '../../components/data-display/badge/badge'
import { QuantityStepper } from '../../components/inputs/quantity-stepper/quantity-stepper'
import { AnimatedList, InlineCounter, Swap } from '../../components/kit/kit'
import { transitions } from '../../design-system/motion/presets'
import { iconSize } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { clamp, cx, money } from '../../utilities/cx'
import s from './seat-manager.module.css'

export interface SeatPlan {
  name: string
  /** Seat price in major units. */
  pricePerSeat: number
  interval?: 'month' | 'year'
  /** ISO currency code. */
  currency?: string
  /** Seat cap for the plan. */
  maxSeats?: number
}
export interface SeatMember {
  id: string
  name: string
  avatar?: string
}
export interface SeatInvite {
  id: string
  email: string
  invitedBy?: string
  /** Short muted note such as "sent 2 days ago". */
  note?: string
}
export interface SeatQuote {
  current: number
  target: number
  delta: number
  dueToday: number
  nextTotal: number
  daysLeft: number
  periodDays: number
  renewsOn: Date
}
export type SeatPhase = 'idle' | 'confirm' | 'saving' | 'done' | 'error'

const DAY = 86_400_000
const toDate = (value: Date | string) => (value instanceof Date ? value : new Date(value))

/** The proration math behind the quote. Added seats cost delta x price x daysLeft / periodDays. Removed seats stay until renewal, so they cost nothing today. */
export function buildQuote(current: number, target: number, plan: SeatPlan, period: { start: Date | string; end: Date | string }, now: Date): SeatQuote {
  const start = toDate(period.start).getTime()
  const end = toDate(period.end).getTime()
  const periodDays = Math.max(1, Math.round((end - start) / DAY))
  const daysLeft = clamp(Math.ceil((end - now.getTime()) / DAY), 0, periodDays)
  const delta = target - current
  const dueToday = delta > 0 ? Math.round(delta * plan.pricePerSeat * (daysLeft / periodDays) * 100) / 100 : 0
  return { current, target, delta, dueToday, nextTotal: target * plan.pricePerSeat, daysLeft, periodDays, renewsOn: new Date(end) }
}

const samplePlan: SeatPlan = { name: 'Pro', pricePerSeat: 16, interval: 'month', currency: 'USD', maxSeats: 40 }
const sampleNames = ['Marit Solheim', 'Adair Okonkwo', 'Thandi Beaumont', 'Yusuf Carrow', 'Elodie Fenn', 'Raúl Winter', 'Sunniva Pike', 'Dov Lazenby', 'Corin Ashdown', 'Mabel Ouyang', 'Anselm Reed']
const sampleMembers: SeatMember[] = sampleNames.map((name, i) => ({ id: `m${i}`, name }))
const sampleInvites: SeatInvite[] = [
  { id: 'i1', email: 'greta.holm@northwind.example', invitedBy: 'Thandi Beaumont', note: 'sent yesterday' },
  { id: 'i2', email: 'bertie.nakamura@northwind.example', invitedBy: 'Dov Lazenby', note: 'expires Nov 2' },
]
const samplePeriod = { start: new Date(2026, 9, 14), end: new Date(2026, 10, 14) }
const sampleNow = new Date(2026, 9, 27)
const shortDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

const wait = (signal: AbortSignal, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

interface Row {
  invite: SeatInvite
  status: 'idle' | 'resending' | 'sent' | 'undo'
}

export interface SeatManagerProps {
  /** Workspace name shown under the title. */
  workspace?: string
  /** Plan badge, seat price, interval, currency and seat cap. */
  plan?: SeatPlan
  /** Seats paid for right now. Becomes the new count after a successful update. */
  purchased?: number
  /** People holding a seat. The first four show as faces. */
  members?: SeatMember[]
  /** Total people when `members` is only a sample for the faces. */
  memberCount?: number
  /** Open invites. Each holds a seat until it is accepted or revoked. */
  invites?: SeatInvite[]
  /** Current billing period. Added seats are prorated by the days left. */
  period?: { start: Date | string; end: Date | string }
  /** Today's date, used for proration. */
  now?: Date
  /** Named in the status line and the confirm step. Pass null to hide it. */
  paymentMethod?: { brand: string; last4: string } | null
  /** Named in the done message. */
  receiptEmail?: string
  /** Applies the change. Reject with an Error and its message shows in the status line next to Try again. */
  updateSeats?: (quote: SeatQuote, signal: AbortSignal) => Promise<void>
  /** Sends the invite email again. */
  resendInvite?: (invite: SeatInvite, signal: AbortSignal) => Promise<void>
  /** Called when the undo window closes. Reject to put the invite back. */
  revokeInvite?: (invite: SeatInvite, signal: AbortSignal) => Promise<void>
  /** Seconds Undo stays on a revoked invite. */
  undoSeconds?: number
  /** Called whenever the stepper changes the quote. */
  onQuoteChange?: (quote: SeatQuote) => void
  /** Called after a change is applied. */
  onSeatsChange?: (seats: number, quote: SeatQuote) => void
  /** Called on every phase change. */
  onPhaseChange?: (phase: SeatPhase) => void
  /** Plays add seats, pay and resend on a loop for unattended previews. Any pointer or key press stops it. */
  autoPlay?: boolean
  /** Extra class on the card. */
  className?: string
}

/** Team seats and billing: who holds the seats, a stepper with the prorated price before anything is charged, a confirm step, and pending invites with resend and revoke with undo. Simulated unless handlers are passed. */
export function SeatManager({ workspace = 'Northwind', plan = samplePlan, purchased: purchasedProp = 15, members = sampleMembers, memberCount, invites = sampleInvites, period = samplePeriod, now, paymentMethod = { brand: 'Visa', last4: '4242' }, receiptEmail = 'billing@northwind.example', updateSeats, resendInvite, revokeInvite, undoSeconds = 4, onQuoteChange, onSeatsChange, onPhaseChange, autoPlay = false, className }: SeatManagerProps) {
  const simulated = !updateSeats && !resendInvite && !revokeInvite
  const reduced = useReducedMotion()
  const baseId = useId()
  const payRef = useRef<HTMLButtonElement>(null)
  const aborter = useRef<AbortController | null>(null)
  const timers = useRef(new Map<string, number>())
  const autoT = useTimeout()
  const [today] = useState(() => now ?? (period === samplePeriod ? sampleNow : new Date()))
  const maxSeats = plan.maxSeats ?? 100
  const currency = plan.currency ?? 'USD'
  const symbol = money(0, currency, 2).replace(/[\d.,\s]/g, '')
  const interval = plan.interval === 'year' ? 'yr' : 'mo'

  const [purchased, setPurchased] = useState(purchasedProp)
  const [target, setTarget] = useState(purchasedProp)
  const [phase, setPhase] = useState<SeatPhase>('idle')
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Row[]>(() => invites.map((invite) => ({ invite, status: 'idle' })))
  const [limit, setLimit] = useState('')
  const [auto, setAuto] = useState(autoPlay)
  const [stage, setStage] = useState(0)
  const [note, setNote] = useState('')

  const memberTotal = memberCount ?? members.length
  const activeInvites = rows.filter((r) => r.status !== 'undo').length
  const used = memberTotal + activeInvites
  const minSeats = Math.max(1, used)
  const open = Math.max(0, purchased - used)

  const quote = useMemo(() => buildQuote(purchased, target, plan, period, today), [purchased, target, plan, period, today])
  useEffect(() => {
    onQuoteChange?.(quote)
    // Report quote changes only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quote.current, quote.target, quote.dueToday])
  useEffect(() => {
    onPhaseChange?.(phase)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  useEffect(() => {
    aborter.current = new AbortController()
    const current = aborter.current
    const map = timers.current
    return () => {
      current.abort()
      map.forEach((id) => window.clearTimeout(id))
      map.clear()
    }
  }, [])

  const later = (id: string, fn: () => void, ms: number) => {
    const old = timers.current.get(id)
    if (old) window.clearTimeout(old)
    timers.current.set(id, window.setTimeout(() => { timers.current.delete(id); fn() }, ms))
  }
  const signalNow = () => (aborter.current ??= new AbortController()).signal

  const setTargetTo = (next: number) => {
    setLimit('')
    setTarget(clamp(next, minSeats, maxSeats))
    if (phase !== 'saving') setPhase('idle')
  }

  const confirm = useCallback(async (to: number) => {
    const q = buildQuote(purchased, to, plan, period, today)
    const signal = (aborter.current ??= new AbortController()).signal
    setPhase('saving')
    setNote('Saving the new seat count')
    try {
      if (updateSeats) await updateSeats(q, signal)
      else await wait(signal, 1000)
      if (signal.aborted) return
      setPurchased(q.target)
      setPhase('done')
      setNote(`Now on ${q.target} seats${simulated ? '. Simulated, no money moved.' : ''}`)
      onSeatsChange?.(q.target, q)
    } catch (e) {
      if (signal.aborted) return
      const message = e instanceof Error && e.message ? e.message : 'The seat count stayed the same and nothing was charged.'
      setError(message)
      setNote(message)
      setPhase('error')
    }
  }, [purchased, plan, period, today, updateSeats, simulated, onSeatsChange])

  const patchRow = (id: string, status: Row['status']) => setRows((list) => list.map((r) => (r.invite.id === id ? { ...r, status } : r)))

  const resend = async (invite: SeatInvite) => {
    const signal = signalNow()
    patchRow(invite.id, 'resending')
    try {
      if (resendInvite) await resendInvite(invite, signal)
      else await wait(signal, 900)
      if (signal.aborted) return
      patchRow(invite.id, 'sent')
      setNote(`Invite sent again to ${invite.email}${simulated ? '. Simulated.' : ''}`)
      later(`sent-${invite.id}`, () => patchRow(invite.id, 'idle'), 1800)
    } catch {
      if (signal.aborted) return
      patchRow(invite.id, 'idle')
      setNote(`The invite to ${invite.email} did not go out`)
    }
  }
  const revoke = (invite: SeatInvite) => {
    patchRow(invite.id, 'undo')
    setLimit('')
    setNote(`Invite for ${invite.email} revoked. Undo is available for a moment.`)
    later(`undo-${invite.id}`, () => {
      const signal = signalNow()
      void (async () => {
        try {
          if (revokeInvite) await revokeInvite(invite, signal)
          if (signal.aborted) return
          setRows((list) => list.filter((r) => r.invite.id !== invite.id))
        } catch {
          if (signal.aborted) return
          patchRow(invite.id, 'idle')
          setNote(`The invite for ${invite.email} could not be revoked`)
        }
      })()
    }, undoSeconds * 1000)
  }
  const undo = (invite: SeatInvite) => {
    const id = `undo-${invite.id}`
    window.clearTimeout(timers.current.get(id))
    timers.current.delete(id)
    patchRow(invite.id, 'idle')
    setNote(`Invite for ${invite.email} is back`)
  }

  // Optional unattended loop: add seats, review, pay, then reset.
  useEffect(() => {
    if (!auto || reduced) return
    const steps: [number, () => void][] = [
      [3000, () => { setPurchased(purchasedProp); setTarget(purchasedProp); setPhase('idle') }],
      [900, () => setTarget(purchasedProp + 1)],
      [500, () => setTarget(purchasedProp + 2)],
      [900, () => setPhase('confirm')],
      [1100, () => { void confirm(purchasedProp + 2) }],
    ]
    const [ms, run] = steps[stage % steps.length]
    autoT(() => { run(); setStage((n) => n + 1) }, ms)
  }, [auto, reduced, stage, autoT, confirm, purchasedProp])
  const stopAuto = () => {
    if (!auto) return
    setAuto(false)
    autoT(() => {}, 0)
  }

  const delta = quote.delta
  const renew = shortDate(quote.renewsOn)
  const pm = paymentMethod
  const full = open === 0 && delta <= 0

  const notice = limit
    ? { warn: true, text: limit }
    : delta > 0 ? { warn: false, text: `${delta} more ${delta === 1 ? 'seat opens' : 'seats open'} once you pay.` }
    : delta < 0 ? { warn: false, text: `${-delta} ${-delta === 1 ? 'seat closes' : 'seats close'} on ${renew}.` }
    : full ? { warn: true, text: 'Every seat is taken. Add one to invite someone.' }
    : { warn: false, text: `${open} ${open === 1 ? 'seat' : 'seats'} open for new invites.` }

  const statusText =
    phase === 'confirm' ? (delta > 0 ? `${money(quote.dueToday, currency, 2)} will be charged${pm ? ` to ${pm.brand} ending ${pm.last4}` : ''}.` : `Seats go down to ${target} on ${renew}.`)
    : phase === 'saving' ? 'Saving the new seat count'
    : phase === 'done' ? `Now on ${purchased} seats. ${simulated ? 'Simulated, no receipt was sent.' : `Receipt sent to ${receiptEmail}.`}`
    : phase === 'error' ? error
    : pm ? `${pm.brand} ending ${pm.last4} is on file.` : ''

  const action: ButtonStatus = phase === 'saving' ? 'loading' : phase === 'done' ? 'success' : phase === 'error' ? 'error' : 'idle'
  const press = () => {
    if (phase === 'error') { void confirm(target); return }
    if (delta === 0) return
    if (phase === 'confirm') void confirm(target)
    else setPhase('confirm')
  }

  const total = Math.max(purchased, target, used, 1)
  // Each layer starts at the left and is painted over by the next, so only transforms animate.
  const layers = [
    { kind: delta < 0 ? 'removing' : 'adding', to: total },
    { kind: 'open', to: Math.min(purchased, target) },
    { kind: 'invited', to: used },
    { kind: 'member', to: memberTotal },
  ]
  const legend = [
    { kind: 'member', label: 'Members', count: memberTotal },
    { kind: 'invited', label: 'Invited', count: activeInvites },
    { kind: 'open', label: 'Open', count: open },
    ...(delta > 0 ? [{ kind: 'adding', label: 'Adding', count: delta }] : []),
  ]

  return (
    <section className={cx(s.root, className)} aria-labelledby={`${baseId}-title`} onPointerDownCapture={stopAuto} onKeyDownCapture={stopAuto}>
      <header>
        <div className={s.titleRow}>
          <h3 className={s.title} id={`${baseId}-title`}>Seats</h3>
          <Badge tone="info">{plan.name}</Badge>
          {simulated && <span className={s.sim}>Simulation</span>}
        </div>
        <p className={s.muted}>{workspace}, {money(plan.pricePerSeat, currency, plan.pricePerSeat % 1 ? 2 : 0)} per seat/{interval}, renews {renew}</p>
      </header>

      <div className={s.usage}>
        <div className={s.usageTop}>
          <AvatarGroup members={members.map((m) => ({ name: m.name, src: m.avatar ?? v2Avatar(m.name) }))} max={4} label={`${memberTotal} members`} expandable />
          <p className={s.used}><span className={s.big}><InlineCounter value={used} /></span> of <InlineCounter value={purchased} /> seats used</p>
        </div>
        <div className={s.bar} role="img" aria-label={`${used} of ${purchased} seats used: ${memberTotal} members, ${activeInvites} invited, ${open} open${delta > 0 ? `, ${delta} being added` : ''}`}>
          {layers.map((layer, i) => (
            <motion.span key={i} className={s.layer} data-kind={layer.kind} initial={false} animate={{ scaleX: layer.to / total }} transition={reduced ? transitions.instant : transitions.spring} />
          ))}
        </div>
        <ul className={s.legend}>
          {legend.map((l) => <li key={l.kind}><span className={s.swatch} data-kind={l.kind} aria-hidden="true" />{l.count} {l.label.toLowerCase()}</li>)}
        </ul>
        <div className={s.notice} data-warn={notice.warn || undefined}>
          {notice.warn ? <CircleAlert size={iconSize.sm} aria-hidden="true" /> : <Check size={iconSize.sm} aria-hidden="true" />}
          <p><Swap id={notice.text}>{notice.text}</Swap></p>
          {full && !limit && <Button size="sm" variant="soft" onClick={() => setTargetTo(target + 1)}>Add a seat</Button>}
        </div>
      </div>

      <div className={s.change}>
        <div className={s.stepRow}>
          <div>
            <p className={s.label}>Paid seats</p>
            <p className={s.muted}>{purchased} purchased</p>
          </div>
          <QuantityStepper
            label="seats"
            value={target}
            min={minSeats}
            max={maxSeats}
            removable={false}
            disabled={phase === 'saving'}
            onValueChange={setTargetTo}
            limitMessage={(_, bound) => (bound <= minSeats ? `Minimum ${bound}` : `Maximum ${bound}`)}
            onRefuse={() => setLimit(target <= minSeats ? `${minSeats} seats are in use by members and invites.` : `The ${plan.name} plan stops at ${maxSeats} seats.`)}
          />
        </div>
        <dl className={s.ledger}>
          <div>
            <dt>Due today <span className={s.muted}>{delta > 0 ? `${delta} ${delta === 1 ? 'seat' : 'seats'} for ${quote.daysLeft} of ${quote.periodDays} days` : delta < 0 ? 'Cuts wait for renewal' : 'No change'}</span></dt>
            <dd><InlineCounter value={quote.dueToday} prefix={symbol} decimals={2} /></dd>
          </div>
          <div>
            <dt>From {renew} <span className={s.muted}>{delta ? 'New total' : 'Current total'}</span></dt>
            <dd><InlineCounter value={quote.nextTotal} prefix={symbol} decimals={2} suffix={`/${interval}`} /></dd>
          </div>
        </dl>
        <div className={s.commit}>
          <p className={s.status} data-phase={phase}><Swap id={phase}>{statusText}</Swap></p>
          <div className={s.actions}>
            {phase === 'confirm' && <Button variant="ghost" onClick={() => setPhase('idle')}>Back</Button>}
            <Button ref={payRef} status={action} successLabel="Updated" errorLabel="Try again" disabled={phase === 'idle' && delta === 0} onClick={press}>
              {phase === 'confirm' ? (delta > 0 ? `Pay ${money(quote.dueToday, currency, 2)}` : 'Confirm') : 'Update seats'}
            </Button>
          </div>
        </div>
      </div>

      <div className={s.invites}>
        <h4 className={s.label}>Pending invites <span className={s.muted}>{activeInvites}</span></h4>
        {rows.length === 0 && <p className={s.muted}>No invites are waiting.</p>}
        <AnimatedList items={rows} getKey={(row) => row.invite.id} label="Pending invites" className={s.list}>
          {({ invite, status }) => (
            <div className={s.invite}>
              <Mail className={s.mail} size={iconSize.md} aria-hidden="true" />
              <div className={s.who}>
                <p className={s.email}>{invite.email}</p>
                <p className={s.muted}>{status === 'undo' ? 'Invite revoked' : [invite.invitedBy ? `Invited by ${invite.invitedBy}` : '', invite.note ?? ''].filter(Boolean).join(', ')}</p>
              </div>
              <div className={s.rowActions}>
                {status === 'undo' ? (
                  <Button size="sm" variant="soft" onClick={() => undo(invite)}>Undo</Button>
                ) : (
                  <>
                    <Button size="sm" variant="ghost" status={status === 'resending' ? 'loading' : status === 'sent' ? 'success' : 'idle'} successLabel="Sent" aria-label={status === 'idle' ? `Resend to ${invite.email}` : undefined} onClick={() => { if (status === 'idle') void resend(invite) }}>Resend</Button>
                    <Button size="sm" variant="ghost" aria-label={`Revoke the invite for ${invite.email}`} onClick={() => revoke(invite)}>Revoke</Button>
                  </>
                )}
              </div>
            </div>
          )}
        </AnimatedList>
      </div>
      <span className={s.sr} role="status">{note}</span>
    </section>
  )
}
