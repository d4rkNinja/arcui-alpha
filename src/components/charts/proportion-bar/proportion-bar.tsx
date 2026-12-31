'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './proportion-bar.module.css'
import { ChartState } from '../core/chart'
import { ChartCard, ChartDemo, ChartHeadline } from '../radial-chart/radial-chart-card'
import { percentChange } from '../sparkline/sparkline-delta'

export type SplitSegment = { id: string; label: string; value: number; color?: string }

const palette = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--text-muted)', 'var(--border-strong)']
const plans = [['business', 'Business'], ['team', 'Team'], ['pro', 'Pro'], ['starter', 'Starter'], ['addons', 'Add-ons'], ['services', 'Services']]
const period = (values: number[]): SplitSegment[] => plans.map(([id, label], i) => ({ id, label, value: values[i] }))
const periods: Record<string, { segments: SplitSegment[]; previous: number; span: string }> = {
  month: { segments: period([34200, 24800, 14600, 6900, 4100, 2300]), previous: 79400, span: 'Monthly recurring revenue, December' },
  quarter: { segments: period([98700, 72100, 43900, 21400, 11800, 8600]), previous: 229800, span: 'Recurring revenue, October to December' },
  year: { segments: period([342000, 261500, 168200, 88400, 41300, 30900]), previous: 741000, span: 'Recurring revenue in 2025' },
}
const usd: Intl.NumberFormatOptions = { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }

/** A value that rises into place when its text changes. The old one leaves at once, so the two never overlap. */
function Roll({ value, reduced }: { value: string; reduced: boolean }) {
  return (
    <span className={s.roll}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} className={s.rollText} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0 } }} transition={reduced ? transitions.instant : transitions.enter}>{value}</motion.span>
      </AnimatePresence>
    </span>
  )
}

export interface ProportionBarProps {
  /** The shares in order: id, label, value and an optional CSS color. Zero and negative values are left out. */
  segments?: readonly SplitSegment[]
  /** Earlier name for segments: name and value pairs. Used when segments is not given. */
  parts?: { name: string; value: number }[]
  /** The card title and the accessible name. */
  title?: string
  /** One line under the title. */
  description?: string
  /** Number format for values in the readout and the rows, such as currency. */
  format?: Intl.NumberFormatOptions
  /** Word after values in the readout. */
  unit?: string
  /** Label of the readout when nothing is highlighted. */
  totalLabel?: string
  /** Ids of shares that are switched off (controlled). */
  hidden?: readonly string[]
  /** Ids switched off at first (uncontrolled). */
  defaultHidden?: readonly string[]
  /** Called with the new list when a ledger row or the keyboard switches a share. */
  onHiddenChange?: (hidden: string[]) => void
  /** Make each ledger row a button that switches its share on or off. When false the rows are read only and the keyboard on the column still switches shares. */
  legend?: boolean
  /** Formatting locale. Fixed by default so server and client render the same digits. */
  locale?: string
  /** Accessible name. Defaults to the title. */
  label?: string
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
  /** Show a skeleton in the shape of the chart while data arrives. */
  loading?: boolean
  /** Controls on the right of the header, such as a period switch. */
  actions?: ReactNode
  /** Total of the period before. Shows the change beside the headline. */
  previous?: number
  /** Message when there is nothing to split. */
  emptyLabel?: string
}

