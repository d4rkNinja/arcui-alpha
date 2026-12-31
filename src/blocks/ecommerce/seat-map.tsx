'use client'
import { AnimatePresence, animate, motion, useMotionValue, useMotionValueEvent } from 'motion/react'
import { Maximize2, Minus, Plus, X } from 'lucide-react'
import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../hooks/use-timers'
import { cx } from '../../utilities/cx'
import { AnimatedCounter } from '../../components/data-display/animated-counter/animated-counter'
import { seatDefaultSelection, seatEvent, seatTiers, seatVenue, type Seat, type SeatEvent, type SeatTier, type SeatVenue } from './seat-map-venue'
import s from './seat-map.module.css'
import { Button } from '../../components/actions/button/button'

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
  onHot: (id: string | null, node?: Element) => void
}

const WHEEL = 'M-.6 -2.6 v3 h2.4 l1 2.2 M-1.4 -.4 a2.5 2.5 0 1 0 3 3'

/** Spacing of seats along a row, in map units. */
const SEAT_CELL = 13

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
      onPointerEnter={(e) => onHot(seat.id, e.currentTarget)}
      onPointerLeave={() => onHot(null)}
      onFocus={(e) => onHot(seat.id, e.currentTarget)}
      onBlur={() => onHot(null)}
    >
      {/* The whole cell of the hall grid takes a finger; only touch screens use it. */}
      <rect className={s.hit} x="-6.5" y="-8" width="13" height="16" />
      <rect className={s.halo} x="-6.5" y="-6.5" width="13" height="13" rx="4" />
      <g className={s.shape}>
        <rect
          x="-4.6"
          y="-4.6"
          width="9.2"
          height="9.2"
          rx="2.6"
          className={mark === 'sold' ? s.sold : mark === 'held' ? s.held : undefined}
          style={mark === 'free' ? { fill: wheel ? 'var(--text-secondary)' : color } : mark === 'selected' ? { fill: 'var(--foreground)' } : undefined}
        />
        {mark === 'held' && <circle r="1.4" className={s.dot} />}
        {mark === 'selected' && <path className={s.check} d="M-2.4 .2 L-.7 1.9 L2.6 -1.8" />}
        {mark === 'free' && wheel && <path className={s.glyph} d={WHEEL} />}
      </g>
    </g>
  )
})

