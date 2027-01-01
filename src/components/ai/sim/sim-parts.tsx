'use client'
/** Shared pieces of the simulated AI items: the transport bar, state marks, stats and the loading, empty and error views. */
import { AnimatePresence, motion } from 'motion/react'
import { CircleDashed, Clock3, LoaderCircle, Pause, Play, RotateCcw, SkipBack, SkipForward, TriangleAlert } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import { iconSize } from '../../../design-system/tokens/tokens'
import { draw, fade, pop } from '../../../design-system/motion/presets'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { Button } from '../../actions/button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { clamp, clock, useKeepFocus, type LoadStatus, type Playback } from './sim'
import s from './sim.module.css'

export { s as sim }

const speeds = ['0.5', '1', '2', '4']

/**
 * Scrubber, step keys, play or pause and speed. The scrubber is a native range input, so arrow keys, Page keys,
 * Home and End work. Marks are event times drawn on the rail; alerts are drawn in the danger colour.
 */
export function Transport({ playback, marks = [], alerts = [], onPrev, onNext, label = 'Playback', disabled }: { playback: Playback; marks?: number[]; alerts?: number[]; onPrev?: () => void; onNext?: () => void; label?: string; disabled?: boolean }) {
  const { duration, playing } = playback
  const time = clamp(playback.time, 0, duration)
  const finished = time >= duration
  const ratio = duration ? time / duration : 0
  const group = useKeepFocus<HTMLDivElement>()
  return (
    <div ref={group} className={s.transport} role="group" aria-label={label}>
      <div className={s.scrub}>
        <span className={s.rail} aria-hidden="true">
          <span className={s.railFill} style={{ transform: `scaleX(${ratio})` }} />
          {marks.map((m, i) => <i key={i} className={s.mark} data-past={m <= time || undefined} style={{ left: `${(m / duration) * 100}%` }} />)}
          {alerts.map((m, i) => <i key={i} className={s.mark} data-alert style={{ left: `${(m / duration) * 100}%` }} />)}
        </span>
        <input className={s.range} type="range" min={0} max={duration} step={50} value={time} disabled={disabled}
          aria-label="Position in the run" aria-valuetext={`${clock(time)} of ${clock(duration)}`}
          onChange={(e) => playback.seek(Number(e.target.value))} />
      </div>
      <div className={s.controls}>
        <div className={s.keys}>
          {onPrev && <Button iconOnly variant="ghost" aria-label="Previous event" onClick={onPrev} disabled={disabled || time <= 0}><SkipBack size={iconSize.md} aria-hidden="true" /></Button>}
          <Button iconOnly data-focus-home variant="secondary" aria-label={playing ? 'Pause' : finished ? 'Replay' : 'Play'} onClick={playback.toggle} disabled={disabled}>
            <Swap id={playing ? 'pause' : finished ? 'replay' : 'play'}>
              {playing ? <Pause size={iconSize.md} aria-hidden="true" /> : finished ? <RotateCcw size={iconSize.md} aria-hidden="true" /> : <Play size={iconSize.md} aria-hidden="true" />}
            </Swap>
          </Button>
          {onNext && <Button iconOnly variant="ghost" aria-label="Next event" onClick={onNext} disabled={disabled || finished}><SkipForward size={iconSize.md} aria-hidden="true" /></Button>}
        </div>
        <span className={s.time}>{clock(time)} <span className={s.faint}>/ {clock(duration)}</span></span>
        <SegmentedControl className={s.speedPick} label="Speed" value={String(playback.speed)} onValueChange={(v) => playback.setSpeed(Number(v))} options={speeds.map((n) => ({ value: n, label: `${n}x`, disabled }))} />
      </div>
    </div>
  )
}

/** A small glyph that replaces another in place: play to pause, spinner to tick. */
export function Swap({ id, children }: { id: string; children: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.swap}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={id} className={s.swapItem} {...(reduced ? {} : pop)}>{children}</motion.span>
      </AnimatePresence>
    </span>
  )
}

export type GlyphState = 'idle' | 'pending' | 'waiting' | 'running' | 'done' | 'failed'

