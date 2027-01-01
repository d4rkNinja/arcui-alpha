'use client'
import { AnimatePresence, animate, motion } from 'motion/react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { clamp, seeded } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import { Button } from '../../components/actions/button/button'
import { DAY_MINUTES, GLOBE_CITIES, GLOBE_TX, HQ, LIVE_MINUTE, PLAN_PRICES, globeDots, pickCity, type GlobeCity, type GlobeTx } from './payments-globe-data'
import s from './payments-globe.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export interface PaymentsGlobeProps {
  /** Heading of the panel. */
  title?: string
  /** Turn the globe to face the newest route every few seconds while nobody is steering it. Off under reduced motion. */
  autoRotate?: boolean
  /** Simulate a new payment every couple of seconds while the clock follows the latest. Sample data only. */
  livePayments?: boolean
  /** Cities, headquarters first. The default is labelled sample data. */
  cities?: GlobeCity[]
  /** Payments sorted by minute of the day. The default is labelled sample data. */
  payments?: GlobeTx[]
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

type Mode = 'live' | 'replay' | 'scrub'
interface Arc { id: number; city: number; amount: number; born: number }

const RAD = Math.PI / 180
const BUCKET = 15
const BUCKETS = DAY_MINUTES / BUCKET
/** Sample minutes the replay covers per second. */
const REPLAY_SPEED = 90
/** Routes stay on the globe this many sample minutes during a replay. */
const ARC_WINDOW = 24
/** Milliseconds a route takes to reach headquarters. */
const ARC_DRAW = 1100
const LIVE_ARCS = 7
const START_VIEW = { lon: -28, lat: 26 }

type Vec = [number, number, number]
const unit = (lat: number, lon: number): Vec => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)]
const rotate = (v: Vec, lon: number, lat: number): Vec => {
  const cl = Math.cos(lon * RAD), sl = Math.sin(lon * RAD), ca = Math.cos(lat * RAD), sa = Math.sin(lat * RAD)
  const x = v[0] * cl - v[2] * sl
  const z = v[0] * sl + v[2] * cl
  return [x, v[1] * ca - z * sa, v[1] * sa + z * ca]
}
/** Points along the great circle from `a` to `b`, lifted off the surface in the middle. */
function route(a: Vec, b: Vec): Vec[] {
  const dot = clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1)
  const angle = Math.acos(dot) || 0.0001
  const lift = Math.min(0.16, angle * 0.1)
  return Array.from({ length: 49 }, (_, i) => {
    const t = i / 48
    const wa = Math.sin((1 - t) * angle) / Math.sin(angle)
    const wb = Math.sin(t * angle) / Math.sin(angle)
    const h = 1 + lift * Math.sin(Math.PI * t)
    return [(a[0] * wa + b[0] * wb) * h, (a[1] * wa + b[1] * wb) * h, (a[2] * wa + b[2] * wb) * h]
  })
}

const money = (v: number) => `$${Math.round(v).toLocaleString('en-US')}`
const clock = (minute: number) => `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(Math.floor(minute % 60)).padStart(2, '0')}`

/** A dotted globe where payments arc home to headquarters. Drag to spin it, pick a city to face it, and scrub or replay the day. */
/** Rebuilds when records arrive or go away, so nothing seeded from the placeholder data survives. */
export function PaymentsGlobe(props: PaymentsGlobeProps) {
  return <GlobeView key={props.payments?.length === 0 || props.cities?.length === 0 ? 'blank' : 'data'} {...props} />
}

