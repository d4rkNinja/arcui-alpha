'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useMemo, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './proportion-bar.module.css'
import { ChartFrame } from '../core/chart'

export type SplitSegment = { id: string; label: string; value: number; color?: string }

const palette = ['var(--tone-sky)', 'var(--tone-orchid)', 'var(--tone-amber)', 'var(--tone-teal)', 'var(--text-muted)', 'var(--border-strong)']
const periods: Record<string, SplitSegment[]> = {
  '7d': [
    { id: 'spanish', label: 'Spanish', value: 128 }, { id: 'mandarin', label: 'Mandarin', value: 96 }, { id: 'portuguese', label: 'Portuguese', value: 74 },
    { id: 'arabic', label: 'Arabic', value: 41 }, { id: 'korean', label: 'Korean', value: 33 }, { id: 'mixed', label: 'Mixed tables', value: 18 },
  ],
  '30d': [
    { id: 'spanish', label: 'Spanish', value: 540 }, { id: 'mandarin', label: 'Mandarin', value: 402 }, { id: 'portuguese', label: 'Portuguese', value: 331 },
    { id: 'arabic', label: 'Arabic', value: 176 }, { id: 'korean', label: 'Korean', value: 158 }, { id: 'mixed', label: 'Mixed tables', value: 87 },
  ],
  '90d': [
    { id: 'spanish', label: 'Spanish', value: 1510 }, { id: 'mandarin', label: 'Mandarin', value: 1184 }, { id: 'portuguese', label: 'Portuguese', value: 902 },
    { id: 'arabic', label: 'Arabic', value: 466 }, { id: 'korean', label: 'Korean', value: 431 }, { id: 'mixed', label: 'Mixed tables', value: 240 },
  ],
}

/** A value that rolls vertically when its text changes. */
function Roll({ value, reduced }: { value: string; reduced: boolean }) {
  return (
    <span className={s.roll}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} className={s.rollText} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={reduced ? transitions.instant : transitions.enter}>{value}</motion.span>
      </AnimatePresence>
    </span>
  )
}

export interface ProportionBarProps {
  /** The shares from top to bottom: id, label, value and an optional CSS color. Zero and negative values are left out. */
  segments?: readonly SplitSegment[]
  /** Earlier name for segments: name and value pairs. Used when segments is not given. */
  parts?: { name: string; value: number }[]
  /** Heading in the header band and the accessible name. */
  title?: string
  /** One line under the title. */
  description?: string
  /** Number format for values in the readout and the ledger, such as currency. */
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
}

/** One column split into shares beside a ledger of rows. Hover or focus a share to widen it, switch rows off and the rest reflow. */
export function ProportionBar({
  segments: segmentsProp, parts, title = 'Seats filled by table language', description, format, unit = 'seats', totalLabel = 'All tables', hidden: hiddenProp, defaultHidden = [], onHiddenChange,
  legend = true, locale = 'en-US', label, className, style, loading = false,
}: ProportionBarProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [innerHidden, setInnerHidden] = useState<string[]>([...defaultHidden])
  const hidden = hiddenProp ? [...hiddenProp] : innerHidden
  const [active, setActive] = useState<string | null>(null)
  const [shake, setShake] = useState('')
  const [live, setLive] = useState('')

  const all = useMemo<SplitSegment[]>(
    () => (segmentsProp ? [...segmentsProp] : parts ? parts.map((p) => ({ id: p.name, label: p.name, value: p.value })) : periods['7d']).filter((x) => x.value > 0),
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

  // Shares in percent of the column height, with the highlighted one widened and the others giving way.
  const base = visible.map((x) => (x.value / total) * 100)
  const activeIndex = visible.findIndex((x) => x.id === active)
  const shares = base.map((b, i) => {
    if (activeIndex < 0 || visible.length < 2) return b
    const target = Math.min(70, Math.max(b + 4.5, 16))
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
      setLive(`${name} taken out of the column`)
    } else {
      setHidden(hidden.filter((h) => h !== id))
      setLive(`${name} put back in the column`)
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
    setLive(`${seg.label}, ${pct(seg.value)}, ${number.format(seg.value)} ${unit}`)
  }

  const current = visible.find((x) => x.id === active)
  const summary = visible.map((x) => `${x.label} ${pct(x.value)}`).join(', ')
  const spring = reduced ? transitions.instant : transitions.spring

  return (
    <ChartFrame loading={loading} shape="rows"><figure data-house="" className={cx(s.root, className)} style={style}>
      <figcaption className={s.head}>
        <span className={s.title}>{title}</span>
        {description && <span className={s.description}>{description}</span>}
      </figcaption>

      <div className={s.body}>
        <div
          className={s.column} role="group" tabIndex={0} aria-roledescription="split column" aria-label={`${label ?? title}: ${summary}. Arrow keys step through the shares and Enter takes one out.`}
          onKeyDown={onKeyDown} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
        >
          {all.map((x) => {
            const i = visible.findIndex((v) => v.id === x.id)
            const on = i >= 0
            const dim = active !== null && active !== x.id
            return (
              <motion.div
                key={x.id} className={s.segment} style={{ '--c': colorOf(x.id), flexBasis: 0 } as CSSProperties}
                initial={false} animate={{ flexGrow: on ? shares[i] : 0, opacity: on ? (dim ? 0.55 : 1) : 0 }} transition={spring}
                onPointerEnter={() => on && setActive(x.id)} onClick={() => on && setActive((cur) => (cur === x.id ? null : x.id))}
              >
                <span className={s.fill} aria-hidden="true" />
                <span className={s.cap} aria-hidden="true" />
                {on && (
                  <span className={s.inside} aria-hidden="true">
                    <Roll value={pct(x.value)} reduced={reduced} />
                  </span>
                )}
              </motion.div>
            )
          })}
        </div>

        <ul className={s.ledger} aria-label={`${title} by share`}>
          {all.map((x) => {
            const on = !hidden.includes(x.id)
            const cells = (
              <>
                <span className={s.swatch} aria-hidden="true"><span className={s.swatchCap} /></span>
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
      </div>

      <div className={s.foot} aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={current?.id ?? 'total'} className={s.readoutInner} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }} transition={reduced ? transitions.instant : transitions.enter}>
            <span className={s.readoutLabel}>{current ? current.label : totalLabel}</span>
            <span className={s.readoutValue}>{number.format(current ? current.value : total)}</span>
            <span className={s.readoutLabel}>{unit}</span>
            {current && <span className={s.readoutPct}>{pct(current.value)}</span>}
          </motion.span>
        </AnimatePresence>
      </div>
      <p className={s.visuallyHidden} role="status" aria-live="polite" id={`${uid}-live`}>{live}</p>
    </figure></ChartFrame>
  )
}

/** The reference state: the column and ledger with a period switch that reflows the shares. */
export function ProportionBarDemo() {
  const [period, setPeriod] = useState('7d')
  return (
    <div data-house="" className={s.demo}>
      <SegmentedControl label="Period" options={[{ value: '7d', label: 'This week' }, { value: '30d', label: 'Four weeks' }, { value: '90d', label: 'This term' }]} value={period} onValueChange={setPeriod} />
      <ProportionBar segments={periods[period]} />
    </div>
  )
}
