'use client'
/** A cartesian chart in the shared card: a headline that follows the crosshair, its change and a range switch. */
import { useState, type ReactNode } from 'react'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { CartesianChart, type CartesianProps } from '../core/cartesian'
import { ChartState, ChartSync, Legend, useHidden, useHoverIndex } from '../core/chart'
import { seriesColor } from '../core/scale'
import { ChartCard, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'
import s from './scatter-chart-card.module.css'

export interface CartesianCardProps extends CartesianProps {
  /** One quiet line under the title. */
  detail?: string
  /** What one category is, such as "month". Names the range switch options. */
  period?: string
  /** Range switch options, each the number of latest categories to show. Fewer than two hides the switch. */
  ranges?: number[]
  /** How the headline combines the series at a category. */
  summary?: 'sum' | 'average'
  /** Which way is good news. */
  goodDirection?: 'up' | 'down'
  /** A quiet unit after the headline number. */
  unit?: string
  /** A control under the plot, such as a layout switch. */
  foot?: ReactNode
  /** Extra class on the card. */
  className?: string
}

/* With no ChartSync around it, each call of useHoverIndex makes its own state; inside one, both calls return the same one. */
function WithIndex({ children }: { children: (index: number | null) => ReactNode }) {
  const [first, second] = [useHoverIndex(), useHoverIndex()]
  if (first === second) return children(first[0])
  return <ChartSync><Read>{children}</Read></ChartSync>
}
function Read({ children }: { children: (index: number | null) => ReactNode }) {
  return children(useHoverIndex()[0])
}

export function CartesianCard({ labels = [], series = [], title = 'Chart', detail, period = 'month', ranges = [6, 12], summary = 'sum', goodDirection = 'up', unit, foot, className, heading, actions, format = (v) => v.toLocaleString('en-US'), height = 256, loading = false, legend, ...rest }: Partial<CartesianCardProps>) {
  const options = ranges.filter((n) => n <= labels.length)
  const [range, setRange] = useState(() => String(options[options.length - 1] ?? labels.length))
  const count = options.length > 1 ? Math.min(Number(range), labels.length) : labels.length
  const from = labels.length - count
  /* The legend lives here so the headline counts only what is on screen. */
  const { hidden, toggle } = useHidden()
  const [emphasis, setEmphasis] = useState<string | null>(null)
  const all = series.map((line, i) => ({ ...line, color: line.color ?? seriesColor(i) }))
  const dimmed = (name: string) => !!emphasis && emphasis !== name && !hidden.includes(emphasis)
  const shown = {
    labels: labels.slice(from),
    series: all.filter((line) => !hidden.includes(line.name)).map((line) => ({ ...line, color: dimmed(line.name) ? `color-mix(in oklab, ${line.color} 24%, transparent)` : line.color, values: line.values.slice(from) })),
  }
  const empty = !labels.length || !series.some((line) => line.values.length)
  const read = (index: number) => {
    const values = shown.series.map((line) => line.values[index] ?? 0)
    const total = values.reduce((a, b) => a + b, 0)
    return summary === 'sum' ? total : total / Math.max(1, values.length)
  }
  return (
    <ChartCard
      title={title}
      detail={detail}
      className={cx(s.card, className)}
      actions={actions ?? (options.length > 1 && <SegmentedControl label={`${title} range`} value={range} onValueChange={setRange} options={options.map((n) => ({ value: String(n), label: `${n} ${period}s` }))} />)}
    >
      <WithIndex>
        {(hover) => {
          const index = hover !== null && hover < count ? hover : count - 1
          const value = read(index)
          return (
            <>
              {heading ?? (
                <ChartHeadline
                  loading={loading}
                  empty={empty || !shown.series.length}
                  value={Math.round(value)}
                  text={format(Math.round(value))}
                  unit={unit}
                  goodDirection={goodDirection}
                  change={index > 0 ? percentChange(value, read(index - 1)) : null}
                  caption={`${summary === 'sum' ? 'Total' : 'Average'} in ${shown.labels[index]}${index > 0 ? `, compared with ${shown.labels[index - 1]}` : ''}`}
                />
              )}
              {(legend ?? series.length > 1) && !empty && <Legend items={all} hidden={hidden} onToggle={toggle} onHighlight={setEmphasis} />}
              {!loading && !empty && !shown.series.length
                ? <ChartState state="empty" height={height} message="Choose a series to show" />
                : <CartesianChart {...rest} {...shown} title={title} format={format} goodDirection={goodDirection} height={height} loading={loading} legend={false} />}
            </>
          )
        }}
      </WithIndex>
      {foot && <div className={s.foot}>{foot}</div>}
    </ChartCard>
  )
}
