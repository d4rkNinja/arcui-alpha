'use client'
import { AnimatePresence, motion } from 'motion/react'
import { AlertCircle, ArrowUp, Check, Mic, MicOff, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { transitions } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import SegmentedControl from '../segmented-control/segmented-control'
import styles from './voice-input.module.css'

export type DictationStatus = 'idle' | 'starting' | 'listening' | 'processing' | 'denied' | 'error'
export type DictationErrorCode = 'not-allowed' | 'unsupported' | 'network' | 'no-speech' | 'unknown'
/** Live text of one dictation session. Interim words may still change. */
export interface DictationTranscript {
  final: string
  interim: string
}
export interface DictationHandlers {
  onTranscript(transcript: DictationTranscript): void
  /** Microphone level from 0 to 1. */
  onLevel(level: number): void
  onSpeechEnd(): void
  onError(code: DictationErrorCode): void
}
/** The adapter contract: resolve once audio flows, reject with DictationError("not-allowed") for a blocked microphone. */
export type DictationRecognizer = (handlers: DictationHandlers, signal: AbortSignal) => Promise<{ stop(): Promise<string> }>

export class DictationError extends Error {
  code: DictationErrorCode
  constructor(code: DictationErrorCode) {
    super(code)
    this.code = code
  }
}

const SCRIPT = 'Reply to Priya that the pricing review moves to Thursday at 2 PM, and ask her to bring the renewal numbers.'

/** Scripted speech with interim words and speech-like levels. It never touches the microphone. */
export function createSimulatedRecognizer(options: { script?: string; deny?: boolean; startDelay?: number; finalizeDelay?: number; wordInterval?: number } = {}): DictationRecognizer {
  const { script = SCRIPT, deny = false, startDelay = 300, finalizeDelay = 300, wordInterval = 170 } = options
  return (handlers, signal) =>
    new Promise((resolve, reject) => {
      const timers: number[] = []
      const intervals: number[] = []
      const clear = () => {
        timers.forEach((id) => window.clearTimeout(id))
        intervals.forEach((id) => window.clearInterval(id))
      }
      signal.addEventListener('abort', () => {
        clear()
        reject(new DOMException('Aborted', 'AbortError'))
      })
      if (deny) {
        timers.push(window.setTimeout(() => reject(new DictationError('not-allowed')), startDelay))
        return
      }
      const words = script.split(/\s+/).filter(Boolean)
      let shown = 0
      let beat = 0
      timers.push(
        window.setTimeout(() => {
          resolve({
            stop: () =>
              new Promise<string>((done) => {
                clear()
                handlers.onLevel(0)
                window.setTimeout(() => done(words.slice(0, shown).join(' ')), finalizeDelay)
              }),
          })
          intervals.push(
            window.setInterval(() => {
              shown = Math.min(words.length, shown + 1)
              const split = shown >= words.length ? shown : Math.max(0, shown - 1)
              handlers.onTranscript({ final: words.slice(0, split).join(' '), interim: words.slice(split, shown).join(' ') })
              if (shown >= words.length) {
                handlers.onSpeechEnd()
                window.clearInterval(intervals[0])
              }
            }, wordInterval),
          )
          intervals.push(
            window.setInterval(() => {
              beat += 1
              const talking = shown < words.length
              handlers.onLevel(talking ? 0.2 + 0.7 * Math.abs(Math.sin(beat * 0.9)) * (0.55 + 0.45 * Math.sin(beat * 0.31)) : 0.03)
            }, 60),
          )
        }, startDelay),
      )
    })
}

/** Browser SpeechRecognition (Chrome, Edge, Safari). Rejects with "unsupported" where it is missing. */
export function createWebSpeechRecognizer(options: { lang?: string } = {}): DictationRecognizer {
  return async (handlers, signal) => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike; webkitSpeechRecognition?: new () => SpeechRecognitionLike }
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition
    if (!Ctor) throw new DictationError('unsupported')
    const rec = new Ctor()
    rec.lang = options.lang ?? 'en-US'
    rec.continuous = true
    rec.interimResults = true
    let finalText = ''
    rec.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        const text = result?.[0]?.transcript ?? ''
        if (result?.isFinal) finalText += `${finalText ? ' ' : ''}${text.trim()}`
        else interim += text
      }
      handlers.onTranscript({ final: finalText, interim: interim.trim() })
    }
    rec.onerror = (event) => handlers.onError(event.error === 'not-allowed' ? 'not-allowed' : event.error === 'no-speech' ? 'no-speech' : 'unknown')
    rec.onspeechend = () => handlers.onSpeechEnd()
    signal.addEventListener('abort', () => rec.abort())
    rec.start()
    return {
      stop: () =>
        new Promise<string>((resolve) => {
          rec.onend = () => resolve(finalText)
          rec.stop()
        }),
    }
  }
}
interface SpeechRecognitionLike {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0?: { transcript: string } }> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onspeechend: (() => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
  abort(): void
}

