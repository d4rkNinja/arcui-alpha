'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, CircleAlert, LoaderCircle, Mail, Minus, Plus } from 'lucide-react'
import { Button } from '../../components/actions/button/button'
import { collapse, fade, transitions } from '../../design-system/motion/presets'
import { duration, easing } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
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
  /** Short muted suffix such as "2 days ago". */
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

/** The proration math the card uses. Added seats cost delta x price x daysLeft / periodDays; removals apply at renewal. */
export function buildQuote(current: number, target: number, plan: SeatPlan, period: { start: Date | string; end: Date | string }, now: Date): SeatQuote {
  const start = toDate(period.start).getTime()
  const end = toDate(period.end).getTime()
  const periodDays = Math.max(1, Math.round((end - start) / DAY))
  const daysLeft = clamp(Math.ceil((end - now.getTime()) / DAY), 0, periodDays)
  const delta = target - current
  const dueToday = delta > 0 ? Math.round(delta * plan.pricePerSeat * (daysLeft / periodDays) * 100) / 100 : 0
  return { current, target, delta, dueToday, nextTotal: target * plan.pricePerSeat, daysLeft, periodDays, renewsOn: new Date(end) }
}

const samplePlan: SeatPlan = { name: 'Pro', pricePerSeat: 16, interval: 'month', currency: 'USD', maxSeats: 25 }
const sampleNames = ['Ana Ruiz', 'Marc Bell', 'Sofia Lindqvist', 'Daniel Okafor', 'Priya Nair', 'Tomás Herrera', 'Alex Kim', 'Maya Chen', 'Emma Collins', 'Nathan Cole']
const sampleMembers: SeatMember[] = sampleNames.map((name, i) => ({ id: `m${i}`, name }))
const sampleInvites: SeatInvite[] = [
  { id: 'i1', email: 'kai.tanaka@halcyon.so', invitedBy: 'Emma Collins', note: '2 days ago' },
  { id: 'i2', email: 'priya.raman@halcyon.so', invitedBy: 'Nathan Cole', note: 'expires Oct 29' },
]
const samplePeriod = { start: new Date(2026, 9, 18), end: new Date(2026, 10, 18) }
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

/** Digits are 0 to 9 strips that slide to the value; other characters stay put. Screen readers get the real text. */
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
              <motion.span className={s.strip} initial={false} animate={{ y: `${-Number(c) * 1.25}em` }} transition={reduced ? { duration: 0 } : { duration: duration.considered, ease: easing.enter }}>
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
  /** Workspace name shown under the title. */
  workspace?: string
  /** Plan badge, seat price, interval, currency and seat cap. */
  plan?: SeatPlan
  /** Seats paid for right now. Becomes the new count after a successful update. */
  purchased?: number
  /** Members holding a seat. The first four show as avatars. */
  members?: SeatMember[]
  /** Total members when `members` is only a sample for the avatars. */
  memberCount?: number
  /** Pending invites. Each reserves a seat until accepted or revoked. */
  invites?: SeatInvite[]
  /** Current billing period. Added seats are prorated by the days left. */
  period?: { start: Date | string; end: Date | string }
  /** Today, for proration. */
  now?: Date
  /** Named in the footer and the confirm step. Pass null to hide it. */
  paymentMethod?: { brand: string; last4: string } | null
  /** Named in the done message. */
  receiptEmail?: string
  /** Applies the change. Reject with an Error and its message shows in the footer with Try again. */
  updateSeats?: (quote: SeatQuote, signal: AbortSignal) => Promise<void>
  /** Sends the invite email again. */
  resendInvite?: (invite: SeatInvite, signal: AbortSignal) => Promise<void>
  /** Called when the undo window closes. Reject to put the invite back. */
  revokeInvite?: (invite: SeatInvite, signal: AbortSignal) => Promise<void>
  /** How long Undo stays on a revoked invite. */
  undoSeconds?: number
  /** Called whenever the stepper changes the quote. */
  onQuoteChange?: (quote: SeatQuote) => void
  /** Called after a change is applied. */
  onSeatsChange?: (seats: number, quote: SeatQuote) => void
  /** Called on every footer phase change. */
  onPhaseChange?: (phase: SeatPhase) => void
  /** Plays add seats, pay and resend on a loop, pausing off screen. Any pointer or key press hands control to the person. */
  autoPlay?: boolean
  /** Extra class on the card. */
  className?: string
}

