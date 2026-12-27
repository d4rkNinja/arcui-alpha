'use client'
import { animate, motion } from 'motion/react'
import { Check, Circle, Copy, Pause, Play, RotateCcw, CircleX, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useInterval, useTimeout } from '../../../hooks/use-timers'
import { cx, seeded } from '../../../utilities/cx'
import { tentArt } from './terminal-art'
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
    command: 'sporectl trays load shelf-2 --blend oat-straw',
    output: [
      { text: 'Scanning the barcodes on shelf 2', tone: 'muted', delay: 0.2 },
      { kind: 'progress', label: 'Counting trays', seconds: 2.6, delay: 0.2 },
      { text: '14 trays found, 2 are past their colonised date', tone: 'default', delay: 0.3 },
      { text: 'Trays S2-09 and S2-12 need to move to the cold room', tone: 'warning', delay: 0.3 },
    ],
    pause: 0.6,
  },
  {
    command: 'sporectl drip run shelf-2 --litres 3.5 --every 6h',
    cwd: 'shelf2',
    output: [
      { kind: 'task', label: 'Priming the drip line', done: '1.1s', seconds: 1.1, delay: 0.2 },
      { text: 'Drip schedule saved, first run at 18:00', tone: 'success', delay: 0.2 },
    ],
    pause: 0.6,
  },
  {
    command: 'sporectl harvest plan --window 36h --note "second flush on S2-04"',
    output: [
      { text: 'Picking order drawn up for 6 trays', tone: 'accent', delay: 0.3 },
      { text: 'Sheet: http://shed.local/harvest/plan', tone: 'muted', delay: 0.2 },
      { text: 'Ready, the first pick is at 06:15', tone: 'success', delay: 0.4 },
    ],
    pause: 0.5,
  },
]

type Compiled =
  | { kind: 'cmd'; n: number; cwd: string; command: string; start: number; times: number[]; end: number }
  | { kind: 'text'; n: number; at: number; text: string; tone: TerminalTone }
  | { kind: 'progress'; n: number; at: number; label: string; dur: number }
  | { kind: 'task'; n: number; at: number; label: string; done: string; dur: number }

const hash = (text: string) => Array.from(text).reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 2147483647, 7)