function GlobeView({ status: dataStatus = 'ready', onRetry, title = 'Payments today', autoRotate = true, livePayments = true, cities: cityInput = GLOBE_CITIES, payments: paymentInput = GLOBE_TX }: PaymentsGlobeProps) {
  const blank = !cityInput.length || !paymentInput.length
  const cities = blank ? GLOBE_CITIES : cityInput
  const payments = blank ? GLOBE_TX : paymentInput
  const reduced = useReducedMotion()
  const [t, setT] = useState(LIVE_MINUTE)
  const [mode, setMode] = useState<Mode>('live')
  const [paused, setPaused] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [extra, setExtra] = useState<Arc[]>([])
  const [status, setStatus] = useState('')
  const [onScreen, setOnScreen] = useState(true)

  const root = useRef<HTMLElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const wrap = useRef<HTMLDivElement>(null)
  const hqLabel = useRef<HTMLSpanElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const timeline = useRef<HTMLDivElement>(null)
  const view = useRef({ ...START_VIEW })
  const flight = useRef<{ stop: () => void } | null>(null)
  const spin = useRef({ x: 0, y: 0 })
  const frame = useRef(0)
  const spots = useRef<{ x: number; y: number; z: number }[]>([])
  const drag = useRef({ on: false, x: 0, y: 0, moved: 0 })
  const steered = useRef(false)
  const scrubbing = useRef(false)
  const counter = useRef(0)
  const tRef = useRef(t)
  const paint = useRef<() => void>(() => {})

  const cityVectors = useMemo(() => cities.map((c) => unit(c.lat, c.lon)), [cities])
  const routes = useMemo(() => cityVectors.map((v) => route(v, cityVectors[HQ])), [cityVectors])
  const dots = useMemo(() => globeDots().map((d) => ({ v: unit(d.lat, d.lon), land: d.land })), [])

  const live = mode === 'live'
  const now = live ? LIVE_MINUTE : t
  const seen = useMemo(() => (live ? payments : payments.filter((p) => p.minute <= now)), [payments, live, now])
  const all = live ? extra : []
  const revenue = seen.reduce((n, p) => n + p.amount, 0) + all.reduce((n, p) => n + p.amount, 0)
  const count = seen.length + all.length
  const byCity = cities.map(() => 0)
  for (const p of seen) byCity[p.city] += p.amount
  for (const p of all) byCity[p.city] += p.amount
  const ranked = byCity.map((v, i) => ({ i, v })).filter((x) => x.i !== HQ).sort((a, b) => b.v - a.v)
  const top = ranked.slice(0, 5)
  if (selected !== null && selected !== HQ && !top.some((x) => x.i === selected)) top[4] = ranked.find((x) => x.i === selected)!
  const leader = Math.max(1, top[0]?.v ?? 1)
  const latest = [...seen.slice(-3), ...all.slice(-3)].slice(-3).reverse()

  const buckets = useMemo(() => {
    const sums = Array.from({ length: BUCKETS }, () => 0)
    for (const p of payments) sums[Math.min(BUCKETS - 1, Math.floor(p.minute / BUCKET))] += p.amount
    const max = Math.max(1, ...sums)
    return sums.map((v) => v / max)
  }, [payments])

  // Everything the canvas needs, read by the draw loop.
  const scene = useRef({ mode, now, extra, selected, hover, payments })
  scene.current = { mode, now, extra, selected, hover, payments }

  paint.current = () => {
    frame.current = 0
    const node = canvas.current
    const ctx = node?.getContext('2d')
    if (!node || !ctx) return
    const size = node.clientWidth
    if (!size) return
    const ratio = window.devicePixelRatio || 1
    if (node.width !== Math.round(size * ratio)) { node.width = Math.round(size * ratio); node.height = Math.round(size * ratio) }
    const style = getComputedStyle(node)
    const colour = { accent: style.color, land: style.borderTopColor, ocean: style.borderBottomColor, ink: style.borderLeftColor, face: style.borderRightColor }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, size, size)
    let busy = false
    const stamp = performance.now()
    if (!drag.current.on && (Math.abs(spin.current.x) > 0.02 || Math.abs(spin.current.y) > 0.02)) {
      view.current.lon += spin.current.x
      view.current.lat = clamp(view.current.lat + spin.current.y, -65, 65)
      spin.current.x *= 0.92
      spin.current.y *= 0.92
      busy = true
    }
    const { lon, lat } = view.current
    const c = size / 2
    // Room is left around the sphere for the lifted routes.
    const r = c * 0.86
    ctx.beginPath()
    ctx.arc(c, c, r, 0, Math.PI * 2)
    ctx.fillStyle = colour.face
    ctx.fill()
    ctx.lineWidth = 1
    ctx.strokeStyle = colour.ocean
    ctx.stroke()

    const dotSize = Math.max(0.8, r / 150)
    const bins: [number, number, number][][] = [[], [], [], []]
    for (const d of dots) {
      const [x, y, z] = rotate(d.v, lon, lat)
      if (z <= 0.04) continue
      const bin = d.land ? (z > 0.55 ? 0 : z > 0.25 ? 1 : 2) : 3
      bins[bin].push([c + x * r, c - y * r, d.land ? dotSize * (0.7 + z * 0.3) : dotSize * 0.5])
    }
    bins.forEach((bin, i) => {
      ctx.beginPath()
      for (const [x, y, radius] of bin) { ctx.moveTo(x + radius, y); ctx.arc(x, y, radius, 0, Math.PI * 2) }
      ctx.fillStyle = i === 3 ? colour.ocean : colour.land
      ctx.globalAlpha = [1, 0.75, 0.45, 1][i]
      ctx.fill()
    })
    ctx.globalAlpha = 1

    const project = (v: Vec) => { const [x, y, z] = rotate(v, lon, lat); return { x: c + x * r, y: c - y * r, z, hidden: z < 0 && x * x + y * y < 1 } }
    const current = scene.current
    const arcs: { city: number; progress: number; alpha: number }[] = []
    if (current.mode === 'live') {
      const recent = current.payments.slice(-LIVE_ARCS).map((p) => ({ city: p.city, born: 0 }))
      const merged = [...recent, ...current.extra].slice(-LIVE_ARCS)
      merged.forEach((a, i) => {
        const progress = reduced || !a.born ? 1 : clamp((stamp - a.born) / ARC_DRAW, 0, 1)
        if (progress < 1) busy = true
        arcs.push({ city: a.city, progress, alpha: 0.25 + (0.75 * (i + 1)) / merged.length })
      })
    } else {
      for (const p of current.payments) {
        if (p.minute > current.now) break
        const age = current.now - p.minute
        if (age > ARC_WINDOW) continue
        arcs.push({ city: p.city, progress: reduced ? 1 : clamp(age / 10, 0, 1), alpha: 1 - (age / ARC_WINDOW) * 0.8 })
      }
    }
    // The chosen city always shows its route, whether or not it paid recently.
    if (current.selected !== null) arcs.push({ city: current.selected, progress: 1, alpha: 1 })
    ctx.lineCap = 'round'
    ctx.strokeStyle = colour.accent
    ctx.fillStyle = colour.accent
    for (const arc of arcs.slice(-16)) {
      if (arc.city === HQ) continue
      const dim = current.selected !== null && current.selected !== arc.city ? 0.15 : 1
      ctx.globalAlpha = arc.alpha * dim
      ctx.lineWidth = Math.max(1.4, r / 150)
      const points = routes[arc.city]
      const last = Math.round(arc.progress * (points.length - 1))
      ctx.beginPath()
      let pen = false
      let head: { x: number; y: number; hidden: boolean } | null = null
      for (let i = 0; i <= last; i++) {
        const p = project(points[i])
        head = p
        if (p.hidden) { pen = false; continue }
        if (pen) ctx.lineTo(p.x, p.y)
        else ctx.moveTo(p.x, p.y)
        pen = true
      }
      ctx.stroke()
      if (head && !head.hidden && arc.progress < 1) { ctx.beginPath(); ctx.arc(head.x, head.y, Math.max(2.5, r / 80), 0, Math.PI * 2); ctx.fill() }
    }
    ctx.globalAlpha = 1

    spots.current = cityVectors.map((v) => project(v))
    spots.current.forEach((p, i) => {
      if (p.z <= 0) return
      const big = i === HQ || i === current.selected || i === current.hover
      ctx.beginPath()
      ctx.arc(p.x, p.y, big ? Math.max(5, r / 45) : Math.max(2.5, r / 100), 0, Math.PI * 2)
      ctx.fillStyle = big ? colour.accent : colour.ink
      ctx.fill()
      if (big) { ctx.lineWidth = 2; ctx.strokeStyle = colour.face; ctx.stroke() }
    })

    const place = (el: HTMLElement | null, index: number | null) => {
      if (!el) return
      const p = index === null ? null : spots.current[index]
      el.style.visibility = p && p.z > 0.05 ? 'visible' : 'hidden'
      if (p) el.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px)`
    }
    const focus = current.hover ?? current.selected
    place(tip.current, focus)
    place(hqLabel.current, focus === HQ ? null : HQ)
    if (busy) schedule()
  }

  const schedule = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(() => paint.current())
  }, [])
  useEffect(() => { schedule() })

  useEffect(() => {
    const node = wrap.current
    if (!node) return
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => paint.current())
    ro?.observe(node)
    // Repaint when the theme or accent changes, since the canvas reads computed colours.
    const themes = new MutationObserver(schedule)
    themes.observe(document.documentElement, { attributes: true, subtree: true, attributeFilter: ['data-theme', 'data-accent', 'data-brand', 'class'] })
    const seenObserver = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting))
    seenObserver?.observe(node)
    return () => {
      ro?.disconnect()
      themes.disconnect()
      seenObserver?.disconnect()
      cancelAnimationFrame(frame.current)
      frame.current = 0
      flight.current?.stop()
    }
  }, [schedule])

  const turnTo = useCallback((lat: number, lon: number) => {
    flight.current?.stop()
    spin.current = { x: 0, y: 0 }
    const from = { ...view.current }
    const delta = ((((lon - from.lon) % 360) + 540) % 360) - 180
    const toLat = clamp(lat, -45, 45)
    const set = (p: number) => { view.current = { lon: from.lon + delta * p, lat: from.lat + (toLat - from.lat) * p }; paint.current() }
    if (reduced) return set(1)
    flight.current = animate(0, 1, { ...transitions.chart, onUpdate: set })
  }, [reduced])

  const running = !paused && onScreen
  // Simulated payments while following the latest.
  useInterval(() => {
    const n = ++counter.current
    const rand = seeded(n * 7919)
    let city = pickCity(rand())
    if (city === HQ) city = 1
    const arc = { id: -n, city: city % cities.length, amount: PLAN_PRICES[Math.floor(rand() * PLAN_PRICES.length)], born: performance.now() }
    setExtra((list) => [...list, arc])
  }, livePayments && live && running ? 2200 : null)

  useInterval(() => {
    const arc = extra[extra.length - 1]
    if (!arc || steered.current || selected !== null || hover !== null || drag.current.on) return
    const c = cities[arc.city]
    const h = cities[HQ]
    const mid = unit(c.lat, c.lon).map((v, i) => v + unit(h.lat, h.lon)[i]) as Vec
    turnTo(Math.atan2(mid[1], Math.hypot(mid[0], mid[2])) / RAD, Math.atan2(mid[0], mid[2]) / RAD)
  }, autoRotate && livePayments && live && running && !reduced ? 6600 : null)

  useEffect(() => {
    if (mode !== 'replay' || paused) return
    let raf = 0
    let last = performance.now()
    const tick = (stamp: number) => {
      const next = tRef.current + (Math.max(0, stamp - last) / 1000) * REPLAY_SPEED
      last = stamp
      if (next >= LIVE_MINUTE) {
        tRef.current = LIVE_MINUTE
        setT(LIVE_MINUTE)
        setMode('live')
        setStatus('Replay finished, showing live payments')
        return
      }
      tRef.current = next
      setT(next)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mode, paused])

  const setTime = (value: number) => { tRef.current = value; setT(value) }
  const goLive = () => { setMode('live'); setPaused(false); setTime(LIVE_MINUTE); setStatus('Showing live payments') }
  const replay = () => { setTime(0); setMode('replay'); setPaused(false); setStatus('Replaying the day from midnight') }
  const scrubTo = (value: number) => { setMode('scrub'); setTime(clamp(value, 0, LIVE_MINUTE)) }
  const scrubAt = (clientX: number) => {
    const box = timeline.current?.getBoundingClientRect()
    if (box) scrubTo(((clientX - box.left) / box.width) * DAY_MINUTES)
  }
  const scrubKey = (e: KeyboardEvent) => {
    const at = tRef.current > LIVE_MINUTE || live ? LIVE_MINUTE : tRef.current
    const to = { ArrowLeft: at - BUCKET, ArrowDown: at - BUCKET, ArrowRight: at + BUCKET, ArrowUp: at + BUCKET, PageDown: at - 60, PageUp: at + 60, Home: 0, End: LIVE_MINUTE }[e.key]
    if (to === undefined) return
    e.preventDefault()
    if (to >= LIVE_MINUTE) goLive()
    else scrubTo(to)
  }

  const select = (city: number | null) => {
    setSelected(city)
    steered.current = city !== null
    if (city === null) { setStatus('Showing every city'); turnTo(START_VIEW.lat, START_VIEW.lon); return }
    turnTo(cities[city].lat, cities[city].lon)
    setStatus(`Facing ${cities[city].name}, ${money(byCity[city])} today`)
  }

  const nearest = (e: ReactPointerEvent) => {
    const box = canvas.current!.getBoundingClientRect()
    const x = e.clientX - box.left
    const y = e.clientY - box.top
    let best: number | null = null
    let distance = 18
    spots.current.forEach((p, i) => {
      const d = Math.hypot(p.x - x, p.y - y)
      if (p.z > 0.05 && d < distance) { best = i; distance = d }
    })
    return best as number | null
  }
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    flight.current?.stop()
    spin.current = { x: 0, y: 0 }
    drag.current = { on: true, x: e.clientX, y: e.clientY, moved: 0 }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d.on) { const at = nearest(e); if (at !== hover) setHover(at); return }
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    d.moved += Math.abs(dx) + Math.abs(dy)
    if (d.moved < 4) return
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
    steered.current = true
    setHover(null)
    const per = 130 / Math.max(1, e.currentTarget.clientWidth)
    spin.current = { x: -dx * per, y: dy * per }
    view.current.lon -= dx * per
    view.current.lat = clamp(view.current.lat + dy * per, -65, 65)
    schedule()
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current.on) return
    drag.current.on = false
    if (drag.current.moved < 4) {
      spin.current = { x: 0, y: 0 }
      const at = nearest(e)
      select(at === selected ? null : at)
    } else if (reduced) spin.current = { x: 0, y: 0 }
    schedule()
  }
  const globeKey = (e: KeyboardEvent) => {
    const { lat, lon } = view.current
    if (e.key === 'ArrowLeft') turnTo(lat, lon - 20)
    else if (e.key === 'ArrowRight') turnTo(lat, lon + 20)
    else if (e.key === 'ArrowUp') turnTo(lat + 15, lon)
    else if (e.key === 'ArrowDown') turnTo(lat - 15, lon)
    else if (e.key === 'Escape' || e.key === '0') select(null)
    else return
    e.preventDefault()
    if (e.key.startsWith('Arrow')) steered.current = true
  }

  const tipIndex = hover ?? selected
  const head = Math.min(1, now / DAY_MINUTES)

  return (
    <section ref={root} className={s.root} aria-label={title}>
      <header className={s.head}>
        <h3 className={s.title}>{title}</h3>
        <p className={s.sub}>Sample data, times in UTC. Live payments are simulated.</p>
      </header>

      <BlockState status={dataStatus} onRetry={onRetry} blank={blank} subject="payments" emptyTitle="No payments yet today" emptyDescription="Cities light up as payments arrive.">
      <div className={s.layout}>
        <div className={s.main}>
          <div
            ref={wrap}
            className={s.globe}
            role="group"
            aria-roledescription="globe"
            aria-label={`Payments arriving at ${cities[HQ].name}. ${money(revenue)} today. Drag or use the arrow keys to turn the globe, Escape to reset.`}
            tabIndex={0}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => { drag.current.on = false }}
            onPointerLeave={() => setHover(null)}
            onKeyDown={globeKey}
            data-hover={hover !== null || undefined}
          >
            <canvas ref={canvas} className={s.canvas} aria-hidden="true" />
            <span ref={hqLabel} className={s.pin} aria-hidden="true"><span className={s.hq}>{cities[HQ].name} HQ</span></span>
            <div ref={tip} className={s.pin} aria-hidden="true">
              {tipIndex !== null && (
                <span className={s.tip}>
                  <span className={s.tipName}>{cities[tipIndex].name}</span>
                  <span>{tipIndex === HQ ? 'Headquarters' : `${money(byCity[tipIndex])} today`}</span>
                </span>
              )}
            </div>
          </div>

          <div className={s.controls}>
            <Button type="button" variant="secondary" size="sm" onClick={replay}><RotateCcw size={iconSize.sm} aria-hidden="true" />Replay</Button>
            <Button type="button" variant="ghost" size="sm" iconOnly aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused((p) => !p)}>{paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}</Button>
            <span className={s.clock}>{clock(now)} <span>UTC</span></span>
            <Button type="button" variant={live ? 'soft' : 'ghost'} size="sm" aria-pressed={live} onClick={goLive}><i className={s.beacon} data-on={(live && !paused) || undefined} aria-hidden="true" />Live</Button>
          </div>

          <div
            ref={timeline}
            className={s.timeline}
            role="slider"
            tabIndex={0}
            aria-label="Time of day"
            aria-valuemin={0}
            aria-valuemax={Math.floor(LIVE_MINUTE)}
            aria-valuenow={Math.floor(now)}
            aria-valuetext={`${clock(now)} UTC, ${money(revenue)}`}
            onKeyDown={scrubKey}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrubbing.current = true; scrubAt(e.clientX) }}
            onPointerMove={(e) => { if (scrubbing.current) scrubAt(e.clientX) }}
            onPointerUp={() => { scrubbing.current = false; setStatus(`Showing ${clock(tRef.current)} UTC`) }}
            onPointerCancel={() => { scrubbing.current = false }}
          >
            <span className={s.bars} aria-hidden="true">
              {buckets.map((v, i) => <i key={i} style={{ height: `${Math.max(4, v * 100)}%` }} data-state={i * BUCKET >= LIVE_MINUTE ? 'ahead' : i * BUCKET < now ? 'past' : 'later'} />)}
            </span>
            <span className={s.playhead} style={{ left: `${head * 100}%` }} aria-hidden="true" />
            <span className={s.hours} aria-hidden="true">{[0, 6, 12, 18, 24].map((h) => <span key={h}>{String(h).padStart(2, '0')}:00</span>)}</span>
          </div>
        </div>

        <div className={s.side}>
          <div className={s.total}>
            <span className={s.sub}>{live ? 'Revenue today' : `Revenue by ${clock(now)}`}</span>
            <span className={s.big}>{mode === 'replay' ? money(revenue) : <InlineCounter value={revenue} prefix="$" />}</span>
            <span className={s.sub}>{count.toLocaleString('en-US')} payments</span>
          </div>

          <div className={s.group}>
            <h4 className={s.heading}>Top cities</h4>
            <ul className={s.cities}>
              <GlideHighlight hover="li" className={s.glide} />
              {top.map(({ i, v }) => (
                <motion.li key={i} layout={reduced || mode === 'replay' ? false : 'position'} transition={transitions.layout}>
                  {/* reuse-ok: a ranked row with a share bar; the whole row selects the city. */}
                  <button type="button" className={s.city} aria-pressed={selected === i} onClick={() => select(selected === i ? null : i)}>
                    <span className={s.cityName}>{cities[i].name} <span>{cities[i].code}</span></span>
                    <span className={s.amount}>{money(v)}</span>
                    <span className={s.share} aria-hidden="true"><span style={{ transform: `scaleX(${v / leader})` }} /></span>
                  </button>
                </motion.li>
              ))}
            </ul>
          </div>

          <div className={s.group}>
            <h4 className={s.heading}>Latest payments</h4>
            <ul className={s.feed}>
              <AnimatePresence initial={false} mode="popLayout">
                {latest.map((p) => (
                  <motion.li key={mode === 'replay' ? `slot-${latest.indexOf(p)}` : p.id} layout={reduced || mode === 'replay' ? false : 'position'} initial={reduced || mode === 'replay' ? false : { opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: transitions.instant }} transition={reduced || mode === 'replay' ? transitions.instant : transitions.layout}>
                    <span>{cities[p.city].name}</span>
                    <span className={s.amount}>{money(p.amount)}</span>
                  </motion.li>
                ))}
              </AnimatePresence>
              {!latest.length && <li className={s.empty}>No payments yet at this time.</li>}
            </ul>
          </div>
        </div>
      </div>
      </BlockState>
      <span className={s.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
