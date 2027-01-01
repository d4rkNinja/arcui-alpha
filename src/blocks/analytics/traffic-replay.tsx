'use client'
import { animate, motion, useInView, useMotionValue, useMotionValueEvent, useTransform, type MotionValue } from 'motion/react'
import { Mail, Newspaper, Pause, Play, Rocket, RotateCcw, TriangleAlert, Trophy, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { iconSize, spring } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { cx } from '../../utilities/cx'
import { formatClock, formatCount, formatHour, replayMoments, replayPoints, type ReplayKind, type ReplayMoment, type ReplayPoint } from './traffic-replay-data'
import { GlideHighlight } from '../../design-system/motion/indicator'
import s from './traffic-replay.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export type { ReplayKind, ReplayMoment, ReplayPoint }

export interface TrafficReplayProps {
  /** Points in time order: minutes from the start, the replayed value and an optional usual value. */
  data?: ReplayPoint[]
  /** Numbered moments, on the same clock as the points. */
  moments?: ReplayMoment[]
  /** Heading of the block. */
  title?: string
  /** One line under the heading naming what is measured and when. */
  description?: string
  /** Legend name of the replayed line. */
  seriesLabel?: string
  /** Legend name of the usual line. */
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
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const icons: Record<ReplayKind, LucideIcon> = { launch: Rocket, press: Newspaper, email: Mail, incident: TriangleAlert, milestone: Trophy }
const PAD = { l: 34, r: 8, t: 46, b: 34 }
/** A round gridline step that splits `most` into about four rows. */
const gridStep = (most: number) => {
  const raw = (most || 1) / 4
  const power = 10 ** Math.floor(Math.log10(raw))
  return [1, 2, 2.5, 5, 10].map((m) => m * power).find((v) => v >= raw) ?? raw
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const windowOf = (m: ReplayMoment) => (m.kind === 'incident' ? 20 : 60)
const axisLabel = (v: number) => (v >= 1000 ? `${v / 1000}k` : String(v))

function Tick({ x, label, head }: { x: number; label: string; head: MotionValue<number> }) {
  const opacity = useTransform(head, (hx) => (Math.abs(hx - x) < 48 ? 0 : 1))
  return <motion.text x={x} textAnchor="middle" className={s.tickText} style={{ opacity }}>{label}</motion.text>
}

/** Replay a day of traffic as a line that draws behind a playhead, with play, scrubber and speed under it and the key moments listed beside it. */
/** Rebuilds when records arrive or go away, so nothing seeded from the placeholder data survives. */
export function TrafficReplay(props: TrafficReplayProps) {
  return <ReplayView key={props.data?.length === 0 ? 'blank' : 'data'} {...props} />
}

function ReplayView({ status = 'ready', onRetry,
  data: input = replayPoints, moments = replayMoments, title = 'Launch day traffic',
  description = 'People on the site every five minutes, Tuesday 15 September 2026. Sample data.',
  seriesLabel = 'Launch day', baselineLabel = 'Typical Tuesday', valueLabel = 'On site',
  formatTime = formatClock, formatTick = formatHour, formatValue = formatCount,
  duration: fullRun = 14, defaultSpeed = 1, defaultPosition = 'end', autoPlay = false, onMomentReached, className,
}: TrafficReplayProps) {
  const blank = input.length === 0
  const data = blank ? replayPoints : input
  const reduced = useReducedMotion()
  const heading = useId()
  const clipId = `${useId().replace(/:/g, '')}-played`
  const end = data[data.length - 1].time
  const step = data.length > 1 ? data[1].time - data[0].time : 1
  const hasBase = data.every((p) => p.baseline !== undefined)
  const grid = useMemo(() => {
    const most = data.reduce((m, p) => Math.max(m, p.value, p.baseline ?? 0), 0)
    const size = gridStep(most)
    return { size, top: Math.max(size, Math.ceil(most / size) * size) }
  }, [data])
  const top = grid.top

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
  const height = narrow ? 260 : 300
  const pw = width - PAD.l - PAD.r
  const ph = height - PAD.t - PAD.b
  const X = (t: number) => PAD.l + (t / end) * pw
  const Y = (v: number) => PAD.t + ph * (1 - v / top)
  const floor = PAD.t + ph

  const index = (p: number) => clamp(Math.floor(p / step + 1e-6), 0, data.length - 1)
  const peaks = useMemo(() => {
    let best = 0
    return data.map((pt, i) => { if (pt.value > data[best].value) best = i; return best })
  }, [data])

  const points = (value: (p: ReplayPoint) => number) => data.map((pt) => `${(PAD.l + (pt.time / end) * pw).toFixed(1)} ${(PAD.t + ph * (1 - value(pt) / top)).toFixed(1)}`).join('L')
  const line = `M${points((p) => p.value)}`
  const area = `${line}L${PAD.l + pw} ${floor}L${PAD.l} ${floor}Z`
  const usualLine = hasBase ? `M${points((p) => p.baseline ?? 0)}` : ''

  const describe = (p: number) => `${formatTime(data[index(p)].time)}, ${formatValue(data[index(p)].value)} ${valueLabel.toLowerCase()}`
  const [rest, setRest] = useState(() => describe(pos.get()))

  // Everything that changes every frame is written from the motion value, so React does not render per frame.
  const clockText = useTransform(pos, (p) => formatTime(data[index(p)].time))
  const valueText = useTransform(pos, (p) => formatValue(data[index(p)].value))
  const shareText = useTransform(pos, (p) => { const b = data[index(p)].baseline; return b ? `${(data[index(p)].value / b).toFixed(1)}\u00d7` : '' })
  const peakText = useTransform(pos, (p) => { const k = data[peaks[index(p)]]; return `${formatValue(k.value)} at ${formatTime(k.time)}` })
  const headX = useTransform(pos, (p) => X(p))
  const headY = useTransform(pos, (p) => Y(data[index(p)].value))
  const clockX = useTransform(headX, (x) => clamp(x, PAD.l + 30, width - 30))
  const playedW = useTransform(headX, (x) => Math.max(0, x - PAD.l + 2))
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
    setNote(`The day has finished. The busiest moment was ${formatValue(k.value)} at ${formatTime(k.time)}.`)
  }
  const play = (rate = Number(speed)) => {
    stop()
    const remaining = Math.max(0, end - pos.get())
    if (remaining === 0) return finish()
    setPlaying(true)
    const secs = (remaining / end) * fullRun / rate
    anim.current = animate(pos, end, { duration: secs, ease: 'linear', onComplete: finish })
  }
  const pause = () => {
    stop()
    setPlaying(false)
    setRest(describe(pos.get()))
    setNote(`Stopped at ${describe(pos.get())}`)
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
  const yTicks: number[] = []
  for (let v = 0; v <= top; v += grid.size) yTicks.push(v)
  const xTicks: number[] = []
  const every = narrow ? 360 : 180
  for (let t = every; t < end; t += every) xTicks.push(t)
  const label = playing ? 'Pause the day' : atEnd ? 'Replay the day' : 'Play the day'
  const caption = playing ? 'Pause' : atEnd ? 'Replay' : 'Play'

  return (
    <section className={cx(s.root, className)} aria-labelledby={heading}>
      <header className={s.head}>
        <h3 id={heading} className={s.title}>{title}</h3>
        {description && <p className={s.desc}>{description}</p>}
      </header>

      <BlockState status={status} onRetry={onRetry} blank={blank} subject="traffic" emptyTitle="No visits recorded" emptyDescription="The replay starts once the first reading arrives.">
      <div className={s.body}>
        <div ref={view} className={s.main}>
          <dl className={s.readout} aria-label="At the playhead">
            <div><dt>Time</dt><dd><motion.span>{clockText}</motion.span></dd></div>
            <div className={s.lead}><dt>{valueLabel}</dt><dd><motion.span>{valueText}</motion.span></dd></div>
            {hasBase && <div><dt>Versus typical</dt><dd><motion.span>{shareText}</motion.span></dd></div>}
            <div><dt>Peak so far</dt><dd><motion.span>{peakText}</motion.span></dd></div>
          </dl>

          <div className={s.keys} aria-hidden="true">
            <span><i className={s.kLine} />{seriesLabel}</span>
            {hasBase && <span><i className={s.kDash} />{baselineLabel}</span>}
          </div>
          <div ref={box} className={s.chart} style={{ height }}>
            <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
              <defs>
                <clipPath id={clipId}><motion.rect x={PAD.l - 2} y={0} height={height} width={playedW} /></clipPath>
              </defs>
              {yTicks.map((v) => (
                <g key={v}>
                  <line x1={PAD.l} x2={width - PAD.r} y1={Y(v)} y2={Y(v)} className={s.grid} />
                  <text x={PAD.l - 10} y={Y(v)} dy="0.32em" textAnchor="end" className={s.tickText}>{axisLabel(v)}</text>
                </g>
              ))}
              {xTicks.map((t) => <g key={t} transform={`translate(0 ${floor + 20})`}><Tick x={X(t)} label={formatTick(t)} head={clockX} /></g>)}
              {hasBase && <path d={usualLine} className={s.usual} />}
              <path d={line} className={s.lineRest} />
              <g clipPath={`url(#${clipId})`}>
                <path d={area} className={s.area} />
                <path d={line} className={s.line} />
              </g>
              {moments.map((m, i) => {
                const on = i < prog.r
                const x = X(m.time)
                return (
                  <g key={m.id} className={s.moment} data-on={on ? '' : undefined} data-active={i === active ? '' : undefined} data-incident={m.kind === 'incident' ? '' : undefined}>
                    <line x1={x} x2={x} y1={PAD.t - 18} y2={floor} className={s.stem} />
                    <circle cx={x} cy={PAD.t - 26} r={narrow ? 6 : 8} className={s.flag} />
                    <text x={x} y={PAD.t - 26} dy="0.34em" textAnchor="middle" className={s.flagText}>{i + 1}</text>
                  </g>
                )
              })}
              <motion.line x1={headX} x2={headX} y1={PAD.t - 6} y2={floor} className={s.playhead} />
              <motion.g style={{ x: clockX }}>
                <rect x={-31} y={floor + 8} width={62} height={22} rx={4} className={s.pill} />
                <motion.text x={0} y={floor + 23} textAnchor="middle" className={s.pillText}>{clockText}</motion.text>
              </motion.g>
              <motion.g style={{ x: tipX, y: tipY }}>
                <rect x={-66} y={-11} width={66} height={22} rx={4} className={s.pill} />
                <motion.text x={-33} y={4} textAnchor="middle" className={s.pillText}>{valueText}</motion.text>
              </motion.g>
              <motion.circle cx={headX} cy={headY} r={4} className={s.dot} />
            </svg>
          </div>

          <p className={s.now} data-incident={active >= 0 && moments[active].kind === 'incident' ? '' : undefined}>
            {active >= 0
              ? <span key={moments[active].id} className={s.nowText}><strong>{active + 1}. {moments[active].title}</strong> at {formatTime(moments[active].time)}</span>
              : <span>Before the first moment</span>}
          </p>

          <div className={s.transport}>
            <Button onClick={toggle} aria-label={label} className={s.play}>
              {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : atEnd ? <RotateCcw size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
              {caption}
            </Button>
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
              {moments.map((m, i) => <span key={m.id} className={s.tick} data-incident={m.kind === 'incident' ? '' : undefined} style={{ left: `${(m.time / end) * 100}%` }}><i>{i + 1}</i></span>)}
              <span className={s.thumbClip}><motion.span className={s.thumbWrap} style={{ x: scrubX }}><span className={s.thumb} /></motion.span></span>
            </div>
            <SegmentedControl label="Speed" value={speed} onValueChange={changeSpeed} options={[{ value: '0.5', label: '0.5\u00d7' }, { value: '1', label: '1\u00d7' }, { value: '2', label: '2\u00d7' }, { value: '4', label: '4\u00d7' }]} />
          </div>
        </div>

        <section className={s.timeline} aria-label="Key moments">
          <h4 className={s.timelineTitle}>Key moments</h4>
          <ol className={s.list}>
            <GlideHighlight hover="[data-glide-row]" className={s.glide} />
            {moments.map((m, i) => {
              const Icon = icons[m.kind]
              const revealed = i < prog.v
              return (
                <li key={m.id} className={s.entry} data-reached={i < prog.r ? '' : undefined}>
                  {/* reuse-ok: the whole timeline moment is one hit area. */}
                  <button type="button" data-glide-row="" className={s.item} aria-current={i === active ? 'true' : undefined} data-incident={m.kind === 'incident' ? '' : undefined} onClick={() => jump(m.time)}>
                    <span className={s.node} aria-hidden="true"><Icon size={iconSize.sm} /></span>
                    <span className={s.itemBody}>
                      <span className={s.itemTitle}><span>{i + 1}. {m.title}</span><span className={s.itemTime}>{formatTime(m.time)}</span></span>
                      {m.detail && <span className={s.itemDetail}>{m.detail}</span>}
                      {m.effect && <span className={s.effect} data-on={revealed ? '' : undefined} aria-hidden={revealed ? undefined : true}>{m.effect}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
        </section>
      </div>
      </BlockState>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}