function compile(steps: TerminalStep[], cwd0: string) {
  const lines: Compiled[] = []
  const starts: number[] = []
  let t = 0
  let cwd = cwd0
  for (const step of steps) {
    cwd = step.cwd ?? cwd
    const n = starts.length + 1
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
    lines.push({ kind: 'cmd', n, cwd, command: step.command, start, times, end: t })
    for (const out of step.output ?? []) {
      if (typeof out === 'string') {
        t += 0.2
        lines.push({ kind: 'text', n, at: t, text: out, tone: 'default' })
      } else if ('kind' in out) {
        t += out.delay ?? 0.2
        const dur = out.seconds ?? 1.2
        if (out.kind === 'progress') lines.push({ kind: 'progress', n, at: t, label: out.label, dur })
        else lines.push({ kind: 'task', n, at: t, label: out.label, done: out.done ?? `${dur.toFixed(1)}s`, dur })
        t += dur
      } else {
        t += out.delay ?? 0.2
        lines.push({ kind: 'text', n, at: t, text: out.text, tone: out.tone ?? 'default' })
      }
    }
    t += step.pause ?? 0.5
  }
  lines.push({ kind: 'cmd', n: 0, cwd, command: '', start: t, times: [], end: t })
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

/** Props for the console. */
export type TerminalProps = {
  /** The session in order. */
  steps?: TerminalStep[]
  /** Title in the header band. */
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

/** A console that types a scripted mushroom shed session with a seeded cadence. A chapter list beside the output shows where the session is and jumps between commands. Simulated output. */
export function Terminal({ steps = sampleSteps, title = 'Shelf 2 console', cwd = 'shed', symbol = '$', speed = 1, paused = false, loop = true, rows = 11, copyable = true, initialTime, label = 'Mushroom shed session', caption, className, style }: TerminalProps) {
  const reduced = useReducedMotion()
  const { lines, starts, total } = useMemo(() => compile(steps, cwd), [steps, cwd])
  const [t, setT] = useState(() => {
    if (reduced) return total
    if (initialTime !== undefined) return Math.min(initialTime, total)
    // Default: the first progress row part way through its run.
    const first = lines.find((l) => l.kind === 'progress')
    return first && first.kind === 'progress' ? Math.min(first.at + first.dur * 0.29, total) : Math.min(4, total)
  })
  const [playing, setPlaying] = useState(!paused)
  const [visible, setVisible] = useState(true)
  const [note, setNote] = useState('')
  const [copied, setCopied] = useState(false)
  const root = useRef<HTMLElement>(null)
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

  const running = playing && !paused && visible && !reduced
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
  const replay = () => { seek(0, false); setPlaying(true); announce('Restarted from the top') }
  const toggle = () => { setPlaying((p) => { announce(p ? 'Playback paused' : 'Playback running'); return !p }); if (t >= total) seek(0, false) }

  const stepIndex = starts.filter((x) => x <= t + 0.001).length
  const jump = (dir: 1 | -1) => {
    const cur = starts.filter((x) => x < t - 0.2).length
    const idx = dir === 1 ? starts.findIndex((x) => x > t + 0.05) : cur - 1
    const to = dir === 1 ? (idx < 0 ? total : starts[idx]) : idx < 0 ? 0 : starts[idx]
    seek(to, true)
    announce(`Command ${Math.max(1, starts.filter((x) => x <= to + 0.001).length)} of ${starts.length}`)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') jump(1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') jump(-1)
    else if (e.key === 'Home') seek(0, true)
    else if (e.key === 'End') seek(total, true)
    else if (e.key.toLowerCase() === 'k') toggle()
    else return
    e.preventDefault()
  }
  const goTo = (i: number) => {
    seek(starts[i], true)
    if (!playing) setPlaying(true)
    announce(`Command ${i + 1} of ${starts.length}`)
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
          <span className={s.gutter}>{l.n ? String(l.n).padStart(2, '0') : ''}</span>
          <span className={s.body}>
            <span className={s.cwd}>{l.cwd}</span> <span className={s.symbol}>{symbol}</span>{' '}
            <Typed command={l.command} count={typed} />
            {showCaret && <span className={cx(s.caret, typed < l.command.length && typed > 0 && s.typing)} aria-hidden="true" />}
          </span>
        </div>,
      )
    } else if (l.kind === 'text') {
      nodes.push(
        <div key={i} className={cx(s.line, s[`tone-${l.tone}`])}>
          <span className={s.gutter} />
          <span className={s.body}>
            {l.tone === 'success' && <Check className={s.icon} size={iconSize.sm} aria-hidden="true" />}
            {l.tone === 'warning' && <TriangleAlert className={s.icon} size={iconSize.sm} aria-hidden="true" />}
            {l.tone === 'danger' && <CircleX className={s.icon} size={iconSize.sm} aria-hidden="true" />}
            <Text text={l.text} />
          </span>
        </div>,
      )
    } else if (l.kind === 'progress') {
      const pct = Math.round(progressAt((t - l.at) / l.dur) * 100)
      nodes.push(
        <div key={i} className={cx(s.line, s['tone-muted'])}>
          <span className={s.gutter} />
          <span className={cx(s.body, s.progress)}>
            <span className={s.plabel}>{l.label}</span>
            <span className={s.bar} aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
            <span className={s.pct}>{pct}%</span>
          </span>
        </div>,
      )
    } else {
      const finished = t - l.at >= l.dur
      nodes.push(
        <div key={i} className={cx(s.line, s['tone-muted'])}>
          <span className={s.gutter} />
          <span className={s.body}>
            {finished ? <Check className={cx(s.icon, s.ok)} size={iconSize.sm} aria-hidden="true" /> : <span className={s.spin} aria-hidden="true">{braille[Math.floor((t - l.at) * 12) % braille.length]}</span>}
            <span>{l.label}</span>
            {finished && <span className={s.done}>{l.done}</span>}
          </span>
        </div>,
      )
    }
  })

  useLayoutEffect(() => {
    if (!view.current || !inner.current) return
    const next = Math.min(0, view.current.clientHeight - inner.current.offsetHeight)
    setShift((v) => (v === next ? v : next))
  })

  const isPlaying = playing && !paused
  const current = Math.max(1, stepIndex)
  const chapterEnd = (i: number) => (i + 1 < starts.length ? starts[i + 1] : total)
  const fill = (i: number) => {
    const span = chapterEnd(i) - starts[i]
    return span > 0 ? Math.max(0, Math.min(1, (t - starts[i]) / span)) : 0
  }
  const doneText = (i: number) => (i + 1 < current ? 'Done' : i + 1 === current ? (done && !loop ? 'Done' : 'Running') : 'Waiting')

  return (
    <figure ref={root} data-house="" className={cx(s.root, className)} style={{ '--rows': rows, ...style } as CSSProperties} aria-label={label}>
      <div className={s.panel}>
        <div className={s.head}>
          <svg className={s.art} viewBox={tentArt.viewBox} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            {tentArt.paths.map((p) => <path key={p.d} d={p.d} fill={p.fill} />)}
          </svg>
          <span className={s.title}>{title}</span>
        </div>
        <div className={s.body2}>
          <div className={s.rail} role="group" aria-label="Commands in this session" onKeyDown={onKey}>
            <ol className={s.chapters}>
              {steps.map((x, i) => (
                <li key={i} className={s.chapter} data-state={i + 1 < current ? 'done' : i + 1 === current ? 'active' : 'next'}>
                  <button type="button" className={s.chapterBtn} onClick={() => goTo(i)} aria-current={i + 1 === current ? 'step' : undefined}>
                    <span className={s.mark} aria-hidden="true">{i + 1 < current ? <Check size={iconSize.xs} /> : <Circle size={8} />}</span>
                    <span className={s.chapterText}>
                      <span className={s.chapterCmd}>{x.command}</span>
                      <span className={s.chapterState}>{doneText(i)}</span>
                    </span>
                    <span className={s.chapterBar} aria-hidden="true"><i style={{ transform: `scaleX(${i + 1 < current ? 1 : fill(i)})` }} /></span>
                  </button>
                </li>
              ))}
            </ol>
            <span className={s.tools}>
              <button type="button" className={s.btn} onClick={toggle} aria-label={isPlaying ? 'Pause playback' : 'Start playback'}>
                {isPlaying ? <Pause size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
              </button>
              <button type="button" className={s.btn} onClick={replay} aria-label="Restart from the top"><RotateCcw size={iconSize.md} aria-hidden="true" /></button>
              {copyable && (
                <button type="button" className={s.btn} onClick={copy} aria-label={copied ? 'Commands copied' : 'Copy the commands'}>
                  {copied ? <Check size={iconSize.md} aria-hidden="true" /> : <Copy size={iconSize.md} aria-hidden="true" />}
                </button>
              )}
            </span>
          </div>
          <div ref={view} className={s.screen} aria-hidden="true">
            <motion.div ref={inner} className={s.content} animate={{ y: shift }} transition={reduced ? { duration: 0 } : transitions.spring} initial={false}>
              {nodes}
            </motion.div>
          </div>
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
      <div className={s.sr} role="status" aria-live="polite">{note || (done && !loop ? 'Playback finished' : '')}</div>
      {caption && <figcaption className={s.caption}>{caption}</figcaption>}
    </figure>
  )
}
