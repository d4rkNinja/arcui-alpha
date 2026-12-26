'use client'
import { AnimatePresence, motion, useMotionValue, type MotionValue } from 'motion/react'
import { Mic, MicOff, PhoneOff } from 'lucide-react'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { blur, duration, easing, spring, stagger } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useStream } from '../../../hooks/use-timers'
import { clamp, cx } from '../../../utilities/cx'
import styles from './voice-session.module.css'

export type VoiceOrbState = 'idle' | 'listening' | 'thinking' | 'speaking'
export type VoiceSessionProps = {
  /** Cycles listening, thinking and speaking while a session is live, like a scripted conversation. */
  autoAdvance?: boolean
  /** Size of the orb in px. */
  orbSize?: number
}

/* ---------- orb ---------- */
type Rgb = [number, number, number]
type Params = { amp: number; wob: number; swirl: number; ripple: number; bright: number; scale: number; band: number; calm: number }
const targets: Record<VoiceOrbState | 'muted', Params> = {
  idle: { amp: 0.03, wob: 0.025, swirl: 0.3, ripple: 0, bright: 0.9, scale: 1, band: 0, calm: 0 },
  listening: { amp: 0.05, wob: 0.05, swirl: 0.7, ripple: 1, bright: 1, scale: 1.02, band: 0, calm: 0 },
  thinking: { amp: 0.015, wob: 0.03, swirl: 1.7, ripple: 0, bright: 0.92, scale: 0.94, band: 1, calm: 0 },
  speaking: { amp: 0.05, wob: 0.085, swirl: 1, ripple: 0.35, bright: 1.1, scale: 1.03, band: 0, calm: 0 },
  muted: { amp: 0.015, wob: 0.015, swirl: 0.2, ripple: 0, bright: 0.7, scale: 0.98, band: 0, calm: 1 },
}
const TAU = Math.PI * 2
const POINTS = 96
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const channel = 'rgba'
const cssColour = (c: Rgb, a: number) => `${channel}(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(a, 0, 1).toFixed(3)})`
const WHITE: Rgb = [255, 255, 255]
const NAVY: Rgb = [10, 14, 40]

let scratchCanvas: HTMLCanvasElement | null = null
/** Reads a CSS custom property as RGB by letting the browser resolve the colour, then sampling one pixel. */
function resolveTint(host: HTMLElement, names: string[], fallback: Rgb): Rgb {
  const probe = document.createElement('span')
  probe.style.color = names.reduceRight((inner, n) => `var(${n}, ${inner})`, 'var(--accent)')
  probe.style.display = 'none'
  host.appendChild(probe)
  const css = getComputedStyle(probe).color
  probe.remove()
  scratchCanvas ??= document.createElement('canvas')
  scratchCanvas.width = scratchCanvas.height = 1
  const ctx = scratchCanvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return fallback
  ctx.clearRect(0, 0, 1, 1)
  ctx.fillStyle = 'black'
  ctx.fillStyle = css
  ctx.fillRect(0, 0, 1, 1)
  const d = ctx.getImageData(0, 0, 1, 1).data
  return d[3] === 0 ? fallback : [d[0], d[1], d[2]]
}

export type VoiceOrbProps = {
  /** Current voice state. Every shape parameter springs toward the new state, so changes blend mid-motion. */
  state?: VoiceOrbState
  /** Microphone level from 0 to 1, read every frame while listening. Simulated when omitted. */
  inputLevel?: MotionValue<number>
  /** Voice level from 0 to 1 while speaking. A deterministic speech envelope is used when omitted. */
  outputLevel?: MotionValue<number>
  /** Calms and desaturates the orb while listening and ignores the input level. */
  muted?: boolean
  /** Rendered width and height in px. The sphere fills about 60% of it. */
  size?: number
  /** Accessible description. Defaults to a sentence about the state. */
  label?: string
  /** Extra class on the canvas. */
  className?: string
}