/** A headline total over one bar split into shares, with a row per share. Hover or focus a share to widen it; switch rows off and the rest reflow. */
export function ProportionBar({
  segments: segmentsProp, parts, title = 'Revenue by plan', description = segmentsProp || parts ? undefined : periods.month.span, format = segmentsProp || parts ? undefined : usd, unit = '', totalLabel = 'All plans', previous = segmentsProp || parts ? undefined : periods.month.previous, emptyLabel = 'Nothing to split yet', hidden: hiddenProp, defaultHidden = [], onHiddenChange,
  legend = true, locale = 'en-US', label, className, style, loading = false, actions,
}: ProportionBarProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [innerHidden, setInnerHidden] = useState<string[]>([...defaultHidden])
  const hidden = hiddenProp ? [...hiddenProp] : innerHidden
  const [active, setActive] = useState<string | null>(null)
  const [shake, setShake] = useState('')
  const [live, setLive] = useState('')

  const all = useMemo<SplitSegment[]>(
    () => (segmentsProp ? [...segmentsProp] : parts ? parts.map((p) => ({ id: p.name, label: p.name, value: p.value })) : periods.month.segments).filter((x) => x.value > 0),
    [segmentsProp, parts],
  )
  const colorOf = (id: string) => {
    const index = all.findIndex((x) => x.id === id)
    return all[index]?.color ?? palette[Math.min(index, palette.length - 1)]
  }
  const visible = all.filter((x) => !hidden.includes(x.id))
  const total = visible.reduce((a, x) => a + x.value, 0) || 1
  const number = useMemo(() => new Intl.NumberFormat(locale, format ?? { maximumFractionDigits: 0 }), [locale, format])
  const pctFormat = useMemo(() => new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1, style: 'percent' }), [locale])
  const pct = (value: number) => pctFormat.format(value / total)

  // Shares in percent of the bar, with a highlighted sliver widened so it can be read.
  const base = visible.map((x) => (x.value / total) * 100)
  const activeIndex = visible.findIndex((x) => x.id === active)
  const shares = base.map((b, i) => {
    if (activeIndex < 0 || visible.length < 2) return b
    const target = Math.min(70, Math.max(b + 2, 14))
    if (i === activeIndex) return target
    return b * ((100 - target) / (100 - base[activeIndex]))
  })

  const setHidden = (next: string[]) => {
    if (!hiddenProp) setInnerHidden(next)
    onHiddenChange?.(next)
  }
  const toggle = (id: string) => {
    const name = all.find((x) => x.id === id)?.label ?? id
    if (!hidden.includes(id)) {
      if (visible.length <= 1) {
        setShake(id)
        setLive(`${name} stays in. One share has to remain.`)
        return
      }
      setHidden([...hidden, id])
      if (active === id) setActive(null)
      setLive(`${name} taken out of the bar`)
    } else {
      setHidden(hidden.filter((h) => h !== id))
      setLive(`${name} put back in the bar`)
    }
  }
  useEffect(() => {
    if (!shake) return
    const id = window.setTimeout(() => setShake(''), Math.round((duration.considered + duration.exit) * 1000))
    return () => window.clearTimeout(id)
  }, [shake])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const index = visible.findIndex((x) => x.id === active)
    let next = -2
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = index < 0 ? 0 : (index + 1) % visible.length
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = index < 0 ? visible.length - 1 : (index - 1 + visible.length) % visible.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = visible.length - 1
    else if (e.key === 'Escape') { setActive(null); return }
    else if ((e.key === 'Enter' || e.key === ' ') && index >= 0) { e.preventDefault(); toggle(visible[index].id); return }
    else return
    e.preventDefault()
    const seg = visible[next]
    setActive(seg.id)
    setLive(`${seg.label}, ${pct(seg.value)}, ${number.format(seg.value)}${unit ? ` ${unit}` : ''}`)
  }

  const current = visible.find((x) => x.id === active)
  const summary = visible.map((x) => `${x.label} ${pct(x.value)}`).join(', ')
  const spring = reduced ? transitions.instant : transitions.spring

  const empty = all.length === 0
  const shownTotal = empty ? 0 : visible.reduce((sum, x) => sum + x.value, 0)
  const headline = current ? current.value : shownTotal
  // A change only compares like with like: the whole, against the whole of the period before.
  const change = !current && visible.length === all.length && previous ? percentChange(shownTotal, previous) : null

  return (
    <ChartCard className={className} title={title} detail={description} actions={actions}>
      <ChartHeadline
        loading={loading}
        empty={empty}
        figure={<Roll value={number.format(headline)} reduced={reduced} />}
        unit={unit || undefined}
        change={change}
        caption={current ? `${current.label}, ${pct(current.value)} of the total` : visible.length === all.length ? totalLabel : `${visible.length} of ${all.length} shares`}
      />
      {loading || empty ? <ChartState state={loading ? 'loading' : 'empty'} height={320} shape="rows" message={emptyLabel} /> : (
        <figure className={s.root} style={style}>
    <div
          className={s.bar} role="group" tabIndex={0} aria-roledescription="split bar" aria-label={`${label ?? title}: ${summary}. Arrow keys step through the shares and Enter takes one out.`}
          onKeyDown={onKeyDown} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
        >
          {all.map((x) => {
            const i = visible.findIndex((v) => v.id === x.id)
            const on = i >= 0
            const dim = active !== null && active !== x.id
            return (
              <motion.div
                key={x.id} className={s.segment} style={{ '--c': colorOf(x.id) } as CSSProperties} data-out={!on || undefined}
                initial={false} animate={{ flexGrow: on ? shares[i] : 0, opacity: on ? (dim ? 0.45 : 1) : 0 }} transition={spring}
                onPointerEnter={() => on && setActive(x.id)} onClick={() => on && setActive(x.id)}
              >
                {on && shares[i] >= 14 && <span className={s.inside} aria-hidden="true"><Roll value={pct(x.value)} reduced={reduced} /></span>}
              </motion.div>
            )
          })}
        </div>
  
        <ul className={s.ledger} aria-label={`${title} by share`}>
          {all.map((x) => {
            const on = !hidden.includes(x.id)
            const cells = (
              <>
                <span className={s.swatch} aria-hidden="true" />
                <span className={s.name}>{x.label}</span>
                <span className={s.count}>{on ? number.format(x.value) : ''}</span>
                <span className={s.share}>{on ? <Roll value={pct(x.value)} reduced={reduced} /> : 'Out'}</span>
              </>
            )
            return (
              <li key={x.id} className={cx(s.line, active === x.id && s.lineActive)}>
                {legend ? (
                  <motion.button
                    type="button" className={cx(s.lineBtn, !on && s.off)} style={{ '--c': colorOf(x.id) } as CSSProperties} aria-pressed={on}
                    animate={shake === x.id && !reduced ? { x: [0, -4, 4, -3, 3, 0] } : { x: 0 }} transition={transitions.page}
                    onClick={() => toggle(x.id)} onPointerEnter={() => on && setActive(x.id)} onPointerLeave={() => setActive(null)} onFocus={() => on && setActive(x.id)} onBlur={() => setActive(null)}
                  >{cells}</motion.button>
                ) : (
                  <div className={cx(s.lineBtn, !on && s.off)} style={{ '--c': colorOf(x.id) } as CSSProperties} onPointerEnter={() => on && setActive(x.id)} onPointerLeave={() => setActive(null)}>{cells}</div>
                )}
              </li>
            )
          })}
        </ul>
        </figure>
      )}
      <p className={s.visuallyHidden} role="status" aria-live="polite" id={`${uid}-live`}>{live}</p>
    </ChartCard>
  )
}

/** The revenue split with a period switch that reflows the shares, plus loading and empty states. */
export function ProportionBarDemo() {
  const [range, setRange] = useState('month')
  const data = periods[range] ?? periods.month
  return (
    <ChartDemo label="Proportion bar">
      {({ loading, empty }) => (
        <ProportionBar
          loading={loading}
          segments={empty ? [] : data.segments}
          description={data.span}
          format={usd}
          previous={data.previous}
          actions={<SegmentedControl label="Period" options={[{ value: 'month', label: 'Month' }, { value: 'quarter', label: 'Quarter' }, { value: 'year', label: 'Year' }]} value={range} onValueChange={setRange} />}
        />
      )}
    </ChartDemo>
  )
}
