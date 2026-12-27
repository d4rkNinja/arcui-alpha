'use client'
import { animate, motion, useMotionValue, useSpring } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Maximize2, Minus, Pause, Play, Plus, Radio, RotateCw } from 'lucide-react'
import { transitions } from '../../design-system/motion/presets'
import { iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { clamp, seeded } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import { DAY_MINUTES, GLOBE_CITIES, GLOBE_TX, HQ, LAND, LIVE_MINUTE } from './payments-globe-data'
import { Button } from '../../components/actions/button/button'
import s from './payments-globe.module.css'

export interface PaymentsGlobeProps {
  /** Heading of the panel. */
  title?: string
  /** Let the camera glide to frame the newest route every few seconds while nobody is steering it. Ignored under reduced motion. */
  autoRotate?: boolean
  /** Simulate a new cone batch every moment while the clock follows the latest. Sample data only. */
  livePayments?: boolean
}

type Mode = 'live' | 'replay' | 'scrub'
interface Pulse { id: number; city: number }
interface View { k: number; x: number; y: number }

/** Map units. Longitude runs 0 to 360 and latitude is stretched a little so the map fills a wide frame. */
const W = 360
const H = 200
const MAX_K = 6
const FIT: View = { k: 1, x: 0, y: 0 }
const mapX = (lon: number) => lon + 180
const mapY = (lat: number) => (80 - lat) * 1.35
/** Routes stay on the map this many sample minutes after a batch is logged. */
const ARC_WINDOW = 14
/** Sample minutes the replay covers per second. */
const REPLAY_SPEED = 80
const FOLLOW_MS = 7000
const HOURS = Array.from({ length: 24 }, (_, h) => h)
const TABLE_ROWS = 8

const bound = (v: View): View => {
  const k = clamp(v.k, 1, MAX_K)
  return { k, x: clamp(v.x, W - W * k, 0), y: clamp(v.y, H - H * k, 0) }
}
const centerOn = (px: number, py: number, k: number): View => bound({ k, x: W / 2 - px * k, y: H / 2 - py * k })

const pad = (v: number) => String(v).padStart(2, '0')
const clock = (seconds: number) => {
  const n = Math.max(0, Math.floor(seconds))
  return `${pad(Math.floor(n / 3600) % 24)}:${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}`
}

const LAND_PATH = LAND.map((ring) => `M${ring.map(([lon, lat]) => `${mapX(lon).toFixed(1)} ${mapY(lat).toFixed(1)}`).join('L')}Z`).join('')
const GRID_PATH = [
  ...[-120, -60, 0, 60, 120].map((lon) => `M${mapX(lon)} 0V${H}`),
  ...[60, 30, 0, -30].map((lat) => `M0 ${mapY(lat).toFixed(1)}H${W}`),
].join('')
/** One curved route per district, ending at the seed bank. */
const ROUTES = GLOBE_CITIES.map((c) => {
  const x1 = mapX(c.lon)
  const y1 = mapY(c.lat)
  const x2 = mapX(GLOBE_CITIES[HQ].lon)
  const y2 = mapY(GLOBE_CITIES[HQ].lat)
  const lift = Math.hypot(x2 - x1, y2 - y1) * 0.3
  return `M${x1.toFixed(1)} ${y1.toFixed(1)}Q${((x1 + x2) / 2).toFixed(1)} ${((y1 + y2) / 2 - lift).toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`
})

const hourValues = (() => {
  const v = HOURS.map(() => 0)
  GLOBE_TX.forEach((t) => { v[Math.min(23, Math.floor(t.minute / 60))] += t.amount })
  const max = Math.max(...v)
  return v.map((x, h) => (h * 60 < LIVE_MINUTE ? Math.max(0.06, x / max) : 0))
})()

const kilos = (value: number) => `${Math.round(value).toLocaleString('en-US')} kg`

function Figure({ value, rolling }: { value: number; rolling: boolean }) {
  return rolling ? <InlineCounter value={Math.round(value)} suffix=" kg" /> : <>{kilos(value)}</>
}

/** A flat map where simulated cone batches curve in to one seed bank. Pan and zoom the map, pick a district from the table below it, and step through the day on the hour column beside it. */
export function PaymentsGlobe({ title = 'Cone deliveries today', autoRotate = true, livePayments = true }: PaymentsGlobeProps) {
  const reduced = useReducedMotion()
  const [t, setT] = useState(LIVE_MINUTE)
  const [mode, setMode] = useState<Mode>('live')
  const [paused, setPaused] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [liveSec, setLiveSec] = useState(0)
  const [extra, setExtra] = useState<{ total: number; byCity: number[] }>({ total: 0, byCity: GLOBE_CITIES.map(() => 0) })
  const [status, setStatus] = useState('')
  const [hover, setHover] = useState<number | null>(null)
  const [view, setView] = useState<View>(FIT)
  const [pulses, setPulses] = useState<Pulse[]>([])
  const pulseCount = useRef(0)
  const lastCity = useRef<number | null>(null)
  const userSteered = useRef(false)
  const viewRef = useRef<View>(FIT)
  const glideRef = useRef<{ stop(): void } | null>(null)
  const tRef = useRef(t)
  const mapRef = useRef<HTMLDivElement>(null)
  const hoursRef = useRef<HTMLDivElement>(null)
  const drag = useRef({ on: false, x: 0, y: 0, moved: 0, captured: false })
  const scrubbing = useRef(false)
  const tipX = useMotionValue(0)
  const tipY = useMotionValue(0)
  const sx = useSpring(tipX, { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })
  const sy = useSpring(tipY, { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })

  const setTime = useCallback((value: number) => {
    tRef.current = value
    setT(value)
  }, [])
  const applyView = useCallback((v: View) => {
    viewRef.current = v
    setView(v)
  }, [])
  const glide = useCallback((to: View) => {
    glideRef.current?.stop()
    const from = viewRef.current
    if (reduced) { applyView(to); return }
    glideRef.current = animate(0, 1, {
      ...transitions.layout,
      onUpdate: (p) => applyView(bound({ k: from.k + (to.k - from.k) * p, x: from.x + (to.x - from.x) * p, y: from.y + (to.y - from.y) * p })),
    })
  }, [applyView, reduced])
  useEffect(() => () => glideRef.current?.stop(), [])

  const goLive = useCallback(() => {
    setMode('live')
    setPaused(false)
    setTime(LIVE_MINUTE)
    setStatus('Following batches as they are logged')
  }, [setTime])

  // Live clock and simulated batches.
  useInterval(() => setLiveSec((n) => n + 1), mode === 'live' && !paused && !reduced ? 1000 : null)
  useInterval(() => {
    const n = ++pulseCount.current
    const rand = seeded(n * 7919)
    const city = 1 + Math.floor(rand() * (GLOBE_CITIES.length - 1))
    const amount = Math.round(6 + rand() * 38)
    lastCity.current = city
    setPulses((p) => [...p.slice(-7), { id: n, city }])
    setExtra((e) => ({ total: e.total + amount, byCity: e.byCity.map((v, i) => (i === city ? v + amount : v)) }))
  }, livePayments && mode === 'live' && !paused && !reduced ? 1500 : null)

  // Camera drift: frame the route of the newest batch until the reader steers.
  useInterval(() => {
    const city = lastCity.current
    if (city === null || userSteered.current || selected !== null) return
    const c = GLOBE_CITIES[city]
    const h = GLOBE_CITIES[HQ]
    const x1 = mapX(c.lon), y1 = mapY(c.lat), x2 = mapX(h.lon), y2 = mapY(h.lat)
    const k = clamp(Math.min(W / (Math.abs(x1 - x2) + 70), H / (Math.abs(y1 - y2) + 50)), 1, 2.6)
    glide(centerOn((x1 + x2) / 2, (y1 + y2) / 2, k))
  }, autoRotate && livePayments && mode === 'live' && !paused && !reduced ? FOLLOW_MS : null)

  // Run the day: the clock goes from midnight to now.
  useEffect(() => {
    if (mode !== 'replay' || paused) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const next = tRef.current + ((now - last) / 1000) * REPLAY_SPEED
      last = now
      if (next >= LIVE_MINUTE) {
        setMode('live')
        setTime(LIVE_MINUTE)
        setStatus('Run finished, following batches as they are logged')
        return
      }
      setTime(next)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mode, paused, setTime])

  const startRun = () => {
    setMode('replay')
    setPaused(false)
    setTime(0)
    setStatus('Running the collection day from midnight')
  }

  // Totals at the current time.
  const key = Math.floor(t * 4)
  const totals = useMemo(() => {
    const byCity = GLOBE_CITIES.map(() => 0)
    let total = 0
    for (const tx of GLOBE_TX) {
      if (mode === 'live' ? false : tx.minute > key / 4) break
      byCity[tx.city] += tx.amount
      total += tx.amount
    }
    return { byCity, total }
  }, [key, mode])
  const live = mode === 'live'
  const byCity = totals.byCity.map((v, i) => v + (live ? extra.byCity[i] : 0))
  const revenue = totals.total + (live ? extra.total : 0)
  const top = byCity.map((v, i) => ({ i, v })).sort((a, b) => b.v - a.v).slice(0, TABLE_ROWS)
  const topMax = Math.max(1, ...top.map((x) => x.v))
  const rolling = mode !== 'replay'
  const shown = selected === null ? revenue : byCity[selected]
  const seconds = live ? Math.floor(LIVE_MINUTE * 60) + liveSec : Math.floor(t * 60)
  const now = live ? LIVE_MINUTE : t

  const select = (city: number | null) => {
    setSelected(city)
    glideRef.current?.stop()
    if (city === null) {
      userSteered.current = false
      glide(FIT)
      setStatus('Showing every district again')
      return
    }
    userSteered.current = true
    const c = GLOBE_CITIES[city]
    glide(centerOn(mapX(c.lon), mapY(c.lat), 2.4))
    setStatus(`Focused on ${c.name}`)
  }
  const zoomBy = (factor: number) => {
    userSteered.current = true
    const v = viewRef.current
    const k = clamp(v.k * factor, 1, MAX_K)
    const r = k / v.k
    glide(bound({ k, x: W / 2 - (W / 2 - v.x) * r, y: H / 2 - (H / 2 - v.y) * r }))
  }
  const fit = () => {
    userSteered.current = false
    glide(FIT)
  }

  // Pointer on the map: drag to pan, hover for a tooltip that follows on a spring.
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-ui]')) return
    glideRef.current?.stop()
    drag.current = { on: true, x: e.clientX, y: e.clientY, moved: 0, captured: false }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = mapRef.current?.getBoundingClientRect()
    if (!box) return
    tipX.set(e.clientX - box.left + 14)
    tipY.set(e.clientY - box.top + 14)
    const d = drag.current
    if (!d.on) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.x = e.clientX
    d.y = e.clientY
    d.moved += Math.abs(dx) + Math.abs(dy)
    if (d.moved < 4) return
    if (!d.captured) {
      e.currentTarget.setPointerCapture(e.pointerId)
      d.captured = true
      userSteered.current = true
      setHover(null)
    }
    const v = viewRef.current
    applyView(bound({ k: v.k, x: v.x + (dx * W) / box.width, y: v.y + (dy * H) / box.height }))
  }
  const up = () => { drag.current.on = false }
  const mapKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = 24
    const v = viewRef.current
    if (e.key === 'ArrowLeft') { userSteered.current = true; glide(bound({ ...v, x: v.x + step })) }
    else if (e.key === 'ArrowRight') { userSteered.current = true; glide(bound({ ...v, x: v.x - step })) }
    else if (e.key === 'ArrowUp') { userSteered.current = true; glide(bound({ ...v, y: v.y + step })) }
    else if (e.key === 'ArrowDown') { userSteered.current = true; glide(bound({ ...v, y: v.y - step })) }
    else if (e.key === '+' || e.key === '=') zoomBy(1.5)
    else if (e.key === '-' || e.key === '_') zoomBy(1 / 1.5)
    else if (e.key === '0') fit()
    else if (e.key === 'Escape') select(null)
    else return
    e.preventDefault()
  }

  // Hour column scrubbing.
  const scrubTo = (clientY: number) => {
    const box = hoursRef.current?.getBoundingClientRect()
    if (!box) return
    setMode('scrub')
    setTime(clamp(((clientY - box.top) / box.height) * DAY_MINUTES, 0, LIVE_MINUTE))
  }
  const scrubKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = e.shiftKey ? 60 : 5
    const at = tRef.current
    let next = at
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = at - by
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = at + by
    else if (e.key === 'PageUp') next = at - 60
    else if (e.key === 'PageDown') next = at + 60
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') { e.preventDefault(); goLive(); return }
    else return
    e.preventDefault()
    const to = clamp(next, 0, LIVE_MINUTE)
    setMode('scrub')
    setTime(to)
    setStatus(`Showing the day up to ${clock(to * 60).slice(0, 5)}`)
  }

  // Routes drawn for the current time, plus the batches that just arrived.
  const dim = (city: number) => (selected !== null && selected !== city ? 0.2 : 1)
  const arcs: Array<{ key: string; city: number; prog: number; alpha: number }> = []
  for (const tx of GLOBE_TX) {
    if (tx.minute > now) break
    const age = now - tx.minute
    if (age > ARC_WINDOW || tx.city === HQ) continue
    arcs.push({ key: `b${tx.id}`, city: tx.city, prog: mode === 'replay' && !reduced ? clamp(age / 1.4, 0.05, 1) : 1, alpha: (1 - (age / ARC_WINDOW) * 0.75) * dim(tx.city) })
  }

  const p = clamp(now / DAY_MINUTES, 0, 1)
  const tipCity = hover === null ? null : GLOBE_CITIES[hover]
  const line = 1.2 / view.k
  const heading = selected === null ? 'All districts' : GLOBE_CITIES[selected].name

  return (
    <section className={s.card} data-house="" aria-labelledby="payments-globe-title">
      <header className={s.head}>
        <h3 id="payments-globe-title" className={s.title}>{title}</h3>
        {selected === null ? (
          <p className={s.scope}>Showing all districts</p>
        ) : (
          <Button type="button" variant="ghost" size="sm" className={s.scopeBtn} onClick={() => select(null)}>Show all districts</Button>
        )}
      </header>
      <div className={s.layout}>
        <div
          ref={mapRef}
          className={s.map}
          data-zoomed={view.k > 1.01}
          role="group"
          aria-roledescription="flat map"
          aria-label={`Flat map of cone batches arriving at ${GLOBE_CITIES[HQ].name}. Drag or use the arrow keys to pan once zoomed in, plus and minus zoom, 0 shows the whole map, Escape clears the focused district. ${kilos(revenue)} banked so far today.`}
          tabIndex={0}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={() => setHover(null)}
          onKeyDown={mapKey}
        >
          <svg className={s.svg} viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              <path className={s.grid} d={GRID_PATH} strokeWidth={line * 0.6} />
              <path className={s.land} d={LAND_PATH} strokeWidth={line} />
              {arcs.map((a) => (
                <path key={a.key} className={s.route} d={ROUTES[a.city]} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - a.prog} strokeWidth={line} style={{ opacity: a.alpha }} />
              ))}
              {!reduced && pulses.map((pl) => (
                <path key={pl.id} className={s.pulse} d={ROUTES[pl.city]} pathLength={1} strokeWidth={line * 1.4} />
              ))}
            </g>
          </svg>
          {GLOBE_CITIES.map((c, i) => {
            const px = ((mapX(c.lon) * view.k + view.x) / W) * 100
            const py = ((mapY(c.lat) * view.k + view.y) / H) * 100
            const out = px < -1 || px > 101 || py < -1 || py > 101
            const hq = i === HQ
            return (
              // reuse-ok: map node placed by coordinates on the canvas.
              <button
                key={c.code}
                type="button"
                tabIndex={-1}
                className={s.node}
                data-hq={hq || undefined}
                data-on={selected === i || hover === i || undefined}
                data-dim={selected !== null && selected !== i && !hq ? true : undefined}
                style={{ left: `${px}%`, top: `${py}%`, visibility: out ? 'hidden' : undefined }}
                aria-pressed={selected === i}
                aria-label={`${c.name}, ${kilos(byCity[i])} today`}
                onClick={() => { if (drag.current.moved < 4) select(selected === i ? null : i) }}
                onPointerEnter={() => { if (!drag.current.on) setHover(i) }}
                onPointerLeave={() => setHover(null)}
              >
                <span className={s.dot} aria-hidden="true" />
                {(hq || selected === i) && <span className={s.nodeLabel} aria-hidden="true">{c.name}</span>}
              </button>
            )
          })}
          <div className={s.rail} data-ui role="group" aria-label="Map zoom">
            <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Zoom in" onClick={() => zoomBy(1.5)}><Plus size={iconSize.md} aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Zoom out" onClick={() => zoomBy(1 / 1.5)}><Minus size={iconSize.md} aria-hidden="true" /></Button>
            <Button type="button" variant="ghost" size="sm" iconOnly aria-label="Whole map" onClick={fit}><Maximize2 size={iconSize.md} aria-hidden="true" /></Button>
          </div>
          {tipCity && hover !== null && (
            <motion.div className={s.tip} style={{ x: sx, y: sy }} aria-hidden="true">
              <span className={s.tipName}>{tipCity.name}</span>
              <span className={s.tipValue}>{kilos(byCity[hover])} today</span>
            </motion.div>
          )}
        </div>

        <aside className={s.day} aria-label="Collection day">
          <div className={s.dayHead}>
            <h4 className={s.sub}>Hour by hour</h4>
            <p className={s.stamp}><span className={s.clock}>{clock(seconds)}</span> depot time</p>
          </div>
          <div className={s.controls} role="group" aria-label="Day playback">
            <Button type="button" variant="secondary" size="sm" className={s.btn} aria-pressed={live} onClick={goLive}><Radio size={iconSize.sm} aria-hidden="true" />{reduced ? 'Latest' : 'Follow latest'}</Button>
            {!reduced && (
              <>
                <Button type="button" variant="secondary" size="sm" className={s.btn} onClick={startRun}><RotateCw size={iconSize.sm} className={mode === 'replay' && !paused ? s.spin : undefined} aria-hidden="true" />Run from midnight</Button>
                <Button type="button" variant="secondary" size="sm" className={s.btn} onClick={() => setPaused((x) => !x)}>{paused ? <Play size={iconSize.sm} aria-hidden="true" /> : <Pause size={iconSize.sm} aria-hidden="true" />}{paused ? 'Continue' : 'Hold'}</Button>
              </>
            )}
          </div>
          <div
            ref={hoursRef}
            className={s.hours}
            role="slider"
            tabIndex={0}
            aria-orientation="vertical"
            aria-label="Hour of the collection day"
            aria-valuemin={0}
            aria-valuemax={Math.floor(LIVE_MINUTE)}
            aria-valuenow={Math.floor(now)}
            aria-valuetext={`${clock(now * 60).slice(0, 5)} depot time`}
            onKeyDown={scrubKey}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); scrubbing.current = true; scrubTo(e.clientY) }}
            onPointerMove={(e) => { if (scrubbing.current) scrubTo(e.clientY) }}
            onPointerUp={() => { scrubbing.current = false; setStatus(`Showing the day up to ${clock(tRef.current * 60).slice(0, 5)}`) }}
            onPointerCancel={() => { scrubbing.current = false }}
          >
            <ol className={s.hourList} aria-hidden="true">
              {HOURS.map((h) => (
                <li key={h} data-state={(h + 1) * 60 <= now ? 'done' : h * 60 <= now ? 'now' : 'later'}>
                  <span className={s.hourLabel}>{h % 3 === 0 ? pad(h) : ''}</span>
                  <span className={s.hourBar} style={{ '--w': hourValues[h] } as CSSProperties} />
                </li>
              ))}
            </ol>
            <div className={s.cursor} aria-hidden="true">
              <div className={s.shift} style={{ '--p': p } as CSSProperties}>
                <i className={s.rule} />
                <b className={s.tag}>{clock(now * 60).slice(0, 5)}</b>
              </div>
            </div>
          </div>
        </aside>

        <div className={s.ledger}>
          {/* reuse-ok: live ranking with one selection shared with the map and rows that reorder; SortableDataTable only offers checkbox multi-selection and user sorting. */}
          <table className={s.table}>
            <caption className={s.caption}>Sample batches. Pick a district to bring it into view, pick it again to show all.</caption>
            <thead>
              <tr>
                <th scope="col">District</th>
                <th scope="col" className={s.num}>Weight today</th>
                <th scope="col" className={s.shareCol}>Against the leader</th>
              </tr>
            </thead>
            <tbody>
              {top.map(({ i, v }, rank) => (
                <motion.tr key={i} layout={reduced ? false : 'position'} transition={transitions.layout} data-on={selected === i || undefined}>
                  <td>
                    {/* reuse-ok: text-only district selector filling its cell; Button would centre it and change the row height. */}
                    <button type="button" className={s.pick} aria-pressed={selected === i} onClick={() => select(selected === i ? null : i)}>
                      <span className={s.rank} aria-hidden="true">{rank + 1}</span>
                      <span className={s.pickName}>{GLOBE_CITIES[i].name}</span>
                      <span className={s.code}>{GLOBE_CITIES[i].code}</span>
                    </button>
                  </td>
                  <td className={s.num}><Figure value={v} rolling={rolling} /></td>
                  <td className={s.shareCol}>
                    <span className={s.meter} aria-hidden="true">
                      <motion.span className={s.fill} initial={false} animate={{ scaleX: v / topMax }} transition={reduced ? transitions.instant : transitions.spring} />
                    </span>
                  </td>
                </motion.tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{selected === null ? 'Banked today, all districts' : `Banked today, ${heading}`}</th>
                <td className={s.num}><Figure value={shown} rolling={rolling} /></td>
                <td className={s.shareCol} />
              </tr>
            </tfoot>
          </table>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
