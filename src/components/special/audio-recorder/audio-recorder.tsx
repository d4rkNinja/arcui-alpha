'use client'
import { duration, iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowUp, Mic, Pause, Play, RotateCcw, Square, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { defocus, transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval } from '../../../hooks/use-timers'
import { clamp, cx, seeded } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import styles from './audio-recorder.module.css'

const BARS = 32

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
  /** Text under the note, such as a time. */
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
  { id: 'm1', seconds: 14, peaks: voicePeaks(1, 14), from: 'Priya Nair', meta: '9:38 AM' },
  { id: 'm2', seconds: 6, peaks: voicePeaks(2, 6), meta: '9:40 AM' },
  { id: 'm3', seconds: 9, peaks: voicePeaks(3, 9), from: 'Priya Nair', meta: '9:41 AM' },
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
  /** Time or status shown under notes you send. */
  sentMeta?: string
  /** Name of the person you are swapping notes with, shown in the header. */
  title?: string
  /** Second header line, such as the topic. */
  subtitle?: string
  /** Text in the idle composer. */
  placeholder?: string
  /** Optional control at the end of the header, such as a reset button. */
  headerAction?: ReactNode
  /** Accessible name of the whole recorder. */
  label?: string
  /** Class on the root section. */
  className?: string
}

type Mode = 'idle' | 'recording' | 'review'


const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
const tenthsLabel = (t: number) => `${mmss(t / 10)}.${t % 10}`

function Wave({ peaks, progress, duration, label, onSeek }: { peaks: number[]; progress: number; duration: number; label: string; onSeek: (ratio: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const seek = (e: ReactPointerEvent) => {
    const rect = ref.current?.getBoundingClientRect()
    if (rect && rect.width > 0) onSeek(clamp((e.clientX - rect.left) / rect.width, 0, 1))
  }
  const onKey = (e: KeyboardEvent) => {
    const at = progress * duration
    const next = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: duration }[e.key]
    if (next === undefined) return
    e.preventDefault()
    onSeek(clamp(next / duration, 0, 1))
  }
  const played = Math.round(progress * peaks.length)
  return (
    <div
      ref={ref}
      className={styles.wave}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={duration}
      aria-valuenow={Math.round(progress * duration)}
      aria-valuetext={`${mmss(progress * duration)} of ${mmss(duration)}`}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e) }}
      onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e) }}
      onKeyDown={onKey}
    >
      {peaks.map((p, i) => (
        <span key={i} className={styles.bar} data-played={i < played || undefined} style={{ height: `${Math.round(12 + p * 88)}%` }} />
      ))}
    </div>
  )
}

/** Play or pause, a scrubbable waveform and the length. Shows the position while playing. */
function Clip({ message, playing, progress, who, onToggle, onSeek }: { message: VoiceMessage; playing: boolean; progress: number; who: string; onToggle: () => void; onSeek: (ratio: number) => void }) {
  const name = who === 'your take' ? 'your take' : `voice note from ${who}`
  return (
    <>
      <button type="button" className={styles.play} aria-label={`${playing ? 'Pause' : 'Play'} ${name}, ${mmss(message.seconds)}`} onClick={onToggle}>
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span key={String(playing)} className={styles.glyph} initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={transitions.press}>
            {playing ? <Pause size={iconSize.sm} fill="currentColor" aria-hidden="true" /> : <Play size={iconSize.sm} fill="currentColor" aria-hidden="true" />}
          </motion.span>
        </AnimatePresence>
      </button>
      <Wave peaks={message.peaks} progress={progress} duration={message.seconds} label={`Scrub ${name}`} onSeek={onSeek} />
      <span className={styles.length} aria-hidden="true">{mmss(progress > 0 ? progress * message.seconds : message.seconds)}</span>
    </>
  )
}

