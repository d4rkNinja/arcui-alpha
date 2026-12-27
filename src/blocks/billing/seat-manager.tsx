'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, CircleAlert, LoaderCircle, Minus, Plus, RotateCw, X } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { fade, transitions } from '../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { clamp, cx, money } from '../../utilities/cx'
import { emptyBay, palletMark } from './seat-manager-art'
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

const samplePlan: SeatPlan = { name: 'Pantry', pricePerSeat: 9, interval: 'month', currency: 'USD', maxSeats: 40 }
const sampleNames = ['Marit Solheim', 'Okonkwo Adair', 'Thandi Beaumont', 'Yusuf Carrow', 'Elodie Fenn', 'Raúl Winterbourne', 'Sunniva Pike', 'Dov Lazenby', 'Corin Ashdown', 'Mabel Ouyang', 'Anselm Treadgold']
const sampleMembers: SeatMember[] = sampleNames.map((name, i) => ({ id: `m${i}`, name }))
const sampleInvites: SeatInvite[] = [
  { id: 'i1', email: 'greta.holm@marlowpantry.example', invitedBy: 'Thandi Beaumont', note: 'sent yesterday' },
  { id: 'i2', email: 'bertie.nakamura@marlowpantry.example', invitedBy: 'Dov Lazenby', note: 'lapses Apr 28' },
  { id: 'i3', email: 'ottoline.reyes@marlowpantry.example', invitedBy: 'Marit Solheim', note: 'sent 6 days ago' },
]
const samplePeriod = { start: new Date(2027, 3, 3), end: new Date(2027, 4, 3) }
const sampleNow = new Date(2027, 3, 19)
const shortDate = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

