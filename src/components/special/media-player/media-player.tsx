'use client'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { ChevronDown, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { clamp, cx, seeded } from '../../../utilities/cx'
import { nowPlayingArt } from './media-player-art'
import css from './media-player.module.css'

export type Track = {
  id: string
  title: string
  artist: string
  /** Length in seconds. */
  seconds: number
  /** Cover image URL. */
  artwork: string
  /** Alt text for the cover. Decorative when omitted. */
  artworkAlt?: string
}

const sample: Track[] = [
  { id: 'undertow', title: 'Undertow', artist: 'Hollis Reed', seconds: 214, artwork: nowPlayingArt.undertow },
  { id: 'low-tide', title: 'Low tide', artist: 'Sample Ensemble', seconds: 187, artwork: nowPlayingArt.lowTide },
  { id: 'paper-lanterns', title: 'Paper lanterns', artist: 'Demo Trio', seconds: 242, artwork: nowPlayingArt.paperLanterns },
]

const BARS = 54
const rand = seeded(7)
const heights = Array.from({ length: BARS }, (_, i) => {
  const envelope = 0.4 + 0.6 * Math.sin(Math.PI * (0.06 + (0.88 * i) / (BARS - 1)))
  return Math.round((0.3 + 0.7 * rand()) * envelope * 100) / 100
})

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Three level bars that dance while a track plays and rest while paused. */
export function NowPlayingLevels({ playing, className }: {
  /** Bars move only while true. */
  playing: boolean
  /** Extra class on the bars. */
  className?: string
}) {
  return (
    <span className={cx(css.levels, playing && css.levelsOn, className)} aria-hidden="true">
      <span /><span /><span />
    </span>
  )
}

/** A compact player that grows from a mini bar into a full player, with a waveform scrubber. Demo transport: no audio is bundled. */
export function MediaPlayer({
  tracks = sample,
  index,
  defaultIndex = 0,
  onIndexChange,
  playing,
  defaultPlaying = false,
  onPlayingChange,
  currentTime,
  onSeek,
  defaultExpanded = true,
  label = 'Now playing',
  className,
}: {
  /** The queue. */
  tracks?: Track[]
  /** Controlled position in the queue. */
  index?: number
  /** Initial position when uncontrolled. */
  defaultIndex?: number
  /** Called when the track changes by skip or when a track ends. The queue wraps at both ends. */
  onIndexChange?: (index: number) => void
  /** Controlled playback state. */
  playing?: boolean
  /** Initial playback state when uncontrolled. */
  defaultPlaying?: boolean
  /** Called on play and pause. */
  onPlayingChange?: (playing: boolean) => void
  /** Position in seconds from real audio. Ignored while the waveform is being dragged. */
  currentTime?: number
  /** Called with the new position in seconds when a seek ends, and when Previous restarts the track. */
  onSeek?: (seconds: number) => void
  /** Start as the full player rather than the mini bar. */
  defaultExpanded?: boolean
  /** Accessible name of the player section. */
  label?: string
  /** Extra class on the root. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const [innerIndex, setInnerIndex] = useState(defaultIndex)
  const [innerPlaying, setInnerPlaying] = useState(defaultPlaying)
  const [time, setTime] = useState(0)
  const [scrub, setScrub] = useState<number | null>(null)
  const [open, setOpen] = useState(defaultExpanded)
  const [dir, setDir] = useState(1)
  const i = clamp(index ?? innerIndex, 0, Math.max(0, tracks.length - 1))
  const isPlaying = playing ?? innerPlaying
  const track = tracks[i] ?? tracks[0]
  const mini = useRef<HTMLDivElement>(null)
  const collapse = useRef<HTMLButtonElement>(null)
  const wave = useRef<HTMLDivElement>(null)
  const mounted = useRef(false)
  const dragged = useRef(false)

  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    if (open) collapse.current?.focus()
    else mini.current?.focus()
  }, [open])
  useEffect(() => {
    if (currentTime !== undefined && scrub === null) setTime(currentTime)
  }, [currentTime, scrub])

  const goTo = (next: number, d: number) => {
    setDir(d)
    setTime(0)
    if (index === undefined) setInnerIndex(next)
    onIndexChange?.(next)
  }
  const skip = (d: number) => goTo((i + d + tracks.length) % tracks.length, d)
  useInterval(() => {
    if (!track) return
    if (time + 0.1 >= track.seconds) skip(1)
    else setTime((t) => t + 0.1)
  }, isPlaying && currentTime === undefined ? 100 : null)

  if (!track) return null
  const shown = scrub ?? time
  const setPlay = (v: boolean) => { if (playing === undefined) setInnerPlaying(v); onPlayingChange?.(v) }
  const seek = (s: number) => { const v = clamp(s, 0, track.seconds); setTime(v); onSeek?.(v) }
  const previous = () => { if (time > 3) seek(0); else skip(-1) }

  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return clamp((e.clientX - r.left) / r.width, 0, 1) * track.seconds
  }
  const onWaveKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key]
    if (step !== undefined) { e.preventDefault(); seek(time + step) }
    else if (e.key === 'Home') { e.preventDefault(); seek(0) }
    else if (e.key === 'End') { e.preventDefault(); seek(track.seconds) }
  }
  const onPullEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 64 || info.velocity.y > 500) setOpen(false)
  }

  const progress = shown / track.seconds
  const shift = reduced ? transitions.instant : transitions.layout
  const toggle = (
    <button type="button" className={css.play} aria-label={isPlaying ? 'Pause' : 'Play'} onClick={() => setPlay(!isPlaying)}>
      <AnimatePresence initial={false} mode="wait">
        <motion.span key={isPlaying ? 'pause' : 'play'} className={css.glyph} initial={reduced ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={transitions.instant}>
          {isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} />}
        </motion.span>
      </AnimatePresence>
    </button>
  )

  return (
    <motion.section
      layout
      className={cx(css.shell, open && css.open, className)}
      aria-label={label}
      transition={shift}
      style={{ borderRadius: 'var(--radius-surface)' }}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }}
    >
      <motion.div
        layout
        className={css.art}
        transition={shift}
        style={{ borderRadius: 'var(--radius-control)', touchAction: open ? 'none' : undefined }}
        drag={open ? 'y' : false}
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={{ top: 0, bottom: 0.5 }}
        dragSnapToOrigin
        onPointerDown={() => { dragged.current = false }}
        onDragStart={() => { dragged.current = true }}
        onDragEnd={onPullEnd}
        {...(open ? {} : { ref: mini, role: 'button', tabIndex: 0, 'aria-label': 'Expand player', 'aria-expanded': false, onClick: () => setOpen(true), onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } } })}
      >
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.img
            key={track.id}
            className={css.image}
            src={track.artwork}
            alt={track.artworkAlt ?? ''}
            draggable={false}
            custom={dir}
            variants={{ in: (d: number) => ({ x: reduced ? 0 : `${d * 30}%`, opacity: 0 }), at: { x: 0, opacity: 1 }, out: (d: number) => ({ x: reduced ? 0 : `${d * -30}%`, opacity: 0 }) }}
            initial="in"
            animate="at"
            exit="out"
            transition={shift}
          />
        </AnimatePresence>
        {open && (
          <button ref={collapse} type="button" className={css.collapse} aria-label="Collapse player" aria-expanded onClick={() => { if (!dragged.current) setOpen(false) }}>
            <ChevronDown size={18} aria-hidden="true" />
          </button>
        )}
      </motion.div>

      <motion.div layout="position" className={css.meta} transition={shift}>
        <div className={css.title}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={track.id} className={css.titleText} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>{track.title}</motion.span>
          </AnimatePresence>
        </div>
        <div className={css.artist}>{track.artist}</div>
      </motion.div>

      <AnimatePresence initial={false} mode="popLayout">
        {open ? (
          <motion.div key="full" className={css.full} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: 0.06 }}>
            <motion.div
              ref={wave}
              className={css.wave}
              role="slider"
              tabIndex={0}
              aria-label="Position"
              aria-valuemin={0}
              aria-valuemax={Math.round(track.seconds)}
              aria-valuenow={Math.round(shown)}
              aria-valuetext={`${clock(shown)} of ${clock(track.seconds)}`}
              animate={{ scaleY: scrub !== null && !reduced ? 1.12 : 1 }}
              transition={transitions.press}
              onKeyDown={onWaveKey}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setScrub(at(e)) }}
              onPointerMove={(e) => { if (scrub !== null) setScrub(at(e)) }}
              onPointerUp={(e) => { if (scrub !== null) { seek(at(e)); setScrub(null) } }}
              onPointerCancel={() => setScrub(null)}
            >
              {heights.map((h, k) => (
                <span key={k} className={cx(css.bar, (k + 0.5) / BARS <= progress && css.played)} style={{ height: `${Math.round(h * 100)}%` }} />
              ))}
            </motion.div>
            <div className={css.times} aria-hidden="true">
              <span>{clock(shown)}</span>
              <span>{`−${clock(track.seconds - shown)}`}</span>
            </div>
            <div className={css.controls}>
              <button type="button" className={css.skip} aria-label="Previous track" onClick={previous}><SkipBack size={20} /></button>
              {toggle}
              <button type="button" className={css.skip} aria-label="Next track" onClick={() => skip(1)}><SkipForward size={20} /></button>
            </div>
          </motion.div>
        ) : (
          <motion.div key="mini" className={css.miniActions} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
            <NowPlayingLevels playing={isPlaying} />
            {toggle}
            <button type="button" className={cx(css.skip, css.miniNext)} aria-label="Next track" onClick={() => skip(1)}><SkipForward size={18} /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={css.sr} role="status" aria-live="polite">{`${track.title} by ${track.artist}, ${isPlaying ? 'playing' : 'paused'}`}</span>
    </motion.section>
  )
}
