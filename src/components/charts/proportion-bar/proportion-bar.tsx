'use client'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { duration, easing } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import s from './proportion-bar.module.css'

export type SplitSegment = { id: string; label: string; value: number; color?: string }

const palette = ['var(--tone-sky)', 'var(--tone-orchid)', 'var(--tone-amber)', 'var(--tone-teal)', 'var(--text-muted)', 'var(--border-strong)']
const periods: Record<string, SplitSegment[]> = {
  '7d': [
    { id: 'organic', label: 'Organic', value: 41300 }, { id: 'direct', label: 'Direct', value: 24600 }, { id: 'paid', label: 'Paid', value: 19000 },
    { id: 'social', label: 'Social', value: 9840 }, { id: 'referral', label: 'Referral', value: 3080 }, { id: 'other', label: 'Other', value: 1480 },
  ],
  '30d': [
    { id: 'organic', label: 'Organic', value: 152000 }, { id: 'direct', label: 'Direct', value: 118000 }, { id: 'paid', label: 'Paid', value: 61000 },
    { id: 'social', label: 'Social', value: 47000 }, { id: 'referral', label: 'Referral', value: 21000 }, { id: 'other', label: 'Other', value: 9500 },
  ],
  '90d': [
    { id: 'organic', label: 'Organic', value: 400000 }, { id: 'direct', label: 'Direct', value: 262000 }, { id: 'paid', label: 'Paid', value: 233000 },
    { id: 'social', label: 'Social', value: 96000 }, { id: 'referral', label: 'Referral', value: 58000 }, { id: 'other', label: 'Other', value: 31000 },
  ],
}

let canvas: CanvasRenderingContext2D | null | undefined
/** Text width from canvas metrics, with a character estimate where canvas is unavailable. */
function textWidth(text: string): number {
  if (canvas === undefined) {
    try {
      canvas = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent) ? null : document.createElement('canvas').getContext('2d')
    } catch {
      canvas = null
    }
  }
  if (!canvas) return text.length * 7.4
  canvas.font = '500 13px system-ui, sans-serif'
  return canvas.measureText(text).width
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const node = ref.current
    if (!node) return
    setWidth(node.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setWidth(node.clientWidth))
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [ref, width] as const
}

/** A value that rolls vertically when its text changes. */
function Roll({ value, reduced }: { value: string; reduced: boolean }) {
  return (
    <span className={s.roll}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} className={s.rollText} initial={reduced ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8 }} transition={reduced ? { duration: 0 } : transitions.enter}>{value}</motion.span>
      </AnimatePresence>
    </span>
  )
}

export interface ProportionBarProps {
  /** The shares in display order: id, label, value and an optional CSS color. Zero and negative values are left out. */
  segments?: readonly SplitSegment[]
  /** Earlier name for segments: name and value pairs. Used when segments is not given. */
  parts?: { name: string; value: number }[]
  /** Heading above the bar and the accessible name. */
  title?: string
  /** One line under the title. */
  description?: string
  /** Number format for values in the readout, such as currency. */
  format?: Intl.NumberFormatOptions
  /** Word after values in the readout. */
  unit?: string
  /** Label of the readout when nothing is highlighted. */
  totalLabel?: string
  /** Ids of segments that are switched off (controlled). */
  hidden?: readonly string[]
  /** Ids switched off at first (uncontrolled). */
  defaultHidden?: readonly string[]
  /** Called with the new list when the legend or the keyboard switches a segment. */
  onHiddenChange?: (hidden: string[]) => void
  /** Show the legend. Each item toggles its segment and highlights it on hover. */
  legend?: boolean
  /** Formatting locale. Fixed by default so server and client render the same digits. */
  locale?: string
  /** Accessible name. Defaults to the title. */
  label?: string
  /** Class on the root element. */
  className?: string
  /** Inline styles on the root element. */
  style?: CSSProperties
}

