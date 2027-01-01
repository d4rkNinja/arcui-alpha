'use client'
import { animate, AnimatePresence, motion, type PanInfo } from 'motion/react'
import { ChevronDown, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { fade, pressIcon, transitions } from '../../../design-system/motion/presets'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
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
  { id: 'friday', title: 'Shipping on a Friday', artist: 'Build notes with Priya Raman', seconds: 214, artwork: nowPlayingArt.ridges },
  { id: 'pricing', title: 'Pricing without guesswork', artist: 'Build notes with Jonas Weber', seconds: 187, artwork: nowPlayingArt.stacks },
  { id: 'tickets', title: 'What support tickets tell you', artist: 'Build notes with Amara Okafor', seconds: 242, artwork: nowPlayingArt.arcs },
]

const BARS = 48

/** A repeatable waveform for a track id, so the same episode always draws the same shape. */
function waveform(id: string) {
  let seed = 7
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) % 100003
  return Array.from({ length: BARS }, (_, i) => {
    seed = (seed * 48271) % 2147483647
    const swell = 0.55 + 0.45 * Math.sin((i / BARS) * Math.PI)
    return Math.round((0.22 + 0.78 * ((seed % 1000) / 1000)) * swell * 100)
  })
}

type Snapshot = { card: number; art: { width: number; height: number }; controls: Record<string, { x: number; y: number; size: number }> }

