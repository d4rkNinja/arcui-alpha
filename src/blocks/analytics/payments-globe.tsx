'use client'
import { motion, useMotionValue, useSpring } from 'motion/react'
import { memo, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { Pause, Play, Radio, RotateCw } from 'lucide-react'
import { transitions } from '../../design-system/motion/presets'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { useInterval } from '../../hooks/use-timers'
import { clamp, money, seeded } from '../../utilities/cx'
import { InlineCounter } from '../../components/kit/kit'
import { DAY_MINUTES, GLOBE_CITIES, GLOBE_TX, HQ, LIVE_MINUTE, globeDots } from './payments-globe-data'
import s from './payments-globe.module.css'

export interface PaymentsGlobeProps {
  /** Heading of the card. */
  title?: string
  /** Let the globe drift slowly while nobody is dragging it. Ignored under reduced motion. */
  autoRotate?: boolean
  /** Simulate a new payment every moment while the clock is live. Sample data only. */
  livePayments?: boolean
}

type Mode = 'live' | 'replay' | 'scrub'
interface Pulse { city: number; born: number }
interface Sim { t: number; mode: Mode; paused: boolean; selected: number | null; reduced: boolean; auto: boolean; pulses: Pulse[]; hover: number | null }
interface View { lon: number; lat: number; dragging: boolean; moved: number; px: number; py: number; target: { lon: number; lat: number } | null }

const RAD = Math.PI / 180
/** Arcs stay on the globe this many sample minutes after the payment. */
const ARC_WINDOW = 14
/** Sample minutes the replay covers per second. */
const REPLAY_SPEED = 80
const LAT_LIMIT = 55
const BUCKETS = 96
const PULSE_DRAW = 900
const PULSE_HOLD = 6000

const project = (lat: number, lon: number, view: { lon: number; lat: number }, r = 1) => {
  const p = lat * RAD, dl = (lon - view.lon) * RAD, p0 = view.lat * RAD, cp = Math.cos(p)
  return {
    x: r * cp * Math.sin(dl),
    y: r * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * cp * Math.cos(dl)),
    z: r * (Math.sin(p0) * Math.sin(p) + Math.cos(p0) * cp * Math.cos(dl)),
  }
}
const unit = (lat: number, lon: number) => [Math.cos(lat * RAD) * Math.cos(lon * RAD), Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD)]
const clock = (seconds: number) => {
  const n = Math.max(0, Math.floor(seconds))
  const p = (v: number) => String(v).padStart(2, '0')
  return `${p(Math.floor(n / 3600) % 24)}:${p(Math.floor(n / 60) % 60)}:${p(n % 60)}`
}
/** Past the latitude limit the drag gets heavier, like a rubber band. */
const soften = (lat: number) => (Math.abs(lat) <= LAT_LIMIT ? lat : Math.sign(lat) * (LAT_LIMIT + (Math.abs(lat) - LAT_LIMIT) * 0.25))

const bucketValues = (() => {
  const v = Array.from({ length: BUCKETS }, () => 0)
  GLOBE_TX.forEach((t) => { v[Math.min(BUCKETS - 1, Math.floor(t.minute / (DAY_MINUTES / BUCKETS)))] += t.amount })
  const max = Math.max(...v)
  return v.map((x, i) => (i * (DAY_MINUTES / BUCKETS) < LIVE_MINUTE ? Math.max(0.16, x / max) : 0))
})()

const Bars = memo(function Bars() {
  return (
    <div className={s.bars} aria-hidden="true">
      {bucketValues.map((h, i) => (h ? <span key={i} className={s.bar} style={{ height: `${h * 100}%` }} /> : <span key={i} />))}
    </div>
  )
})

function Figure({ value, rolling }: { value: number; rolling: boolean }) {
  return rolling ? <InlineCounter value={value} prefix="$" /> : <>{money(value)}</>
}