const wait = (signal: AbortSignal, ms: number) =>
  new Promise<void>((resolve, reject) => {
    const id = window.setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      window.clearTimeout(id)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

/** Digits are 0 to 9 strips that slide to the value. Other characters stay put. Screen readers get the real text. */
function Roll({ text }: { text: string }) {
  const reduced = useReducedMotion()
  const chars = text.split('')
  return (
    <span className={s.roll}>
      <span className={s.sr}>{text}</span>
      <span aria-hidden="true" style={{ display: 'inline-flex' }}>
        {chars.map((c, i) => {
          const key = chars.length - i
          if (!/\d/.test(c)) return <span key={key} className={s.char}>{c}</span>
          return (
            <span key={key} className={s.digit}>
              <motion.span className={s.strip} initial={false} animate={{ y: `${-Number(c) * 1.25}em` }} transition={reduced ? transitions.instant : { duration: duration.considered, ease: easing.enter }}>
                {Array.from({ length: 10 }, (_, d) => <span key={d}>{d}</span>)}
              </motion.span>
            </span>
          )
        })}
      </span>
    </span>
  )
}

interface Row {
  invite: SeatInvite
  status: 'idle' | 'resending' | 'sent' | 'undo'
}

export interface SeatManagerProps {
  /** Organisation name shown under the title. */
  workspace?: string
  /** Plan chip, seat price, interval, currency and seat cap. */
  plan?: SeatPlan
  /** Seats paid for right now. Becomes the new count after a successful update. */
  purchased?: number
  /** People holding a seat. The first four show as faces. */
  members?: SeatMember[]
  /** Total people when `members` is only a sample for the faces. */
  memberCount?: number
  /** Open invites. Each holds a seat until it is accepted or withdrawn. */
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
  /** Seconds Undo stays on a withdrawn invite. */
  undoSeconds?: number
  /** Called whenever the stepper changes the quote. */
  onQuoteChange?: (quote: SeatQuote) => void
  /** Called after a change is applied. */
  onSeatsChange?: (seats: number, quote: SeatQuote) => void
  /** Called on every phase change. */
  onPhaseChange?: (phase: SeatPhase) => void
  /** Plays add seats, pay and resend on a loop, pausing off screen. Any pointer or key press gives control back to the person. */
  autoPlay?: boolean
  /** Extra class on the card. */
  className?: string
}

/** Volunteer seats and billing. A summary strip pairs a face stack with one segmented bar of who holds the seats. Open invites are cards, and the footer holds the seat stepper, the prorated figures and the update action, with a confirm step before anyone is charged. Simulated unless handlers are passed. */
export function SeatManager({ workspace = 'Marlow Street Pantry', plan = samplePlan, purchased: purchasedProp, members = sampleMembers, memberCount, invites = sampleInvites, period = samplePeriod, now, paymentMethod = { brand: 'Fund card', last4: '2286' }, receiptEmail = 'treasurer@marlowpantry.example', updateSeats, resendInvite, revokeInvite, undoSeconds = 3, onQuoteChange, onSeatsChange, onPhaseChange, autoPlay, className }: SeatManagerProps) {
  const simulated = !updateSeats && !resendInvite && !revokeInvite
  const play = autoPlay ?? simulated
  const seeded = play && purchasedProp === undefined
  const reduced = useReducedMotion()
  const baseId = useId()
  const cardRef = useRef<HTMLElement>(null)
  const payRef = useRef<HTMLButtonElement>(null)
  const aborter = useRef<AbortController | null>(null)
  const timers = useRef(new Map<string, number>())
  const autoT = useTimeout()
  const holdT = useTimeout()
  const [today] = useState(() => now ?? (period === samplePeriod ? sampleNow : new Date()))
  const maxSeats = plan.maxSeats ?? 100
  const currency = plan.currency ?? 'USD'
  const interval = plan.interval === 'year' ? 'yr' : 'mo'

  const [purchased, setPurchased] = useState(purchasedProp ?? (seeded ? 19 : 16))
  const [target, setTarget] = useState(purchasedProp ?? (seeded ? 19 : 16))
  const [phase, setPhase] = useState<SeatPhase>(seeded ? 'done' : 'idle')
  const [error, setError] = useState('')
  const [rows, setRows] = useState<Row[]>(() => invites.map((invite) => ({ invite, status: 'idle' })))
  const [limit, setLimit] = useState<string | null>(null)
  const [holding, setHolding] = useState(0)
  const [auto, setAuto] = useState(play)
  const [visible, setVisible] = useState(true)
  const [stage, setStage] = useState(0)
  const [note, setNote] = useState('')

  const memberTotal = memberCount ?? members.length
  const activeInvites = rows.filter((r) => r.status !== 'undo').length
  const used = memberTotal + activeInvites
  const minSeats = Math.max(1, used)
  const open = Math.max(0, purchased - used)

  const targetRef = useRef(target)
  const purchasedRef = useRef(purchased)
  const rowsRef = useRef(rows)
  const phaseRef = useRef(phase)
  useEffect(() => {
    targetRef.current = target
    purchasedRef.current = purchased
    rowsRef.current = rows
    phaseRef.current = phase
  })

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
  useEffect(() => {
    if (!cardRef.current || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(cardRef.current)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (phase === 'confirm') payRef.current?.focus({ preventScroll: true })
  }, [phase])

  const stopAuto = useCallback(() => {
    setAuto(false)
    autoT(() => {}, 0)
  }, [autoT])

  const later = (id: string, fn: () => void, ms: number) => {
    const old = timers.current.get(id)
    if (old) window.clearTimeout(old)
    timers.current.set(id, window.setTimeout(() => {
      timers.current.delete(id)
      fn()
    }, ms))
  }
  const unlater = (id: string) => {
    const old = timers.current.get(id)
    if (old) window.clearTimeout(old)
    timers.current.delete(id)
  }

  const setTargetTo = useCallback(
    (next: number) => {
      const cur = targetRef.current
      if (next < minSeats) {
        const text = `Seats can't go below ${minSeats}. Volunteers and pending invites fill that many.`
        setLimit(text)
        setNote(text)
        return
      }
      if (next > maxSeats) {
        const text = `The ${plan.name} plan stops at ${maxSeats} seats.`
        setLimit(text)
        setNote(text)
        return
      }
      setLimit(null)
      if (next === cur) return
      setTarget(next)
      if (phaseRef.current !== 'idle' && phaseRef.current !== 'saving') setPhase('idle')
      setNote(`${next} seats`)
    },
    [minSeats, maxSeats, plan.name],
  )
  const bump = useCallback((dir: number) => setTargetTo(targetRef.current + dir), [setTargetTo])
  useInterval(() => bump(holding), holding ? 70 : null)

  const startHold = (event: ReactPointerEvent, dir: number) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    stopAuto()
    bump(dir)
    holdT(() => setHolding(dir), 380)
  }
  const endHold = () => {
    holdT(() => {}, 0)
    setHolding(0)
  }
  const onCountKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const map: Record<string, () => void> = {
      ArrowUp: () => bump(1),
      ArrowRight: () => bump(1),
      ArrowDown: () => bump(-1),
      ArrowLeft: () => bump(-1),
      PageUp: () => bump(5),
      PageDown: () => bump(-5),
      Home: () => setTargetTo(minSeats),
      End: () => setTargetTo(maxSeats),
    }
    const fn = map[e.key]
    if (!fn) return
    e.preventDefault()
    fn()
  }

  const confirm = useCallback(async () => {
    const q = buildQuote(purchasedRef.current, targetRef.current, plan, period, today)
    const signal = (aborter.current ??= new AbortController()).signal
    setPhase('saving')
    setNote('Saving the new seat count')
    try {
      if (updateSeats) await updateSeats(q, signal)
      else await wait(signal, 1000)
      if (signal.aborted) return
      setPurchased(q.target)
      setPhase('done')
      setNote(`Now paying for ${q.target} seats${simulated ? '. Simulated, no money moved.' : ''}`)
      onSeatsChange?.(q.target, q)
    } catch (e) {
      if (signal.aborted) return
      setError(e instanceof Error && e.message ? e.message : 'The seat count stayed the same and nothing was charged.')
      setPhase('error')
      setNote('The seat change failed')
    }
  }, [plan, period, today, updateSeats, simulated, onSeatsChange])

  const patchRow = (id: string, status: Row['status']) => setRows((list) => list.map((r) => (r.invite.id === id ? { ...r, status } : r)))

  const resend = useCallback(
    async (invite: SeatInvite) => {
      const signal = (aborter.current ??= new AbortController()).signal
      patchRow(invite.id, 'resending')
      setNote(`Sending ${invite.email} a fresh invite`)
      try {
        if (resendInvite) await resendInvite(invite, signal)
        else await wait(signal, 900)
        if (signal.aborted) return
        patchRow(invite.id, 'sent')
        setNote(`Fresh invite sent to ${invite.email}${simulated ? '. Simulated.' : ''}`)
        later(`sent-${invite.id}`, () => patchRow(invite.id, 'idle'), 1600)
      } catch {
        if (signal.aborted) return
        patchRow(invite.id, 'idle')
        setNote(`The invite to ${invite.email} did not go out`)
      }
    },
    // later() only touches refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resendInvite, simulated],
  )
  const revoke = (invite: SeatInvite) => {
    stopAuto()
    patchRow(invite.id, 'undo')
    setNote(`Invite for ${invite.email} withdrawn. Undo is available for a moment.`)
    later(`undo-${invite.id}`, () => {
      const signal = (aborter.current ??= new AbortController()).signal
      void (async () => {
        try {
          if (revokeInvite) await revokeInvite(invite, signal)
          if (signal.aborted) return
          setRows((list) => list.filter((r) => r.invite.id !== invite.id))
        } catch {
          if (signal.aborted) return
          patchRow(invite.id, 'idle')
          setNote(`The invite for ${invite.email} could not be withdrawn`)
        }
      })()
    }, undoSeconds * 1000)
  }
  const undo = (invite: SeatInvite) => {
    unlater(`undo-${invite.id}`)
    patchRow(invite.id, 'idle')
    setNote(`Invite for ${invite.email} is back`)
  }

  // The sample loop: add three seats, pay, resend, then start again. It stops on the first interaction.
  useEffect(() => {
    if (!auto || reduced || !visible) return
    const to = (ms: number, fn: () => void) => autoT(fn, ms)
    switch (stage) {
      case 0:
        to(3000, () => {
          setPurchased(16)
          setTarget(16)
          setPhase('idle')
          setStage(1)
        })
        break
      case 1:
        to(900, () => { setTarget(17); setStage(2) })
        break
      case 2:
        to(500, () => { setTarget(18); setStage(3) })
        break
      case 3:
        to(500, () => { setTarget(19); setStage(4) })
        break
      case 4:
        to(900, () => { setPhase('confirm'); setStage(5) })
        break
      case 5:
        to(1100, () => { void confirm(); setStage(6) })
        break
      case 6:
        to(2400, () => {
          const first = rowsRef.current.find((r) => r.status === 'idle')
          if (first) void resend(first.invite)
          setStage(7)
        })
        break
      default:
        to(3500, () => setStage(0))
    }
  }, [auto, reduced, visible, stage, autoT, confirm, resend])

  // Seat bar segments, in the order volunteers, pending invites, unfilled, leaving at renewal, arriving.
  const segments = useMemo(() => {
    const base = Math.min(purchased, target)
    const volunteers = Math.min(memberTotal, base)
    const pending = Math.min(activeInvites, base - volunteers)
    return [
      { kind: 'member', count: volunteers },
      { kind: 'invited', count: pending },
      { kind: 'open', count: base - volunteers - pending },
      { kind: 'removing', count: Math.max(0, purchased - target) },
      { kind: 'adding', count: Math.max(0, target - purchased) },
    ]
  }, [purchased, target, memberTotal, activeInvites])

  const delta = quote.delta
  const renew = shortDate(quote.renewsOn)
  const pm = paymentMethod
  const pay = delta > 0 ? `Pay ${money(quote.dueToday, currency, 2)}` : 'Confirm'
  const swap = reduced ? transitions.instant : fade.transition
  const full = open === 0 && delta <= 0
  const priceText = money(plan.pricePerSeat, currency, plan.pricePerSeat % 1 ? 2 : 0)

  const notice = limit
    ? { tone: 'warning', text: limit }
    : delta > 0 ? { tone: 'ok', text: `${delta} more ${delta === 1 ? 'seat opens' : 'seats open'} once you pay.` }
    : delta < 0 ? { tone: 'ok', text: `${-delta} ${-delta === 1 ? 'seat closes' : 'seats close'} on ${renew}.` }
    : full ? { tone: 'warning', text: 'All seats are filled, so new invites need another seat first.' }
    : { tone: 'ok', text: `${open} ${open === 1 ? 'seat is' : 'seats are'} unfilled and ready for invites.` }

  const statusKey = phase === 'idle' ? `idle-${delta}` : phase
  const statusText =
    phase === 'idle' ? (pm ? (delta ? `Will be billed to ${pm.brand} ending ${pm.last4}` : `${pm.brand} ending ${pm.last4} is on file`) : '')
    : phase === 'confirm' ? (delta > 0 ? `Pay ${money(quote.dueToday, currency, 2)} today${pm ? ` with ${pm.brand} ending ${pm.last4}` : ''}` : `Go down to ${target} seats from ${renew}`)
    : phase === 'saving' ? 'Saving the new seat count'
    : phase === 'done' ? `Now paying for ${purchased} seats. Receipt sent to ${receiptEmail}.`
    : error

  const legend = [
    { kind: 'member', label: 'Volunteers', count: memberTotal, show: true },
    { kind: 'invited', label: 'Pending invites', count: activeInvites, show: true },
    { kind: 'open', label: 'Unfilled', count: open, show: true },
    { kind: 'adding', label: 'Being added', count: delta, show: delta > 0 },
  ]

  return (
    <section ref={cardRef} data-house="" className={cx(s.card, className)} aria-labelledby={`${baseId}-title`} onPointerDownCapture={stopAuto} onKeyDownCapture={stopAuto}>
      <header className={s.head}>
        <span className={s.pallet} aria-hidden="true" dangerouslySetInnerHTML={{ __html: palletMark }} />
        <div className={s.headText}>
          <h3 className={s.title} id={`${baseId}-title`}>Volunteer seats</h3>
          <p className={s.meta}>{workspace} · {priceText} a seat each {interval === 'yr' ? 'year' : 'month'} · Renews {renew}</p>
        </div>
        <span className={s.plan}>{plan.name}</span>
        {simulated && <span className={s.sim}>Simulated</span>}
      </header>

      <div className={s.summary}>
        <div className={s.faces} aria-hidden="true">
          {members.slice(0, 4).map((m) => <img key={m.id} className={s.face} src={m.avatar ?? v2Avatar(m.name)} alt="" />)}
          {memberTotal > 4 && <span className={s.more}>+{memberTotal - 4}</span>}
        </div>
        <div className={s.fill}>
          <p className={s.used}><b><Roll text={String(used)} /></b> of <Roll text={String(purchased)} /> seats filled</p>
          <div className={s.bar} role="img" aria-label={`${used} of ${purchased} seats filled: ${memberTotal} volunteers, ${activeInvites} pending invites, ${open} unfilled${delta > 0 ? `, ${delta} being added` : ''}`}>
            {segments.map((g) => (
              <span key={g.kind} className={s.seg} data-kind={g.kind} data-empty={g.count === 0 || undefined} style={{ flexGrow: g.count }}>{g.count}</span>
            ))}
          </div>
          <ul className={s.legend}>
            {legend.filter((l) => l.show).map((l) => (
              <li key={l.kind}><span className={s.swatch} data-kind={l.kind} aria-hidden="true" />{l.label} {l.count}</li>
            ))}
          </ul>
        </div>
        <div className={s.notice} data-tone={notice.tone}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={notice.text} className={s.noticeIn} {...fade} transition={swap}>
              {notice.tone === 'warning' ? <CircleAlert size={iconSize.sm} aria-hidden="true" /> : <Check size={iconSize.sm} aria-hidden="true" />}
              <span className={s.noticeText}>{notice.text}</span>
            </motion.span>
          </AnimatePresence>
          {full && !limit && <Button size="xs" variant="soft" onClick={() => setTargetTo(targetRef.current + 1)}>Add a seat</Button>}
        </div>
      </div>

      <div className={s.invites}>
        <div className={s.invHead}>
          <h4 className={s.invTitle}>Waiting on a reply</h4>
          <span className={s.invCount}>{activeInvites}</span>
        </div>
        {rows.length === 0 ? (
          <p className={s.none}><span className={s.bayArt} aria-hidden="true" dangerouslySetInnerHTML={{ __html: emptyBay }} />Nobody is waiting on an invite.</p>
        ) : (
          <ul className={s.cards} aria-label="Pending invites">
            <AnimatePresence initial={false}>
              {rows.map((row) => {
                const { invite, status } = row
                return (
                  <motion.li key={invite.id} className={s.card2} data-undo={status === 'undo' || undefined} initial={reduced ? false : { opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }} transition={reduced ? transitions.instant : transitions.enter}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      {status === 'undo' ? (
                        <motion.div key="undo" className={s.undoBody} {...fade} transition={swap}>
                          <span className={s.email} role="status">Withdrew the invite for {invite.email}</span>
                          <Button size="xs" variant="soft" className={s.undo} onClick={() => undo(invite)}>Undo</Button>
                        </motion.div>
                      ) : (
                        <motion.div key="row" className={s.cardBody} {...fade} transition={swap}>
                          <span className={s.email}>{invite.email}</span>
                          <span className={s.by}>{[invite.invitedBy ? `from ${invite.invitedBy}` : '', invite.note ?? ''].filter(Boolean).join(' · ')}</span>
                          <span className={s.cardActions}>
                            <span className={s.slot}>
                              <AnimatePresence mode="popLayout" initial={false}>
                                <motion.span key={status} style={{ display: 'inline-grid' }} {...fade} transition={swap}>
                                  {status === 'resending' ? <LoaderCircle size={iconSize.md} className={reduced ? undefined : s.spin} aria-label="Sending" role="status" />
                                    : status === 'sent' ? <span className={s.sent}><Check size={iconSize.sm} aria-hidden="true" />Sent</span>
                                    : <Button iconOnly size="sm" variant="ghost" title="Send again" aria-label={`Send again to ${invite.email}`} onClick={() => { stopAuto(); void resend(invite) }}><RotateCw size={iconSize.md} aria-hidden="true" /></Button>}
                                </motion.span>
                              </AnimatePresence>
                            </span>
                            <Button iconOnly size="sm" variant="ghost" title="Withdraw" aria-label={`Withdraw the invite for ${invite.email}`} onClick={() => revoke(invite)}><X size={iconSize.md} aria-hidden="true" /></Button>
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      <div className={s.statusLine} data-phase={phase}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={statusKey} className={s.stripText} {...fade} transition={swap}>
            {phase === 'done' && <Check size={iconSize.sm} className={s.ok} aria-hidden="true" />}
            {phase === 'error' && <CircleAlert size={iconSize.sm} className={s.bad} aria-hidden="true" />}
            <span>{statusText}</span>
          </motion.span>
        </AnimatePresence>
      </div>

      <footer className={s.foot}>
        <div className={s.stepper} role="group" aria-labelledby={`${baseId}-seats`}>
          <span className={s.stepLabel} id={`${baseId}-seats`}>Seats to pay for</span>
          <span className={s.stepRow}>
            <Button iconOnly variant="secondary" className={s.stepBtn} aria-label="Remove one seat" aria-disabled={target <= minSeats} onPointerDown={(e) => startHold(e, -1)} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold} onClick={(e) => e.detail === 0 && bump(-1)}>
              <Minus size={iconSize.md} aria-hidden="true" />
            </Button>
            <span className={s.count} role="spinbutton" tabIndex={0} aria-labelledby={`${baseId}-seats`} aria-valuemin={minSeats} aria-valuemax={maxSeats} aria-valuenow={target} aria-valuetext={`${target} seats`} onKeyDown={onCountKey}>
              <Roll text={String(target)} />
            </span>
            <Button iconOnly variant="secondary" className={s.stepBtn} aria-label="Add one seat" aria-disabled={target >= maxSeats} onPointerDown={(e) => startHold(e, 1)} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold} onClick={(e) => e.detail === 0 && bump(1)}>
              <Plus size={iconSize.md} aria-hidden="true" />
            </Button>
          </span>
          <span className={s.stepSub}>{purchased} paid for today</span>
        </div>

        <dl className={s.ledger}>
          <div>
            <dt>Pro-rated today<span className={s.qNote}>{delta > 0 ? `${delta} ${delta === 1 ? 'seat' : 'seats'} for ${quote.daysLeft} of ${quote.periodDays} days` : delta < 0 ? 'Cuts wait for renewal' : 'No change'}</span></dt>
            <dd><Roll text={money(quote.dueToday, currency, 2)} /></dd>
          </div>
          <div>
            <dt>From {renew}<span className={s.qNote}>{delta ? 'Bill after the change' : 'Bill as it stands'}</span></dt>
            <dd><Roll text={money(quote.nextTotal, currency, 2)} />/{interval}</dd>
          </div>
        </dl>

        <div className={s.actions}>
          {phase === 'confirm' && <Button variant="ghost" onClick={() => setPhase('idle')}>Back</Button>}
          {phase === 'confirm' ? (
            <Button ref={payRef} onClick={() => void confirm()}>{pay}</Button>
          ) : phase === 'error' ? (
            <Button onClick={() => void confirm()}>Try again</Button>
          ) : (
            <Button loading={phase === 'saving'} disabled={phase !== 'saving' && delta === 0} onClick={() => setPhase('confirm')}>Update seats</Button>
          )}
        </div>
      </footer>
      <span className={s.sr} role="status" aria-live="polite">{note}{simulated ? ' Simulated, no money moved.' : ''}</span>
    </section>
  )
}