/** Where the card, artwork and transport buttons are, measured from the card's top left corner. */
function snapshot(card: HTMLElement, art: HTMLElement): Snapshot {
  const origin = card.getBoundingClientRect()
  const controls: Snapshot['controls'] = {}
  card.querySelectorAll<HTMLElement>('[data-flip]').forEach((el) => {
    const r = el.getBoundingClientRect()
    controls[el.dataset.flip!] = { x: r.left + r.width / 2 - origin.left, y: r.top + r.height / 2 - origin.top, size: r.width || 1 }
  })
  return { card: card.offsetHeight, art: { width: art.offsetWidth, height: art.offsetHeight }, controls }
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

/** Three level bars that move while audio plays and rest while it is paused. */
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

/** A mini player bar that grows into a full player with artwork and a waveform scrubber in one continuous morph. Demo transport: no audio is bundled. */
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
  /** Position in seconds from real audio. Ignored while the track is being scrubbed. */
  currentTime?: number
  /** Called with the new position in seconds when a seek ends, and when Previous restarts the track. */
  onSeek?: (seconds: number) => void
  /** Start as the full player rather than the mini bar. */
  defaultExpanded?: boolean
  /** Accessible name of the player. */
  label?: string
  /** Extra class on the root. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const [innerIndex, setInnerIndex] = useState(defaultIndex)
  const [innerPlaying, setInnerPlaying] = useState(defaultPlaying)
  const [time, setTime] = useState(0)
  const [scrub, setScrub] = useState<number | null>(null)
  const [peek, setPeek] = useState<number | null>(null)
  const [open, setOpen] = useState(defaultExpanded)
  const [dir, setDir] = useState(1)
  const i = clamp(index ?? innerIndex, 0, Math.max(0, tracks.length - 1))
  const isPlaying = playing ?? innerPlaying
  const track = tracks[i] ?? tracks[0]
  const bars = useMemo(() => waveform(track?.id ?? ''), [track?.id])
  const expand = useRef<HTMLButtonElement>(null)
  const collapse = useRef<HTMLButtonElement>(null)
  const toggled = useRef(false)

  // One spring drives the whole morph. Sizes and positions are measured against the card itself, so it can be
  // re-centred by the page while it travels. The card's height is real layout: whatever sits below moves with its edge.
  const shell = useRef<HTMLElement>(null)
  const art = useRef<HTMLDivElement>(null)
  const before = useRef<Snapshot | null>(null)
  const running = useRef<{ stop: () => void }[]>([])
  useLayoutEffect(() => {
    const from = before.current
    const card = shell.current
    const cover = art.current
    before.current = null
    if (!from || !card || !cover || reduced) return
    running.current.forEach((animation) => animation.stop())
    card.style.height = cover.style.width = cover.style.height = ''
    const controls = Array.from(card.querySelectorAll<HTMLElement>('[data-flip]'))
    controls.forEach((el) => { el.style.transform = '' })
    const to = snapshot(card, cover)
    const travel = to.art.height - from.art.height
    // Start from the old geometry before anything else reads the layout: AnimatePresence pins the outgoing words
    // where it finds them.
    card.style.height = `${from.card}px`
    cover.style.width = `${from.art.width}px`
    cover.style.height = `${from.art.height}px`

    const grow = [
      animate(card, { height: [from.card, to.card] }, transitions.morph),
      animate(cover, { width: [from.art.width, to.art.width], height: [from.art.height, to.art.height] }, transitions.morph),
    ]
    void Promise.all(grow.map((animation) => animation.then(() => {}))).then(() => { card.style.height = cover.style.width = cover.style.height = '' })
    // The full player's words and scrubber ride the bottom of the artwork.
    const riders = Array.from(card.querySelectorAll<HTMLElement>('[data-ride]'), (el) => animate(el, { y: open ? [-travel, 0] : [0, travel] }, transitions.morph))
    const flips = controls.flatMap((el) => {
      const was = from.controls[el.dataset.flip!]
      const now = to.controls[el.dataset.flip!]
      return was && now ? [animate(el, { x: [was.x - now.x, 0], y: [was.y - now.y, 0], scale: [was.size / now.size, 1] }, transitions.morph)] : []
    })
    running.current = [...grow, ...riders, ...flips]
  }, [open, reduced])

  useEffect(() => {
    if (!toggled.current) return
    toggled.current = false
    ;(open ? collapse : expand).current?.focus({ preventScroll: true })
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
    if (!track || scrub !== null) return
    if (time + 0.25 >= track.seconds) skip(1)
    else setTime((t) => t + 0.25)
  }, isPlaying && currentTime === undefined ? 250 : null)

  if (!track) return null
  const shown = scrub ?? time
  const setPlay = (v: boolean) => { if (playing === undefined) setInnerPlaying(v); onPlayingChange?.(v) }
  const seek = (s: number) => { const v = clamp(s, 0, track.seconds); setTime(v); onSeek?.(v) }
  const previous = () => { if (time > 3) seek(0); else skip(-1) }
  const resize = (next: boolean) => {
    toggled.current = true
    if (shell.current && art.current) before.current = snapshot(shell.current, art.current)
    setOpen(next)
  }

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
    if (info.offset.y > 56 || info.velocity.y > 500) resize(false)
  }

  const progress = clamp(shown / track.seconds, 0, 1)
  const bubble = scrub ?? peek
  const variants = {
    in: (d: number) => ({ x: reduced ? 0 : `${d * 24}%`, opacity: 0 }),
    at: { x: 0, opacity: 1 },
    // The outgoing track clears quickly, so two titles never share the line for long.
    out: (d: number) => ({ x: reduced ? 0 : `${d * -24}%`, opacity: 0, transition: { duration: duration.exit, ease: 'easeIn' as const } }),
  }

  return (
    <section
      data-house
      data-open={open || undefined}
      className={cx(css.shell, className)}
      aria-label={label}
      ref={shell}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { e.stopPropagation(); resize(false) } }}
    >
      <div className={css.artSlot}>
        <motion.div
          ref={art}
          className={css.art}
          drag={open && !reduced ? 'y' : false}
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.45 }}
          dragSnapToOrigin
          onDragEnd={onPullEnd}
        >
          <motion.div className={css.artInner} initial={false} animate={{ scale: open && !isPlaying && !reduced ? 0.93 : 1 }} transition={transitions.gesture}>
          <AnimatePresence initial={false} custom={dir} mode="popLayout">
            <motion.img key={track.id} className={css.image} src={track.artwork} alt={track.artworkAlt ?? ''} draggable={false} custom={dir} variants={variants} initial="in" animate="at" exit="out" transition={transitions.spring} />
          </AnimatePresence>
          </motion.div>
          {open && (
            <motion.button ref={collapse} type="button" className={css.collapse} aria-label="Shrink to mini bar" aria-expanded onClick={() => resize(false)} {...fade} {...pressIcon}>
              <ChevronDown size={iconSize.lg} aria-hidden="true" />
            </motion.button>
          )}
        </motion.div>
      </div>

      {/* Each arrangement has its own words. The old ones fade where they were while the new ones fade in, and the
          artwork passes over them rather than the other way round. */}
      <div className={css.metaSlot}>
        <AnimatePresence initial={false} mode="popLayout">
          {/* Shrinking, the art is still large over the mini words, so they wait for it to get out of the way. */}
          <motion.div key={open ? 'full' : 'mini'} className={css.meta} data-full={open || undefined} initial={fade.initial} animate={{ opacity: 1, transition: { ...transitions.enter, delay: open || reduced ? 0 : duration.considered } }} exit={{ opacity: 0, transition: transitions.instant }}>
            <div data-ride={open || undefined}>
              <AnimatePresence initial={false} mode="popLayout" custom={dir}>
                <motion.div key={track.id} custom={dir} variants={variants} initial="in" animate="at" exit="out" transition={transitions.spring}>
                  <p className={css.title}>{track.title}</p>
                  <p className={css.artist}>{track.artist}</p>
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {!open && (
        <motion.button ref={expand} type="button" className={css.expand} aria-label="Open full player" aria-expanded={false} onClick={() => resize(true)} onPanEnd={(_, info) => { if (info.offset.y < -24) resize(true) }} />
      )}

      <div className={css.scrubSlot}>
        <AnimatePresence initial={false} mode="popLayout">
          {open && (
            <motion.div key="scrub" className={css.scrub} {...fade}>
              <div data-ride>
                <div
                  className={css.wave}
                  data-scrubbing={scrub !== null || undefined}
                  role="slider"
                  tabIndex={0}
                  aria-label="Playback position"
                  aria-valuemin={0}
                  aria-valuemax={Math.round(track.seconds)}
                  aria-valuenow={Math.round(shown)}
                  aria-valuetext={`${clock(shown)} of ${clock(track.seconds)}`}
                  onKeyDown={onTrackKey}
                  onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setScrub(at(e)) }}
                  onPointerMove={(e) => { if (scrub !== null) setScrub(at(e)); else if (e.pointerType === 'mouse') setPeek(at(e)) }}
                  onPointerUp={(e) => { if (scrub !== null) { seek(at(e)); setScrub(null) } }}
                  onPointerLeave={() => setPeek(null)}
                  onPointerCancel={() => setScrub(null)}
                >
                  {[false, true].map((played) => (
                    <span key={String(played)} className={played ? css.played : css.bars} aria-hidden="true" style={played ? { clipPath: `inset(0 ${(1 - progress) * 100}% 0 0)` } : undefined}>
                      {bars.map((h, n) => <span key={n} style={{ height: `${h}%` }} />)}
                    </span>
                  ))}
                  <motion.span className={css.head} aria-hidden="true" initial={false} animate={{ scale: scrub !== null ? 1.5 : peek !== null ? 1 : 0.6, opacity: scrub !== null || peek !== null || isPlaying ? 1 : 0.6 }} transition={reduced ? transitions.instant : transitions.press} style={{ left: `${progress * 100}%` }} />
                  {bubble !== null && (
                    <span className={css.bubble} aria-hidden="true" style={{ left: `${clamp(bubble / track.seconds, 0.07, 0.93) * 100}%` }}>{clock(bubble)}</span>
                  )}
                </div>
                <div className={css.times} aria-hidden="true"><span>{clock(shown)}</span><span>-{clock(track.seconds - Math.floor(shown))}</span></div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className={css.controls}>
        {/* Waits for the play button to move aside before it appears. */}
        {open && <motion.button type="button" className={css.skip} aria-label="Previous track" onClick={previous} initial={reduced || !toggled.current ? false : { opacity: 0 }} animate={{ opacity: 1, transition: { ...transitions.enter, delay: duration.fast } }} {...pressIcon}><SkipBack size={iconSize.lg} /></motion.button>}
        <span className={css.flip} data-flip="play">
          <motion.button type="button" className={css.play} aria-label={isPlaying ? 'Pause' : 'Play'} onClick={() => setPlay(!isPlaying)} {...pressIcon}>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span key={isPlaying ? 'pause' : 'play'} className={css.glyph} initial={reduced ? false : { opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.7 }} transition={transitions.press}>
                {isPlaying ? <Pause size={iconSize.lg} fill="currentColor" /> : <Play size={iconSize.lg} fill="currentColor" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </span>
        <span className={css.flip} data-flip="next">
          <motion.button type="button" className={css.skip} aria-label="Next track" onClick={() => skip(1)} {...pressIcon}><SkipForward size={iconSize.lg} /></motion.button>
        </span>
      </div>

      {!open && <span className={css.miniProgress} aria-hidden="true"><span style={{ transform: `scaleX(${progress})` }} /></span>}
      <span className={css.sr} role="status">{`${track.title}, ${isPlaying ? 'playing' : 'paused'}`}</span>
    </section>
  )
}

export function MediaPlayerDemo() {
  return (
    <div className={css.demo}>
      <MediaPlayer />
      <p className={css.sampleNote}>Sample episodes. Playback is simulated; no audio is bundled.</p>
    </div>
  )
}
