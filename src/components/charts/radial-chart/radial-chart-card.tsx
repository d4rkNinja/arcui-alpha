'use client'
/** The card the richer charts share: a title, a large headline with its change, and the plot. Matches the free chart cards. */
import { motion } from 'motion/react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { distance } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter } from '../../kit/kit'
import { ChartFrame, ChartStatus } from '../core/chart'
import { SparklineDelta } from '../sparkline/sparkline-delta'
import s from './radial-chart-card.module.css'

export interface ChartCardProps {
  /** What the chart shows. */
  title?: ReactNode
  /** One quiet line under the title. */
  detail?: ReactNode
  /** A range switch or another control beside the title. */
  actions?: ReactNode
  /** Extra class on the card. */
  className?: string
  children?: ReactNode
}

/** Holds the card at the height its data had while it reloads or comes back empty, so the page under it stays put. */
function useHeldHeight() {
  const ref = useRef<HTMLElement>(null)
  const held = useRef({ width: 0, height: 0 })
  const sync = useCallback(() => {
    const el = ref.current
    if (!el) return
    const pending = el.querySelector('[data-pending]')
    el.style.minHeight = pending && held.current.width === el.offsetWidth ? `${held.current.height}px` : ''
    if (!pending) held.current = { width: el.offsetWidth, height: el.offsetHeight }
  }, [])
  useLayoutEffect(sync)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(sync)
    observer.observe(el)
    return () => observer.disconnect()
  }, [sync])
  return ref
}

export function ChartCard({ title = 'Chart', detail, actions, className, children }: ChartCardProps) {
  const id = useId()
  const card = useHeldHeight()
  // The header stays usable when a request fails, so the range can still be changed. See `ChartStatus`.
  return (
    <div className={s.frame} data-house="">
      <section ref={card} className={cx(s.card, className)} aria-labelledby={id}>
        <header className={s.head}>
          <div className={s.titles}>
            <h3 id={id} className={s.title}>{title}</h3>
            {detail && <div className={s.detail}>{detail}</div>}
          </div>
          {actions}
        </header>
        <ChartFrame>{children}</ChartFrame>
      </section>
    </div>
  )
}

export interface ChartHeadlineProps {
  /** The number the card leads with. It rolls when it changes. */
  value?: number
  /** Printed instead of the rolling number, for values that are not a plain number. */
  text?: string
  /** A live node printed instead, for numbers that drive themselves, such as a running clock. */
  figure?: ReactNode
  /** A status beside the number, in place of a change. */
  badge?: ReactNode
  prefix?: string
  suffix?: string
  decimals?: number
  /** A quiet unit after the number. */
  unit?: string
  /** The difference beside the number, already formatted. */
  change?: { change: number; text: string } | null
  /** Which way is good news. */
  goodDirection?: 'up' | 'down'
  /** What the number covers, or what is being read right now. */
  caption?: ReactNode
  loading?: boolean
  empty?: boolean
}

/** A formatted figure at display size. The old one is replaced at once and the new one rises in, so two numbers never print over each other. */
function FigureText({ text }: { text: string }) {
  const reduced = useReducedMotion()
  return (
    <motion.span key={text} style={{ display: 'inline-block' }} initial={reduced ? false : { opacity: 0, y: distance.sm }} animate={{ opacity: 1, y: 0 }} transition={transitions.enter}>
      {text}
    </motion.span>
  )
}

/** The headline keeps both of its lines in every state, so the plot under it never jumps. */
export function ChartHeadline({ value = 0, text, figure, badge, prefix, suffix, decimals, unit, change, goodDirection, caption, loading, empty }: ChartHeadlineProps) {
  return (
    <div className={s.headline}>
      <p className={s.figure}>
        {loading || empty ? <span className={s.ghost} data-pending="" data-still={empty || undefined} aria-hidden="true" /> : (
          <>
            <span className={s.number}>
              {figure ?? (text !== undefined ? <FigureText text={text} /> : <InlineCounter value={value} prefix={prefix} suffix={suffix} decimals={decimals} />)}
              {unit && <span className={s.unit}>{unit}</span>}
            </span>
            {badge}
            {change && <SparklineDelta change={change.change} text={change.text} goodDirection={goodDirection} />}
          </>
        )}
      </p>
      <p className={s.caption}>{loading ? 'Loading' : empty ? 'Nothing recorded yet' : caption}</p>
    </div>
  )
}

export interface ChartDemoState {
  loading: boolean
  empty: boolean
}

const states = ['Data', 'Loading', 'Empty', 'Error'].map((v) => ({ value: v, label: v }))

/** A demo frame with the one row of state controls under the card. */
export function ChartDemo({ label = 'Chart', note = 'Sample data', wide = false, children }: { label?: string; /** Says what is simulated. */ note?: string; wide?: boolean; children?: (state: ChartDemoState) => ReactNode }) {
  const [view, setView] = useState('Data')
  const [retrying, setRetrying] = useState(false)
  const later = useTimeout()
  // The retry is simulated: a short load, then the sample data again.
  const retry = useCallback(() => {
    setRetrying(true)
    setView('Loading')
    later(() => {
      setRetrying(false)
      setView((v) => (v === 'Loading' ? 'Data' : v))
    }, 900)
  }, [later])
  return (
    <div className={cx(s.demo, wide && s.wide)} data-house="">
      <ChartStatus error={view === 'Error'} onRetry={retry}>
        {children?.({ loading: view === 'Loading', empty: view === 'Empty' })}
      </ChartStatus>
      <div className={s.states}>
        <span>{retrying ? 'Simulated retry' : note}</span>
        <SegmentedControl label={`${label} state`} value={view} onValueChange={setView} options={states} />
      </div>
    </div>
  )
}