/** Team seats and billing: a seat meter, a stepper with a live prorated quote, pending invites and a confirm step before anyone is charged. Simulated unless handlers are passed. */
export function SeatManager({ workspace = 'Halcyon', plan = samplePlan, purchased: purchasedProp, members = sampleMembers, memberCount, invites = sampleInvites, period = samplePeriod, now, paymentMethod = { brand: 'Visa', last4: '4242' }, receiptEmail = 'billing@halcyon.so', updateSeats, resendInvite, revokeInvite, undoSeconds = 3, onQuoteChange, onSeatsChange, onPhaseChange, autoPlay, className }: SeatManagerProps) {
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

  const [purchased, setPurchased] = useState(purchasedProp ?? (seeded ? 15 : 12))
  const [target, setTarget] = useState(purchasedProp ?? (seeded ? 15 : 12))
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
        setLimit(`Keep at least ${minSeats} seats for members and invites.`)
        setNote(`Keep at least ${minSeats} seats for members and invites.`)
        return
      }
      if (next > maxSeats) {
        setLimit(`The ${plan.name} plan includes up to ${maxSeats} seats.`)
        setNote(`The ${plan.name} plan includes up to ${maxSeats} seats.`)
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
    setNote('Updating seats')
    try {
      if (updateSeats) await updateSeats(q, signal)
      else await wait(signal, 1000)
      if (signal.aborted) return
      setPurchased(q.target)
      setPhase('done')
      setNote(`Now on ${q.target} seats${simulated ? '. Simulated, nothing was charged.' : ''}`)
      onSeatsChange?.(q.target, q)
    } catch (e) {
      if (signal.aborted) return
      setError(e instanceof Error && e.message ? e.message : 'Could not update seats. Nothing was charged.')
      setPhase('error')
      setNote('Could not update seats')
    }
  }, [plan, period, today, updateSeats, simulated, onSeatsChange])

  const patchRow = (id: string, status: Row['status']) => setRows((list) => list.map((r) => (r.invite.id === id ? { ...r, status } : r)))

  const resend = useCallback(
    async (invite: SeatInvite) => {
      const signal = (aborter.current ??= new AbortController()).signal
      patchRow(invite.id, 'resending')
      setNote(`Resending invite to ${invite.email}`)
      try {
        if (resendInvite) await resendInvite(invite, signal)
        else await wait(signal, 900)
        if (signal.aborted) return
        patchRow(invite.id, 'sent')
        setNote(`Invite sent to ${invite.email}${simulated ? '. Simulated.' : ''}`)
        later(`sent-${invite.id}`, () => patchRow(invite.id, 'idle'), 1600)
      } catch {
        if (signal.aborted) return
        patchRow(invite.id, 'idle')
        setNote(`Could not resend the invite to ${invite.email}`)
      }
    },
    // later() only touches refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [resendInvite, simulated],
  )
  const revoke = (invite: SeatInvite) => {
    stopAuto()
    patchRow(invite.id, 'undo')
    setNote(`Revoked invite to ${invite.email}. Undo is available.`)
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
          setNote(`Could not revoke the invite to ${invite.email}`)
        }
      })()
    }, undoSeconds * 1000)
  }
  const undo = (invite: SeatInvite) => {
    unlater(`undo-${invite.id}`)
    patchRow(invite.id, 'idle')
    setNote(`Restored invite to ${invite.email}`)
  }

  // The sample loop: add three seats, pay, resend, then start again. It stops on the first interaction.
  useEffect(() => {
    if (!auto || reduced || !visible) return
    const to = (ms: number, fn: () => void) => autoT(fn, ms)
    switch (stage) {
      case 0:
        to(3000, () => {
          setPurchased(12)
          setTarget(12)
          setPhase('idle')
          setStage(1)
        })
        break
      case 1:
        to(900, () => { setTarget(13); setStage(2) })
        break
      case 2:
        to(500, () => { setTarget(14); setStage(3) })
        break
      case 3:
        to(500, () => { setTarget(15); setStage(4) })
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

  const cellKinds = useMemo(() => {
    const total = Math.max(purchased, target)
    return Array.from({ length: total }, (_, i) => {
      if (i >= purchased) return 'adding'
      if (i >= target) return 'removing'
      if (i < memberTotal) return 'member'
      if (i < used) return 'invited'
      return 'open'
    })
  }, [purchased, target, memberTotal, used])
  const grouped = cellKinds.length > 40
  const segments = useMemo(() => {
    if (!grouped) return []
    const out: { kind: string; n: number }[] = []
    cellKinds.forEach((k) => {
      const last = out[out.length - 1]
      if (last && last.kind === k) last.n += 1
      else out.push({ kind: k, n: 1 })
    })
    return out
  }, [grouped, cellKinds])

  const delta = quote.delta
  const renew = shortDate(quote.renewsOn)
  const pm = paymentMethod
  const pay = delta > 0 ? `Pay ${money(quote.dueToday, currency, 2)}` : 'Confirm'
  const instant = reduced ? { duration: 0 } : undefined
  const full = open === 0 && delta <= 0

  const notice = limit
    ? { tone: 'warning', text: limit }
    : delta > 0 ? { tone: 'ok', text: `${delta} ${delta === 1 ? 'seat' : 'seats'} will be added after you pay.` }
    : delta < 0 ? { tone: 'ok', text: `${-delta} ${-delta === 1 ? 'seat' : 'seats'} will be removed on ${renew}.` }
    : full ? { tone: 'warning', text: 'Every seat is taken. Add one to invite more people.' }
    : { tone: 'ok', text: `${open} ${open === 1 ? 'seat' : 'seats'} open for new invites.` }

  const footKey = phase === 'idle' ? `idle-${delta}` : phase
  const footText =
    phase === 'idle' ? (pm ? (delta ? `Charged to ${pm.brand} ending ${pm.last4}` : `${pm.brand} ending ${pm.last4} is on file`) : '')
    : phase === 'confirm' ? (delta > 0 ? `Pay ${money(quote.dueToday, currency, 2)} today${pm ? ` with ${pm.brand} ending ${pm.last4}` : ''}` : `Reduce to ${target} seats from ${renew}`)
    : phase === 'saving' ? 'Updating seats'
    : phase === 'done' ? `Now on ${purchased} seats. Receipt sent to ${receiptEmail}.`
    : error

  return (
    <section ref={cardRef} className={cx(s.card, className)} aria-labelledby={`${baseId}-title`} onPointerDownCapture={stopAuto} onKeyDownCapture={stopAuto}>
      <div className={s.sec}>
        <div className={s.top}>
          <h3 className={s.title} id={`${baseId}-title`}>Seats</h3>
          <span className={s.plan}>{plan.name}</span>
          {simulated && <span className={s.sim}>Simulation</span>}
        </div>
        <p className={s.meta}>{workspace} · {money(plan.pricePerSeat, currency, plan.pricePerSeat % 1 ? 2 : 0)} per seat/{interval} · Renews {renew}</p>

        <div className={s.usage}>
          <div className={s.avatars} aria-hidden="true">
            {members.slice(0, 4).map((m) => <img key={m.id} className={s.avatar} src={m.avatar ?? v2Avatar(m.name)} alt="" />)}
            {memberTotal > 4 && <span className={s.more}>+{memberTotal - 4}</span>}
          </div>
          <span className={s.used}><b><Roll text={String(used)} /></b> of <Roll text={String(purchased)} /> seats used</span>
        </div>

        <div className={s.cells} role="img" aria-label={`${used} of ${purchased} seats used: ${memberTotal} members, ${activeInvites} invited, ${open} open${delta > 0 ? `, ${delta} being added` : ''}`}>
          {grouped
            ? segments.map((seg, i) => <span key={`${seg.kind}-${i}`} className={s.cell} data-kind={seg.kind} style={{ flexGrow: seg.n }} />)
            : (
              <AnimatePresence initial={false}>
                {cellKinds.map((kind, i) => (
                  <motion.span key={i} className={s.cell} data-kind={kind} initial={reduced ? false : { flexGrow: 0, opacity: 0 }} animate={{ flexGrow: 1, opacity: 1 }} exit={{ flexGrow: 0, opacity: 0 }} transition={reduced ? { duration: 0 } : transitions.layout} />
                ))}
              </AnimatePresence>
            )}
        </div>
        <ul className={s.legend}>
          <li><span className={s.swatch} style={{ background: 'var(--accent)' }} />{memberTotal} members</li>
          <li><span className={s.swatch} style={{ background: 'color-mix(in oklab, var(--accent) 35%, var(--surface))' }} />{activeInvites} invited</li>
          <li><span className={s.swatch} style={{ background: 'var(--surface-muted)', borderColor: 'var(--border)' }} />{open} open</li>
          {delta > 0 && <li className={s.legendAdd}><span className={s.swatch} style={{ background: 'var(--accent-subtle)', borderColor: 'var(--accent)' }} />{delta} new</li>}
        </ul>

        <div className={s.notice} data-tone={notice.tone}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={notice.text} className={s.notice} style={{ margin: 0, minHeight: 0, flex: 1 }} {...fade} transition={instant ?? fade.transition}>
              {notice.tone === 'warning' ? <CircleAlert size={14} aria-hidden="true" /> : <Check size={14} aria-hidden="true" />}
              <span className={s.noticeText}>{notice.text}</span>
            </motion.span>
          </AnimatePresence>
          {full && !limit && <button type="button" className={cx(s.textBtn, s.accentBtn)} onClick={() => setTargetTo(targetRef.current + 1)}>Add a seat</button>}
        </div>
      </div>

      <div className={s.sec}>
        <div className={s.stepRow}>
          <div className={s.stepLabel}>
            <span id={`${baseId}-seats`}>Seats</span>
            <span className={s.stepSub}>{purchased} purchased</span>
          </div>
          <div className={s.stepper}>
            <button type="button" className={s.stepBtn} aria-label="Remove a seat" aria-disabled={target <= minSeats} onPointerDown={(e) => startHold(e, -1)} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold} onClick={(e) => e.detail === 0 && bump(-1)}>
              <Minus size={16} aria-hidden="true" />
            </button>
            <div className={s.count} role="spinbutton" tabIndex={0} aria-labelledby={`${baseId}-seats`} aria-valuemin={minSeats} aria-valuemax={maxSeats} aria-valuenow={target} aria-valuetext={`${target} seats`} onKeyDown={onCountKey}>
              <Roll text={String(target)} />
            </div>
            <button type="button" className={s.stepBtn} aria-label="Add a seat" aria-disabled={target >= maxSeats} onPointerDown={(e) => startHold(e, 1)} onPointerUp={endHold} onPointerLeave={endHold} onPointerCancel={endHold} onClick={(e) => e.detail === 0 && bump(1)}>
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className={s.quote}>
          <div className={s.qRow}>
            <span className={s.qLabel}>Due today <span className={s.qNote}>{delta > 0 ? `${delta} ${delta === 1 ? 'seat' : 'seats'}, ${quote.daysLeft} of ${quote.periodDays} days` : delta < 0 ? 'Removals apply at renewal' : 'No change'}</span></span>
            <span className={s.amount}><Roll text={money(quote.dueToday, currency, 2)} /></span>
          </div>
          <div className={s.qRow}>
            <span className={s.qLabel}>From {renew} <span className={s.qNote}>{delta ? 'New total' : 'Current total'}</span></span>
            <span className={s.amount}><Roll text={money(quote.nextTotal, currency, 2)} />/{interval}</span>
          </div>
        </div>
      </div>

      {rows.length > 0 && (
        <div className={s.sec}>
          <div className={s.invHead}>Pending invites <span className={s.invCount}>{activeInvites}</span></div>
          <ul className={s.invList} aria-label="Pending invites">
            <AnimatePresence initial={false}>
              {rows.map((row) => {
                const { invite, status } = row
                return (
                  <motion.li key={invite.id} className={s.inv} {...collapse} initial={false} transition={instant ?? transitions.collapse}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      {status === 'undo' ? (
                        <motion.div key="undo" className={s.invRow} {...fade} transition={instant ?? fade.transition}>
                          <span className={s.invText}><span className={s.invEmail} role="status">Revoked {invite.email}</span></span>
                          <button type="button" className={s.textBtn} onClick={() => undo(invite)}>Undo</button>
                        </motion.div>
                      ) : (
                        <motion.div key="row" className={s.invRow} {...fade} transition={instant ?? fade.transition}>
                          <Mail className={s.invIcon} size={16} aria-hidden="true" />
                          <span className={s.invText}>
                            <span className={s.invEmail}>{invite.email}</span>
                            {(invite.invitedBy || invite.note) && <span className={s.invSub}>{invite.invitedBy ? `Invited by ${invite.invitedBy}` : ''}{invite.invitedBy && invite.note ? ', ' : ''}{invite.note}</span>}
                          </span>
                          <span className={s.invActions}>
                            <span className={s.slot}>
                              <AnimatePresence mode="popLayout" initial={false}>
                                <motion.span key={status} style={{ display: 'inline-grid' }} {...fade} transition={instant ?? fade.transition}>
                                  {status === 'resending' ? <LoaderCircle size={16} className={reduced ? undefined : s.spin} aria-label="Resending" role="status" />
                                    : status === 'sent' ? <span className={s.sent}><Check size={14} aria-hidden="true" />Sent</span>
                                    : <button type="button" className={s.textBtn} aria-label={`Resend invite to ${invite.email}`} onClick={() => { stopAuto(); void resend(invite) }}>Resend</button>}
                                </motion.span>
                              </AnimatePresence>
                            </span>
                            <button type="button" className={s.textBtn} aria-label={`Revoke invite to ${invite.email}`} onClick={() => revoke(invite)}>Revoke</button>
                          </span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.li>
                )
              })}
            </AnimatePresence>
          </ul>
        </div>
      )}

      <div className={s.foot}>
        <div className={s.footText}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={footKey} style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)', minWidth: 0 }} {...fade} transition={instant ?? fade.transition}>
              {phase === 'done' && <Check size={14} className={s.ok} aria-hidden="true" />}
              {phase === 'error' && <CircleAlert size={14} className={s.bad} aria-hidden="true" />}
              <span>{footText}</span>
            </motion.span>
          </AnimatePresence>
        </div>
        <div className={s.footEnd}>
          {phase === 'confirm' && <Button variant="ghost" onClick={() => setPhase('idle')}>Back</Button>}
          {phase === 'confirm' ? (
            <Button ref={payRef} onClick={() => void confirm()}>{pay}</Button>
          ) : phase === 'error' ? (
            <Button onClick={() => void confirm()}>Try again</Button>
          ) : (
            <Button loading={phase === 'saving'} disabled={phase !== 'saving' && delta === 0} onClick={() => setPhase('confirm')}>Update seats</Button>
          )}
        </div>
      </div>
      <span className={s.sr} role="status" aria-live="polite">{note}{simulated ? ' Simulated, nothing was charged.' : ''}</span>
    </section>
  )
}
