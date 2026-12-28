'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Mic, Pause, Play, RotateCcw, Square, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { clamp, cx, seeded } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import styles from './audio-recorder.module.css'

const BARS = 40

/** A voice note in the log. */
export interface VoiceMessage {
  /** Stable id. */
  id: string
  /** Length in seconds. */
  seconds: number
  /** Bar heights from 0 to 1. voicePeaks makes deterministic data. */
  peaks: number[]
  /** Sender name. Notes with a sender are shown as theirs, others as yours. */
  from?: string
  /** Avatar image for notes from others. Defaults to a generated avatar for the sender. */
  avatar?: string
  /** Text in the margin column beside the note, such as a time. */
  meta?: string
}

/** Deterministic bar heights for a note of the given length. Bars past the spoken part stay flat. */
export function voicePeaks(seed: number, duration: number, bars = BARS): number[] {
  const rand = seeded(seed * 9301 + 49297)
  const voiced = Math.min(bars, Math.max(6, Math.round(duration * 3)))
  return Array.from({ length: bars }, (_, i) => {
    if (i >= voiced) return 0
    const envelope = 0.45 + 0.55 * Math.abs(Math.sin((i / voiced) * Math.PI * (1.5 + (seed % 3))))
    return clamp(envelope * (0.35 + 0.65 * rand()), 0.08, 1)
  })
}

const sample: VoiceMessage[] = [
  { id: 'm1', seconds: 14, peaks: voicePeaks(1, 14), from: 'Imogen Valdis', meta: '4:12 PM' },
  { id: 'm2', seconds: 6, peaks: voicePeaks(2, 6), meta: '4:15 PM' },
  { id: 'm3', seconds: 9, peaks: voicePeaks(3, 9), from: 'Imogen Valdis', meta: '4:16 PM' },
]

export interface AudioRecorderProps {
  /** Notes already in the log, oldest first. */
  defaultMessages?: VoiceMessage[]
  /** Called with each sent take. Recording is simulated, so wire this to real audio capture. */
  onSend?: (message: VoiceMessage) => void
  /** Called when a take is discarded with the bin button or Escape. */
  onCancel?: () => void
  /** Seconds before recording stops on its own and moves to review. */
  maxDuration?: number
  /** Margin text beside notes you send. */
  sentMeta?: string
  /** Name of the person you are swapping notes with, shown in the header. */
  title?: string
  /** Second header line, such as the topic. */
  subtitle?: string
  /** Text in the idle recording strip. */
  placeholder?: string
  /** Optional control at the end of the header, such as a reset button. */
  headerAction?: ReactNode
  /** Accessible name of the whole recorder. */
  label?: string
  /** Class on the root section. */
  className?: string
}

type Mode = 'idle' | 'recording' | 'review'
type Tone = 'in' | 'out' | 'review'

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const tenthsLabel = (t: number) => `${mmss(t / 10)}.${t % 10}`

function Wave({ peaks, progress, duration, label, onSeek, tone }: { peaks: number[]; progress: number; duration: number; label: string; onSeek: (ratio: number) => void; tone: Tone }) {
  const ref = useRef<HTMLDivElement>(null)
  const seek = (e: ReactPointerEvent) => {
    const rect = ref.current?.getBoundingClientRect()
    if (rect && rect.width > 0) onSeek(clamp((e.clientX - rect.left) / rect.width, 0, 1))
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]
    if (step === undefined) return
    e.preventDefault()
    onSeek(clamp((progress * duration + step) / duration, 0, 1))
  }
  const played = Math.round(progress * peaks.length)
  return (
    <div
      ref={ref}
      className={cx(styles.wave, styles[tone])}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={Math.round(progress * duration)}
      aria-valuetext={`${mmss(progress * duration)} of ${mmss(duration)}`}
      style={tone === 'review' ? undefined : { width: `${(4 + duration * 0.4).toFixed(2)}rem`, maxWidth: '100%' }}
      onPointerDown={seek}
      onKeyDown={onKey}
    >
      {peaks.map((p, i) => (
        <span key={i} className={styles.bar} data-played={i < played || undefined} style={{ height: `${Math.round(12 + p * 88)}%`, opacity: p === 0 ? 0.7 : 1 }} data-flat={p === 0 || undefined} />
      ))}
    </div>
  )
}

function PlayButton({ playing, label, onClick, tone }: { playing: boolean; label: string; onClick: () => void; tone: Tone }) {
  return (
    <button type="button" className={cx(styles.play, styles[tone])} aria-label={label} aria-pressed={playing} onClick={onClick}>
      {playing ? <Pause size={iconSize.sm} fill="currentColor" aria-hidden="true" /> : <Play size={iconSize.sm} fill="currentColor" aria-hidden="true" />}
    </button>
  )
}

