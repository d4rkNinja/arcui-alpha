'use client'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent } from 'motion/react'
import { Check, Maximize2, Minus, Plus, X } from 'lucide-react'
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { iconSize, duration, easing } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx, money } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import { supperMark } from './seat-map-art'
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

/** One place on a bench. Memoized, so choosing a place repaints that place and not the barn. */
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
      <circle className={s.halo} r="8" />
      <g className={s.shape}>
        {mark === 'sold' ? (
          <circle r="2.4" className={s.sold} />
        ) : mark === 'held' ? (
          <>
            <circle r="4.2" className={s.held} />
            <path className={s.hatch} d="M-2 -2 L2 2 M-2 2 L2 -2" />
          </>
        ) : (
          <>
            <circle r="4.5" fill={mark === 'selected' ? 'var(--foreground)' : wheel ? 'var(--text-secondary)' : color} />
            {mark === 'selected' && <path className={s.check} d="M-2.2 .2 L-.6 1.8 L2.4 -1.8" />}
            {mark !== 'selected' && wheel && (
              <path className={s.glyph} d="M-2.6 2.2 H2.6 V-2.2 Z" />
            )}
          </>
        )}
      </g>
    </g>
  )
})

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

export interface SeatMapProps {
  /** The supper. */
  event?: SeatEvent
  /** The barn in its own map units. */
  venue?: SeatVenue
  /** Price bands in filter order. */
  tiers?: SeatTier[]
  /** Most places one guest can pick. */
  maxSeats?: number
  /** Fee added per place. */
  serviceFee?: number
  /** ISO currency code. */
  currency?: string
  /** Minutes the hold lasts once the hold button succeeds. */
  holdMinutes?: number
  /** Seat ids selected on first render. */
  defaultSelected?: string[]
  /** Heading of the places panel. */
  title?: string
  /** Called after every change to the selection, with the seats in pick order. */
  onSelectionChange?: (seats: Seat[]) => void
  /** Called by the hold button. Return a promise to show the pending state. A rejection keeps the selection and shows an error. */
  onHold?: (seats: Seat[]) => void | Promise<void>
  /** Class on the root element. */
  className?: string
}

