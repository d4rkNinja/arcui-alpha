'use client'
import { animate, motion } from 'motion/react'
import { Check, Copy, Pause, Play, RotateCcw, CircleX, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import s from './terminal.module.css'

export type TerminalTone = 'default' | 'muted' | 'success' | 'warning' | 'danger' | 'accent'
export type TerminalOutput =
  | string
  | { text: string; tone?: TerminalTone; delay?: number }
  | { kind: 'progress'; label: string; seconds?: number; delay?: number }
  | { kind: 'task'; label: string; done?: string; seconds?: number; delay?: number }
export type TerminalStep = {
  /** The command that is typed. */
  command: string
  /** Lines printed after the command. */
  output?: TerminalOutput[]
  /** Working directory shown from this step on. */
  cwd?: string
  /** Rest in seconds after the output. */
  pause?: number
}

const sampleSteps: TerminalStep[] = [
  {
    command: 'npx create-next-app@latest acme --ts --app',
    output: [
      { text: 'Creating a new Next.js app in ~/acme', tone: 'muted', delay: 0.2 },
      { kind: 'progress', label: 'Installing dependencies', seconds: 2.7, delay: 0.2 },
      { text: 'Success! Created acme at ~/acme', tone: 'success', delay: 0.3 },
    ],
    pause: 0.6,
  },
  {
    command: 'npx shadcn@latest add button card',
    cwd: '~/acme',
    output: [
      { kind: 'task', label: 'Adding components', done: '1.4s', seconds: 1.4, delay: 0.2 },
      { text: 'Added button and card to components/ui', tone: 'success', delay: 0.2 },
    ],
    pause: 0.6,
  },
  {
    command: 'npm run dev',
    output: [
      { text: 'Next.js 15 starting', tone: 'accent', delay: 0.3 },
      { text: 'Local: http://localhost:3000', tone: 'muted', delay: 0.2 },
      { text: 'Ready in 612ms', tone: 'success', delay: 0.4 },
    ],
    pause: 0.5,
  },
]

type Compiled =
  | { kind: 'cmd'; cwd: string; command: string; start: number; times: number[]; end: number }
  | { kind: 'text'; at: number; text: string; tone: TerminalTone }
  | { kind: 'progress'; at: number; label: string; dur: number }
  | { kind: 'task'; at: number; label: string; done: string; dur: number }

const hash = (text: string) => Array.from(text).reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7)

