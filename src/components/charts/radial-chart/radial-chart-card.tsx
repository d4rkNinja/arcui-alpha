'use client'
/** The card the richer charts share: a title, a large headline with its change, and the plot. Matches the free chart cards. */
import { useId, useState, type ReactNode } from 'react'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { InlineCounter, Swap } from '../../kit/kit'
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

export function ChartCard({ title = 'Chart', detail, actions, className, children }: ChartCardProps) {
  const id = useId()
  return (
    <div className={s.frame} data-house="">
      <section className={cx(s.card, className)} aria-labelledby={id}>
        <header className={s.head}>
          <div className={s.titles}>
            <h3 id={id} className={s.title}>{title}</h3>
            {detail && <div className={s.detail}>{detail}</div>}
          </div>
          {actions}
        </header>
        {children}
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

/** The headline keeps both of its lines in every state, so the plot under it never jumps. */
export function ChartHeadline({ value = 0, text, figure, badge, prefix, suffix, decimals, unit, change, goodDirection, caption, loading, empty }: ChartHeadlineProps) {
  return (
    <div className={s.headline}>
      <p className={s.figure}>
        {loading || empty ? <span className={s.ghost} data-still={empty || undefined} aria-hidden="true" /> : (
          <>
            <span className={s.number}>
              {figure ?? (text !== undefined ? <Swap id={text}>{text}</Swap> : <InlineCounter value={value} prefix={prefix} suffix={suffix} decimals={decimals} />)}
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

/** A demo frame with the one row of state controls under the card. */
export function ChartDemo({ label = 'Chart', note = 'Sample data', wide = false, children }: { label?: string; /** Says what is simulated. */ note?: string; wide?: boolean; children?: (state: ChartDemoState) => ReactNode }) {
  const [view, setView] = useState('Data')
  return (
    <div className={cx(s.demo, wide && s.wide)} data-house="">
      {children?.({ loading: view === 'Loading', empty: view === 'Empty' })}
      <div className={s.states}>
        <span>{note}</span>
        <SegmentedControl label={`${label} state`} value={view} onValueChange={setView} options={['Data', 'Loading', 'Empty'].map((v) => ({ value: v, label: v }))} />
      </div>
    </div>
  )
}
