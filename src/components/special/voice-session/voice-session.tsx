'use client'
import { AnimatePresence, motion, useMotionValue, useSpring, type MotionValue } from 'motion/react'
import { Mic, MicOff, PhoneOff } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, iconSize, blur, spring, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useStream } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import { FALLBACK_TINT, FOAM, drawOrb, mix, resolveTint, type Params } from './voice-session-art'
import styles from './voice-session.module.css'

export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking'
export type VoiceSessionProps = {
  /** Steps through listening, thinking and speaking while a session is live, like a scripted exchange. */
  autoAdvance?: boolean
  /** Width and height of the orb drawing in px. */
  orbSize?: number
}

/* ---------- orb ---------- */
const targets: Record<VoiceOrbState | 'muted', Params> = {
  idle: { amp: 0.02, wob: 0.02, swirl: 0.4, ripple: 0, bright: 0.9, scale: 1, band: 0, calm: 0 },
  listening: { amp: 0.03, wob: 0.045, swirl: 0.9, ripple: 1, bright: 1, scale: 1.02, band: 0, calm: 0 },
  thinking: { amp: 0.01, wob: 0.03, swirl: 0.6, ripple: 0, bright: 0.92, scale: 0.96, band: 1, calm: 0 },
  speaking: { amp: 0.03, wob: 0.07, swirl: 1.4, ripple: 0.3, bright: 1, scale: 1.03, band: 0, calm: 0 },
  muted: { amp: 0.01, wob: 0.012, swirl: 0.25, ripple: 0, bright: 0.7, scale: 0.98, band: 0, calm: 1 },
}

export type VoiceOrbProps = {
  /** Current voice state. Every shape parameter springs toward the new state, so changes blend mid motion. */
  state?: VoiceOrbState
  /** Microphone level from 0 to 1, read every frame while listening. Simulated when omitted. */
  inputLevel?: MotionValue<number>
  /** Voice level from 0 to 1 while speaking. A deterministic speech envelope is used when omitted. */
  outputLevel?: MotionValue<number>
  /** Calms and fades the orb while listening and ignores the input level. */
  muted?: boolean
  /** Rendered width and height in px. The orb fills about 60% of it and its echoes use the rest. */
  size?: number
  /** Accessible description. Defaults to a short phrase about the state. */
  label?: string
  /** Extra class on the canvas. */
  className?: string
}