export interface UseDictationOptions {
  recognizer: DictationRecognizer
  /** Seconds before listening stops and inserts on its own. 0 turns the limit off. */
  maxDuration?: number
  onTranscript?: (transcript: DictationTranscript) => void
  onCommit?: (text: string) => void
  onCancel?: () => void
  onSpeechEnd?: () => void
  onStatusChange?: (status: DictationStatus, error?: DictationErrorCode) => void
}

/** The state machine behind the mic: idle, starting, listening, processing, then idle, or denied and error. */
export function useDictation(options: UseDictationOptions) {
  const [status, setStatusState] = useState<DictationStatus>('idle')
  const [transcript, setTranscript] = useState<DictationTranscript>({ final: '', interim: '' })
  const [error, setError] = useState<DictationErrorCode | undefined>()
  const [startedAt, setStartedAt] = useState(0)
  const [speechEnded, setSpeechEnded] = useState(false)
  const levelRef = useRef(0)
  const opts = useRef(options)
  const control = useRef<AbortController | null>(null)
  const session = useRef<{ stop(): Promise<string> } | null>(null)
  const limit = useTimeout()
  useEffect(() => {
    opts.current = options
  })
  useEffect(() => () => control.current?.abort(), [])

  const setStatus = useCallback((next: DictationStatus, code?: DictationErrorCode) => {
    setStatusState(next)
    setError(code)
    opts.current.onStatusChange?.(next, code)
  }, [])

  const reset = useCallback(() => {
    setTranscript({ final: '', interim: '' })
    setSpeechEnded(false)
    levelRef.current = 0
  }, [])

  const confirm = useCallback(() => {
    const live = session.current
    if (!live) return
    session.current = null
    setStatus('processing')
    void live.stop().then((text) => {
      control.current = null
      opts.current.onCommit?.(text.trim())
      reset()
      setStatus('idle')
    })
  }, [reset, setStatus])

  const start = useCallback(() => {
    control.current?.abort()
    const ac = new AbortController()
    control.current = ac
    reset()
    setStatus('starting')
    const active = () => control.current === ac && !ac.signal.aborted
    opts
      .current.recognizer(
        {
          onTranscript: (t) => {
            if (!active()) return
            setTranscript(t)
            opts.current.onTranscript?.(t)
          },
          onLevel: (level) => {
            levelRef.current = level
          },
          onSpeechEnd: () => {
            if (!active()) return
            setSpeechEnded(true)
            opts.current.onSpeechEnd?.()
          },
          onError: (code) => {
            if (active()) setStatus(code === 'not-allowed' ? 'denied' : 'error', code)
          },
        },
        ac.signal,
      )
      .then((live) => {
        if (!active()) return
        session.current = live
        setStartedAt(Date.now())
        setStatus('listening')
        const max = opts.current.maxDuration ?? 120
        if (max > 0) limit(confirm, max * 1000)
      })
      .catch((err: unknown) => {
        if (!active()) return
        const code = err instanceof DictationError ? err.code : 'unknown'
        setStatus(code === 'not-allowed' ? 'denied' : 'error', code)
      })
  }, [confirm, limit, reset, setStatus])

  const cancel = useCallback(() => {
    control.current?.abort()
    control.current = null
    session.current = null
    reset()
    setStatus('idle')
    opts.current.onCancel?.()
  }, [reset, setStatus])

  const dismiss = useCallback(() => {
    reset()
    setStatus('idle')
  }, [reset, setStatus])

  return { status, transcript, error, startedAt, speechEnded, levelRef, start, confirm, cancel, dismiss }
}