/** A voice note recorder and log. Press Record to fill a live strip with a scrolling waveform and timer, stop into a review you can play and scrub, then send the take into the log as a note. */
export function AudioRecorder({
  defaultMessages = sample,
  onSend,
  onCancel,
  maxDuration = 60,
  sentMeta = 'Just now',
  title = 'Imogen Valdis',
  subtitle = 'Celadon glaze tests',
  placeholder = 'Record a note about the batch',
  headerAction,
  label = 'Studio voice notes',
  className,
}: AudioRecorderProps) {
  const reduced = useReducedMotion()
  const [messages, setMessages] = useState<VoiceMessage[]>(defaultMessages)
  const [mode, setMode] = useState<Mode>('idle')
  const [tenths, setTenths] = useState(0)
  const [levels, setLevels] = useState<number[]>([])
  const [take, setTake] = useState<VoiceMessage | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)
  const [progress, setProgress] = useState<Record<string, number>>({})
  const [announce, setAnnounce] = useState('')
  const rand = useRef(seeded(11))
  const thread = useRef<HTMLDivElement>(null)
  const primary = useRef<HTMLButtonElement>(null)
  const moved = useRef(false)
  const count = useRef(messages.length)

  const durationOf = useCallback((id: string) => (id === 'review' ? take?.seconds : messages.find((m) => m.id === id)?.seconds) ?? 1, [messages, take])

  useInterval(() => {
    setTenths((t) => t + 1)
    setLevels((l) => {
      const prev = l[l.length - 1] ?? 0.3
      return [...l, clamp(prev * 0.35 + 0.65 * (0.12 + 0.88 * Math.pow(rand.current(), 1.4)), 0.06, 1)]
    })
  }, mode === 'recording' ? 100 : null)

  useInterval(() => {
    if (!playingId) return
    const dur = durationOf(playingId)
    const next = (progress[playingId] ?? 0) + 0.05 / dur
    if (next >= 1) {
      setPlayingId(null)
      setProgress((p) => ({ ...p, [playingId]: 0 }))
    } else setProgress((p) => ({ ...p, [playingId]: next }))
  }, playingId ? 50 : null)

  const stop = useCallback(() => {
    const seconds = Math.max(1, Math.round(tenths / 10))
    const size = Math.max(1, Math.floor(levels.length / BARS))
    const peaks = Array.from({ length: BARS }, (_, i) => {
      const slice = levels.slice(i * size, (i + 1) * size)
      return slice.length ? clamp(slice.reduce((a, b) => a + b, 0) / slice.length, 0.08, 1) : 0
    })
    count.current += 1
    setTake({ id: `take-${count.current}`, seconds, peaks, meta: sentMeta })
    setMode('review')
    setAnnounce(`Captured ${mmss(seconds)}. Play it back, then send or bin it.`)
  }, [levels, sentMeta, tenths])

  useEffect(() => {
    if (mode === 'recording' && tenths >= maxDuration * 10) stop()
  }, [maxDuration, mode, stop, tenths])

  useEffect(() => {
    if (!moved.current) return
    primary.current?.focus({ preventScroll: true })
  }, [mode])

  useEffect(() => {
    const el = thread.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: reduced ? 'auto' : 'smooth' })
  }, [messages.length, reduced])

  const start = () => {
    moved.current = true
    setPlayingId(null)
    setTenths(0)
    setLevels([])
    setTake(null)
    setMode('recording')
    setAnnounce('Recording has started. Press stop when you have said it.')
  }
  const discard = () => {
    setMode('idle')
    setTake(null)
    setPlayingId(null)
    setProgress((p) => ({ ...p, review: 0 }))
    setAnnounce('Take binned.')
    onCancel?.()
  }
  const send = () => {
    if (!take) return
    const message: VoiceMessage = { ...take }
    setMessages((m) => [...m, message])
    setMode('idle')
    setTake(null)
    setPlayingId(null)
    setProgress((p) => ({ ...p, review: 0 }))
    setAnnounce('Note added to the log.')
    onSend?.(message)
  }
  const toggle = (id: string) => setPlayingId((cur) => (cur === id ? null : id))
  const seek = (id: string, ratio: number) => setProgress((p) => ({ ...p, [id]: ratio }))

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && mode !== 'idle') {
      e.preventDefault()
      discard()
    }
  }

  const blur = (reduced ? { opacity: 0 } : { opacity: 0, filter: 'blur(4px)' }) as { opacity: number; filter?: string }
  const clear = reduced ? { opacity: 1 } : { opacity: 1, filter: 'blur(0px)' }
  const mainLabel = mode === 'idle' ? 'Record a spoken memo' : mode === 'recording' ? `Stop recording at ${mmss(tenths / 10)}` : 'Send voice note'
  const mainText = mode === 'idle' ? 'Record' : mode === 'recording' ? 'Stop' : 'Send'

  return (
    <section className={cx(styles.root, className)} data-house aria-label={label} onKeyDown={onKeyDown}>
      <header className={styles.header}>
        <img className={styles.headAvatar} src={v2Avatar(title)} alt="" />
        <div className={styles.headText}>
          <h2 className={styles.title}>{title}</h2>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        {headerAction}
      </header>
      <div className={styles.composer}>
        <button ref={primary} type="button" className={styles.main} aria-label={mainLabel} onClick={mode === 'idle' ? start : mode === 'recording' ? stop : send}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={mode} className={styles.mainIcon} initial={reduced ? { opacity: 0 } : { opacity: 0, rotate: -45 }} animate={{ opacity: 1, rotate: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              {mode === 'idle' ? <Mic size={iconSize.md} aria-hidden="true" /> : mode === 'recording' ? <Square size={iconSize.xs} fill="currentColor" aria-hidden="true" /> : <ArrowUp size={iconSize.md} aria-hidden="true" />}
              {mainText}
            </motion.span>
          </AnimatePresence>
        </button>
        <div className={styles.middle}>
          <AnimatePresence initial={false} mode="popLayout">
            {mode === 'idle' && (
              <motion.p key="idle" className={styles.placeholder} initial={blur} animate={clear} exit={blur} transition={transitions.enter}>{placeholder}</motion.p>
            )}
            {mode === 'recording' && (
              <motion.div key="rec" className={styles.live} initial={blur} animate={clear} exit={blur} transition={transitions.enter}>
                <span className={styles.dot} aria-hidden="true" />
                <span className={styles.timer} aria-hidden="true">{tenthsLabel(tenths)}</span>
                <span className={styles.liveWave} aria-hidden="true">
                  {Array.from({ length: 28 }, (_, i) => {
                    const v = levels[levels.length - 28 + i] ?? 0
                    return <span key={i} className={styles.liveBar} data-new={i >= 24 || undefined} style={{ transform: `scaleY(${v === 0 ? 0.08 : v})` }} />
                  })}
                </span>
              </motion.div>
            )}
            {mode === 'review' && take && (
              <motion.div key="review" className={styles.reviewBar} initial={blur} animate={clear} exit={blur} transition={transitions.enter}>
                <PlayButton tone="review" playing={playingId === 'review'} label={`${playingId === 'review' ? 'Pause' : 'Play'} your take, ${mmss(take.seconds)}`} onClick={() => toggle('review')} />
                <Wave tone="review" peaks={take.peaks} progress={progress.review ?? 0} duration={take.seconds} label="Scrub your take" onSeek={(r) => seek('review', r)} />
                <span className={styles.length} aria-hidden="true">{mmss(take.seconds)}</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <AnimatePresence initial={false}>
          {mode !== 'idle' && (
            <motion.button key="discard" type="button" className={styles.trash} aria-label={mode === 'recording' ? 'Discard recording' : 'Discard take'} onClick={discard} initial={reduced ? { opacity: 0 } : { opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={transitions.press}>
              <Trash2 size={iconSize.md} aria-hidden="true" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
      <div ref={thread} className={styles.thread} role="list" aria-label="Notes so far">
        <AnimatePresence initial={false}>
          {messages.map((m) => {
            const theirs = Boolean(m.from)
            const tone: Tone = theirs ? 'in' : 'out'
            const p = progress[m.id] ?? 0
            const who = m.from ?? 'you'
            return (
              <motion.div key={m.id} role="listitem" className={styles.entry} data-tone={tone} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={transitions.spring}>
                <p className={styles.margin}>{m.meta}</p>
                <div className={styles.note}>
                  <p className={styles.sender}>
                    {theirs ? <img className={styles.avatar} src={m.avatar ?? v2Avatar(m.from ?? '')} alt="" /> : null}
                    {theirs ? m.from : 'You'}
                  </p>
                  <div className={styles.clip}>
                    <PlayButton tone={tone} playing={playingId === m.id} label={`${playingId === m.id ? 'Pause' : 'Play'} voice note from ${who}, ${mmss(m.seconds)}`} onClick={() => toggle(m.id)} />
                    <Wave tone={tone} peaks={m.peaks} progress={p} duration={m.seconds} label={`Scrub voice note from ${who}`} onSeek={(r) => seek(m.id, r)} />
                    <span className={styles.length} aria-hidden="true">{mmss(m.seconds)}</span>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

/** Preview: a studio conversation with a start over control in the header. Recording and playback are simulated only when you press the controls. */
export function AudioRecorderDemo() {
  const [run, setRun] = useState(0)
  return (
    <div className={styles.demoShell}>
      <AudioRecorder
        key={run}
        headerAction={
          <button type="button" className={styles.reset} aria-label="Start over" onClick={() => setRun((n) => n + 1)}>
            <RotateCcw size={iconSize.sm} aria-hidden="true" />
          </button>
        }
      />
      <p className={styles.sampleNote}>Sample voice notes. Recording and playback are simulated.</p>
    </div>
  )
}