/** A plan of a packing barn laid out for a harvest supper, with price bands, zoom and pan, taken, held and wheelchair places, a running total and a hold countdown. */
export function SeatMap({ event = seatEvent, venue = seatVenue, tiers = seatTiers, maxSeats = 6, serviceFee = 1.5, currency = 'GBP', holdMinutes = 10, defaultSelected = seatDefaultSelection, title = 'Your places', onSelectionChange, onHold, className }: SeatMapProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const svg = useRef<SVGSVGElement>(null)
  const cam = useRef<SVGGElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null)
  const [vx, vy, vw, vh] = venue.box
  const cx0 = vx + vw / 2
  const cy0 = vy + vh / 2
  const tx = useMotionValue(0)
  const ty = useMotionValue(0)
  const sc = useMotionValue(1)
  const byId = useMemo(() => new Map(venue.seats.map((x) => [x.id, x])), [venue])
  const tierOf = useMemo(() => new Map(tiers.map((t) => [t.id, t])), [tiers])
  const symbol = useMemo(() => new Intl.NumberFormat('en-US', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? '', [currency])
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
      flyTo(k, cx0 - (cx0 - tx.get()) * r, cy0 - (cy0 - ty.get()) * r)
    },
    [cx0, cy0, flyTo, sc, tx, ty],
  )
  const centerOn = useCallback(
    (x: number, y: number, k = sc.get()) => flyTo(k, cx0 - x * k, cy0 - y * k),
    [cx0, cy0, flyTo, sc],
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
  /** What one place costs the guest: the band price plus the supper levy. */
  const each = (seat: Seat) => price(seat) + serviceFee
  const total = seats.reduce((a, x) => a + each(x), 0)
  const name = (x: Seat) => `Bench ${x.row}, place ${x.number}`
  const sectionName = (x: Seat) => venue.sections.find((c) => c.id === x.section)?.name ?? x.section
  const labelOf = useCallback(
    (x: Seat) => {
      const t = tierOf.get(x.tier)
      const state = x.status === 'sold' ? 'Taken' : x.status === 'held' ? 'Held for another guest' : `${t?.name}, ${money(t?.price ?? 0, currency)}`
      return `Bench ${x.row}, place ${x.number}, ${venue.sections.find((c) => c.id === x.section)?.name ?? x.section}. ${state}${x.note ? `. ${x.note}` : ''}`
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
        const msg = `${name(seat)} is ${seat.status === 'sold' ? 'taken' : 'held for another guest'}.`
        setNotice(msg)
        setLive(msg)
        return
      }
      if (picked.includes(id)) {
        setNotice('')
        commit(picked.filter((x) => x !== id), `Removed ${name(seat)}`)
      } else if (picked.length >= maxSeats) {
        const msg = `You can choose up to ${maxSeats} places.`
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

  // Keyboard on the plan: arrows move to the nearest place that way, Home and End jump along the bench.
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
    setLive('Holding your places')
    try {
      if (onHold) await onHold(seats)
      else await new Promise<void>((resolve) => later(resolve, 900))
      setHold({ phase: 'held', left: holdMinutes * 60 })
      setLive(`${seats.length} places held for ${holdMinutes} minutes`)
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
      setLive('Your hold ran out and the places were let go.')
    } else setLive('Places released')
  }
  useInterval(() => {
    if (hold.left <= 1) release(true)
    else setHold({ phase: 'held', left: hold.left - 1 })
  }, hold.phase === 'held' ? 1000 : null)

  const left = (tier: string) => venue.seats.filter((x) => x.tier === tier && x.status === 'available').length
  const hotSeat = hot ? byId.get(hot) : null
  const markOf = (x: Seat): Mark => (picked.includes(x.id) ? 'selected' : x.status === 'sold' ? 'sold' : x.status === 'held' ? 'held' : 'free')
  const wide = hold.phase === 'held'
  const count = seats.length

  return (
    <section data-house className={cx(s.root, className)} aria-label={event.name}>
      <header className={s.head}>
        <img className={s.thumb} src={supperMark} alt="" width={40} height={40} />
        <div className={s.headText}>
          <h3 className={s.event}>{event.name}</h3>
          <p className={s.when}>{event.date} · {event.venue}</p>
        </div>
      </header>

      <div className={s.body}>
        <div className={s.plan}>
          <div className={s.bar}>
            <div className={s.caption} aria-hidden>
              <AnimatePresence initial={false} mode="wait">
                {(hotSeat || notice) ? (
                  <motion.span key={hotSeat?.id ?? notice} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? duration.instant * 0 : duration.fast, ease: easing.enter }}>
                    {hotSeat ? `${name(hotSeat)} · ${sectionName(hotSeat)} · ${hotSeat.status === 'available' ? `${tierOf.get(hotSeat.tier)?.name} ${money(price(hotSeat), currency)}` : hotSeat.status === 'sold' ? 'Taken' : 'Held'}` : notice}
                  </motion.span>
                ) : (
                  <motion.span key="hint" className={s.hint} initial={false} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>Point at a place for its band and price</motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className={s.zoom} role="group" aria-label="Plan size">
              <button type="button" className={s.zbtn} aria-label="Enlarge plan" onClick={() => zoomBy(1.4)}><Plus size={iconSize.md} aria-hidden /></button>
              <button type="button" className={s.zbtn} aria-label="Shrink plan" disabled={!zoomed} onClick={() => zoomBy(1 / 1.4)}><Minus size={iconSize.md} aria-hidden /></button>
              <button type="button" className={s.zbtn} aria-label="Show the whole barn" disabled={!zoomed} onClick={() => { setFilter(null); flyTo(1, 0, 0) }}><Maximize2 size={iconSize.sm} aria-hidden /></button>
            </div>
          </div>

          <div ref={frame} className={s.map}>
            <svg
              ref={svg}
              className={s.svg}
              viewBox={`${vx} ${vy} ${vw} ${vh}`}
              role="group"
              aria-label="Barn plan"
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
                <text x={venue.stageLabel[0]} y={venue.stageLabel[1]} className={s.stageText} textAnchor="middle">Cider press</text>
                {venue.tables?.map((t, i) => <rect key={i} x={t.x} y={t.y} width={t.width} height={t.height} rx={2} className={s.table} />)}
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
            <p id={`${uid}-help`} className={s.sr}>Use the arrow keys to move between places, Enter or Space to choose a place, plus and minus to zoom, and 0 to show the whole barn.</p>
            <div className={s.key} role="group" aria-label="Price bands">
              {tiers.map((t) => (
                <button key={t.id} type="button" className={s.keyBtn} aria-pressed={filter === t.id} aria-label={`${t.name} ${money(t.price, currency)}, ${left(t.id)} left`} title={`${left(t.id)} left`} onClick={() => chooseTier(t.id)}>
                  <span className={s.swatch} style={{ background: t.color }} aria-hidden />
                  <span>{t.name}</span>
                  <span className={s.keyPrice}>{money(t.price, currency)}</span>
                </button>
              ))}
            </div>
          </div>

          <ul className={s.legend} aria-label="Key to marks">
            <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><circle r="6" fill="var(--foreground)" /><path d="M-3 .3 L-1 2.3 L3.4 -2.4" fill="none" stroke="var(--background)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>Yours</li>
            <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><circle r="6" fill="var(--surface)" stroke="var(--border-strong)" /><path d="M-2.4 -2.4 L2.4 2.4 M-2.4 2.4 L2.4 -2.4" stroke="var(--foreground)" strokeWidth="1.2" fill="none" /></svg>Kept by someone else</li>
            <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><circle r="3" fill="var(--border-strong)" /></svg>Gone</li>
            <li><svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden><circle r="6" fill="var(--text-secondary)" /><path d="M-3 2.6 H3 V-2.6 Z" fill="var(--background)" /></svg>Level access, ramp</li>
          </ul>
        </div>

        <aside className={s.side} aria-label={title}>
          <div className={s.sumHead}>
            <h4 className={s.subhead}>{title}</h4>
            <span className={s.pips} role="img" aria-label={`${count} chosen, room for ${Math.max(0, maxSeats - count)} more`}>
              {Array.from({ length: maxSeats }, (_, i) => <span key={i} className={s.pip} data-on={i < count || undefined} />)}
            </span>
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
                    <span className={s.itemPrice}>{money(each(x), currency)}</span>
                    <button type="button" className={s.remove} aria-label={`Remove ${name(x).toLowerCase()}`} disabled={hold.phase === 'held'} onClick={() => pick(x.id)}><X size={iconSize.md} aria-hidden /></button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!count && <p className={s.empty}>Pick places on the plan, up to {maxSeats}.</p>}
          <p className={s.pay}>
            <span>To pay</span>
            <span className={s.payFigure}><InlineCounter value={total} prefix={symbol} decimals={2} /></span>
          </p>
          <button type="button" className={s.hold} disabled={!count || hold.phase === 'pending'} aria-busy={hold.phase === 'pending'} onClick={() => (wide ? release(false) : void doHold())}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={hold.phase} className={s.holdText} initial={reduce ? false : { opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: reduce ? duration.instant * 0 : duration.fast, ease: easing.enter }}>
                {hold.phase === 'pending' ? 'Reserving' : wide ? <><Check size={iconSize.md} aria-hidden />Kept for {clock(hold.left)}. Let go</> : hold.phase === 'error' ? 'Try again' : `Keep for ${holdMinutes} minutes`}
              </motion.span>
            </AnimatePresence>
          </button>
          {hold.phase === 'error' && <p className={s.error} role="alert">The reservation did not go through. Your places are still chosen.</p>}
          <p className={s.fine}>Prices include the supper levy{wide ? '. This reservation is simulated' : ''}.</p>
        </aside>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </section>
  )
}