/** A voice note recorder and log. Press Record to fill a live strip with a scrolling waveform and timer, stop into a review you can play and scrub, then send the take into the log as a note. */
export function AudioRecorder({
  defaultMessages = sample,
  onSend,
  onCancel,
  maxDuration = 60,
  sentMeta = 'Just now',
  title = 'Priya Nair',
  subtitle = 'Onboarding redesign',
  placeholder = 'Record a voice note',
  headerAction,
  label = 'Voice notes',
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
    setAnnounce(`Captured ${mmss(seconds)}. Play it back, then send or delete it.`)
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
    setAnnounce('Recording. Press stop when you are done.')
  }
  const discard = () => {
    setMode('idle')
    setTake(null)
    setPlayingId(null)
    setProgress((p) => ({ ...p, review: 0 }))
    setAnnounce('Take deleted.')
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
    setAnnounce('Voice note sent.')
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

  const shift = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0, transition: { duration: 0 } } } : { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0, transition: { ...transitions.enter, delay: duration.instant } }, exit: { opacity: 0, y: -8, transition: transitions.instant } }
  const mainLabel = mode === 'idle' ? 'Record a voice note' : mode === 'recording' ? `Stop recording at ${mmss(tenths / 10)}` : 'Send voice note'

  return (
    <section className={cx(styles.root, className)} data-house="" aria-label={label} onKeyDown={onKeyDown}>
      <header className={styles.header}>
        <img className={styles.headAvatar} src={v2Avatar(title)} alt="" />
        <div className={styles.headText}>
          <h2 className={styles.title}>{title}</h2>
          <p className={styles.subtitle}>{subtitle}</p>
        </div>
        {headerAction}
      </header>
      <div ref={thread} className={styles.thread} role="list" aria-label="Notes so far" tabIndex={0}>
        <AnimatePresence initial={false}>
          {messages.map((m) => {
            const who = m.from ?? 'you'
            return (
              <motion.div key={m.id} role="listitem" className={styles.entry} data-tone={m.from ? 'in' : 'out'} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96, filter: defocus() }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }} transition={transitions.spring}>
                {m.from ? <img className={styles.avatar} src={m.avatar ?? v2Avatar(m.from)} alt="" /> : null}
                <div className={styles.column}>
                  <div className={styles.bubble} style={{ width: `calc(var(--unit) * ${Math.round(46 + Math.min(m.seconds, 30) * 1.4)})` }}>
                    <Clip message={m} who={who} playing={playingId === m.id} progress={progress[m.id] ?? 0} onToggle={() => toggle(m.id)} onSeek={(r) => seek(m.id, r)} />
                  </div>
                  <p className={styles.meta}><span className={styles.srOnly}>{m.from ?? 'You'}, </span>{m.meta}</p>
                </div>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
      <div className={styles.composer} data-mode={mode}>
        <AnimatePresence initial={false} mode="popLayout">
          {mode !== 'idle' && (
            <motion.button key="discard" type="button" className={styles.trash} aria-label={mode === 'recording' ? 'Discard recording' : 'Discard take'} onClick={discard} initial={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={transitions.press}>
              <Trash2 size={iconSize.md} aria-hidden="true" />
            </motion.button>
          )}
        </AnimatePresence>
        <div className={styles.middle}>
          <AnimatePresence initial={false} mode="popLayout">
            {mode === 'idle' && (
              <motion.p key="idle" className={styles.placeholder} {...shift} transition={transitions.enter}>{placeholder}</motion.p>
            )}
            {mode === 'recording' && (
              <motion.div key="rec" className={styles.live} {...shift} transition={transitions.enter}>
                <span className={styles.dot} aria-hidden="true" />
                <span className={styles.timer} aria-hidden="true">{tenthsLabel(tenths)}</span>
                <span className={styles.liveWave} aria-hidden="true">
                  {Array.from({ length: 48 }, (_, i) => {
                    const v = levels[levels.length - 48 + i] ?? 0
                    return <span key={i} className={styles.liveBar} style={{ transform: `scaleY(${v === 0 ? 0.08 : v})` }} />
                  })}
                </span>
              </motion.div>
            )}
            {mode === 'review' && take && (
              <motion.div key="review" className={styles.review} {...shift} transition={transitions.enter}>
                <Clip message={take} who="your take" playing={playingId === 'review'} progress={progress.review ?? 0} onToggle={() => toggle('review')} onSeek={(r) => seek('review', r)} />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button ref={primary} type="button" className={styles.main} data-mode={mode} aria-label={mainLabel} onClick={mode === 'idle' ? start : mode === 'recording' ? stop : send}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.span key={mode} className={styles.glyph} initial={reduced ? { opacity: 0 } : { opacity: 0, scale: 0.5, rotate: -45 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0 }} transition={transitions.enter}>
              {mode === 'idle' ? <Mic size={iconSize.lg} aria-hidden="true" /> : mode === 'recording' ? <Square size={iconSize.sm} fill="currentColor" aria-hidden="true" /> : <ArrowUp size={iconSize.lg} aria-hidden="true" />}
            </motion.span>
          </AnimatePresence>
        </button>
      </div>
      <p className={styles.srOnly} role="status" aria-live="polite">{announce}</p>
    </section>
  )
}

/** Preview: a short conversation with a start over control in the header. */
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
      <p className={styles.sampleNote}>Sample notes. Recording and playback are simulated.</p>
    </div>
  )
}
