'use client'
/**
 * A small deterministic simulation engine shared by the AI observability items.
 * Everything is a pure function of a seed and a virtual clock, so the first render is identical on every load
 * and a scrubbed or replayed run shows exactly the same events.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'

/** Mulberry32: a tiny seeded generator. Returns a function that yields numbers in [0, 1). */
export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** A number in [lo, hi] from one draw. */
export const between = (draw: () => number, lo: number, hi: number) => Math.round(lo + draw() * (hi - lo))
export const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n))

/** 1,234 style grouping that never depends on the visitor's locale, so server and client markup match. */
export function group(n: number) {
  const s = String(Math.round(Math.abs(n)))
  return (n < 0 ? '-' : '') + s.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}
/** 83000 -> 83k, 1250 -> 1.3k. */
export const compact = (n: number) => (Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(Math.abs(n) >= 10000 ? 0 : 1).replace(/\.0$/, '')}k` : String(Math.round(n)))
/** 3250 ms -> 3.3s, 125000 -> 2m 05s. */
export function clock(ms: number) {
  const total = Math.max(0, ms) / 1000
  if (total < 60) return `${total.toFixed(1)}s`
  const m = Math.floor(total / 60)
  return `${m}m ${String(Math.floor(total % 60)).padStart(2, '0')}s`
}

/* ---------------------------------------------------------------- playback */

export interface Playback {
  /** Virtual time in milliseconds. */
  time: number
  playing: boolean
  speed: number
  duration: number
  play: () => void
  pause: () => void
  toggle: () => void
  seek: (ms: number) => void
  setSpeed: (n: number) => void
  restart: () => void
}

/**
 * A virtual clock driven by requestAnimationFrame. It pauses in hidden tabs, never starts on its own under reduced
 * motion, and stops at `duration` unless `loop` is set. Time is quantised so a long run does not re-render at 60Hz.
 */
export function usePlayback({ duration, speed = 1, autoplay = false, loop = false, step = 40, initial = 0 }: { duration: number; speed?: number; autoplay?: boolean; loop?: boolean; step?: number; initial?: number }): Playback {
  const reduced = useReducedMotion()
  const [time, setTime] = useState(initial)
  const [playing, setPlaying] = useState(false)
  const [rate, setRate] = useState(speed)
  const timeRef = useRef(initial)
  const rateRef = useRef(rate)
  useEffect(() => { rateRef.current = rate }, [rate])
  const started = useRef(false)

  // Autoplay once, after mount, so the first render is the same on the server and the client.
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (autoplay && !reduced) setPlaying(true)
  }, [autoplay, reduced])

  useEffect(() => {
    if (!playing) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = Math.min(100, now - last) * rateRef.current
      last = now
      if (!document.hidden) {
        let next = timeRef.current + dt
        if (next >= duration) {
          if (loop) next = 0
          else {
            timeRef.current = duration
            setTime(duration)
            setPlaying(false)
            return
          }
        }
        if (Math.floor(next / step) !== Math.floor(timeRef.current / step)) setTime(next)
        timeRef.current = next
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, duration, loop, step])

  const seek = useCallback((ms: number) => {
    const v = clamp(ms, 0, duration)
    timeRef.current = v
    setTime(v)
  }, [duration])
  const play = useCallback(() => {
    if (timeRef.current >= duration) seek(0)
    setPlaying(true)
  }, [duration, seek])
  const pause = useCallback(() => setPlaying(false), [])
  const toggle = useCallback(() => (playing ? pause() : play()), [playing, pause, play])
  const restart = useCallback(() => {
    seek(0)
    setPlaying(true)
  }, [seek])
  // A shorter run (more workers, a different failure) can leave the playhead past the end.
  useEffect(() => {
    if (timeRef.current > duration) seek(duration)
  }, [duration, seek])
  return { time: Math.min(time, duration), playing, speed: rate, duration, play, pause, toggle, seek, setSpeed: setRate, restart }
}

/**
 * A control that leaves or disables itself under the keyboard drops focus on the page. Put the returned ref on the
 * item and focus moves to a neighbour: the `data-focus-home` control if there is one, else the first button that is
 * still there in the closest surviving container. A person blurring the control on purpose is left alone.
 */
export function useKeepFocus<T extends HTMLElement>() {
  const [root, setRoot] = useState<T | null>(null)
  useEffect(() => {
    if (!root || typeof MutationObserver === 'undefined') return
    let held: HTMLElement | null = null
    let chain: HTMLElement[] = []
    // An exiting element is made inert before it is removed, which already takes its focus away.
    const gone = (el: HTMLElement) => !el.isConnected || (el as HTMLButtonElement).disabled === true || el.closest('[inert]') !== null
    const usable = 'button:not(:disabled), [tabindex="0"]:not(:disabled)'
    const restore = () => {
      const at = document.activeElement
      if (!held || !gone(held) || (at && at !== document.body && at !== held)) return
      const home = root.querySelector<HTMLElement>('[data-focus-home]:not(:disabled)')
      const next = home ?? chain.filter((a) => a.isConnected && !a.closest('[inert]')).flatMap((a) => [...a.querySelectorAll<HTMLElement>(usable)]).find((el) => !el.closest('[inert]'))
      held = null
      next?.focus({ preventScroll: true })
    }
    const hold = (el: HTMLElement) => {
      held = el
      chain = []
      for (let a = el.parentElement; a && root.contains(a); a = a.parentElement) chain.push(a)
    }
    // Only keyboard focus is worth saving. A tap or click leaves no ring, and moving it would reveal row actions.
    const enter = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      let keyboard = true
      try { keyboard = el.matches(':focus-visible') } catch { /* an engine without the selector */ }
      if (keyboard) hold(el)
      else held = null
    }
    const press = (e: Event) => hold(e.target as HTMLElement)
    const leave = (e: FocusEvent) => {
      const el = e.target as HTMLElement
      queueMicrotask(() => { if (held === el && !gone(el) && document.activeElement !== el) held = null })
    }
    const watch = new MutationObserver(restore)
    watch.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['disabled', 'inert'] })
    root.addEventListener('focusin', enter)
    root.addEventListener('keydown', press, true)
    root.addEventListener('focusout', leave)
    return () => {
      watch.disconnect()
      root.removeEventListener('focusin', enter)
      root.removeEventListener('keydown', press, true)
      root.removeEventListener('focusout', leave)
    }
  }, [root])
  return setRoot
}

/* --------------------------------------------------------------- agent run */

export type StepKind = 'think' | 'tool' | 'write' | 'verify'
export type StepState = 'pending' | 'running' | 'done' | 'failed'

export interface RunStep {
  id: string
  label: string
  agent: string
  kind: StepKind
  tool?: string
  deps: string[]
  /** Start and end in virtual milliseconds. */
  start: number
  end: number
  /** Zero based lane the step ran in, limited by the concurrency of the schedule. */
  lane: number
  tokens: number
  /** True when the step ends in an error that a later step recovers from. */
  fails: boolean
  /** Lines the step writes while it runs, spread across its duration. */
  log: string[]
}

type Template = { id: string; label: string; agent: string; kind: StepKind; tool?: string; deps: string[]; dur: [number, number]; tokens: [number, number]; fails?: boolean; log: string[] }

const template: Template[] = [
  { id: 'plan', label: 'Plan the change', agent: 'Planner', kind: 'think', deps: [], dur: [1200, 1800], tokens: [700, 1200], log: ['Read the request', 'Split into research and code', 'Order the work'] },
  { id: 'docs', label: 'Search docs', agent: 'Researcher', kind: 'tool', tool: 'search_docs', deps: ['plan'], dur: [2000, 3000], tokens: [1400, 2200], log: ['query: retry policy', '6 results', 'kept 2'] },
  { id: 'repo', label: 'Read repository', agent: 'Researcher', kind: 'tool', tool: 'read_files', deps: ['plan'], dur: [2200, 3400], tokens: [2800, 4200], log: ['open src/client.ts', 'open src/retry.ts', '2 files, 412 lines'] },
  { id: 'schema', label: 'Check API schema', agent: 'Researcher', kind: 'tool', tool: 'fetch_schema', deps: ['plan'], dur: [1500, 2400], tokens: [600, 1100], log: ['GET /schema.json', '200 OK', 'Parsed 14 types'] },
  { id: 'patch', label: 'Write patch', agent: 'Coder', kind: 'write', deps: ['docs', 'repo'], dur: [3000, 4200], tokens: [2600, 3800], log: ['Edit retry.ts', 'Add backoff helper', 'Update types'] },
  { id: 'tests', label: 'Write tests', agent: 'Coder', kind: 'write', deps: ['repo', 'schema'], dur: [2400, 3600], tokens: [1800, 2800], log: ['Add retry.test.ts', '5 cases', 'Mock the clock'] },
  { id: 'run', label: 'Run tests', agent: 'Runner', kind: 'tool', tool: 'run_tests', deps: ['patch', 'tests'], dur: [2000, 2800], tokens: [300, 600], fails: true, log: ['vitest run', '4 passed', '1 failed: backoff caps at 30s'] },
  { id: 'fix', label: 'Fix failing test', agent: 'Coder', kind: 'write', deps: ['run'], dur: [1800, 2600], tokens: [900, 1500], log: ['Cap delay at 30s', 'Update assertion'] },
  { id: 'rerun', label: 'Run tests again', agent: 'Runner', kind: 'tool', tool: 'run_tests', deps: ['fix'], dur: [2000, 2600], tokens: [300, 600], log: ['vitest run', '5 passed'] },
  { id: 'review', label: 'Review diff', agent: 'Reviewer', kind: 'verify', deps: ['rerun'], dur: [1600, 2400], tokens: [1500, 2400], log: ['Read the diff', 'No blocking issues'] },
  { id: 'summary', label: 'Write summary', agent: 'Planner', kind: 'think', deps: ['review'], dur: [1000, 1600], tokens: [500, 900], log: ['Summarise the change'] },
]

/**
 * Schedule the sample run on `concurrency` lanes. Steps start when their dependencies finish and a lane is free,
 * so lowering the concurrency lengthens the run exactly the way a real worker pool would.
 */
export function schedule(seed = 7, concurrency = 3): RunStep[] {
  const draw = rng(seed)
  const lanes = Array.from({ length: Math.max(1, concurrency) }, () => 0)
  const done = new Map<string, RunStep>()
  for (const t of template) {
    const ready = Math.max(0, ...t.deps.map((d) => done.get(d)!.end))
    let lane = 0
    for (let i = 1; i < lanes.length; i++) if (Math.max(lanes[i], ready) < Math.max(lanes[lane], ready)) lane = i
    const start = Math.max(lanes[lane], ready)
    const end = start + between(draw, ...t.dur)
    lanes[lane] = end
    done.set(t.id, { id: t.id, label: t.label, agent: t.agent, kind: t.kind, tool: t.tool, deps: t.deps, start, end, lane, tokens: between(draw, ...t.tokens), fails: !!t.fails, log: t.log })
  }
  return [...done.values()]
}

export const runEnd = (steps: RunStep[]) => steps.reduce((m, s) => Math.max(m, s.end), 0)

export function stateAt(step: RunStep, t: number): StepState {
  if (t < step.start) return 'pending'
  if (t < step.end) return 'running'
  return step.fails ? 'failed' : 'done'
}
/** 0 to 1 progress of a step at time t. */
export const progressAt = (step: RunStep, t: number) => clamp((t - step.start) / Math.max(1, step.end - step.start), 0, 1)
/** Log lines the step has written by time t. */
export const logAt = (step: RunStep, t: number) => step.log.slice(0, t < step.start ? 0 : Math.min(step.log.length, Math.floor(progressAt(step, t) * (step.log.length + 1))))
/** Tokens spent so far across the run. */
export const tokensAt = (steps: RunStep[], t: number) => Math.round(steps.reduce((n, s) => n + s.tokens * progressAt(s, t), 0))

export interface RunEvent { at: number; step: RunStep; type: 'start' | 'end' }
/** Start and end events in order, for stepping through a run. */
export function eventsOf(steps: RunStep[]): RunEvent[] {
  return steps.flatMap((step) => [{ at: step.start, step, type: 'start' as const }, { at: step.end, step, type: 'end' as const }]).sort((a, b) => a.at - b.at || (a.type === 'end' ? -1 : 1))
}

/** Series colours, so an agent never borrows a status colour. */
export const agentColor: Record<string, string> = { Planner: 'var(--series-1)', Researcher: 'var(--series-3)', Coder: 'var(--series-2)', Runner: 'var(--series-4)', Reviewer: 'var(--text-secondary)' }

/** The run for a seed and concurrency, memoised. */
export function useRun(seed: number, concurrency: number, supplied?: RunStep[]) {
  return useMemo(() => supplied ?? schedule(seed, concurrency), [seed, concurrency, supplied])
}

export type LoadStatus = 'ready' | 'loading' | 'error'
