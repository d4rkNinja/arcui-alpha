'use client'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent } from 'motion/react'
import { Check, Maximize2, Minus, Plus, X } from 'lucide-react'
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { art } from '../../utilities/art'
import { money } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import { seatDefaultSelection, seatEvent, seatTiers, seatVenue, type Seat, type SeatEvent, type SeatTier, type SeatVenue } from './seat-map-venue'
import s from './seat-map.module.css'

export type { Seat, SeatEvent, SeatTier, SeatVenue } from './seat-map-venue'

type Mark = 'free' | 'sold' | 'held' | 'selected'

interface SeatViewProps {
  seat: Seat
  mark: Mark
  dim: boolean
  tab: boolean
  color: string
  label: string
  onPick: (id: string) => void
  onHot: (id: string | null) => void
}

/** One seat. Memoized, so choosing a seat repaints that seat and not the hall. */
const SeatView = memo(function SeatView({ seat, mark, dim, tab, color, label, onPick, onHot }: SeatViewProps) {
  const wheel = seat.access === 'wheelchair'
  return (
    <g
      className={s.seat}
      transform={`translate(${seat.x} ${seat.y}) rotate(${seat.rotate})`}
      data-seat={seat.id}
      data-mark={mark}
      data-dim={dim || undefined}
      role="checkbox"
      aria-checked={mark === 'selected'}
      aria-disabled={mark === 'sold' || mark === 'held' || undefined}
      aria-label={label}
      tabIndex={tab ? 0 : -1}
      onClick={() => onPick(seat.id)}
      onPointerEnter={() => onHot(seat.id)}
      onPointerLeave={() => onHot(null)}
      onFocus={() => onHot(seat.id)}
      onBlur={() => onHot(null)}
    >
      <rect className={s.halo} x="-8" y="-8" width="16" height="16" rx="5" />
      <g className={s.shape}>
        {mark === 'sold' ? (
          <rect x="-2.6" y="-2.6" width="5.2" height="5.2" rx="1.4" className={s.sold} />
        ) : mark === 'held' ? (
          <>
            <rect x="-4.2" y="-4.2" width="8.4" height="8.4" rx="2.4" className={s.held} />
            <circle r="1.2" className={s.dot} />
          </>
        ) : (
          <>
            <rect x="-4.5" y="-4.5" width="9" height="9" rx="2.4" fill={mark === 'selected' ? 'var(--foreground)' : wheel ? 'var(--text-secondary)' : color} />
            {mark === 'selected' && <path className={s.check} d="M-2.2 .2 L-.6 1.8 L2.4 -1.8" />}
            {mark !== 'selected' && wheel && (
              <g className={s.glyph}>
                <circle cx="-.3" cy="-2.3" r=".9" />
                <path d="M-.3 -1.1v2.1h2.3M-1.9 .3a2.2 2.2 0 1 0 2.4 2.6" />
              </g>
            )}
          </>
        )}
      </g>
    </g>
  )
})

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

export interface SeatMapProps {
  /** The performance. */
  event?: SeatEvent
  /** The hall in its own map units. */
  venue?: SeatVenue
  /** Price tiers in filter order. */
  tiers?: SeatTier[]
  /** Most seats one buyer can pick. */
  maxSeats?: number
  /** Fee added per ticket. */
  serviceFee?: number
  /** ISO currency code. */
  currency?: string
  /** Minutes the hold lasts once the hold button succeeds. */
  holdMinutes?: number
  /** Seat ids selected on first render. */
  defaultSelected?: string[]
  /** Heading of the summary panel. */
  title?: string
  /** Called after every change to the selection, with the seats in pick order. */
  onSelectionChange?: (seats: Seat[]) => void
  /** Called by the hold button. Return a promise to show the pending state. A rejection keeps the selection and shows an error. */
  onHold?: (seats: Seat[]) => void | Promise<void>
  /** Class on the root element. */
  className?: string
}

