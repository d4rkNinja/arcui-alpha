'use client'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { Mail, Newspaper, Pause, Play, RotateCcw, Rocket, TriangleAlert, Trophy, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import { Panel } from '../../components/kit/kit'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { cx } from '../../utilities/cx'
import { formatClock, formatCount, formatHour, replayMoments, replayPoints, type ReplayKind, type ReplayMoment, type ReplayPoint } from './traffic-replay-data'
import s from './traffic-replay.module.css'

export type { ReplayKind, ReplayMoment, ReplayPoint }

export interface TrafficReplayProps {
  /** Points in time order: minutes from the start, the replayed value and an optional baseline. */
  data?: ReplayPoint[]
  /** Key moments on the same clock as the points. */
  moments?: ReplayMoment[]
  /** Heading of the block. */
  title?: string
  /** One line under the heading naming what is measured and when. */
  description?: string
  /** Legend name of the replayed line. */
  seriesLabel?: string
  /** Legend name of the comparison line. */
  baselineLabel?: string
  /** Label of the value under the playhead. */
  valueLabel?: string
  /** Formats a time on the replay clock. */
  formatTime?: (minutes: number) => string
  /** Formats the time axis labels. */
  formatTick?: (minutes: number) => string
  /** Formats values in the readout and the tip label. */
  formatValue?: (value: number) => string
  /** Seconds a full replay takes at 1x. */
  duration?: number
  /** Starting playback speed. */
  defaultSpeed?: 0.5 | 1 | 2 | 4
  /** Where the playhead rests before the first play. */
  defaultPosition?: 'start' | 'end'
  /** Plays from the start the first time the block is in view. Ignored with reduced motion. */
  autoPlay?: boolean
  /** Called when playback passes a moment. */
  onMomentReached?: (moment: ReplayMoment) => void
  /** Class on the root element. */
  className?: string
}

const icons: Record<ReplayKind, LucideIcon> = { launch: Rocket, press: Newspaper, email: Mail, incident: TriangleAlert, milestone: Trophy }
const PAD = { l: 40, r: 22, t: 46, b: 34 }
const MAX = 8000
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const windowOf = (m: ReplayMoment) => (m.kind === 'incident' ? 20 : 60)

function Tick({ x, label, head }: { x: number; label: string; head: MotionValue<number> }) {
  const opacity = useTransform(head, (hx) => (Math.abs(hx - x) < 44 ? 0 : 1))
  return <motion.text x={x} textAnchor="middle" className={s.tickText} style={{ opacity }}>{label}</motion.text>
}

/** Replay a day of traffic with a playhead, speed control, a scrubber and key moments annotated as the playhead passes them. */
export function TrafficReplay({
  data = replayPoints, moments = replayMoments, title = 'Launch day',
  description = 'People on site every five minutes on Tuesday 8 September 2026, Pacific time. Sample data.',
  seriesLabel = 'Launch day', baselineLabel = 'Typical Tuesday', valueLabel = 'On site',
  formatTime = formatClock, formatTick = formatHour, formatValue = formatCount,
  duration = 16, defaultSpeed = 1, defaultPosition = 'end', autoPlay = false, onMomentReached, className,
}: TrafficReplayProps) {
  const reduced = useReducedMotion()
  const end = data[data.length - 1].time
  const step = data.length > 1 ? data[1].time - data[0].time : 1
  const hasBase = data.every((p) => p.baseline !== undefined)

  const pos = useMotionValue(defaultPosition === 'end' ? end : 0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(String(defaultSpeed))
  const [prog, setProg] = useState(() => {
    const p = defaultPosition === 'end' ? end : 0
    return { r: moments.filter((m) => m.time <= p).length, v: moments.filter((m) => m.time + windowOf(m) <= p).length }
  })
  const [note, setNote] = useState('')
  const [width, setWidth] = useState(560)
  const box = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const anim = useRef<ReturnType<typeof animate> | null>(null)
  const dragging = useRef(false)
  const playingRef = useRef(false)
  const lastReached = useRef(prog.r)
  playingRef.current = playing

  useEffect(() => {
    const node = box.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const narrow = width < 560
  const height = narrow ? 300 : 340
  const pw = width - PAD.l - PAD.r
  const ph = height - PAD.t - PAD.b
  const X = (t: number) => PAD.l + (t / end) * pw
  const Y = (v: number) => PAD.t + ph * (1 - v / MAX)

  const index = (p: number) => clamp(Math.floor(p / step + 1e-6), 0, data.length - 1)
  const valueAt = (p: number) => {
    const i = index(p)
    const a = data[i], b = data[Math.min(data.length - 1, i + 1)]
    return b.time === a.time ? a.value : a.value + ((b.value - a.value) * (p - a.time)) / (b.time - a.time)
  }
  const peaks = useMemo(() => {
    let best = 0
    return data.map((pt, i) => { if (pt.value > data[best].value) best = i; return best })
  }, [data])

  const describe = (p: number) => `${formatTime(data[index(p)].time)}, ${formatValue(data[index(p)].value)} ${valueLabel.toLowerCase()}`
  const [rest, setRest] = useState(() => describe(pos.get()))

  // Everything that changes every frame is written from the motion value, so React does not render per frame.
  const clockText = useTransform(pos, (p) => formatTime(data[index(p)].time))
  const valueText = useTransform(pos, (p) => formatValue(data[index(p)].value))
  const ratioText = useTransform(pos, (p) => { const b = data[index(p)].baseline; return b ? `${(data[index(p)].value / b).toFixed(1)}\u00d7` : '' })
  const peakText = useTransform(pos, (p) => { const k = data[peaks[index(p)]]; return `${formatValue(k.value)} at ${formatTime(k.time)}` })
  const headX = useTransform(pos, (p) => X(p))
  const headY = useTransform(pos, (p) => Y(valueAt(p)))
  const clockX = useTransform(headX, (x) => clamp(x, PAD.l + 30, width - 30))
  const shape = (p: number) => {
    const i = index(p)
    const pts = data.slice(0, i + 1).map((pt) => `${X(pt.time).toFixed(1)} ${Y(pt.value).toFixed(1)}`)
    if (data[i].time < p) pts.push(`${X(p).toFixed(1)} ${Y(valueAt(p)).toFixed(1)}`)
    return { line: `M${pts.join('L')}`, endX: X(Math.max(p, data[i].time)) }
  }
  const lineD = useTransform(pos, (p) => shape(p).line)
  const areaD = useTransform(pos, (p) => {
    const r = shape(p)
    const floor = (PAD.t + ph).toFixed(1)
    return `${r.line}L${r.endX.toFixed(1)} ${floor}L${PAD.l} ${floor}Z`
  })
  const scrubX = useTransform(pos, (p) => `${(p / end) * 100}%`)
  const scrubScale = useTransform(pos, (p) => p / end)
  const tipX = useTransform([headX, headY], (v: number[]) => v[0] - 10)
  const tipY = useTransform(headY, (y) => y - 2)

  useMotionValueEvent(pos, 'change', (p) => {
    const r = moments.filter((m) => m.time <= p).length
    const v = moments.filter((m) => m.time + windowOf(m) <= p).length
    setProg((old) => (old.r === r && old.v === v ? old : { r, v }))
    if (r > lastReached.current && playingRef.current) {
      const m = moments[r - 1]
      onMomentReached?.(m)
      setNote(`${formatTime(m.time)}. ${m.title}.`)
    }
    lastReached.current = r
  })

  const stop = () => { anim.current?.stop(); anim.current = null }
  const finish = () => {
    anim.current = null
    setPlaying(false)
    setRest(describe(end))
    const k = data[peaks[data.length - 1]]
    setNote(`Replay finished. Peak ${formatValue(k.value)} at ${formatTime(k.time)}.`)
  }
  const play = (rate = Number(speed)) => {
    stop()
    const remaining = Math.max(0, end - pos.get())
    if (remaining === 0) return finish()
    setPlaying(true)
    anim.current = animate(pos, end, { duration: (remaining / end) * duration / rate, ease: 'linear', onComplete: finish })
  }
  const pause = () => {
    stop()
    setPlaying(false)
    setRest(describe(pos.get()))
    setNote(`Paused at ${describe(pos.get())}`)
  }
  const jump = (to: number) => {
    const resume = playingRef.current
    stop()
    if (reduced) { pos.set(to); setRest(describe(to)); if (resume) play(); return }
    anim.current = animate(pos, to, { ...spring.smooth, onComplete: () => { anim.current = null; setRest(describe(to)); if (resume) play() } })
  }
  const toggle = () => {
    if (playing) return pause()
    if (pos.get() >= end - 0.01) {
      stop()
      setPlaying(true)
      const start = () => play()
      if (reduced) { pos.set(0); start() } else anim.current = animate(pos, 0, { ...spring.smooth, onComplete: start })
      return
    }
    play()
  }
  const changeSpeed = (v: string) => { setSpeed(v); if (playing) play(Number(v)) }

  useEffect(() => () => { anim.current?.stop() }, [])
  const playRef = useRef(play)
  playRef.current = play
  const view = useRef<HTMLDivElement>(null)
  const seen = useInView(view, { amount: 0.4, once: true })
  useEffect(() => {
    if (autoPlay && seen && !reduced) { pos.set(0); playRef.current() }
  }, [autoPlay, seen, reduced, pos])

  const frac = (event: PointerEvent<HTMLDivElement>) => {
    const r = track.current?.getBoundingClientRect()
    return r && r.width ? clamp((event.clientX - r.left) / r.width, 0, 1) : 0
  }
  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragging.current = true
    const to = frac(event) * end
    stop()
    setPlaying(false)
    if (reduced) pos.set(to)
    else anim.current = animate(pos, to, spring.smooth)
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragging.current) return
    stop()
    pos.set(frac(event) * end)
  }
  const onUp = () => {
    if (!dragging.current) return
    dragging.current = false
    stop()
    const to = Math.round(pos.get() / step) * step
    if (reduced) pos.set(to); else anim.current = animate(pos, to, spring.smooth)
    setRest(describe(to))
  }
  const onKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const p = pos.get()
    const big = event.shiftKey ? 60 : step
    if (event.key === ' ' || event.key === 'Enter' || event.key.toLowerCase() === 'k') { event.preventDefault(); toggle(); return }
    const moves: Record<string, number> = { ArrowLeft: p - big, ArrowRight: p + big, PageUp: p + 60, PageDown: p - 60, Home: 0, End: end }
    if (!(event.key in moves)) return
    event.preventDefault()
    stop()
    setPlaying(false)
    const next = clamp(Math.round(moves[event.key] / step) * step, 0, end)
    pos.set(next)
    setRest(describe(next))
  }

  const active = prog.r - 1
  const atEnd = !playing && pos.get() >= end - 0.01
  const yTicks = [0, 2000, 4000, 6000, 8000]
  const xTicks: number[] = []
  for (let t = 180; t < end; t += 180) xTicks.push(t)
  const baseD = hasBase ? `M${data.map((pt) => `${X(pt.time).toFixed(1)} ${Y(pt.baseline ?? 0).toFixed(1)}`).join('L')}` : ''
  const label = playing ? 'Pause replay' : atEnd ? 'Replay from the start' : 'Play replay'
  const caption = playing ? 'Pause' : atEnd ? 'Replay' : 'Play'

  return (
    <Panel className={cx(s.root, className)} title={title} description={description || undefined}>
      <dl className={s.readout}>
        <div><dt>Time</dt><dd><motion.span>{clockText}</motion.span></dd></div>
        <div><dt>{valueLabel}</dt><dd className={s.accent}><motion.span>{valueText}</motion.span></dd></div>
        {hasBase && <div><dt>Versus {baselineLabel.charAt(0).toLowerCase() + baselineLabel.slice(1)}</dt><dd><motion.span>{ratioText}</motion.span></dd></div>}
        <div className={s.peak}><dt>Peak so far</dt><dd><motion.span>{peakText}</motion.span></dd></div>
      </dl>

      <div ref={view} className={s.stage}>
        <div className={s.keys} aria-hidden="true">
          <span><i className={s.kLine} />{seriesLabel}</span>
          {hasBase && <span><i className={s.kDash} />{baselineLabel}</span>}
        </div>
        <div ref={box} className={s.chart} style={{ height }}>
          <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
            {yTicks.map((v) => (
              <g key={v}>
                <line x1={PAD.l} x2={width - PAD.r} y1={Y(v)} y2={Y(v)} className={s.grid} />
                <text x={PAD.l - 10} y={Y(v)} dy="0.32em" textAnchor="end" className={s.tickText}>{v ? `${v / 1000}k` : '0'}</text>
              </g>
            ))}
            {xTicks.map((t) => <g key={t} transform={`translate(0 ${PAD.t + ph + 20})`}><Tick x={X(t)} label={formatTick(t)} head={headX} /></g>)}
            {hasBase && <path d={baseD} className={s.base} />}
            <motion.path d={areaD} className={s.area} />
            <motion.path d={lineD} className={s.line} />
            {moments.map((m, i) => {
              const on = i < prog.r
              const x = X(m.time), y = Y(valueAt(m.time))
              return (
                <g key={m.id} className={s.moment} data-on={on ? '' : undefined} data-active={i === active ? '' : undefined} data-incident={m.kind === 'incident' ? '' : undefined}>
                  <line x1={x} x2={x} y1={i === active ? PAD.t - 6 : y} y2={PAD.t + ph} className={s.stem} />
                  <circle cx={x} cy={y} r={5} className={s.marker} />
                </g>
              )
            })}
            <motion.line x1={headX} x2={headX} y1={PAD.t - 6} y2={PAD.t + ph} className={s.playhead} />
            <motion.g style={{ x: clockX }}>
              <rect x={-31} y={PAD.t + ph + 8} width={62} height={22} rx={11} className={s.pill} />
              <motion.text x={0} y={PAD.t + ph + 23} textAnchor="middle" className={s.pillText}>{clockText}</motion.text>
            </motion.g>
            <motion.g style={{ x: tipX, y: tipY }}>
              <rect x={-44} y={-11} width={44} height={22} rx={11} className={s.pill} />
              <motion.text x={-22} y={4} textAnchor="middle" className={s.pillText}>{valueText}</motion.text>
            </motion.g>
            <motion.circle cx={headX} cy={headY} r={4} className={s.head} />
          </svg>
          {active >= 0 && (
            <div className={s.callout} key={moments[active].id} style={{ transform: `translateX(${clamp(X(moments[active].time), PAD.l + 60, width - 70)}px) translateX(-50%)` }} data-incident={moments[active].kind === 'incident' ? '' : undefined}>
              <strong>{moments[active].title}</strong>
              <span>{formatTime(moments[active].time)}</span>
            </div>
          )}
        </div>
      </div>

      <div className={s.controls}>
        <Button onClick={toggle} aria-label={label} className={s.play}>
          {playing ? <Pause size={16} aria-hidden="true" /> : atEnd ? <RotateCcw size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
          {caption}
        </Button>
        <div className={s.scrub}>
          <div
            ref={track}
            className={s.rail}
            role="slider"
            tabIndex={0}
            aria-label="Time of day"
            aria-valuemin={0}
            aria-valuemax={end}
            aria-valuenow={data[index(pos.get())].time}
            aria-valuetext={rest}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={onUp}
            onKeyDown={onKeys}
          >
            <span className={s.railBar} />
            <motion.span className={s.railFill} style={{ scaleX: scrubScale }} />
            {moments.map((m) => <span key={m.id} className={s.tick} data-incident={m.kind === 'incident' ? '' : undefined} style={{ left: `${(m.time / end) * 100}%` }} />)}
            <span className={s.thumbClip}><motion.span className={s.thumbWrap} style={{ x: scrubX }}><span className={s.thumb} /></motion.span></span>
          </div>
        </div>
        <div className={s.speed}>
          <SegmentedControl label="Speed" value={speed} onValueChange={changeSpeed} options={[{ value: '0.5', label: '0.5\u00d7' }, { value: '1', label: '1\u00d7' }, { value: '2', label: '2\u00d7' }, { value: '4', label: '4\u00d7' }]} />
        </div>
      </div>

      <section className={s.moments} aria-label="Key moments">
        <h4 className={s.momentsTitle}>Key moments</h4>
        <ol className={s.list}>
          {moments.map((m, i) => {
            const Icon = icons[m.kind]
            const revealed = i < prog.v
            return (
              <li key={m.id}>
                <button type="button" className={s.item} aria-current={i === active ? 'true' : undefined} data-incident={m.kind === 'incident' ? '' : undefined} onClick={() => jump(m.time)}>
                  <Icon size={16} aria-hidden="true" className={s.icon} />
                  <span className={s.itemTitle}>{m.title}</span>
                  <span className={s.itemTime}>{formatTime(m.time)}</span>
                  {m.detail && <span className={s.itemDetail}>{m.detail}</span>}
                  {m.effect && <span className={s.effect} data-on={revealed ? '' : undefined} aria-hidden={revealed ? undefined : true}>{m.effect}</span>}
                </button>
              </li>
            )
          })}
        </ol>
      </section>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </Panel>
  )
}