/** A luminous fluid sphere in the accent colour that morphs between idle, listening, thinking and speaking and reacts to live audio levels. */
export function VoiceOrb({ state = 'idle', inputLevel, outputLevel, muted = false, size = 208, label, className }: VoiceOrbProps) {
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
    const host = el?.parentElement
    if (!el || !host) return
    const ctx = el.getContext('2d')
    if (!ctx) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    el.width = Math.round(size * dpr); el.height = Math.round(size * dpr)
    const readColours = () => {
      const base = resolveTint(host, ['--voice-orb-tint', '--accent'], [37, 99, 235])
      const second = resolveTint(host, ['--voice-orb-tint-2', '--voice-orb-tint', '--accent-strong'], mix(base, WHITE, 0.5))
      return { base, second }
    }
    let colours = readColours()
    const p: Params = { ...targets.idle }
    const v: Record<keyof Params, number> = { amp: 0, wob: 0, swirl: 0, ripple: 0, bright: 0, scale: 0, band: 0, calm: 0 }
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
      ctx.clearRect(0, 0, size, size)
      const cx = size / 2, cy = size / 2
      const gray = (c: Rgb): Rgb => { const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return mix(c, [l, l, l], p.calm * 0.75) }
      const base = gray(colours.base), second = gray(colours.second)
      const light = mix(base, WHITE, 0.45), dark = mix(base, NAVY, 0.5)
      const R = size * 0.3 * p.scale * (1 + p.amp * Math.sin(t * 1.9) + level * 0.12)
      // ripples
      if (p.ripple > 0.02) {
        for (let k = 0; k < 2; k++) {
          const ph = (t * 0.55 + k * 0.5) % 1
          ctx.beginPath(); ctx.arc(cx, cy, R * (1.02 + ph * 0.5), 0, TAU)
          ctx.lineWidth = 1.5; ctx.strokeStyle = cssColour(base, (1 - ph) * 0.3 * p.ripple * (0.5 + level))
          ctx.stroke()
        }
      }
      // soft light behind the sphere
      const glow = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.7)
      glow.addColorStop(0, cssColour(base, 0.28 * p.bright)); glow.addColorStop(1, cssColour(base, 0))
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(cx, cy, R * 1.7, 0, TAU); ctx.fill()
      // body
      ctx.save()
      ctx.beginPath()
      for (let i = 0; i <= POINTS; i++) {
        const a = (i / POINTS) * TAU
        const r = R * (1 + p.wob * 0.35 * (Math.sin(3 * a + t * p.swirl * 1.4) + 0.6 * Math.sin(5 * a - t * 1.3) + level * 0.8 * Math.sin(7 * a + t * 3)))
        const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a)
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y)
      }
      ctx.closePath(); ctx.clip()
      const body = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.4, R * 0.1, cx, cy, R * 1.15)
      body.addColorStop(0, cssColour(light, 1)); body.addColorStop(0.45, cssColour(base, 1)); body.addColorStop(1, cssColour(dark, 1))
      ctx.fillStyle = body; ctx.fillRect(cx - R * 1.4, cy - R * 1.4, R * 2.8, R * 2.8)
      for (let j = 0; j < 5; j++) {
        const lx = cx + R * 0.55 * Math.sin(t * p.swirl * (0.6 + 0.17 * j) + j * 1.7)
        const ly = cy + R * 0.55 * Math.cos(t * p.swirl * (0.5 + 0.13 * j) + j * 2.3)
        const lr = R * (0.55 + 0.12 * Math.sin(t * 0.8 + j))
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr)
        g.addColorStop(0, cssColour(second, 0.6 * p.bright)); g.addColorStop(1, cssColour(second, 0))
        ctx.fillStyle = g; ctx.fillRect(lx - lr, ly - lr, lr * 2, lr * 2)
      }
      if (p.band > 0.02) {
        const a = t * 2.2
        ctx.beginPath(); ctx.arc(cx, cy, R * 0.9, a, a + 1.3)
        ctx.lineWidth = R * 0.16; ctx.lineCap = 'round'; ctx.strokeStyle = cssColour(WHITE, 0.45 * p.band); ctx.stroke()
      }
      const rim = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R * 1.05)
      rim.addColorStop(0, cssColour(NAVY, 0)); rim.addColorStop(1, cssColour(NAVY, 0.4))
      ctx.fillStyle = rim; ctx.fillRect(cx - R * 1.4, cy - R * 1.4, R * 2.8, R * 2.8)
      const spec = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.45, 0, cx - R * 0.35, cy - R * 0.45, R * 0.5)
      spec.addColorStop(0, cssColour(WHITE, 0.32)); spec.addColorStop(1, cssColour(WHITE, 0))
      ctx.fillStyle = spec; ctx.fillRect(cx - R, cy - R, R * 2, R * 2)
      ctx.restore()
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
  return <canvas ref={canvas} className={cx(styles.orb, className)} role="img" aria-label={text} style={{ width: size, height: size }} />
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
  /** Change it when a new turn begins so the old line crossfades out. */
  turn?: string | number
  /** Assistant reads in the foreground colour, the person in secondary, system smaller and muted. */
  speaker?: 'user' | 'assistant' | 'system'
  /** Set when the turn is finished to announce it to screen readers. */
  complete?: boolean
  /** Extra class on the wrapper. */
  className?: string
}