/** The mark for a step's state. Each state has its own shape, so colour is never the only signal. Decorative: name the state in text. */
export function StateGlyph({ state }: { state: GlyphState }) {
  const reduced = useReducedMotion()
  return (
    <span className={s.glyph} data-state={state} aria-hidden="true">
      <Swap id={state}>
        {state === 'done' || state === 'failed' ? (
          <svg viewBox="0 0 24 24" className={s.stroke}>
            <motion.path d={state === 'done' ? 'M5 12.5l4.5 4.5L19 7.5' : 'M7 7l10 10M17 7L7 17'} {...(reduced ? {} : draw)} />
          </svg>
        ) : state === 'running' ? <LoaderCircle size={iconSize.md} className={s.spin} />
          : state === 'waiting' ? <Clock3 size={iconSize.md} />
            : <CircleDashed size={iconSize.md} />}
      </Swap>
    </span>
  )
}

/** Wraps a data region with loading, error and empty views. Children render when ready and not empty. */
export function StateView({ status = 'ready', empty, emptyText = 'Nothing to show yet.', error = 'This could not load.', onRetry, rows = 4, children }: { status?: LoadStatus; empty?: boolean; emptyText?: ReactNode; error?: ReactNode; onRetry?: () => void; rows?: number; children: ReactNode }) {
  const reduced = useReducedMotion()
  const view = status === 'loading' ? 'loading' : status === 'error' ? 'error' : empty ? 'empty' : 'ready'
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={view} className={s.region} {...(reduced ? {} : fade)}>
        {view === 'loading' && (
          <div className={s.skeleton} role="status" aria-label="Loading">
            {Array.from({ length: rows }, (_, i) => <span key={i} className={s.bone} style={{ inlineSize: `${92 - ((i * 17) % 40)}%` }} />)}
          </div>
        )}
        {view === 'error' && (
          <div className={s.notice} role="alert">
            <TriangleAlert size={iconSize.lg} aria-hidden="true" className={s.danger} />
            <p>{error}</p>
            {onRetry && <Button size="sm" variant="secondary" onClick={onRetry}>Try again</Button>}
          </div>
        )}
        {view === 'empty' && <p className={s.notice} role="status">{emptyText}</p>}
        {view === 'ready' && children}
      </motion.div>
    </AnimatePresence>
  )
}

/** A label and a number, stacked, with no box around them. Put inside a `dl` with the `sim.stats` class. */
export function Stat({ label, children, tone }: { label: string; children: ReactNode; tone?: 'success' | 'warning' | 'danger' }) {
  return <div className={s.stat}><dt>{label}</dt><dd data-tone={tone}>{children}</dd></div>
}

/** A coloured dot with the state written beside it, so colour is never the only signal. */
export function Dot({ state, children }: { state: string; children?: ReactNode }) {
  return <span className={s.dot} data-state={state}><i aria-hidden="true" />{children ?? state.charAt(0).toUpperCase() + state.slice(1)}</span>
}

/** A thin progress track. `value` runs from 0 to 1. */
export function Meter({ value, label, tone, style }: { value: number; label: string; tone?: 'success' | 'warning' | 'danger'; style?: CSSProperties }) {
  const v = clamp(value, 0, 1)
  return (
    <span className={s.meter} data-tone={tone} style={style} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)}>
      <span style={{ transform: `scaleX(${v})` }} />
    </span>
  )
}

/** A key for series colours: one dot and name per entry, with an optional figure. */
export function Legend({ label, items }: { label: string; items: { name: string; color: string; value?: ReactNode }[] }) {
  return (
    <ul className={s.legend} aria-label={label}>
      {items.map((x) => <li key={x.name} style={{ '--agent': x.color } as CSSProperties}><i aria-hidden="true" />{x.name}{x.value !== undefined && <span>{x.value}</span>}</li>)}
    </ul>
  )
}

/** The small footer that says the data is made up. */
export const SampleNote = ({ children = 'Simulated data. Nothing is sent to a model or a service.' }: { children?: ReactNode }) => <p className={s.note}>{children}</p>