/** One 100% bar split into shares: hover to widen a segment, toggle segments from the legend and the rest reflow. */
export function ProportionBar({
  segments: segmentsProp, parts, title = 'Traffic by source', description, format, unit = 'sessions', totalLabel = 'Total', hidden: hiddenProp, defaultHidden = [], onHiddenChange,
  legend = true, locale = 'en-US', label, className, style,
}: ProportionBarProps) {
  const reduced = useReducedMotion()
  const uid = useId()
  const [barRef, width] = useWidth()
  const W = width || 560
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

  // Shares in percent of the bar, with the highlighted one widened and the others giving way.
  const base = visible.map((x) => (x.value / total) * 100)
  const activeIndex = visible.findIndex((x) => x.id === active)
  const shares = base.map((b, i) => {
    if (activeIndex < 0 || visible.length < 2) return b
    const need = ((textWidth(`${visible[activeIndex].label} ${pct(visible[activeIndex].value)}`) + 28) / W) * 100
    const target = Math.min(70, Math.max(b + 4.5, need))
    if (i === activeIndex) return target
    return b * ((100 - target) / (100 - base[activeIndex]))
  })
  const fit = visible.map((x, i) => {
    const px = (shares[i] / 100) * W
    const full = textWidth(`${x.label} ${pct(x.value)}`) + 24
    const short = textWidth(pct(x.value)) + 20
    return px >= full ? 'full' : px >= short ? 'pct' : 'out'
  })

  // Outside labels sit in a lane under the bar, pushed apart so they never overlap.
  const outside = visible.map((x, i) => ({ x, i })).filter(({ i }) => fit[i] === 'out')
  let cursor = 0
  const centers = shares.map((sh) => { const c = ((cursor + sh / 2) / 100) * W; cursor += sh; return c })
  const gap = 12
  const placed = outside.map(({ x, i }) => ({ id: x.id, text: `${x.label} ${pct(x.value)}`, w: textWidth(`${x.label} ${pct(x.value)}`) + 2, cx: centers[i], left: 0 }))
  placed.forEach((p, k) => { p.left = Math.max(0, p.cx - p.w / 2); if (k > 0) p.left = Math.max(p.left, placed[k - 1].left + placed[k - 1].w + gap) })
  for (let k = placed.length - 1; k >= 0; k--) {
    const limit = k === placed.length - 1 ? W : placed[k + 1].left - gap
    placed[k].left = Math.max(0, Math.min(placed[k].left, limit - placed[k].w))
  }
  const laneHeight = placed.length ? 30 : 0

  const setHidden = (next: string[]) => {
    if (!hiddenProp) setInnerHidden(next)
    onHiddenChange?.(next)
  }
  const toggle = (id: string) => {
    const name = all.find((x) => x.id === id)?.label ?? id
    if (!hidden.includes(id)) {
      if (visible.length <= 1) {
        setShake(id)
        setLive(`${name} stays on. At least one segment must be visible.`)
        return
      }
      setHidden([...hidden, id])
      if (active === id) setActive(null)
      setLive(`${name} switched off`)
    } else {
      setHidden(hidden.filter((h) => h !== id))
      setLive(`${name} switched on`)
    }
  }
  useEffect(() => {
    if (!shake) return
    const id = window.setTimeout(() => setShake(''), 400)
    return () => window.clearTimeout(id)
  }, [shake])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const index = visible.findIndex((x) => x.id === active)
    let next = -2
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = index < 0 ? 0 : (index + 1) % visible.length
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = index < 0 ? visible.length - 1 : (index - 1 + visible.length) % visible.length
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
  const spring = reduced ? { duration: 0 } : transitions.spring

  return (
    <figure className={cx(s.root, className)} style={style}>
      <div className={s.head}>
        <div className={s.titles}>
          <div className={s.title}>{title}</div>
          {description && <span className={s.description}>{description}</span>}
        </div>
        <div className={s.readout} aria-hidden="true">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span key={current?.id ?? 'total'} className={s.readoutInner} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }} transition={reduced ? { duration: 0 } : transitions.enter}>
              <span className={s.readoutLabel}>{current ? current.label : totalLabel}</span>
              <span className={s.readoutValue}>{number.format(current ? current.value : total)}</span>
              <span className={s.readoutLabel}>{unit}</span>
              {current && <span className={s.readoutPct}>{pct(current.value)}</span>}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      <div
        ref={barRef} className={s.bar} role="group" tabIndex={0} aria-roledescription="split bar" aria-label={`${label ?? title}: ${summary}. Use arrow keys to read each segment, Enter to switch one off.`}
        onKeyDown={onKeyDown} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
      >
        {all.map((x) => {
          const i = visible.findIndex((v) => v.id === x.id)
          const on = i >= 0
          const color = colorOf(x.id)
          const mode = on ? fit[i] : 'out'
          const dim = active !== null && active !== x.id
          return (
            <motion.div
              key={x.id} className={s.segment} style={{ '--c': color, flexBasis: 0 } as CSSProperties}
              initial={false} animate={{ flexGrow: on ? shares[i] : 0, opacity: on ? (dim ? 0.55 : 1) : 0 }} transition={spring}
              onPointerEnter={() => on && setActive(x.id)} onClick={() => on && setActive((cur) => (cur === x.id ? null : x.id))}
            >
              <span className={s.fill} aria-hidden="true" />
              <span className={s.cap} aria-hidden="true" />
              {on && mode !== 'out' && (
                <span className={s.inside} aria-hidden="true">
                  <motion.span className={s.insideName} initial={false} animate={{ opacity: mode === 'full' ? 1 : 0, width: mode === 'full' ? 'auto' : 0 }} transition={spring}>{x.label}&nbsp;</motion.span>
                  <Roll value={pct(x.value)} reduced={reduced} />
                </span>
              )}
            </motion.div>
          )
        })}
      </div>

      <motion.div className={s.lane} aria-hidden="true" initial={false} animate={{ height: laneHeight, opacity: laneHeight ? 1 : 0 }} transition={spring}>
        <svg className={s.leaders} width={W} height={laneHeight || 30} viewBox={`0 0 ${W} ${laneHeight || 30}`}>
          {placed.map((p) => {
            const end = p.left + p.w / 2
            const d = `M ${p.cx} 0 C ${p.cx} 14, ${end} 8, ${end} 20`
            return <motion.path key={p.id} fill="none" className={s.leader} initial={false} animate={{ d }} transition={spring} />
          })}
        </svg>
        {placed.map((p) => {
          const seg = visible.find((v) => v.id === p.id)
          return (
            <motion.span key={p.id} className={s.outside} initial={reduced ? false : { opacity: 0 }} animate={{ x: p.left, opacity: 1 }} transition={spring}>
              {seg?.label} <span className={s.outsidePct}>{seg ? pct(seg.value) : ''}</span>
            </motion.span>
          )
        })}
      </motion.div>

      {legend && (
        <ul className={s.legend} aria-label={`${title} legend`}>
          {all.map((x) => {
            const on = !hidden.includes(x.id)
            const share = on ? pct(x.value) : 'Off'
            return (
              <li key={x.id}>
                <motion.button
                  type="button" className={cx(s.legendItem, !on && s.off)} style={{ '--c': colorOf(x.id) } as CSSProperties} aria-pressed={on}
                  animate={shake === x.id && !reduced ? { x: [0, -4, 4, -3, 3, 0] } : { x: 0 }} transition={{ duration: duration.considered, ease: easing.standard }}
                  onClick={() => toggle(x.id)} onPointerEnter={() => on && setActive(x.id)} onPointerLeave={() => setActive(null)} onFocus={() => on && setActive(x.id)} onBlur={() => setActive(null)}
                >
                  <span className={s.swatch} aria-hidden="true"><span className={s.swatchCap} /></span>
                  <span className={s.legendName}>{x.label}</span>
                  <span className={s.legendPct}>{on ? <Roll value={share} reduced={reduced} /> : share}</span>
                </motion.button>
              </li>
            )
          })}
        </ul>
      )}
      <p className={s.visuallyHidden} role="status" aria-live="polite" id={`${uid}-live`}>{live}</p>
    </figure>
  )
}

/** The reference state: the bar with a period switch that reflows the shares. */
export function ProportionBarDemo() {
  const [period, setPeriod] = useState('7d')
  return (
    <div className={s.demo}>
      <SegmentedControl label="Period" options={[{ value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }]} value={period} onValueChange={setPeriod} />
      <ProportionBar segments={periods[period]} />
    </div>
  )
}