const BARS = 28
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

function Wave({ level, active }: { level: RefObject<number>; active: boolean }) {
  const reduced = useReducedMotion()
  const bars = useRef<(HTMLSpanElement | null)[]>([])
  useEffect(() => {
    if (!active || reduced) return
    const history = new Array<number>(BARS).fill(0.06)
    let last = 0
    let raf = 0
    const tick = (time: number) => {
      if (time - last > 55) {
        last = time
        history.push(Math.max(0.06, level.current ?? 0))
        history.shift()
        history.forEach((value, i) => {
          const node = bars.current[i]
          if (node) node.style.transform = `scaleY(${value})`
        })
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [active, reduced, level])
  return (
    <span className={styles.wave} aria-hidden="true">
      {Array.from({ length: BARS }, (_, i) => (
        <span key={i} ref={(node) => { bars.current[i] = node }} style={reduced ? { transform: `scaleY(${0.18 + 0.5 * Math.abs(Math.sin(i * 0.6))})` } : { transform: 'scaleY(0.06)' }} />
      ))}
    </span>
  )
}

export interface VoiceInputProps {
  /** Field text, controlled. */
  value?: string
  /** Initial field text when uncontrolled. */
  defaultValue?: string
  /** Called on typing, after a dictation is inserted, and when the field clears on send. */
  onValueChange?: (value: string) => void
  /** Field placeholder. */
  placeholder?: string
  /** Speech source. Defaults to a simulated recognizer that never touches the microphone. */
  recognizer?: DictationRecognizer
  /** The sentence the simulated recognizer speaks. Ignored with a custom recognizer. */
  transcript?: string
  /** Live, cumulative transcript of the current session. */
  onTranscript?: (transcript: DictationTranscript) => void
  /** Final text of a session, after it was appended to the field. */
  onCommit?: (text: string) => void
  /** Same as onCommit, kept for older call sites. */
  onInsert?: (text: string) => void
  /** Sends the message. The send button shows a spinner while the promise is pending and the field clears when it resolves. */
  onSend?: (text: string) => void | Promise<void>
  /** Every state change, with the error code for denied and error. */
  onStatusChange?: (status: DictationStatus, error?: DictationErrorCode) => void
  /** Loops a scripted dictation (listen, insert, send) until the first pointer, key or focus inside the card. Only with the simulated recognizer. */
  autoPlay?: boolean
  /** Seconds before listening stops and inserts on its own. 0 turns the limit off. */
  maxDuration?: number
  /** Name and mark of the transcription model, shown at the start of the footer. null hides it. */
  model?: { name: string; mark?: ReactNode } | null
  /** Disables the field, mic and send. */
  disabled?: boolean
  /** Accessible name of the field. */
  'aria-label'?: string
  /** Class on the root. */
  className?: string
}

const STATUS_TEXT: Record<DictationStatus, string> = {
  idle: 'Ready',
  starting: 'Starting',
  listening: 'Recording',
  processing: 'Transcribing',
  denied: 'Blocked',
  error: 'Failed',
}

/**
 * A message composer with voice input. The mic grows into a recording pill with a live waveform, a timer, cancel and insert,
 * and words stream into the field as you speak, muted until the recognizer settles them. The default recognizer is simulated.
 */
export function VoiceInput({
  value,
  defaultValue = '',
  onValueChange,
  placeholder = 'Reply or dictate a message',
  recognizer,
  transcript: script,
  onTranscript,
  onCommit,
  onInsert,
  onSend,
  onStatusChange,
  autoPlay,
  maxDuration = 120,
  model = null,
  disabled = false,
  'aria-label': ariaLabel = 'Message',
  className,
}: VoiceInputProps) {
  const reduced = useReducedMotion()
  const simulated = !recognizer
  const [auto, setAuto] = useState(autoPlay ?? simulated)
  const [inner, setInner] = useState(defaultValue)
  const [sending, setSending] = useState(false)
  const [live, setLive] = useState('')
  const [unsent, setUnsent] = useState(false)
  const [now, setNow] = useState(0)
  const [onScreen, setOnScreen] = useState(true)
  const text = value ?? inner
  const textRef = useRef(text)
  const root = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const insertButton = useRef<HTMLButtonElement>(null)
  const micButton = useRef<HTMLButtonElement>(null)
  const started = useRef(false)
  const byUser = useRef(false)
  const autoLater = useTimeout()
  const sendLater = useTimeout()
  useEffect(() => {
    textRef.current = text
  })

  const setText = useCallback(
    (next: string) => {
      if (value === undefined) setInner(next)
      onValueChange?.(next)
    },
    [value, onValueChange],
  )

  const engine = useRef<DictationRecognizer>(recognizer ?? createSimulatedRecognizer({ script }))
  useEffect(() => {
    engine.current = recognizer ?? createSimulatedRecognizer({ script })
  }, [recognizer, script])

  const dictation = useDictation({
    recognizer: (handlers, signal) => engine.current(handlers, signal),
    maxDuration,
    onTranscript,
    onCommit: (words) => {
      if (words) {
        const next = [textRef.current, words].filter(Boolean).join(' ')
        setText(next)
        setLive(`Inserted ${words.split(/\s+/).length} words into the message`)
        if (byUser.current) requestAnimationFrame(() => field.current?.focus())
      }
      onCommit?.(words)
      onInsert?.(words)
    },
    onCancel: () => {
      setLive('Recording discarded')
      if (byUser.current) requestAnimationFrame(() => micButton.current?.focus())
    },
    onStatusChange: (next, code) => {
      onStatusChange?.(next, code)
      if (next === 'listening') setLive(simulated ? 'Recording. This is a simulation, no sound is captured' : 'Recording')
      if (next === 'processing') setLive('Turning speech into text')
      if (next === 'denied') setLive('The microphone is blocked in site settings')
      if (next === 'error') setLive('Dictation failed. Try again')
    },
  })
  const { status, transcript, startedAt, speechEnded, levelRef } = dictation
  const listening = status === 'listening'
  const seconds = listening ? Math.max(0, Math.floor((now - startedAt) / 1000)) : 0

  useInterval(() => setNow(Date.now()), listening ? 250 : null)

  // Insert is disabled until audio flows, so it takes focus once listening starts.
  useEffect(() => {
    if (listening && byUser.current) insertButton.current?.focus()
  }, [listening])

  // Keep the loop on pause while off screen.
  useEffect(() => {
    const node = root.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver(([entry]) => setOnScreen(entry?.isIntersecting ?? true))
    seen.observe(node)
    return () => seen.disconnect()
  }, [])

  const send = useCallback(() => {
    const message = textRef.current.trim()
    if (!message || sending) return
    setSending(true)
    setUnsent(false)
    setLive('Sending')
    const done = () => {
      setText('')
      setSending(false)
      setLive('Message sent')
    }
    if (onSend) {
      void Promise.resolve(onSend(message)).then(done, () => {
        setSending(false)
        setUnsent(true)
        setLive('')
      })
    } else sendLater(done, 700)
  }, [onSend, sending, sendLater, setText])

  const begin = useCallback(
    (fromUser: boolean) => {
      byUser.current = fromUser
      dictation.start()
    },
    [dictation],
  )

  // The scripted loop: listen, insert, send, clear, again. Callbacks live in a ref so a re-render never restarts the timer.
  const api = useRef({ send, begin, confirm: dictation.confirm })
  useEffect(() => {
    api.current = { send, begin, confirm: dictation.confirm }
  })
  useEffect(() => {
    if (!auto || !onScreen || disabled) return
    if (status === 'idle' && !sending) {
      if (text.trim()) autoLater(() => api.current.send(), 1100)
      else {
        autoLater(() => api.current.begin(false), started.current ? 1400 : 250)
        started.current = true
      }
    } else if (status === 'listening' && speechEnded) autoLater(() => api.current.confirm(), 900)
  }, [auto, onScreen, disabled, status, sending, text, speechEnded, autoLater])

  const touch = () => setAuto(false)
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!listening) return
    if (event.key === 'Enter') {
      event.preventDefault()
      dictation.confirm()
    } else if (event.key === 'Escape') {
      event.preventDefault()
      dictation.cancel()
    }
  }
  const fieldKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      send()
    }
  }

  const face = listening || status === 'starting' ? 'rec' : status === 'processing' ? 'busy' : status === 'denied' || status === 'error' ? 'error' : 'mic'
  const recording = listening || status === 'starting'
  const settle = { duration: duration.standard, ease: easing.enter }
  const faceMotion = reduced ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: duration.instant } } : { initial: { opacity: 0, scale: 0.9 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.95 }, transition: transitions.press }

  // The pill is revealed from the mic's end, so it reads as the mic opening up.
  const grow = { initial: { opacity: 0, clipPath: 'inset(0% 0% 0% 80% round 999px)' }, animate: { opacity: 1, clipPath: 'inset(0% 0% 0% 0% round 999px)' }, exit: { opacity: 0, transition: { duration: duration.instant } }, transition: transitions.morph }

  return (
    <div ref={root} className={[styles.root, className].filter(Boolean).join(' ')} data-house="" data-listening={listening || undefined} data-disabled={disabled || undefined} onKeyDown={onKeyDown} onPointerDownCapture={touch} onKeyDownCapture={touch} onFocusCapture={touch}>
      <div className={styles.fieldWrap}>
        {recording || status === 'processing' ? (
          <div className={styles.live} role="textbox" aria-readonly="true" aria-label={ariaLabel}>
            {text && <span>{text} </span>}
            <span>{transcript.final}</span>
            {transcript.interim && <span className={styles.interim}> {transcript.interim}</span>}
            {!text && !transcript.final && !transcript.interim && <span className={styles.hint}>Listening…</span>}
          </div>
        ) : (
          <textarea ref={field} className={styles.field} aria-label={ariaLabel} rows={2} placeholder={placeholder} value={text} disabled={disabled || sending} onChange={(event) => { setUnsent(false); setText(event.target.value) }} onKeyDown={fieldKey} />
        )}
      </div>
      <AnimatePresence initial={false}>
        {unsent && face !== 'error' && (
          <motion.p key="unsent" className={styles.blocked} role="alert" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={settle}>
            <AlertCircle size={iconSize.md} aria-hidden="true" />
            <span>The message did not send. Your text is still here.</span>
            <button type="button" className={styles.retry} onClick={send}>
              Try again
            </button>
          </motion.p>
        )}
        {face === 'error' && (
          <motion.p key="blocked" className={styles.blocked} role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={settle}>
            {status === 'denied' ? <MicOff size={iconSize.md} aria-hidden="true" /> : <AlertCircle size={iconSize.md} aria-hidden="true" />}
            <span>{status === 'denied' ? 'The microphone is blocked in site settings' : 'Dictation failed'}</span>
            <button type="button" className={styles.retry} onClick={() => begin(true)}>
              Try again
            </button>
          </motion.p>
        )}
      </AnimatePresence>
      <div className={styles.footer}>
        <div className={styles.left}>
          {recording ? (
            <span className={styles.keys}>
              <span><kbd>Enter</kbd> inserts</span>
              <span><kbd>Esc</kbd> cancels</span>
            </span>
          ) : model ? (
            <span className={styles.model}>
              {model.mark}
              <span>{model.name}</span>
              <span className={styles.state} data-state={status}>{STATUS_TEXT[status]}</span>
            </span>
          ) : null}
        </div>
        <div className={styles.right}>
          <AnimatePresence mode="popLayout" initial={false}>
            {recording ? (
              <motion.span key="rec" className={styles.pill} {...(reduced ? faceMotion : grow)}>
                <button type="button" className={styles.icon} aria-label="Cancel" onClick={dictation.cancel}>
                  <X size={iconSize.md} aria-hidden="true" />
                </button>
                <Wave level={levelRef} active={listening} />
                <span className={styles.timer} role="timer" aria-label="Elapsed time">{clock(seconds)}</span>
                <button ref={insertButton} type="button" className={`${styles.icon} ${styles.insert}`} aria-label="Insert" disabled={!listening} onClick={dictation.confirm}>
                  <Check size={iconSize.md} aria-hidden="true" />
                </button>
              </motion.span>
            ) : face === 'busy' ? (
              <motion.span key="busy" className={styles.icon} {...faceMotion}>
                <span className={styles.spin} role="status" aria-label="Transcribing" />
              </motion.span>
            ) : (
              <motion.span key="mic" className={styles.face} {...faceMotion}>
                <button ref={micButton} type="button" className={styles.mic} aria-label="Dictate" title="Dictate" disabled={disabled || sending} onClick={() => begin(true)}>
                  <Mic size={iconSize.lg} aria-hidden="true" />
                </button>
              </motion.span>
            )}
          </AnimatePresence>
          <motion.button type="button" className={styles.send} aria-label={sending ? 'Sending' : 'Send'} disabled={disabled || sending || listening || !text.trim()} whileTap={reduced ? undefined : { scale: 0.94 }} transition={transitions.press} onClick={send}>
            {sending ? <span className={styles.spinSm} aria-hidden="true" /> : <ArrowUp size={iconSize.md} aria-hidden="true" />}
          </motion.button>
        </div>
      </div>
      <span className={styles.srOnly} role="status" aria-live="polite">
        {live}
      </span>
    </div>
  )
}

/** The composer with a switch that allows or blocks the simulated microphone, so both paths can be tried. */
export function VoiceInputDemo(props: VoiceInputProps) {
  const [mic, setMic] = useState('allowed')
  const recognizer = createSimulatedRecognizer({ script: props.transcript, deny: mic === 'blocked' })
  return (
    <div className={styles.demo} data-house="">
      <VoiceInput key={mic} {...props} recognizer={props.recognizer ?? recognizer} autoPlay={props.autoPlay ?? false}
        disabled={mic === 'off'} defaultValue={mic === 'fails' ? 'The pricing review moves to Thursday.' : props.defaultValue}
        onSend={mic === 'fails' ? () => new Promise((_, reject) => window.setTimeout(reject, 700)) : props.onSend} />
      <SegmentedControl
        label="Preview state"
        value={mic}
        onValueChange={setMic}
        options={[
          { value: 'allowed', label: 'Mic allowed' },
          { value: 'blocked', label: 'Mic blocked' },
          { value: 'fails', label: 'Send fails' },
          { value: 'off', label: 'Disabled' },
        ]}
      />
      <p className={styles.note}>Dictation and sending are simulated. No sound is recorded.</p>
    </div>
  )
}