/** One line of live transcript. Words settle in from a soft blur and a new turn crossfades in. */
export function VoiceTranscript({ text, turn = 0, speaker = 'assistant', complete = false, className }: VoiceTranscriptProps) {
  const reduced = useReducedMotion()
  const words = text.split(/\s+/).filter(Boolean)
  return (
    <div className={cx(styles.transcript, className)} data-speaker={speaker}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.p key={turn} className={styles.line} aria-hidden="true" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={transitions.enter}>
          {words.map((w, i) => (
            <Fragment key={i}>
              <motion.span className={styles.word} initial={reduced ? { opacity: 0 } : { opacity: 0, filter: `blur(${blur.soft}px)` }} animate={reduced ? { opacity: 1 } : { opacity: 1, filter: 'blur(0px)' }} transition={{ duration: duration.standard, ease: easing.enter, delay: reduced ? 0 : Math.min(i, 6) * stagger.word * 0.5 }}>{w}</motion.span>{' '}
            </Fragment>
          ))}
        </motion.p>
      </AnimatePresence>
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
  /** Extra class on the pill. */
  className?: string
}

/** Call controls in one pill: a start button at rest, and mute, a running clock and end once the session is live. */
export function VoiceControls({ active = false, muted = false, elapsed = 0, onStart, onMuteChange, onEnd, startLabel = 'Start voice chat', className }: VoiceControlsProps) {
  const reduced = useReducedMotion()
  const muteRef = useRef<HTMLButtonElement>(null)
  const startRef = useRef<HTMLButtonElement>(null)
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    ;(active ? muteRef : startRef).current?.focus()
  }, [active])
  const m = Math.floor(elapsed / 60), s = Math.floor(elapsed % 60)
  const face = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } } : { initial: { opacity: 0, scale: 0.92, filter: `blur(${blur.subtle}px)` }, animate: { opacity: 1, scale: 1, filter: 'blur(0px)' }, exit: { opacity: 0, scale: 0.92, filter: `blur(${blur.subtle}px)` } }
  return (
    <motion.div layout={!reduced} className={cx(styles.pill, className)} data-active={active || undefined} style={{ borderRadius: 'var(--radius-pill)' }} transition={spring.morph}>
      <AnimatePresence mode="popLayout" initial={false}>
        {active ? (
          <motion.div key="live" className={styles.live} {...face} transition={transitions.press}>
            <button ref={muteRef} type="button" className={styles.round} aria-pressed={muted} aria-label={muted ? 'Unmute microphone' : 'Mute'} onClick={() => onMuteChange?.(!muted)}>
              {muted ? <MicOff size={18} aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
            </button>
            <span className={styles.clock} role="timer" aria-label={`${m} minutes ${s} seconds`}>{m}:{String(s).padStart(2, '0')}</span>
            <button type="button" className={styles.round} data-end="" aria-label="End call" onClick={onEnd}><PhoneOff size={18} aria-hidden="true" /></button>
          </motion.div>
        ) : (
          <motion.div key="start" className={styles.live} {...face} transition={transitions.press}>
            <button ref={startRef} type="button" className={styles.start} onClick={onStart}><Mic size={18} aria-hidden="true" /><span>{startLabel}</span></button>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/* ---------- session ---------- */
const phases: VoiceOrbState[] = ['listening', 'thinking', 'speaking']
const lines: Record<VoiceOrbState, { text: string; speaker: 'user' | 'assistant' }> = {
  idle: { text: 'Ask about your calendar.', speaker: 'user' },
  listening: { text: 'What is left before the release?', speaker: 'user' },
  thinking: { text: '', speaker: 'assistant' },
  speaking: { text: 'Two checks are open: the changelog and the accessibility pass.', speaker: 'assistant' },
}

/** A voice mode surface: the orb, a live transcript and call controls. Microphone level only, with permission. */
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
  useInterval(() => setPhase((p) => phases[(phases.indexOf(p) + 1) % phases.length]), autoAdvance && active && !muted ? 3600 : null)
  const status = muted ? 'Muted' : phase === 'idle' ? 'Ready' : phase[0].toUpperCase() + phase.slice(1)
  return (
    <section className={styles.card} aria-label="Voice session">
      <p className={styles.status} role="status">{status}</p>
      <VoiceOrb state={phase} muted={muted} inputLevel={mic.level} size={orbSize} />
      <VoiceTranscript text={shown} turn={phase === 'idle' ? 'idle' : phase} speaker={line.speaker} complete={!active || stream.done} />
      <VoiceControls
        active={active} muted={muted} elapsed={elapsed}
        onStart={() => { setPhase('listening'); setElapsed(0) }}
        onMuteChange={setMuted}
        onEnd={() => { setPhase('idle'); setMuted(false); setElapsed(0) }}
      />
      <p className={styles.caption}>Microphone level only, with permission.</p>
    </section>
  )
}