/** Whole amounts read without decimals, part amounts with cents. */
const money = (n: number, currency: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 }).format(n)

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`

export interface SeatMapProps {
  /** Name, venue and date of the event. */
  event?: SeatEvent
  /** The hall in its own map units. */
  venue?: SeatVenue
  /** Price tiers in filter order. */
  tiers?: SeatTier[]
  /** Most seats one person can pick. */
  maxSeats?: number
  /** Fee added per seat. */
  serviceFee?: number
  /** ISO currency code. */
  currency?: string
  /** Minutes the hold lasts once the hold button succeeds. */
  holdMinutes?: number
  /** Seat ids selected on first render. */
  defaultSelected?: string[]
  /** Heading of the selection panel. */
  title?: string
  /** Called after every change to the selection, with the seats in pick order. */
  onSelectionChange?: (seats: Seat[]) => void
  /** Called by the hold button. Return a promise to show the pending state. A rejection keeps the selection and shows an error. */
  onHold?: (seats: Seat[]) => void | Promise<void>
  /** Class on the root element. */
  className?: string
}

/** A reserved seating picker: price tiers that filter the map, a curved hall with zoom, pan and pinch, sold, held and wheelchair seats, and a summary with fees and a hold countdown. */
export function SeatMap({ event = seatEvent, venue = seatVenue, tiers = seatTiers, maxSeats = 6, serviceFee = 4.5, currency = 'USD', holdMinutes = 10, defaultSelected = seatDefaultSelection, title = 'Your seats', onSelectionChange, onHold, className }: SeatMapProps) {
  const reduce = useReducedMotion()
  const uid = useId()
  const later = useTimeout()
  const svg = useRef<SVGSVGElement>(null)
  const cam = useRef<SVGGElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ gap: number; k: number } | null>(null)
  const touch = useRef(false)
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
  const [tab, setTab] = useState(() => (byId.has(defaultSelected[0]) ? defaultSelected[0] : venue.seats.find((x) => x.status === 'available')?.id ?? venue.seats[0].id))
  const [hot, setHot] = useState<{ id: string; x: number; y: number; edge: number } | null>(null)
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
      setHot(null)
      if (reduce) {
        sc.jump(k)
        tx.jump(x)
        ty.jump(y)
        write()
      } else {
        animate(sc, k, transitions.spring)
        animate(tx, x, transitions.spring)
        animate(ty, y, transitions.spring)
      }
      setZoomed(k > 1.01)
    },
    [reduce, sc, tx, ty, write],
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
  const tickets = seats.reduce((a, x) => a + price(x), 0)
  const fees = seats.length * serviceFee
  const total = tickets + fees
  const cash = (n: number) => money(n, currency)
  const sectionName = (x: Seat) => venue.sections.find((c) => c.id === x.section)?.name ?? x.section
  const name = (x: Seat) => `Row ${x.row}, seat ${x.number}`
  const labels = useMemo(
    () =>
      new Map(
        venue.seats.map((x) => {
          const t = tierOf.get(x.tier)
          const state = x.status === 'sold' ? 'Sold' : x.status === 'held' ? 'On hold' : `${t?.name}, ${money(t?.price ?? 0, currency)}`
          const where = venue.sections.find((c) => c.id === x.section)?.name ?? x.section
          return [x.id, `Row ${x.row}, seat ${x.number}, ${where}. ${state}${x.note ? `. ${x.note}` : ''}`]
        }),
      ),
    [venue, tierOf, currency],
  )

  const commit = (next: string[], message: string) => {
    setPicked(next)
    setLive(message)
    onSelectionChange?.(next.map((id) => byId.get(id)).filter((x): x is Seat => !!x))
    if (hold.phase === 'error') setHold({ phase: 'idle', left: 0 })
  }
  const say = (message: string) => {
    setNotice(message)
    setLive(message)
  }
  const pick = useCallback(
    (id: string) => {
      const seat = byId.get(id)
      if (!seat) return
      setTab(id)
      if (hold.phase === 'held' || hold.phase === 'pending') return say('Release the hold to change seats.')
      if (seat.status !== 'available') return say(`${name(seat)} is ${seat.status === 'sold' ? 'sold' : 'on hold'}.`)
      if (picked.includes(id)) {
        setNotice('')
        commit(picked.filter((x) => x !== id), `Removed ${name(seat)}`)
      } else if (picked.length >= maxSeats) {
        say(`You can choose up to ${maxSeats} seats.`)
      } else {
        setNotice('')
        commit([...picked, id], `Chose ${name(seat)}, ${cash(price(seat))}`)
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [picked, hold.phase, byId, maxSeats],
  )
  const pickFromMap = useCallback(
    (id: string) => {
      if (drag.current?.moved) return
      const seat = byId.get(id)
      const el = svg.current
      // A finger cannot hit a seat on the whole hall, so a tap moves closer until a seat and its space are 24px.
      const cell = el ? (el.clientWidth / vw) * SEAT_CELL : 0
      const close = Math.min(4, Math.max(3, 32 / cell))
      if (seat && el && touch.current && cell * sc.get() < 24 && sc.get() < close - 0.01) {
        centerOn(seat.x, seat.y, close)
        say('Zoomed in. Tap a seat to choose it.')
        return
      }
      pick(id)
    },
    [pick, byId, sc, vw, centerOn],
  )
  const onHot = useCallback((id: string | null, node?: Element) => {
    const host = frame.current
    if (!id || !node || !host) return setHot(null)
    const a = node.getBoundingClientRect()
    const b = host.getBoundingClientRect()
    const x = a.left + a.width / 2 - b.left
    setHot({ id, x, y: a.top - b.top, edge: b.width ? x / b.width : 0.5 })
  }, [])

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
    if (k < 1.1) flyTo(1, 0, 0)
    else centerOn((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, k)
  }

  // Pan with one pointer, pinch with two. Writes straight to the motion values, no React state per frame.
  const unit = () => {
    const el = svg.current
    return el ? Math.max(vw / el.clientWidth, vh / el.clientHeight) : 1
  }
  const gap = () => {
    const [a, b] = [...pointers.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }
  const down = (e: PointerEvent<SVGSVGElement>) => {
    touch.current = e.pointerType === 'touch'
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      pinch.current = { gap: gap(), k: sc.get() }
      drag.current = { x: 0, y: 0, tx: 0, ty: 0, moved: true }
      return
    }
    drag.current = sc.get() <= 1.001 ? null : { x: e.clientX, y: e.clientY, tx: tx.get(), ty: ty.get(), moved: false }
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pinch.current && pointers.current.size === 2) {
      const k = Math.min(4, Math.max(1, pinch.current.k * (gap() / Math.max(1, pinch.current.gap))))
      const r = k / sc.get()
      tx.set(k <= 1 ? 0 : cx0 - (cx0 - tx.get()) * r)
      ty.set(k <= 1 ? 0 : cy0 - (cy0 - ty.get()) * r)
      sc.set(k)
      setZoomed(k > 1.01)
      return
    }
    const d = drag.current
    const el = svg.current
    if (!d || !el || !pointers.current.has(e.pointerId)) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved && Math.hypot(dx, dy) < 5) return
    if (!d.moved) {
      d.moved = true
      el.setPointerCapture(e.pointerId)
      tx.stop()
      ty.stop()
      setHot(null)
    }
    tx.set(d.tx + dx * unit())
    ty.set(d.ty + dy * unit())
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    later(() => { if (!pointers.current.size) drag.current = null }, 0)
  }

  // Keyboard on the map: arrows move to the nearest seat that way, Home and End jump along the row.
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const from = byId.get(tab)
    if (e.key === '+' || e.key === '=') {
      e.preventDefault()
      return zoomBy(1.25)
    }
    if (e.key === '-') {
      e.preventDefault()
      return zoomBy(1 / 1.25)
    }
    if (e.key === '0') {
      e.preventDefault()
      return flyTo(1, 0, 0)
    }
    if (!from) return
    let target: Seat | undefined
    if (e.key === 'Home' || e.key === 'End') {
      const row = venue.seats.filter((x) => x.section === from.section && x.row === from.row).sort((a, b) => a.number - b.number)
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
        if (along <= 1 || across > along * 1.4) continue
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
    const k = sc.get()
    const px = tx.get() + k * target.x
    const py = ty.get() + k * target.y
    if (px < vx + 24 || px > vx + vw - 24 || py < vy + 24 || py > vy + vh - 24) centerOn(target.x, target.y)
    svg.current?.querySelector<SVGGElement>(`[data-seat="${target.id}"]`)?.focus()
  }

  // Hold
  const doHold = async () => {
    setNotice('')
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
    setNotice('')
    if (expired) {
      setPicked([])
      onSelectionChange?.([])
      setLive('Your hold ran out and the seats were released.')
    } else setLive('Seats released')
  }
  useInterval(() => {
    if (hold.left <= 1) release(true)
    else setHold({ phase: 'held', left: hold.left - 1 })
  }, hold.phase === 'held' ? 1000 : null)

  const left = (tier: string) => venue.seats.filter((x) => x.tier === tier && x.status === 'available').length
  const hotSeat = hot ? byId.get(hot.id) : null
  const markOf = (x: Seat): Mark => (picked.includes(x.id) ? 'selected' : x.status === 'sold' ? 'sold' : x.status === 'held' ? 'held' : 'free')
  const held = hold.phase === 'held'
  const count = seats.length
  const swift = reduce ? transitions.instant : transitions.enter
  const fold = reduce ? transitions.instant : transitions.collapse

  return (
    <section data-house className={cx(s.root, className)} aria-label={event.name}>
      <header className={s.head}>
        <h2 className={s.event}>{event.name}</h2>
        <p className={s.when}>{event.date} at {event.venue}</p>
      </header>

      <div className={s.body}>
        <div className={s.plan}>
          <div className={s.tiers} role="group" aria-label="Price tiers">
            {tiers.map((t) => (
              // reuse-ok: a two line toggle card with a swatch and availability; Button centres a single label
              <button key={t.id} type="button" className={s.tier} aria-pressed={filter === t.id} onClick={() => chooseTier(t.id)}>
                <span className={s.swatch} style={{ background: t.color }} aria-hidden="true" />
                <span className={s.tierName}>{t.name}</span>
                <span className={s.tierPrice}>{cash(t.price)}</span>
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
              aria-label="Seating plan"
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
                <text x={venue.stageLabel[0]} y={venue.stageLabel[1]} className={s.stageText} textAnchor="middle" dominantBaseline="middle">Stage</text>
                {venue.tables?.map((t, i) => <rect key={i} x={t.x} y={t.y} width={t.width} height={t.height} rx={2} className={s.table} />)}
                {venue.rowLabels.map((l, i) => <text key={i} x={l.x} y={l.y} className={s.stageText} textAnchor="middle" dominantBaseline="middle" aria-hidden="true">{l.text}</text>)}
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
              </g>
            </svg>
            <p id={`${uid}-help`} className={s.sr}>Use the arrow keys to move between seats, Enter or Space to choose one, plus and minus to zoom, and 0 to show the whole hall.</p>

            <AnimatePresence>
              {hot && hotSeat && (
                <motion.div key="tip" className={s.tipAnchor} style={{ left: hot.x, top: hot.y }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.exit }} transition={swift} aria-hidden="true">
                  <div className={s.tip} style={{ translate: `${-hot.edge * 100}% -100%` }}>
                    <span className={s.tipName}>{name(hotSeat)}</span>
                    <span>{sectionName(hotSeat)}</span>
                    <span>{hotSeat.status === 'sold' ? 'Sold' : hotSeat.status === 'held' ? 'On hold' : `${tierOf.get(hotSeat.tier)?.name}, ${cash(price(hotSeat))}`}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <div className={s.zoom} role="group" aria-label="Zoom">
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Zoom in" onClick={() => zoomBy(1.5)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Zoom out" disabled={!zoomed} onClick={() => zoomBy(1 / 1.5)}><Minus size={iconSize.md} aria-hidden="true" /></Button>
              <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Show the whole hall" disabled={!zoomed} onClick={() => { setFilter(null); flyTo(1, 0, 0) }}><Maximize2 size={iconSize.sm} aria-hidden="true" /></Button>
            </div>
          </div>

          <ul className={s.legend} aria-label="Key">
            <li><span className={s.mark} data-mark="selected" aria-hidden="true" />Selected</li>
            <li><span className={s.mark} data-mark="held" aria-hidden="true" />On hold</li>
            <li><span className={s.mark} data-mark="sold" aria-hidden="true" />Sold</li>
            <li><span className={s.mark} data-mark="wheel" aria-hidden="true"><svg viewBox="-5 -5 10 10"><path className={s.glyph} d={WHEEL} /></svg></span>Wheelchair space</li>
          </ul>
        </div>

        <aside className={s.side} aria-label={title}>
          <div className={s.sumHead}>
            <h3 className={s.subhead}>{title}</h3>
            <span className={s.count}>{count} of {maxSeats}</span>
          </div>

          <p className={s.notice}>
            <AnimatePresence mode="popLayout" initial={false}>
              {notice && <motion.span key={notice} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: transitions.exit }} transition={swift}>{notice}</motion.span>}
            </AnimatePresence>
          </p>

          <ul className={s.list}>
            <AnimatePresence initial={false}>
              {seats.map((x) => (
                <motion.li key={x.id} className={s.item} initial={reduce ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }} transition={fold}>
                  <div className={s.itemInner}>
                    <span className={s.swatch} style={{ background: tierOf.get(x.tier)?.color }} aria-hidden="true" />
                    <span className={s.itemText}>
                      <span className={s.itemName}>{name(x)}</span>
                      <span className={s.muted}>{sectionName(x)}</span>
                    </span>
                    <span className={s.itemPrice}>{cash(price(x))}</span>
                    <Button type="button" variant="ghost" size="sm" iconOnly aria-label={`Remove ${name(x).toLowerCase()}`} disabled={held} onClick={() => pick(x.id)}><X size={iconSize.md} aria-hidden="true" /></Button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          {!count && <p className={s.empty}>Choose up to {maxSeats} seats on the plan.</p>}

          <dl className={s.totals}>
            <div><dt>Tickets</dt><dd>{cash(tickets)}</dd></div>
            <div><dt>Service fee</dt><dd>{cash(fees)}</dd></div>
            <div className={s.grand}><dt>Total</dt><dd><AnimatedCounter size="sm" value={total} prefix={symbol} decimals={2} /></dd></div>
          </dl>

          <AnimatePresence initial={false}>
            {held && (
              <motion.div key="held" className={s.clip} initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={fold}>
                <p className={s.heldNote}><span>Seats held for you</span><span className={s.timer} role="timer">{clock(hold.left)}</span></p>
              </motion.div>
            )}
          </AnimatePresence>
          <Button type="button" size="lg" variant={held ? 'secondary' : 'primary'} className={s.hold} disabled={!count} loading={hold.phase === 'pending'} onClick={() => (held ? release(false) : void doHold())}>
            {held ? 'Release seats' : hold.phase === 'error' ? 'Try again' : count ? `Hold ${count} ${count === 1 ? 'seat' : 'seats'}` : 'Hold seats'}
          </Button>
          {hold.phase === 'error' && <p className={s.error} role="alert">The hold did not go through. Your seats are still selected.</p>}
          <p className={s.fine}>{cash(serviceFee)} service fee per seat. Holds last {holdMinutes} minutes{onHold ? '' : ' and are simulated here'}.</p>
        </aside>
      </div>
      <p className={s.sr} role="status" aria-live="polite">{live}</p>
    </section>
  )
}