/** A dotted globe where simulated payments arc home to headquarters, with a replayable day and a scrubbable timeline. */
export function PaymentsGlobe({ title = 'Payments today', autoRotate = true, livePayments = true }: PaymentsGlobeProps) {
  const reduced = useReducedMotion()
  const [t, setT] = useState(LIVE_MINUTE)
  const [mode, setMode] = useState<Mode>('live')
  const [paused, setPaused] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [liveSec, setLiveSec] = useState(0)
  const [extra, setExtra] = useState<{ total: number; byCity: number[] }>({ total: 0, byCity: GLOBE_CITIES.map(() => 0) })
  const [status, setStatus] = useState('')
  const [hover, setHover] = useState<number | null>(null)
  const pulseCount = useRef(0)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)
  const sim = useRef<Sim>({ t, mode, paused, selected, reduced, auto: autoRotate, pulses: [], hover: null })
  const view = useRef<View>({ lon: -63, lat: 25, dragging: false, moved: 0, px: 0, py: 0, target: null })
  const tipX = useMotionValue(0)
  const tipY = useMotionValue(0)
  const sx = useSpring(tipX, { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })
  const sy = useSpring(tipY, { stiffness: spring.responsive.stiffness, damping: spring.responsive.damping })

  useEffect(() => {
    sim.current = { ...sim.current, t, mode, paused, selected, reduced, auto: autoRotate }
  }, [t, mode, paused, selected, reduced, autoRotate])

  const setTime = useCallback((value: number) => {
    sim.current.t = value
    setT(value)
  }, [])
  const goLive = useCallback(() => {
    setMode('live')
    setPaused(false)
    setTime(LIVE_MINUTE)
    setStatus('Showing live payments')
  }, [setTime])

  // Live clock and simulated payments.
  useInterval(() => setLiveSec((n) => n + 1), mode === 'live' && !paused && !reduced ? 1000 : null)
  useInterval(() => {
    const n = ++pulseCount.current
    const rand = seeded(n * 7919)
    const city = 1 + Math.floor(rand() * (GLOBE_CITIES.length - 1))
    const amount = Math.round(90 + rand() * 2300)
    sim.current.pulses = [...sim.current.pulses.slice(-11), { city, born: performance.now() }]
    setExtra((e) => ({ total: e.total + amount, byCity: e.byCity.map((v, i) => (i === city ? v + amount : v)) }))
  }, livePayments && mode === 'live' && !paused && !reduced ? 1500 : null)

  // Replay today: the clock runs from midnight to now.
  useEffect(() => {
    if (mode !== 'replay' || paused) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const next = sim.current.t + ((now - last) / 1000) * REPLAY_SPEED
      last = now
      if (next >= LIVE_MINUTE) {
        setMode('live')
        setTime(LIVE_MINUTE)
        setStatus('Replay finished, showing live payments')
        return
      }
      setTime(next)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [mode, paused, setTime])

  const startReplay = () => {
    setMode('replay')
    setPaused(false)
    setTime(0)
    setStatus('Replaying today')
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
  const top = byCity.map((v, i) => ({ i, v })).sort((a, b) => b.v - a.v).slice(0, 3)
  const rolling = mode !== 'replay'
  const shown = selected === null ? revenue : byCity[selected]
  const seconds = live ? Math.floor(LIVE_MINUTE * 60) + liveSec : Math.floor(t * 60)

  // Canvas loop.
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const dots = globeDots()
    let raf = 0
    let visible = true
    let frame = 0
    let last = performance.now()
    let w = 0
    let h = 0
    let curView = { lon: 0, lat: 0 }
    let ink = { accent: '', land: '', sea: '', text: '', surface: '' }
    const read = () => {
      const probe = (v: string) => { canvas.style.color = v; return getComputedStyle(canvas).color }
      ink = { accent: probe('var(--link-accent)'), land: probe('var(--text-muted)'), sea: probe('var(--border-strong)'), text: probe('var(--foreground)'), surface: probe('var(--surface)') }
      canvas.style.color = ''
    }
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const box = canvas.getBoundingClientRect()
      w = box.width
      h = box.height
      canvas.width = Math.max(1, Math.round(w * dpr))
      canvas.height = Math.max(1, Math.round(h * dpr))
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    read()
    resize()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    ro?.observe(canvas)
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => { visible = e.isIntersecting })
    io?.observe(canvas)

    const arc = (from: number, progress: number, alpha: number, R: number, cx: number, cy: number) => {
      const a = unit(GLOBE_CITIES[from].lat, GLOBE_CITIES[from].lon)
      const b = unit(GLOBE_CITIES[HQ].lat, GLOBE_CITIES[HQ].lon)
      const omega = Math.acos(clamp(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], -1, 1))
      if (omega < 0.02) return
      const steps = 36
      ctx.globalAlpha = alpha
      ctx.beginPath()
      let pen = false
      for (let k = 0; k <= steps * progress; k++) {
        const f = k / steps
        const wa = Math.sin((1 - f) * omega) / Math.sin(omega), wb = Math.sin(f * omega) / Math.sin(omega)
        const v = [a[0] * wa + b[0] * wb, a[1] * wa + b[1] * wb, a[2] * wa + b[2] * wb]
        const lat = Math.asin(clamp(v[2], -1, 1)) / RAD, lon = Math.atan2(v[1], v[0]) / RAD
        const p = project(lat, lon, curView, 1 + 0.12 * Math.sin(Math.PI * f) * Math.min(1, omega / 1.6))
        if (p.z > 0 || p.x * p.x + p.y * p.y > 1) {
          const x = cx + p.x * R, y = cy - p.y * R
          if (pen) ctx.lineTo(x, y)
          else ctx.moveTo(x, y)
          pen = true
        } else pen = false
      }
      ctx.stroke()
    }

    const draw = (now: number) => {
      const st = sim.current
      const v = view.current
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      // View physics: drift, fly-to and the rubber band back from the latitude limit.
      if (!v.dragging) {
        if (v.target) {
          const dl = ((v.target.lon - v.lon + 540) % 360) - 180
          const k = st.reduced ? 1 : 1 - Math.exp(-dt * 6)
          v.lon += dl * k
          v.lat += (v.target.lat - v.lat) * k
          if (Math.abs(dl) < 0.2 && Math.abs(v.target.lat - v.lat) < 0.2) v.target = null
        } else if (st.auto && !st.reduced && !st.paused && st.selected === null && st.hover === null) v.lon -= 3 * dt
        if (Math.abs(v.lat) > LAT_LIMIT - 5) v.lat += (Math.sign(v.lat) * (LAT_LIMIT - 5) - v.lat) * (1 - Math.exp(-dt * 8))
      }
      if (frame++ % 45 === 0) read()
      ctx.clearRect(0, 0, w, h)
      const R = Math.min(w, h) * 0.4
      const cx = w / 2, cy = h / 2
      const cur = { lon: v.lon, lat: soften(v.lat) }
      curView = cur
      // Sphere edge.
      ctx.globalAlpha = 0.5
      ctx.strokeStyle = ink.sea
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(cx, cy, R, 0, Math.PI * 2)
      ctx.stroke()
      // Dots, ocean first.
      const unitSize = R / 190
      for (const land of [false, true]) {
        ctx.globalAlpha = land ? 0.78 : 0.55
        ctx.fillStyle = land ? ink.land : ink.sea
        ctx.beginPath()
        const base = (land ? 1.6 : 0.8) * unitSize
        for (const d of dots) {
          if (d.land !== land) continue
          const p = project(d.lat, d.lon, cur)
          if (p.z <= 0.03) continue
          const x = cx + p.x * R, y = cy - p.y * R, r = base * (0.55 + 0.45 * p.z)
          ctx.moveTo(x + r, y)
          ctx.arc(x, y, r, 0, Math.PI * 2)
        }
        ctx.fill()
      }
      // Arcs to headquarters.
      ctx.strokeStyle = ink.accent
      ctx.lineWidth = 1.5 * Math.max(0.7, unitSize)
      ctx.lineCap = 'round'
      const dim = (city: number) => (st.selected !== null && st.selected !== city ? 0.2 : 1)
      for (const tx of GLOBE_TX) {
        if (tx.minute > st.t) break
        const age = st.t - tx.minute
        if (age > ARC_WINDOW || tx.city === HQ) continue
        const prog = st.mode === 'replay' && !st.reduced ? clamp(age / 1.4, 0.05, 1) : 1
        arc(tx.city, prog, (1 - (age / ARC_WINDOW) * 0.75) * dim(tx.city), R, cx, cy)
      }
      if (st.mode === 'live') {
        st.pulses = st.pulses.filter((p) => now - p.born < PULSE_DRAW + PULSE_HOLD)
        for (const p of st.pulses) {
          const age = now - p.born
          arc(p.city, clamp(age / PULSE_DRAW, 0.05, 1), Math.max(0, 1 - Math.max(0, age - PULSE_DRAW) / PULSE_HOLD) * dim(p.city), R, cx, cy)
        }
      }
      // Cities.
      ctx.globalAlpha = 1
      GLOBE_CITIES.forEach((c, i) => {
        const p = project(c.lat, c.lon, cur)
        if (p.z <= 0.05) return
        const x = cx + p.x * R, y = cy - p.y * R
        const hq = i === HQ
        const active = st.selected === i || st.hover === i
        ctx.globalAlpha = st.selected !== null && st.selected !== i && !hq ? 0.45 : 0.85
        ctx.fillStyle = hq ? ink.accent : ink.text
        ctx.beginPath()
        ctx.arc(x, y, (hq ? 4.5 : active ? 4 : 2.6) * Math.max(0.7, unitSize), 0, Math.PI * 2)
        ctx.fill()
        if (hq || active) {
          const pulse = st.reduced ? 0 : (now % 2400) / 2400
          ctx.globalAlpha = hq ? 0.9 - pulse * 0.7 : 0.9
          ctx.strokeStyle = ink.accent
          ctx.lineWidth = 1.5
          ctx.beginPath()
          ctx.arc(x, y, (hq ? 7 + pulse * 7 : 8) * Math.max(0.7, unitSize), 0, Math.PI * 2)
          ctx.stroke()
          ctx.lineWidth = 1.5 * Math.max(0.7, unitSize)
        }
        if (hq || st.selected === i) {
          ctx.globalAlpha = 1
          ctx.font = `${Math.round(12 * Math.max(0.8, unitSize))}px system-ui, sans-serif`
          ctx.lineWidth = 3
          ctx.strokeStyle = ink.surface
          ctx.strokeText(c.name, x + 10, y + 4)
          ctx.fillStyle = ink.land
          ctx.fillText(c.name, x + 10, y + 4)
          ctx.lineWidth = 1.5
        }
      })
      ctx.globalAlpha = 1
    }
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (!visible || document.hidden) { last = now; return }
      draw(now)
    }
    raf = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(raf)
      ro?.disconnect()
      io?.disconnect()
    }
  }, [])

  // Pointer: drag to spin, click a city to select it, hover for a tooltip that follows on a spring.
  const nearest = (e: { clientX: number; clientY: number }) => {
    const box = canvasRef.current?.getBoundingClientRect()
    if (!box) return null
    const R = Math.min(box.width, box.height) * 0.4
    const view2 = { lon: view.current.lon, lat: soften(view.current.lat) }
    let best = null as number | null
    let bestD = 14
    GLOBE_CITIES.forEach((c, i) => {
      const p = project(c.lat, c.lon, view2)
      if (p.z <= 0.05) return
      const d = Math.hypot(box.left + box.width / 2 + p.x * R - e.clientX, box.top + box.height / 2 - p.y * R - e.clientY)
      if (d < bestD) { best = i; bestD = d }
    })
    return best
  }
  const select = (city: number | null) => {
    setSelected(city)
    if (city === null) { view.current.target = null; setStatus('Selection cleared'); return }
    const c = GLOBE_CITIES[city]
    view.current.target = { lon: c.lon, lat: clamp(c.lat * 0.7, -40, 50) }
    setStatus(`${c.name} selected`)
  }
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    Object.assign(view.current, { dragging: true, moved: 0, px: e.clientX, py: e.clientY, target: null })
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const v = view.current
    const box = stageRef.current?.getBoundingClientRect()
    if (box) { tipX.set(e.clientX - box.left + 14); tipY.set(e.clientY - box.top + 14) }
    if (v.dragging) {
      const dx = e.clientX - v.px, dy = e.clientY - v.py
      v.px = e.clientX
      v.py = e.clientY
      v.moved += Math.abs(dx) + Math.abs(dy)
      v.lon -= dx * 0.4
      v.lat += dy * (Math.abs(v.lat) > LAT_LIMIT ? 0.12 : 0.3)
      v.lat = clamp(v.lat, -85, 85)
      return
    }
    const n = nearest(e)
    sim.current.hover = n
    setHover(n)
  }
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const v = view.current
    v.dragging = false
    if (v.moved < 4) select(nearest(e) === selected ? null : nearest(e))
  }
  const leave = () => { sim.current.hover = null; setHover(null) }
  const stageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const v = view.current
    const step = 12
    if (e.key === 'ArrowLeft') v.lon -= step
    else if (e.key === 'ArrowRight') v.lon += step
    else if (e.key === 'ArrowUp') v.lat = clamp(v.lat + step, -LAT_LIMIT, LAT_LIMIT)
    else if (e.key === 'ArrowDown') v.lat = clamp(v.lat - step, -LAT_LIMIT, LAT_LIMIT)
    else if (e.key === 'Escape') select(null)
    else return
    v.target = null
    e.preventDefault()
  }

  // Timeline scrubbing.
  const scrubTo = (clientX: number) => {
    const box = trackRef.current?.getBoundingClientRect()
    if (!box) return
    setMode('scrub')
    setTime(clamp(((clientX - box.left) / box.width) * DAY_MINUTES, 0, LIVE_MINUTE))
  }
  const scrubKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const by = e.shiftKey ? 60 : 5
    const at = sim.current.t
    let next = at
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = at - by
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = at + by
    else if (e.key === 'PageDown') next = at - 60
    else if (e.key === 'PageUp') next = at + 60
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') { e.preventDefault(); goLive(); return }
    else return
    e.preventDefault()
    setMode('scrub')
    setTime(clamp(next, 0, LIVE_MINUTE))
    setStatus(`Showing ${clock(clamp(next, 0, LIVE_MINUTE) * 60).slice(0, 5)} UTC`)
  }
  const drag = useRef(false)

  const p = clamp((live ? LIVE_MINUTE : t) / DAY_MINUTES, 0, 1)
  const tipCity = hover === null ? null : GLOBE_CITIES[hover]

  return (
    <section className={s.card} aria-labelledby="payments-globe-title">
      <div className={s.head}><h3 id="payments-globe-title" className={s.title}>{title}</h3></div>
      <div
        ref={stageRef}
        className={s.stage}
        role="group"
        aria-roledescription="interactive globe"
        aria-label={`Globe of payments arriving at ${GLOBE_CITIES[HQ].name}. Drag or use the arrow keys to spin it, Escape clears the selected city. ${money(revenue)} so far today.`}
        tabIndex={0}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => { view.current.dragging = false }}
        onPointerLeave={leave}
        onKeyDown={stageKey}
      >
        <canvas ref={canvasRef} className={s.canvas} aria-hidden="true" />
        {tipCity && hover !== null && (
          <motion.div className={s.tip} style={{ x: sx, y: sy }} aria-hidden="true">
            <span className={s.tipName}>{tipCity.name}</span>
            <span className={s.tipValue}>{money(byCity[hover])} today</span>
          </motion.div>
        )}
      </div>
      <div className={s.controls}>
        {!reduced && (
          <>
            <button type="button" className={s.pill} onClick={startReplay}><RotateCw size={14} className={mode === 'replay' && !paused ? s.spin : undefined} aria-hidden="true" />Replay today</button>
            <button type="button" className={`${s.pill} ${s.iconPill}`} aria-label={paused ? 'Resume' : 'Pause'} onClick={() => setPaused((x) => !x)}>{paused ? <Play size={14} aria-hidden="true" /> : <Pause size={14} aria-hidden="true" />}</button>
          </>
        )}
        <span className={s.spacer} />
        <span className={s.clock}>{clock(seconds)} <span>UTC</span></span>
        <button type="button" className={s.pill} aria-pressed={live} onClick={goLive}><Radio size={14} aria-hidden="true" />{reduced && live ? 'Now' : 'Live'}</button>
      </div>
      <div
        ref={trackRef}
        className={s.timeline}
        role="slider"
        tabIndex={0}
        aria-label="Time of day"
        aria-valuemin={0}
        aria-valuemax={Math.floor(LIVE_MINUTE)}
        aria-valuenow={Math.floor(live ? LIVE_MINUTE : t)}
        aria-valuetext={`${clock((live ? LIVE_MINUTE : t) * 60).slice(0, 5)} UTC`}
        onKeyDown={scrubKey}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = true; scrubTo(e.clientX) }}
        onPointerMove={(e) => { if (drag.current) scrubTo(e.clientX) }}
        onPointerUp={() => { drag.current = false; setStatus(`Showing ${clock(sim.current.t * 60).slice(0, 5)} UTC`) }}
        onPointerCancel={() => { drag.current = false }}
      >
        <Bars />
        <div className={s.clip} aria-hidden="true"><div className={s.shift} style={{ '--p': p } as CSSProperties}><div className={s.dim} /></div></div>
        <div className={s.cursor} aria-hidden="true"><div className={s.shift} style={{ '--p': p } as CSSProperties}><i className={s.line} /><i className={s.dot} /></div></div>
      </div>
      <div className={s.body}>
        <div>
          <p className={s.label}>{selected === null ? 'Revenue today' : `${GLOBE_CITIES[selected].name} today`}</p>
          <div className={s.total}><Figure value={shown} rolling={rolling} /></div>
        </div>
        <div>
          <h4 className={s.sub}>Top cities</h4>
          <ul className={s.cities}>
            {top.map(({ i, v }) => (
              <motion.li key={i} layout={reduced ? false : 'position'} transition={transitions.layout}>
                <button type="button" className={s.city} aria-pressed={selected === i} onClick={() => select(selected === i ? null : i)}>
                  <span className={s.cityName}>{GLOBE_CITIES[i].name}</span>
                  <span className={s.code}>{GLOBE_CITIES[i].code}</span>
                  <span className={s.amount}><Figure value={v} rolling={rolling} /></span>
                </button>
              </motion.li>
            ))}
          </ul>
        </div>
      </div>
      <span className={s.srOnly} role="status" aria-live="polite">{status}</span>
    </section>
  )
}