/** A soft organic orb in the accent colour. Its outline, echoes and arc follow idle, listening, thinking and speaking, and live audio levels. */
export function VoiceOrb({ state = 'idle', inputLevel, outputLevel, muted = false, size = 192, label, className }: VoiceOrbProps) {
  const reduced = useReducedMotion()
  const canvas = useRef<HTMLCanvasElement>(null)
  const live = useRef({ state, muted, inputLevel, outputLevel })
  const redraw = useRef<(() => void) | null>(null)
  useEffect(() => {
    live.current = { state, muted, inputLevel, outputLevel }
    if (reduced) redraw.current?.()
  }, [state, muted, inputLevel, outputLevel, reduced])

  useEffect(() => {
    const el = canvas.current
    const host = el
    if (!el || !host) return
    const ctx = el.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    el.width = Math.round(size * dpr); el.height = Math.round(size * dpr)
    const readColours = () => {
      const base = resolveTint(host, ['--voice-orb-tint', '--accent'], FALLBACK_TINT)
      const second = resolveTint(host, ['--voice-orb-tint-2', '--voice-orb-tint', '--accent-strong'], mix(base, FOAM, 0.5))
      return { base, second }
    }
    let colours = readColours()
    const p: Params = { ...targets.idle }
    const v: Record<keyof Params, number> = { amp: 0, wob: 0, swirl: 0, ripple: 0, bright: 0, scale: 0, band: 0, calm: 0 } // motion-ok: starting velocities, not a size
    const keys = Object.keys(p) as (keyof Params)[]
    let t = 0, level = 0
    const targetOf = () => { const l = live.current; return l.muted && l.state === 'listening' ? targets.muted : targets[l.state] }
    const readLevel = (time: number) => {
      const l = live.current
      if (l.state === 'listening') {
        if (l.muted) return 0
        return l.inputLevel ? clamp(l.inputLevel.get(), 0, 1) : clamp(0.35 + 0.25 * Math.sin(time * 3.1) * Math.sin(time * 1.3) + 0.1 * Math.sin(time * 7.7), 0, 1)
      }
      if (l.state === 'speaking') return l.outputLevel ? clamp(l.outputLevel.get(), 0, 1) : clamp(0.45 + 0.35 * Math.abs(Math.sin(time * 5.3)) * (0.6 + 0.4 * Math.sin(time * 1.1)), 0, 1)
      return 0
    }
    const render = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      drawOrb(ctx, size, p, t, level, colours.base, colours.second)
    }
    const snap = () => { const tg = targetOf(); keys.forEach((k) => { p[k] = tg[k]; v[k] = 0 }) }
    const step = (dt: number) => {
      const tg = targetOf()
      const sub = Math.max(1, Math.ceil(dt * 120))
      for (let n = 0; n < sub; n++) keys.forEach((k) => { v[k] += (160 * (tg[k] - p[k]) - 25 * v[k]) * (dt / sub); p[k] += v[k] * (dt / sub) })
      level += (readLevel(t) - level) * Math.min(1, dt * 12)
    }
    let raf = 0, last = 0, onscreen = true
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016
      last = now; t += dt
      step(dt); render()
      raf = requestAnimationFrame(tick)
    }
    const start = () => { if (!raf && !reduced && onscreen && !document.hidden) { last = 0; raf = requestAnimationFrame(tick) } }
    const stop = () => { cancelAnimationFrame(raf); raf = 0 }
    const still = () => { t = 1.7; snap(); level = readLevel(t) * 0.6; render() }
    const onVisibility = () => { if (document.hidden) stop(); else start() }
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([entry]) => { onscreen = !entry || entry.isIntersecting; if (onscreen) start(); else stop() })
    io?.observe(el)
    document.addEventListener('visibilitychange', onVisibility)
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => { colours = readColours(); if (reduced) still() })
    mo?.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme', 'data-accent'] })
    if (reduced) { redraw.current = still; still() } else { redraw.current = null; snap(); render(); start() }
    return () => { stop(); io?.disconnect(); mo?.disconnect(); document.removeEventListener('visibilitychange', onVisibility); redraw.current = null }
  }, [size, reduced])

  const text = label ?? (muted && state === 'listening' ? 'Muted' : { idle: 'Voice assistant ready', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking' }[state])
  return <canvas ref={canvas} className={cx(styles.orb, className)} data-house="" role="img" aria-label={text} style={{ width: size, height: size }} />
}

/* ---------- microphone level ---------- */
const makeBuffer = (n: number) => new Uint8Array(n)
/** Reads the microphone level as a motion value while enabled. Falls back to a simulated voice when the microphone is denied or missing. Nothing is recorded. */
export function useMicLevel(enabled: boolean) {
  const level = useMotionValue(0)
  const [heard, setHeard] = useState<'mic' | 'simulated'>('simulated')
  useEffect(() => {
    if (!enabled) { level.set(0); return }
    let stopped = false, raf = 0
    let analyser: AnalyserNode | null = null
    let audio: AudioContext | null = null
    let stream: MediaStream | null = null
    let buffer: ReturnType<typeof makeBuffer> | null = null
    const t0 = performance.now()
    const tick = (now: number) => {
      if (analyser && buffer) {
        analyser.getByteTimeDomainData(buffer)
        let sum = 0
        for (let i = 0; i < buffer.length; i++) { const x = (buffer[i] - 128) / 128; sum += x * x }
        level.set(clamp(Math.sqrt(sum / buffer.length) * 4, 0, 1))
      } else {
        const s = (now - t0) / 1000
        level.set(clamp(0.3 + 0.25 * Math.sin(s * 3.1) * Math.sin(s * 1.7) + 0.15 * Math.sin(s * 7.3), 0, 1))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    navigator.mediaDevices?.getUserMedia({ audio: true }).then((s) => {
      if (stopped) { s.getTracks().forEach((track) => track.stop()); return }
      stream = s
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      audio = new Ctor()
      const node = audio.createMediaStreamSource(s)
      const a = audio.createAnalyser()
      a.fftSize = 1024
      node.connect(a)
      buffer = makeBuffer(a.fftSize)
      analyser = a
      setHeard('mic')
    }).catch(() => undefined)
    return () => {
      stopped = true
      cancelAnimationFrame(raf)
      stream?.getTracks().forEach((track) => track.stop())
      void audio?.close()
      level.set(0)
      setHeard('simulated')
    }
  }, [enabled, level])
  return { level, source: enabled ? heard : ('off' as const) }
}

/* ---------- transcript ---------- */
export type VoiceTranscriptProps = {
  /** Transcript text so far. Words are split on whitespace. */
  text: string
  /** Change it when a new turn begins so the old line fades out. */
  turn?: string | number
  /** Assistant replies read in the foreground colour, the caller in secondary, system notes smaller and muted. */
  speaker?: 'user' | 'assistant' | 'system'
  /** Set when the turn is finished to announce it to screen readers. */
  complete?: boolean
  /** Extra class on the wrapper. */
  className?: string
}
const speakerName = { user: 'You', assistant: 'Assistant', system: 'Note' } as const

/** One line of live transcript beside a speaker tag. Words settle in from a soft blur and a new turn fades in. */
export function VoiceTranscript({ text, turn = 0, speaker = 'assistant', complete = false, className }: VoiceTranscriptProps) {
  const reduced = useReducedMotion()
  const words = text.split(/\s+/).filter(Boolean)
  return (
    <div className={cx(styles.transcript, className)} data-speaker={speaker}>
      <span className={styles.who} aria-hidden="true" data-empty={words.length === 0 || undefined}>{speakerName[speaker]}</span>
      <div className={styles.lineWrap}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.p key={turn} className={styles.line} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
            {words.map((w, i) => (
              <Fragment key={i}>
                <motion.span className={styles.word} initial={reduced ? { opacity: 0 } : { opacity: 0, filter: `blur(${blur.soft}px)` }} animate={reduced ? { opacity: 1 } : { opacity: 1, filter: 'blur(0px)' }} transition={{ ...transitions.enter, delay: reduced ? 0 : Math.min(i, 6) * stagger.word * 0.5 }}>{w}</motion.span>{' '}
              </Fragment>
            ))}
          </motion.p>
        </AnimatePresence>
      </div>
      <span className={styles.sr} role="status" aria-live="polite">{complete ? text : ''}</span>
    </div>
  )
}

/* ---------- controls ---------- */
export type VoiceControlsProps = {
  /** Whether a session is live. */
  active?: boolean
  /** Pressed state of the mute button. */
  muted?: boolean
  /** Seconds since the session began, shown as m:ss. */
  elapsed?: number
  /** Called by the start button. */
  onStart?: () => void
  /** Called with the next muted value. */
  onMuteChange?: (muted: boolean) => void
  /** Called by the end button. */
  onEnd?: () => void
  /** Content of the start button. */
  startLabel?: ReactNode
  /** Extra class on the bar. */
  className?: string
}

/** Session controls in one pill: a start button at rest, and mute, a running clock and end once the session is live. */
export function VoiceControls({ active = false, muted = false, elapsed = 0, onStart, onMuteChange, onEnd, startLabel = 'Start talking', className }: VoiceControlsProps) {
  const reduced = useReducedMotion()
  const muteRef = useRef<HTMLButtonElement>(null)
  const startRef = useRef<HTMLButtonElement>(null)
  const was = useRef(active)
  useEffect(() => {
    // Move focus only when the session really starts or ends, never on mount (effects run twice in StrictMode).
    if (was.current === active) return
    was.current = active
    ;(active ? muteRef : startRef).current?.focus()
  }, [active])
  const m = Math.floor(elapsed / 60), s = Math.floor(elapsed % 60)
  const face = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, x: 8, filter: `blur(${blur.subtle}px)` }, animate: { opacity: 1, x: 0, filter: 'blur(0px)' }, exit: { opacity: 0, x: -8, filter: `blur(${blur.subtle}px)` } }
  return (
    <motion.div layout={!reduced} className={cx(styles.bar, className)} data-active={active || undefined} style={{ borderRadius: 'var(--radius-pill)' }} transition={spring.morph}>
      <AnimatePresence mode="popLayout" initial={false}>
        {active ? (
          <motion.div key="live" className={styles.live} {...face} transition={transitions.press}>
            <button ref={muteRef} type="button" className={styles.action} aria-pressed={muted} aria-label={muted ? 'Unmute microphone' : 'Mute microphone'} onClick={() => onMuteChange?.(!muted)}>
              {muted ? <MicOff size={iconSize.md} aria-hidden="true" /> : <Mic size={iconSize.md} aria-hidden="true" />}
                          </button>
            <span className={styles.clock} role="timer" aria-label={`${m} minutes ${s} seconds`}>{m}:{String(s).padStart(2, '0')}</span>
            <button type="button" className={styles.action} data-end="" aria-label="End session" onClick={onEnd}><PhoneOff size={iconSize.md} aria-hidden="true" /></button>
          </motion.div>
        ) : (
          <motion.div key="start" className={styles.live} {...face} transition={transitions.press}>
            <button ref={startRef} type="button" className={styles.start} onClick={onStart}><Mic size={iconSize.md} aria-hidden="true" /><span>{startLabel}</span></button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/* ---------- session ---------- */
const phases: VoiceOrbState[] = ['listening', 'thinking', 'speaking']
const lines: Record<VoiceOrbState, { text: string; speaker: 'user' | 'assistant' }> = {
  idle: { text: 'Ask about your calendar or your tasks.', speaker: 'user' },
  listening: { text: 'What is on my calendar after lunch?', speaker: 'user' },
  // While the assistant thinks, the question stays on screen, so there is no blank beat.
  thinking: { text: 'What is on my calendar after lunch?', speaker: 'user' },
  speaking: { text: 'A design review at 2:00, then a one to one with Priya at 4:30.', speaker: 'assistant' },
}
/** How long a spoken turn and the pause to think last in the script, in ms. */
const turnMs = 3600
const thinkingMs = 1400
const phaseName: Record<VoiceOrbState, string> = { idle: 'Ready', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking' }

/** A voice assistant panel: the orb, a live transcript and one control beneath. Microphone level only, with permission. */
export function VoiceSession({ autoAdvance = true, orbSize = 208 }: VoiceSessionProps) {
  const [phase, setPhase] = useState<VoiceOrbState>('idle')
  const [muted, setMuted] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const active = phase !== 'idle'
  const mic = useMicLevel(active && !muted)
  const line = lines[phase]
  const stream = useStream(line.text, active && !!line.text, 2, 55)
  const shown = active ? stream.text : line.text
  useInterval(() => setElapsed((n) => n + 1), active ? 1000 : null)
  useInterval(() => setPhase((p) => phases[(phases.indexOf(p) + 1) % phases.length]), autoAdvance && active && !(muted && phase === 'listening') ? (phase === 'thinking' ? thinkingMs : turnMs) : null)
  // A muted microphone only holds up the caller's turn. The assistant still thinks and answers.
  const status = muted && phase === 'listening' ? 'Muted' : phaseName[phase]
  // The orb leans a few pixels toward the pointer on a spring, so the panel feels attended to. Touch and reduced motion skip it.
  const reduced = useReducedMotion()
  const px = useMotionValue(0)
  const py = useMotionValue(0)
  const lookX = useSpring(px, spring.gentle)
  const lookY = useSpring(py, spring.gentle)
  const look = (e: ReactPointerEvent<HTMLElement>) => {
    if (reduced || e.pointerType !== 'mouse') return
    const r = e.currentTarget.getBoundingClientRect()
    px.set(clamp((e.clientX - (r.left + r.width / 2)) / r.width, -0.5, 0.5) * 16)
    py.set(clamp((e.clientY - (r.top + r.height / 2)) / r.height, -0.5, 0.5) * 16)
  }
  const rest = () => { px.set(0); py.set(0) }
  return (
    <section className={styles.card} data-house="" aria-label="Voice assistant" onPointerMove={look} onPointerLeave={rest}>
      <p className={styles.status} role="status" data-state={status.toLowerCase()}>
        <span className={styles.dot} aria-hidden="true" />
        <span className={styles.statusText}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={status} className={styles.statusWord} initial={reduced ? { opacity: 0 } : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reduced ? 0 : -6, transition: { duration: duration.exit } }} transition={transitions.enter}>{status}</motion.span>
          </AnimatePresence>
        </span>
      </p>
      <motion.div className={styles.orbShell} style={{ x: reduced ? 0 : lookX, y: reduced ? 0 : lookY }}>
        <VoiceOrb state={phase} muted={muted} inputLevel={mic.level} size={orbSize} className={styles.orb} />
      </motion.div>
      <VoiceTranscript className={styles.talk} text={shown} turn={phase === 'thinking' ? 'listening' : phase} speaker={line.speaker} complete={!active || stream.done} />
      <VoiceControls
        active={active} muted={muted} elapsed={elapsed}
        onStart={() => { setPhase('listening'); setElapsed(0) }}
        onMuteChange={setMuted}
        onEnd={() => { setPhase('idle'); setMuted(false); setElapsed(0) }}
      />
      <p className={styles.caption}>Only the microphone level is read. Replies are scripted samples.</p>
    </section>
  )
}
