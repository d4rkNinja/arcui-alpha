'use client'
import { AnimatePresence, motion, type PanInfo } from 'motion/react'
import { ChevronDown, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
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
  { id: 'bean-winter', title: 'Keeping runner beans dry through winter', artist: 'Odalys Pryor', seconds: 214, artwork: nowPlayingArt.beans },
  { id: 'squash-seed', title: 'Cleaning squash seed at the kitchen table', artist: 'Ferran Whitlock', seconds: 187, artwork: nowPlayingArt.squash },
  { id: 'sunflower-heads', title: 'Hanging sunflower heads to cure', artist: 'Mirela Dunmore', seconds: 242, artwork: nowPlayingArt.sunflower },
]

const TICKS = [1, 2, 3, 4, 5, 6, 7]

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Three level bars that move while a talk plays and rest while it is paused. */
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

/** A player for recorded talks. It folds down to a one line strip and opens into a panel with a header band, a cover beside the title and a ruled position track. Demo transport: no audio is bundled. */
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
  label = 'Garden talks',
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
  /** Position in seconds from real audio. Ignored while the track is being scrubbed. */
  currentTime?: number
  /** Called with the new position in seconds when a seek ends, and when Previous restarts the track. */
  onSeek?: (seconds: number) => void
  /** Start as the full player rather than the one line strip. */
  defaultExpanded?: boolean
  /** Accessible name of the player section, also shown in the header band. */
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
  const onTrackKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 }[e.key]
    if (step !== undefined) { e.preventDefault(); seek(time + step) }
    else if (e.key === 'Home') { e.preventDefault(); seek(0) }
    else if (e.key === 'End') { e.preventDefault(); seek(track.seconds) }
  }
  const onPullEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.y > 64 || info.velocity.y > 500) setOpen(false)
  }

  const progress = clamp(shown / track.seconds, 0, 1)
  const shift = reduced ? transitions.instant : transitions.layout
  const toggle = (
    <button type="button" className={css.play} aria-label={isPlaying ? 'Pause' : 'Play'} onClick={() => setPlay(!isPlaying)}>
      <AnimatePresence initial={false} mode="wait">
        <motion.span key={isPlaying ? 'pause' : 'play'} className={css.glyph} initial={reduced ? false : { opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.85 }} transition={transitions.instant}>
          {isPlaying ? <Pause size={iconSize.lg} fill="currentColor" /> : <Play size={iconSize.lg} />}
        </motion.span>
      </AnimatePresence>
    </button>
  )

  return (
    <motion.section
      layout
      data-house
      className={cx(css.shell, open && css.open, className)}
      aria-label={label}
      transition={shift}
      style={{ borderRadius: 'var(--frame-radius)' }}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); setOpen(false) } }}
    >
      {open && (
        <motion.div className={css.band} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={transitions.instant}>
          <span className={css.bandTitle}>{label}</span>
          <button ref={collapse} type="button" className={css.collapse} aria-label="Shrink to mini bar" aria-expanded onClick={() => { if (!dragged.current) setOpen(false) }}>
            <ChevronDown size={iconSize.lg} aria-hidden="true" />
          </button>
        </motion.div>
      )}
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
        {...(open ? {} : { ref: mini, role: 'button', tabIndex: 0, 'aria-label': 'Open full player', 'aria-expanded': false, onClick: () => setOpen(true), onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpen(true) } } })}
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
          <motion.div key="full" className={css.full} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={reduced ? transitions.instant : { ...transitions.enter, delay: stagger.word * 1.5 }}>
            <div
              className={css.track}
              role="slider"
              tabIndex={0}
              aria-label="Playback position"
              aria-valuemin={0}
              aria-valuemax={Math.round(track.seconds)}
              aria-valuenow={Math.round(shown)}
              aria-valuetext={`${clock(shown)} of ${clock(track.seconds)}`}
              onKeyDown={onTrackKey}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setScrub(at(e)) }}
              onPointerMove={(e) => { if (scrub !== null) setScrub(at(e)) }}
              onPointerUp={(e) => { if (scrub !== null) { seek(at(e)); setScrub(null) } }}
              onPointerCancel={() => setScrub(null)}
            >
              <span className={css.rail} aria-hidden="true">
                <span className={css.railFill} style={{ transform: `scaleX(${progress})` }} />
              </span>
              {TICKS.map((t) => <span key={t} className={css.tick} aria-hidden="true" style={{ left: `${(t / (TICKS.length + 1)) * 100}%` }} />)}
              <motion.span className={css.handle} aria-hidden="true" style={{ left: `${progress * 100}%` }} animate={{ scale: scrub !== null && !reduced ? 1.25 : 1 }} transition={transitions.press} />
            </div>
            <div className={css.controls}>
              <button type="button" className={css.skip} aria-label="Back one song" onClick={previous}><SkipBack size={iconSize.lg} /></button>
              {toggle}
              <button type="button" className={css.skip} aria-label="Forward one song" onClick={() => skip(1)}><SkipForward size={iconSize.lg} /></button>
              <span className={css.times} aria-hidden="true">{clock(shown)} of {clock(track.seconds)}</span>
            </div>
          </motion.div>
        ) : (
          <motion.div key="mini" className={css.miniActions} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.instant}>
            <NowPlayingLevels playing={isPlaying} />
            {toggle}
            <button type="button" className={cx(css.skip, css.miniNext)} aria-label="Forward one song" onClick={() => skip(1)}><SkipForward size={iconSize.lg} /></button>
          </motion.div>
        )}
      </AnimatePresence>
      <span className={css.sr} role="status" aria-live="polite">{`${track.title}, ${track.artist}, ${isPlaying ? 'playing' : 'paused'}`}</span>
    </motion.section>
  )
}