/** A curved concert hall with price tiers, zoom and pan, sold, held and wheelchair seats, a live summary and a hold countdown. */
export function SeatMap({ event = seatEvent, venue = seatVenue, tiers = seatTiers, maxSeats = 6, serviceFee = 4.5, currency = 'USD', holdMinutes = 10, defaultSelected = seatDefaultSelection, title = 'Your seats', onSelectionChange, onHold, className }: SeatMapProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const svg = useRef<SVGSVGElement>(null)
  const cam = useRef<SVGGElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null)
  const [vx, vy, vw, vh] = venue.box
  const cx = vx + vw / 2
  const cy = vy + vh / 2
  const tx = useMotionValue(0)
  const ty = useMotionValue(0)
  const sc = useMotionValue(1)
  const byId = useMemo(() => new Map(venue.seats.map((x) => [x.id, x])), [venue])
  const tierOf = useMemo(() => new Map(tiers.map((t) => [t.id, t])), [tiers])
  const [picked, setPicked] = useState<string[]>(() => defaultSelected.filter((id) => byId.get(id)?.status === 'available').slice(0, maxSeats))
  const [filter, setFilter] = useState<string | null>(null)
  const [tab, setTab] = useState(() => defaultSelected[0] ?? venue.seats.find((x) => x.status === 'available')?.id ?? venue.seats[0].id)
  const [hot, setHot] = useState<string | null>(null)
  const [notice, setNotice] = useState('')
  const [live, setLive] = useState('')
  const [hold, setHold] = useState<{ phase: 'idle' | 'pending' | 'held' | 'error'; left: number }>({ phase: 'idle', left: 0 })
  const [zoomed, setZoomed] = useState(false)

  const write = useCallback(() => {
    cam.current?.setAttribute('transform', `translate(${tx.get()} ${ty.get()}) scale(${sc.get()})`)
  }, [tx, ty, sc])
  useMotionValueEvent(tx, 'change', write)
  useMotionValueEvent(ty, 'change', write)
  useMotionValueEvent(sc, 'change', write)

  const flyTo = useCallback(
    (k: number, x: number, y: number) => {
      const opts = reduce ? { duration: duration.instant * 0 } : transitions.spring
      animate(sc, k, opts)
      animate(tx, x, opts)
      animate(ty, y, opts)
      setZoomed(k > 1.01)
    },
    [reduce, sc, tx, ty],
  )
  const zoomBy = useCallback(
    (factor: number) => {
      const k = Math.min(4, Math.max(1, sc.get() * factor))
      const r = k / sc.get()
      if (k <= 1.001) return flyTo(1, 0, 0)
      flyTo(k, cx - (cx - tx.get()) * r, cy - (cy - ty.get()) * r)
    },
    [cx, cy, flyTo, sc, tx, ty],
  )
  const centerOn = useCallback(
    (x: number, y: number, k = sc.get()) => flyTo(k, cx - x * k, cy - y * k),
    [cx, cy, flyTo, sc],
  )

  useEffect(() => {
    const el = svg.current
    if (!el) return
    const wheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      zoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoomBy])

  const seats = useMemo(() => picked.map((id) => byId.get(id)).filter((x): x is Seat => !!x), [picked, byId])
  const price = (seat: Seat) => tierOf.get(seat.tier)?.price ?? 0
  const tickets = seats.reduce((a, x) => a + price(x), 0)
  const fees = serviceFee * seats.length
  const total = tickets + fees
  const name = (x: Seat) => `Row ${x.row}, seat ${x.number}`
  const sectionName = (x: Seat) => venue.sections.find((c) => c.id === x.section)?.name ?? x.section
  const labelOf = useCallback(
    (x: Seat) => {
      const t = tierOf.get(x.tier)
      const state = x.status === 'sold' ? 'Sold' : x.status === 'held' ? 'On hold' : `${t?.name}, ${money(t?.price ?? 0, currency)}`
      return `Row ${x.row}, seat ${x.number}, ${venue.sections.find((c) => c.id === x.section)?.name ?? x.section}. ${state}${x.note ? `. ${x.note}` : ''}`
    },
    [tierOf, venue, currency],
  )
  const labels = useMemo(() => new Map(venue.seats.map((x) => [x.id, labelOf(x)])), [venue, labelOf])

  const commit = (next: string[], message: string) => {
    setPicked(next)
    setLive(message)
    onSelectionChange?.(next.map((id) => byId.get(id)).filter((x): x is Seat => !!x))
    if (hold.phase === 'error') setHold({ phase: 'idle', left: 0 })
  }
  const pick = useCallback(
    (id: string) => {
      const seat = byId.get(id)
      if (!seat) return
      setTab(id)
      if (hold.phase === 'held') return
      if (seat.status !== 'available') {
        const msg = `${name(seat)} is ${seat.status === 'sold' ? 'sold' : 'on hold for another buyer'}.`
        setNotice(msg)
        setLive(msg)
        return
      }
      if (picked.includes(id)) {
        setNotice('')
        commit(picked.filter((x) => x !== id), `Removed ${name(seat)}`)
      } else if (picked.length >= maxSeats) {
        const msg = `You can choose up to ${maxSeats} seats.`
        setNotice(msg)
        setLive(msg)
      } else {
        setNotice('')
        commit([...picked, id], `Chose ${name(seat)}, ${money(price(seat), currency)}`)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picked, hold.phase, byId, maxSeats],
  )
  const pickFromMap = useCallback(
    (id: string) => {
      if (drag.current?.moved) return
      pick(id)
    },
    [pick],
  )
  const onHot = useCallback((id: string | null) => setHot(id), [])

  const chooseTier = (id: string) => {
    if (filter === id) {
      setFilter(null)
      flyTo(1, 0, 0)
      return
    }
    setFilter(id)
    const mine = venue.seats.filter((x) => x.tier === id && x.status === 'available')
    if (!mine.length) return
    const xs = mine.map((x) => x.x)
    const ys = mine.map((x) => x.y)
    const bw = Math.max(...xs) - Math.min(...xs) + 40
    const bh = Math.max(...ys) - Math.min(...ys) + 40
    const k = Math.min(3, Math.max(1, Math.min(vw / bw, vh / bh)))
    centerOn((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, k)
  }

  // Pan with a pointer. Writes straight to the motion values, no React state per frame.
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (sc.get() <= 1.001) return
    drag.current = { x: e.clientX, y: e.clientY, tx: tx.get(), ty: ty.get(), moved: false }
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current
    const el = svg.current
    if (!d || !el) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) {
      d.moved = true
      el.setPointerCapture(e.pointerId)
      tx.stop()
      ty.stop()
    }
    const u = Math.max(vw / el.clientWidth, vh / el.clientHeight)
    tx.set(d.tx + dx * u)
    ty.set(d.ty + dy * u)
  }
  const up = () => {
    window.setTimeout(() => { drag.current = null }, 0)
  }

  // Keyboard on the map: arrows move to the nearest seat that way, Home and End jump along the row.
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const from = byId.get(tab)
    if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      zoomBy(1.25)
      return
    }
    if (e.key === '-') {
      e.preventDefault()
      zoomBy(1 / 1.25)
      return
    }
    if (e.key === '0') {
      e.preventDefault()
      flyTo(1, 0, 0)
      return
    }
    if (!from) return
    let target: Seat | undefined
    if (e.key === 'Home' || e.key === 'End') {
      const row = venue.seats.filter((x) => x.section === from.section && x.row === from.row).sort((a, b) => a.x - b.x)
      target = e.key === 'Home' ? row[0] : row[row.length - 1]
    } else if (e.key.startsWith('Arrow')) {
      const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
      const dir = dirs[e.key]
      if (!dir) return
      let best = Infinity
      for (const c of venue.seats) {
        if (c === from) continue
        const dx = c.x - from.x
        const dy = c.y - from.y
        const along = dx * dir[0] + dy * dir[1]
        const across = Math.abs(dx * dir[1] - dy * dir[0])
        if (along <= 1 || across > along * 1.1) continue
        const dist = along + across * 2
        if (dist < best) { best = dist; target = c }
      }
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      return pick(tab)
    }
    if (!target) return
    e.preventDefault()
    setTab(target.id)
    svg.current?.querySelector<SVGGElement>(`[data-seat="${target.id}"]`)?.focus()
    const k = sc.get()
    const px = tx.get() + k * target.x
    const py = ty.get() + k * target.y
    if (px < vx + 24 || px > vx + vw - 24 || py < vy + 24 || py > vy + vh - 24) centerOn(target.x, target.y)
  }

  // Hold
  const doHold = async () => {
    setHold({ phase: 'pending', left: 0 })
    setLive('Holding your seats')
    try {
      if (onHold) await onHold(seats)
      else await new Promise<void>((resolve) => later(resolve, 900))
      setHold({ phase: 'held', left: holdMinutes * 60 })
      setLive(`${seats.length} seats held for ${holdMinutes} minutes`)
    } catch {
      setHold({ phase: 'error', left: 0 })
      setLive('The hold failed. Try again.')
    }
  }
  const release = (expired: boolean) => {
    setHold({ phase: 'idle', left: 0 })
    if (expired) {
      setPicked([])
      onSelectionChange?.([])
      setLive('Your hold expired and the seats were released.')
    } else setLive('Seats released')
  }
  useInterval(() => {
    if (hold.left <= 1) release(true)
    else setHold({ phase: 'held', left: hold.left - 1 })
  }, hold.phase === 'held' ? 1000 : null)

  const left = (tier: string) => venue.seats.filter((x) => x.tier === tier && x.status === 'available').length
  const hotSeat = hot ? byId.get(hot) : null
  const markOf = (x: Seat): Mark => (picked.includes(x.id) ? 'selected' : x.status === 'sold' ? 'sold' : x.status === 'held' ? 'held' : 'free')
  const wide = hold.phase === 'held'

  return (
    <section className={`${s.root} ${className ?? ''}`} aria-label={event.name}>
      <div className={s.main}>
        <header className={s.head}>
          <img className={s.thumb} src={art.dusk} alt="" width={44} height={44} />
          <div>
            <h3 className={s.event}>{event.name}</h3>
            <p className={s.when}>{event.date} · {event.venue}</p>
          </div>
        </header>

        <div className={s.tiers} role="group" aria-label="Price tiers">
          {tiers.map((t) => (
            <button key={t.id} type="button" className={s.tier} aria-pressed={filter === t.id} onClick={() => chooseTier(t.id)}>
              <span className={s.tierRow}>
                <span className={s.swatch} style={{ background: t.color }} aria-hidden />
                <span className={s.tierName}>{t.name}</span>
                <span className={s.tierPrice}>{money(t.price, currency)}</span>
              </span>
              <span className={s.tierLeft}>{left(t.id)} left</span>
            </button>
          ))}
        </div>

        <div ref={frame} className={s.map}>
          <svg
            ref={svg}
            className={s.svg}
            viewBox={`${vx} ${vy} ${vw} ${vh}`}
            role="group"
            aria-label="Hall plan"
            aria-describedby={`${uid}-help`}
            data-zoomed={zoomed || undefined}
            onKeyDown={onKey}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <g ref={cam}>
              <path d={venue.stage} className={s.stage} />
              <text x={venue.stageLabel[0]} y={venue.stageLabel[1]} className={s.stageText} textAnchor="middle">Stage</text>
              {venue.rowLabels.map((l, i) => <text key={i} x={l.x} y={l.y} className={s.rowText} textAnchor="middle" dominantBaseline="middle" aria-hidden>{l.text}</text>)}
              {venue.seats.map((x) => (
                <SeatView
                  key={x.id}
                  seat={x}
                  mark={markOf(x)}
                  dim={!!filter && x.tier !== filter}
                  tab={tab === x.id}
                  color={tierOf.get(x.tier)?.color ?? 'var(--accent)'}
                  label={labels.get(x.id) ?? ''}
                  onPick={pickFromMap}
                  onHot={onHot}
                />
              ))}
              {venue.sections.map((c) => <text key={c.id} x={c.label[0]} y={c.label[1]} className={s.sectionText} textAnchor="middle" aria-hidden>{c.name}</text>)}
            </g>
          </svg>
          <div className={s.caption} aria-hidden>
            <AnimatePresence initial={false}>
              {(hotSeat || notice) && (
                <motion.span key={hotSeat?.id ?? notice} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>
                  {hotSeat ? `${name(hotSeat)} · ${sectionName(hotSeat)} · ${hotSeat.status === 'available' ? `${tierOf.get(hotSeat.tier)?.name} ${money(price(hotSeat), currency)}` : hotSeat.status === 'sold' ? 'Sold' : 'On hold'}` : notice}
                </motion.span>
              )}
            </AnimatePresence>
          </div>
          <div className={s.zoom}>
            <button type="button" className={s.zbtn} aria-label="Zoom in" onClick={() => zoomBy(1.4)}><Plus size={18} aria-hidden /></button>
            <button type="button" className={s.zbtn} aria-label="Zoom out" disabled={!zoomed} onClick={() => zoomBy(1 / 1.4)}><Minus size={18} aria-hidden /></button>
            <button type="button" className={s.zbtn} aria-label="Show the whole hall" disabled={!zoomed} onClick={() => { setFilter(null); flyTo(1, 0, 0) }}><Maximize2 size={16} aria-hidden /></button>
          </div>
          <p id={`${uid}-help`} className={s.sr}>Use the arrow keys to move between seats, Enter or Space to choose a seat, plus and minus to zoom, and 0 to show the whole hall.</p>
        </div>

        <ul className={s.legend} aria-label="Key">
          <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><rect x="-6" y="-6" width="12" height="12" rx="3" fill="var(--foreground)" /><path d="M-3 .3 L-1 2.3 L3.4 -2.4" fill="none" stroke="var(--background)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Selected</li>
          <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><rect x="-6" y="-6" width="12" height="12" rx="3" fill="var(--surface)" stroke="var(--border-strong)" /><circle r="1.6" fill="var(--foreground)" /></svg>On hold</li>
          <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><rect x="-5" y="-5" width="10" height="10" rx="2.5" fill="var(--border)" /></svg>Sold</li>
          <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><rect x="-6" y="-6" width="12" height="12" rx="3" fill="var(--text-secondary)" /><circle cx="-.4" cy="-3" r="1.1" fill="var(--background)" /><path d="M-.4 -1.5v3h3.2M-2.6 .4a3 3 0 1 0 3.2 3.6" fill="none" stroke="var(--background)" strokeWidth="1.1" /></svg>Wheelchair space</li>
        </ul>
      </div>

      <aside className={s.summary} aria-label={title}>
        <div className={s.sumHead}>
          <h3 className={s.sumTitle}>{title}</h3>
          <span className={s.count}>{seats.length} of {maxSeats}</span>
        </div>
        <ul className={s.list}>
          <AnimatePresence initial={false}>
            {seats.map((x) => (
              <motion.li key={x.id} className={s.item} initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={reduce ? { duration: duration.instant * 0 } : transitions.collapse}>
                <div className={s.itemInner}>
                  <span className={s.swatch} style={{ background: tierOf.get(x.tier)?.color }} aria-hidden />
                  <span className={s.itemText}>
                    <span>{name(x)}</span>
                    <span className={s.muted}>{sectionName(x)}</span>
                  </span>
                  <span className={s.itemPrice}>{money(price(x), currency)}</span>
                  <button type="button" className={s.remove} aria-label={`Remove ${name(x).toLowerCase()}`} disabled={hold.phase === 'held'} onClick={() => pick(x.id)}><X size={16} aria-hidden /></button>
                </div>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
        {!seats.length && <p className={s.empty}>Choose seats on the map. Up to {maxSeats}.</p>}
        <dl className={s.totals}>
          <div><dt>Tickets</dt><dd><InlineCounter value={tickets} prefix="$" decimals={2} /></dd></div>
          <div><dt>Service fee</dt><dd><InlineCounter value={fees} prefix="$" decimals={2} /></dd></div>
          <div className={s.grand}><dt>Total</dt><dd><InlineCounter value={total} prefix="$" decimals={2} /></dd></div>
        </dl>
        <button type="button" className={s.hold} disabled={!seats.length || hold.phase === 'pending'} aria-busy={hold.phase === 'pending'} onClick={() => (wide ? release(false) : void doHold())}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={hold.phase} className={s.holdText} initial={reduce ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : duration.fast, ease: easing.enter }}>
              {hold.phase === 'pending' ? 'Holding seats' : wide ? <><Check size={16} aria-hidden />Held for {clock(hold.left)}. Release</> : hold.phase === 'error' ? 'Try again' : `Hold ${seats.length || ''} ${seats.length === 1 ? 'seat' : 'seats'}`}
            </motion.span>
          </AnimatePresence>
        </button>
        {hold.phase === 'error' && <p className={s.error} role="alert">The hold did not go through. Your seats are still chosen.</p>}
        <p className={s.fine}>{money(serviceFee, currency, 2)} service fee per ticket{wide ? '. Simulated hold.' : ''}</p>
      </aside>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </section>
  )
}