function compile(steps: TerminalStep[], cwd0: string) {
  const lines: Compiled[] = []
  const starts: number[] = []
  let t = 0
  let cwd = cwd0
  for (const step of steps) {
    cwd = step.cwd ?? cwd
    const rnd = seeded(hash(step.command))
    t += 0.35 + rnd() * 0.2
    const start = t
    starts.push(start)
    const times: number[] = []
    Array.from(step.command).forEach((ch, i) => {
      const prev = step.command[i - 1]
      let gap = 0.034 + rnd() * 0.04
      if (prev === ' ') gap += 0.07
      if (/[@_\-:"'>|&/]/.test(ch)) gap += 0.04
      t += gap
      times.push(t)
    })
    lines.push({ kind: 'cmd', cwd, command: step.command, start, times, end: t })
    for (const out of step.output ?? []) {
      if (typeof out === 'string') {
        t += 0.2
        lines.push({ kind: 'text', at: t, text: out, tone: 'default' })
      } else if ('kind' in out) {
        t += out.delay ?? 0.2
        const dur = out.seconds ?? 1.2
        if (out.kind === 'progress') lines.push({ kind: 'progress', at: t, label: out.label, dur })
        else lines.push({ kind: 'task', at: t, label: out.label, done: out.done ?? `${dur.toFixed(1)}s`, dur })
        t += dur
      } else {
        t += out.delay ?? 0.2
        lines.push({ kind: 'text', at: t, text: out.text, tone: out.tone ?? 'default' })
      }
    }
    t += step.pause ?? 0.5
  }
  lines.push({ kind: 'cmd', cwd, command: '', start: t, times: [], end: t })
  return { lines, starts, total: t + 1 }
}

/** Quick start, a stall around the middle, steady finish. */
function progressAt(p: number) {
  if (p <= 0) return 0
  if (p >= 1) return 1
  if (p < 0.3) return 0.45 * (p / 0.3)
  if (p < 0.55) return 0.45 + 0.05 * ((p - 0.3) / 0.25)
  return 0.5 + 0.5 * ((p - 0.55) / 0.45)
}

type Kind = 'prog' | 'flag' | 'path' | 'str' | 'op' | 'env' | 'arg'
function classify(command: string): Kind[] {
  const kinds: Kind[] = new Array(command.length).fill('arg')
  let first = true
  const re = /"[^"]*"|'[^']*'|\S+/g
  let m: RegExpExecArray | null
  while ((m = re.exec(command))) {
    const w = m[0]
    let k: Kind = 'arg'
    if (w.startsWith('"') || w.startsWith("'")) k = 'str'
    else if (/^(&&|\|\||\||>>?|;)$/.test(w)) { k = 'op'; first = true }
    else if (/^[A-Z_]+=/.test(w)) k = 'env'
    else if (first) { k = 'prog'; first = false }
    else if (w.startsWith('-')) k = 'flag'
    else if (/[@/]|^~|^\./.test(w)) k = 'path'
    for (let i = 0; i < w.length; i++) kinds[m.index + i] = k
  }
  return kinds
}

const braille = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏']
const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`

function Typed({ command, count }: { command: string; count: number }) {
  const kinds = useMemo(() => classify(command), [command])
  const parts: ReactNode[] = []
  let i = 0
  while (i < count) {
    let j = i
    while (j < count && kinds[j] === kinds[i]) j++
    parts.push(<span key={i} className={s[kinds[i]]}>{command.slice(i, j)}</span>)
    i = j
  }
  return <>{parts}</>
}

function Text({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/\S+)/g)
  return <>{parts.map((p, i) => (i % 2 ? <span key={i} className={s.link}>{p}</span> : p))}</>
}

/** Props for the terminal. */
export type TerminalProps = {
  /** The session in order. */
  steps?: TerminalStep[]
  /** Window title in the title bar. */
  title?: string
  /** Working directory shown in the prompt until a step sets its own. */
  cwd?: string
  /** Prompt symbol after the working directory. */
  symbol?: string
  /** Multiplies the playback pace. */
  speed?: number
  /** Holds playback where it is. */
  paused?: boolean
  /** Plays the session again after a short rest. */
  loop?: boolean
  /** Visible rows. */
  rows?: number
  /** Shows a copy button that copies every command. */
  copyable?: boolean
  /** Session time in seconds shown on first render. */
  initialTime?: number
  /** Accessible name of the figure. */
  label?: string
  /** Optional visible caption. */
  caption?: ReactNode
  /** Extra class on the root figure. */
  className?: string
  /** Inline styles on the root figure. */
  style?: CSSProperties
}

/** A terminal that types a scripted CLI session with a seeded cadence, with a scrubber, play and pause, and replay. Simulated output. */
export function Terminal({ steps = sampleSteps, title = 'zsh', cwd = '~', symbol = '$', speed = 1, paused = false, loop = true, rows = 11, copyable = true, initialTime, label = 'Terminal session', caption, className, style }: TerminalProps) {
  const reduced = useReducedMotion()
  const { lines, starts, total } = useMemo(() => compile(steps, cwd), [steps, cwd])
  const [t, setT] = useState(() => {
    if (reduced) return total
    if (initialTime !== undefined) return Math.min(initialTime, total)
    // Default: the first progress bar at 44%, as in the reference.
    const first = lines.find((l) => l.kind === 'progress')
    return first && first.kind === 'progress' ? Math.min(first.at + first.dur * 0.29, total) : Math.min(4, total)
  })
  const [playing, setPlaying] = useState(!paused)
  const [visible, setVisible] = useState(true)
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState(false)
  const [dragging, setDragging] = useState(false)
  const root = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const view = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const glide = useRef<{ stop: () => void } | null>(null)
  const [shift, setShift] = useState(0)
  const later = useTimeout()
  const rest = 1.4

  useEffect(() => {
    if (reduced) setT(total)
  }, [reduced, total])
  useEffect(() => {
    const el = root.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => () => glide.current?.stop(), [])

  const running = playing && !paused && visible && !dragging && !reduced
  useInterval(() => {
    glide.current = null
    const next = t + 0.05 * speed
    if (next < total + rest) setT(next)
    else if (loop) setT(0)
    else { setPlaying(false); setT(total) }
  }, running ? 50 : null)

  const stopGlide = () => { glide.current?.stop(); glide.current = null }
  const seek = useCallback((to: number, smooth: boolean) => {
    stopGlide()
    const target = Math.max(0, Math.min(total, to))
    if (!smooth || reduced) { setT(target); return }
    glide.current = animate(t, target, { duration: duration.considered * 2, ease: easing.inOut, onUpdate: setT })
  }, [t, total, reduced])

  const announce = (text: string) => { setNote(text); later(() => setNote(''), 2500) }
  const replay = () => { seek(0, false); setPlaying(true); announce('Replaying the session') }
  const toggle = () => { setPlaying((p) => { announce(p ? 'Paused' : 'Playing'); return !p }); if (t >= total) seek(0, false) }

  const stepIndex = starts.filter((x) => x <= t + 0.001).length
  const jump = (dir: 1 | -1) => {
    const cur = starts.filter((x) => x < t - 0.2).length
    const idx = dir === 1 ? starts.findIndex((x) => x > t + 0.05) : cur - 1
    const to = dir === 1 ? (idx < 0 ? total : starts[idx]) : idx < 0 ? 0 : starts[idx]
    seek(to, true)
    announce(`Step ${Math.max(1, starts.filter((x) => x <= to + 0.001).length)} of ${starts.length}`)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'PageDown') jump(1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'PageUp') jump(-1)
    else if (e.key === 'Home') seek(0, true)
    else if (e.key === 'End') seek(total, true)
    else if (e.key === ' ' || e.key.toLowerCase() === 'k') toggle()
    else return
    e.preventDefault()
  }
  const scrubTo = (e: PointerEvent) => {
    const r = track.current?.getBoundingClientRect()
    if (!r || !r.width) return
    seek(((e.clientX - r.left) / r.width) * total, false)
  }
  const onDown = (e: PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    scrubTo(e)
  }
  const onUp = (e: PointerEvent) => {
    const r = track.current?.getBoundingClientRect()
    setDragging(false)
    if (!r || !r.width) return
    const at = ((e.clientX - r.left) / r.width) * total
    const near = starts.find((x) => Math.abs((x / total) * r.width - (at / total) * r.width) < 8)
    if (near !== undefined) seek(near, true)
  }

  const copy = () => {
    void navigator.clipboard?.writeText(steps.map((x) => x.command).join('\n'))?.catch(() => undefined)
    setCopied(true)
    later(() => setCopied(false), 1600)
  }

  // Build the screen from time.
  const done = t >= total - 0.8
  const nodes: ReactNode[] = []
  let lastShown = -1
  lines.forEach((l, i) => {
    const at = l.kind === 'cmd' ? l.start : l.at
    if (at <= t) lastShown = i
  })
  lines.forEach((l, i) => {
    if (i > lastShown) return
    if (l.kind === 'cmd') {
      const typed = l.times.filter((x) => x <= t).length
      const showCaret = i === lastShown || typed < l.command.length
      nodes.push(
        <div key={i} className={s.line}>
          <span className={s.cwd}>{l.cwd}</span> <span className={s.symbol}>{symbol}</span>{' '}
          <Typed command={l.command} count={typed} />
          {showCaret && <span className={cx(s.caret, typed < l.command.length && typed > 0 && s.typing)} aria-hidden="true" />}
        </div>,
      )
    } else if (l.kind === 'text') {
      nodes.push(
        <div key={i} className={cx(s.line, s[`tone-${l.tone}`])}>
          {l.tone === 'success' && <Check className={s.icon} size={14} aria-hidden="true" />}
          {l.tone === 'warning' && <TriangleAlert className={s.icon} size={14} aria-hidden="true" />}
          {l.tone === 'danger' && <CircleX className={s.icon} size={14} aria-hidden="true" />}
          <Text text={l.text} />
        </div>,
      )
    } else if (l.kind === 'progress') {
      const pct = Math.round(progressAt((t - l.at) / l.dur) * 100)
      nodes.push(
        <div key={i} className={cx(s.line, s['tone-muted'], s.progress)}>
          <span>{l.label}</span>
          <span className={s.bar} aria-hidden="true"><span className={s.fill} style={{ transform: `scaleX(${pct / 100})` }} /></span>
          <span className={s.pct}>{pct}%</span>
        </div>,
      )
    } else {
      const finished = t - l.at >= l.dur
      nodes.push(
        <div key={i} className={cx(s.line, s['tone-muted'])}>
          {finished ? <Check className={cx(s.icon, s.ok)} size={14} aria-hidden="true" /> : <span className={s.spin} aria-hidden="true">{braille[Math.floor((t - l.at) * 12) % braille.length]}</span>}
          <span>{l.label}</span>
          {finished && <span className={s.done}>{l.done}</span>}
        </div>,
      )
    }
  })

  useLayoutEffect(() => {
    if (!view.current || !inner.current) return
    const next = Math.min(0, view.current.clientHeight - inner.current.offsetHeight)
    setShift((v) => (v === next ? v : next))
  })

  const pct = total ? (t / total) * 100 : 0
  const valueText = `${fmt(t)} of ${fmt(total)}, step ${Math.max(1, stepIndex)} of ${starts.length}: ${steps[Math.max(0, stepIndex - 1)]?.command ?? ''}`

  return (
    <figure ref={root} className={cx(s.root, className)} style={{ '--rows': rows, ...style } as CSSProperties} aria-label={label}>
      <div className={s.window}>
        <div className={s.titlebar}>
          <span className={s.lights} aria-hidden="true"><i /><i /><i /></span>
          <span className={s.title}>{title}</span>
          {copyable && (
            <button type="button" className={s.copy} onClick={copy} aria-label={copied ? 'Copied commands' : 'Copy commands'}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
            </button>
          )}
        </div>
        <div ref={view} className={s.screen} aria-hidden="true">
          <motion.div ref={inner} className={s.content} animate={{ y: shift }} transition={reduced ? { duration: 0 } : transitions.spring} initial={false}>
            {nodes}
          </motion.div>
        </div>
        <ol className={s.sr}>
          {steps.map((x, i) => (
            <li key={i}>
              {x.command}
              <ul>{(x.output ?? []).map((o, j) => <li key={j}>{typeof o === 'string' ? o : 'text' in o ? o.text : o.label}</li>)}</ul>
            </li>
          ))}
        </ol>
      </div>
      <div className={s.controls}>
        <button type="button" className={s.btn} onClick={toggle} aria-label={playing && !paused ? 'Pause the session' : 'Play the session'}>
          {playing && !paused ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
        </button>
        <div
          className={s.scrub}
          role="slider"
          tabIndex={0}
          aria-label="Session position"
          aria-valuemin={0}
          aria-valuemax={Math.round(total)}
          aria-valuenow={Math.round(t)}
          aria-valuetext={valueText}
          onKeyDown={onKey}
          onPointerDown={onDown}
          onPointerMove={(e) => dragging && scrubTo(e)}
          onPointerUp={onUp}
          onPointerCancel={() => setDragging(false)}
        >
          <div ref={track} className={s.track}>
            <span className={s.progressFill} style={{ width: `${pct}%` }} />
            {starts.slice(1).map((x) => <span key={x} className={s.tick} style={{ left: `${(x / total) * 100}%` }} />)}
            <span className={s.thumb} style={{ left: `${pct}%` }} />
          </div>
        </div>
        <span className={s.time}>{fmt(t)} / {fmt(total)}</span>
        <button type="button" className={s.btn} onClick={replay} aria-label="Replay the session"><RotateCcw size={16} aria-hidden="true" /></button>
      </div>
      <div className={s.sr} role="status" aria-live="polite">{note || (done && !loop ? 'Session finished' : '')}</div>
      {caption && <figcaption className={s.caption}>{caption}</figcaption>}
    </figure>
  )
}