/** Preview: a small seed-library archive drives the player. Choosing a talk swaps the cover; the transport can also step the archive selection. */
export function MediaPlayerDemo() {
  const uid = useId()
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)

  return (
    <section className={css.demo} data-house aria-labelledby={`${uid}-title`}>
      <header className={css.demoHead}>
        <div className={css.demoHeading}>
          <h3 id={`${uid}-title`} className={css.demoTitle}>Seed library archive</h3>
          <p className={css.demoSub}>Winter preparation series · {sample.length} talks</p>
        </div>
        <span className={css.demoBadge}>Sample series</span>
      </header>

      <ul className={css.episodes} aria-label="Talks in the winter preparation series">
        {sample.map((track, n) => {
          const current = n === index
          return (
            <li key={track.id}>
              <button
                type="button"
                className={css.episode}
                data-current={current || undefined}
                aria-current={current ? 'true' : undefined}
                aria-label={`${current ? (playing ? 'Pause' : 'Play') : 'Play'} ${track.title}`}
                onClick={() => {
                  if (current) setPlaying((value) => !value)
                  else {
                    setIndex(n)
                    setPlaying(true)
                  }
                }}
              >
                <span className={css.episodeNumber}>{String(n + 1).padStart(2, '0')}</span>
                <span className={css.episodeCopy}>
                  <span className={css.episodeTitle}>{track.title}</span>
                  <span className={css.episodeMeta}>{track.artist} · {clock(track.seconds)}</span>
                </span>
                <span className={css.episodeEnd} aria-hidden="true">
                  {current && playing && <NowPlayingLevels playing className={css.rowLevels} />}
                  <span className={css.rowState}>{current ? (playing ? 'Playing' : 'Paused') : 'Listen'}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className={css.playerShelf}>
        <MediaPlayer
          className={css.demoPlayer}
          index={index}
          onIndexChange={setIndex}
          playing={playing}
          onPlayingChange={setPlaying}
        />
      </div>
      <p className={css.sampleNote}>Sample talks. Playback is simulated; no audio is bundled.</p>
    </section>
  )
}
