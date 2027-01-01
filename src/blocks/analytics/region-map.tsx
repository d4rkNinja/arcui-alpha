'use client'
import { AnimatePresence, motion } from 'motion/react'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { iconSize } from '../../design-system/tokens/tokens'
import { fade, transitions } from '../../design-system/motion/presets'
import { GlideHighlight } from '../../design-system/motion/indicator'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import { Button } from '../../components/actions/button/button'
import SegmentedControl from '../../components/inputs/segmented-control/segmented-control'
import { Select } from '../../components/inputs/select/select'
import { InlineCounter, Swap } from '../../components/kit/kit'
import { regionAreas, regionMetrics, type RegionArea, type RegionMetricId, type RegionTile } from './region-map-data'
import s from './region-map.module.css'
import { BlockState, type BlockStatus } from '../dashboards/stat-row-state'

export interface RegionMapProps {
  /** Id of the map shown first: "us", "ca" or "eu" with the sample data. */
  defaultArea?: string
  /** Measure shown first. */
  defaultMetric?: RegionMetricId
  /** Heading of the block. */
  title?: string
  /** Line under the heading. Pass an empty string to hide it. */
  description?: string
  /** Called when a region is opened, with its id, or with null when the map returns. */
  onRegionOpen?: (id: string | null) => void
  /** Called after the measure changes. */
  onMetricChange?: (id: RegionMetricId) => void
  /** The maps to choose from. The default is labelled sample data. */
  areas?: RegionArea[]
  /** Class on the root element. */
  className?: string
  /** Which data state to show over the block's data. */
  status?: BlockStatus
  /** Called by the retry button of the failed state. */
  onRetry?: () => void
}

const STEPS = 5
const VISIBLE = 6
const revenueText = regionMetrics[0].format

/** A tile grid map shaded on a stepped scale. The key lights matching regions, the ranked list follows the pointer and a region opens into the places behind its number. */
export function RegionMap({ status = 'ready', onRetry, defaultArea = 'us', defaultMetric = 'revenue', title = 'Revenue by region', description = 'Sample data, trailing 12 months to Sep 2026.', onRegionOpen, onMetricChange, areas: input = regionAreas, className }: RegionMapProps) {
  const blank = input.length === 0
  const areas = blank ? regionAreas : input
  const reduced = useReducedMotion()
  const headId = useId()
  const [areaId, setAreaId] = useState(defaultArea)
  const [metricId, setMetricId] = useState<RegionMetricId>(defaultMetric)
  const [selected, setSelected] = useState<string | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [hoverBin, setHoverBin] = useState<number | null>(null)
  const [pinned, setPinned] = useState<number | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [cursor, setCursor] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const map = useRef<HTMLDivElement>(null)
  const detail = useRef<HTMLDivElement>(null)
  const returnTo = useRef<string | null>(null)
  const focusDetail = useRef(false)

  const area = areas.find((a) => a.id === areaId) ?? areas[0]
  const metric = regionMetrics.find((m) => m.id === metricId) ?? regionMetrics[0]
  const values = area.values[metric.id]
  const weights = area.values.revenue
  const sorted = [...area.tiles].sort((a, b) => values[b.id] - values[a.id])
  const ascending = [...sorted].reverse().map((t) => values[t.id])
  const breaks = [1, 2, 3, 4].map((k) => ascending[Math.floor((ascending.length * k) / STEPS)])
  const binOf = (v: number) => breaks.filter((b) => v >= b).length
  const total = area.tiles.reduce((a, t) => a + weights[t.id], 0)
  const average = area.tiles.reduce((a, t) => a + values[t.id] * weights[t.id], 0) / total
  const headline = metric.id === 'revenue' ? total : average
  const open = area.tiles.find((t) => t.id === selected)
  const focus = open ?? area.tiles.find((t) => t.id === hover)
  const shown = focus ? values[focus.id] : headline
  const rank = focus ? sorted.findIndex((t) => t.id === focus.id) + 1 : 0
  const lit = pinned ?? hoverBin
  const max = Math.max(...ascending)
  const min = Math.min(0, ...ascending)
  const tabTile = cursor && area.tiles.some((t) => t.id === cursor) ? cursor : sorted[0].id

  // Tiles narrower than the 24px minimum target stop being buttons; the ranked list below does the same job.
  const [tiny, setTiny] = useState(false)
  useEffect(() => {
    const node = map.current
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => setTiny(entry.contentRect.width / area.cols < 24))
    observer.observe(node)
    return () => observer.disconnect()
  }, [area])

  useEffect(() => {
    if (selected && focusDetail.current) {
      focusDetail.current = false
      detail.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true })
    } else if (!selected && returnTo.current) {
      map.current?.querySelector<HTMLButtonElement>(`[data-code="${returnTo.current}"]`)?.focus({ preventScroll: true })
      returnTo.current = null
    }
  }, [selected])

  const openRegion = (t: RegionTile) => {
    focusDetail.current = true
    setSelected(t.id)
    setCursor(t.id)
    setHover(null)
    onRegionOpen?.(t.id)
    setNote(`${t.name}: ${metric.format(values[t.id])}`)
  }
  const close = () => {
    returnTo.current = selected
    setSelected(null)
    onRegionOpen?.(null)
    setNote(`Showing all ${area.noun}`)
  }
  const changeMetric = (id: string) => {
    const next = regionMetrics.find((m) => m.id === id)
    if (!next) return
    setMetricId(next.id)
    setPinned(null)
    onMetricChange?.(next.id)
    const top = [...area.tiles].sort((a, b) => area.values[next.id][b.id] - area.values[next.id][a.id])[0]
    setNote(`${next.label}. Highest: ${top.name}, ${next.format(area.values[next.id][top.id])}`)
  }
  const changeArea = (id: string) => {
    setAreaId(id)
    setSelected(null)
    setPinned(null)
    setHover(null)
    setCursor(null)
    setExpanded(false)
    onRegionOpen?.(null)
    setNote(`Showing ${areas.find((a) => a.id === id)?.name ?? ''}`)
  }

  const onKeys = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    if (selected) { event.preventDefault(); close() }
    else if (pinned !== null) { event.preventDefault(); setPinned(null) }
  }
  /** Arrow keys walk to the nearest tile in that direction. */
  const onMapKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    const code = (event.target as HTMLElement).dataset.code
    const from = area.tiles.find((t) => t.id === code)
    const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
    if (!from || !dir) return
    event.preventDefault()
    const next = area.tiles
      .map((t) => {
        const along = (t.x - from.x) * dir[0] + (t.y - from.y) * dir[1]
        const across = Math.abs((t.x - from.x) * dir[1]) + Math.abs((t.y - from.y) * dir[0])
        return { t, score: along > 0 ? along + across * 2 : Infinity }
      })
      .sort((a, b) => a.score - b.score)[0]
    if (next.score === Infinity) return
    setCursor(next.t.id)
    map.current?.querySelector<HTMLButtonElement>(`[data-code="${next.t.id}"]`)?.focus()
  }

  const listed = expanded ? sorted : sorted.slice(0, VISIBLE)
  const clip = open ? `inset(${(open.y / area.rows) * 100}% ${((area.cols - open.x - 1) / area.cols) * 100}% ${((area.rows - open.y - 1) / area.rows) * 100}% ${(open.x / area.cols) * 100}% round var(--radius-panel))` : ''

  return (
    <section className={cx(s.root, className)} aria-labelledby={headId} onKeyDown={onKeys}>
      <header className={s.head}>
        <div className={s.titles}>
          <h3 id={headId} className={s.title}>{title}</h3>
          {description && <p className={s.sub}>{description}</p>}
        </div>
        <div className={s.tools}>
          <SegmentedControl label="Measure" value={metric.id} onValueChange={changeMetric} options={regionMetrics.map((m) => ({ value: m.id, label: m.label }))} />
          <Select label="Map" variant="inline" value={area.id} onValueChange={changeArea} options={areas.map((a) => ({ value: a.id, label: a.name }))} />
        </div>
      </header>

      <BlockState status={status} onRetry={onRetry} blank={blank} subject="regional revenue" emptyTitle="No regions yet" emptyDescription="The map fills in once revenue has a billing region.">
      <div className={s.body}>
        <div className={s.main}>
          <div className={s.reading}>
            <span className={s.sub}><Swap id={focus?.name ?? area.name}>{focus?.name ?? area.name}</Swap></span>
            <p className={s.total}>
              <span className={s.big}>
                {metric.id === 'revenue'
                  ? <InlineCounter value={shown >= 999_500 ? Number((shown / 1_000_000).toFixed(1)) : Math.round(shown / 1000)} decimals={shown >= 999_500 ? 1 : 0} prefix="$" suffix={shown >= 999_500 ? 'M' : 'K'} />
                  : <InlineCounter value={Number(Math.abs(shown).toFixed(1))} decimals={1} prefix={metric.id === 'growth' ? (shown < 0 ? '\u2212' : '+') : ''} suffix="%" />}
              </span>
              {/* One line in every state: a taller headline would push the map away from the pointer. */}
              <span className={s.words}>{rank ? `Ranked ${rank} of ${area.tiles.length} by ${metric.label.toLowerCase()}` : metric.headline}</span>
            </p>
          </div>

          <div className={s.frame}>
            <div
              ref={map}
              className={s.map}
              role={tiny ? 'img' : 'group'}
              aria-label={`${area.name}, ${metric.shaded.toLowerCase()}`}
              style={{ '--cols': area.cols, '--rows': area.rows } as CSSProperties}
              onKeyDown={onMapKeys}
              data-hidden={open ? '' : undefined}
              key={area.id}
            >
              {area.tiles.map((t) => {
                const bin = binOf(values[t.id])
                if (tiny) return (
                  <span key={t.id} className={s.tile} data-static="" data-bin={bin} data-dim={lit !== null && lit !== bin ? '' : undefined} style={{ gridColumn: t.x + 1, gridRow: t.y + 1, '--order': t.x + t.y } as CSSProperties} aria-hidden="true">
                    <span className={s.code}>{t.id}</span>
                  </span>
                )
                return (
                  // reuse-ok: one tile of the map, placed on its grid cell.
                  <button
                    key={t.id}
                    type="button"
                    className={s.tile}
                    data-code={t.id}
                    data-bin={bin}
                    data-dim={lit !== null && lit !== bin ? '' : undefined}
                    data-lit={hover === t.id ? '' : undefined}
                    tabIndex={!open && t.id === tabTile ? 0 : -1}
                    aria-label={`${t.id} ${metric.format(values[t.id])}, ${t.name}`}
                    style={{ gridColumn: t.x + 1, gridRow: t.y + 1, '--order': t.x + t.y } as CSSProperties}
                    onClick={() => openRegion(t)}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(t.id) }}
                    onPointerLeave={() => setHover(null)}
                    onFocus={() => { setCursor(t.id); setHover(t.id) }}
                    onBlur={() => setHover(null)}
                  >
                    <span className={s.code}>{t.id}</span>
                    <span className={s.tileValue}>{metric.format(values[t.id])}</span>
                  </button>
                )
              })}
            </div>

            <AnimatePresence>
              {open && (
                <motion.div
                  key={open.id}
                  ref={detail}
                  className={s.detail}
                  role="region"
                  aria-label={`${open.name} detail`}
                  initial={reduced ? { opacity: 0 } : { clipPath: clip, opacity: 1 }}
                  animate={{ clipPath: 'inset(0% 0% 0% 0% round var(--radius-panel))', opacity: 1 }}
                  exit={reduced ? { opacity: 0 } : { clipPath: clip, opacity: 0 }}
                  transition={reduced ? transitions.instant : transitions.layout}
                >
                  <div className={s.detailHead}>
                    <Button type="button" variant="secondary" size="sm" onClick={close}><ArrowLeft size={iconSize.sm} aria-hidden="true" />All {area.noun}</Button>
                    <span className={s.sub}>{revenueText(weights[open.id])} revenue</span>
                  </div>
                  <h4 className={s.detailTitle}>Where it comes from in {open.name}</h4>
                  <ul className={s.places}>
                    {(open.places ?? []).map((p) => (
                      <li key={p.name}>
                        <span>{p.name}</span>
                        <span className={s.val}>{revenueText(weights[open.id] * p.share)}</span>
                        <span className={s.track} aria-hidden="true"><motion.span initial={reduced ? false : { scaleX: 0 }} animate={{ scaleX: p.share }} transition={reduced ? transitions.instant : transitions.chart} /></span>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className={s.key}>
            <div className={s.ramp} role="group" aria-label={`${metric.label} scale`}>
              {Array.from({ length: STEPS }, (_, i) => {
                const lo = i === 0 ? min : breaks[i - 1]
                const hi = i === STEPS - 1 ? max : breaks[i]
                return (
                  // reuse-ok: one step of the colour scale; hovering or pressing lights its regions.
                  <button
                    key={i}
                    type="button"
                    className={s.step}
                    aria-pressed={pinned === i}
                    aria-label={i === 0 ? `Low, under ${metric.format(breaks[0])}` : `${metric.format(lo)} to ${metric.format(hi)}`}
                    onClick={() => setPinned(pinned === i ? null : i)}
                    onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHoverBin(i) }}
                    onPointerLeave={() => setHoverBin(null)}
                    onFocus={() => setHoverBin(i)}
                    onBlur={() => setHoverBin(null)}
                  >
                    <i data-bin={i} aria-hidden="true" />
                    <span aria-hidden="true">{i === 0 ? 'Low' : metric.format(lo)}</span>
                  </button>
                )
              })}
            </div>
            <p className={s.sub}>{metric.shaded}</p>
          </div>
        </div>

        <div className={s.ledger}>
          <div className={s.ledgerHead}>
            <span className={s.heading}>{area.tiles.length} {area.noun}</span>
            <span className={s.sub}>By {metric.label.toLowerCase()}</span>
          </div>
          <div className={s.listWrap}>
            <GlideHighlight hover="li" className={s.glide} />
            <ol className={s.list}>
              <AnimatePresence initial={false} mode="popLayout">
                {listed.map((t) => (
                  <motion.li key={`${area.id}-${t.id}`} layout={reduced ? false : 'position'} {...fade} transition={reduced ? transitions.instant : transitions.layout} data-lit={hover === t.id || selected === t.id ? '' : undefined}>
                    {/* reuse-ok: the whole ranked row is one hit area. */}
                    <button type="button" className={s.row} aria-label={`${t.name}, ${metric.format(values[t.id])}`} aria-current={selected === t.id ? 'true' : undefined} onClick={() => openRegion(t)} onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHover(t.id) }} onPointerLeave={() => setHover(null)} onFocus={() => setHover(t.id)} onBlur={() => setHover(null)}>
                      <span className={s.name}>{t.name}</span>
                      <span className={s.val}>{metric.format(values[t.id])}</span>
                      <ChevronRight className={s.chevron} size={iconSize.sm} aria-hidden="true" />
                      <span className={s.track} aria-hidden="true"><motion.span initial={false} animate={{ scaleX: Math.max(0.03, (values[t.id] - min) / (max - min || 1)) }} transition={reduced ? transitions.instant : transitions.chart} /></span>
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </div>
          {sorted.length > VISIBLE && (
            <Button type="button" variant="ghost" size="sm" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? `Show the top ${VISIBLE}` : `Show all ${sorted.length}`}
            </Button>
          )}
        </div>
      </div>
      </BlockState>
      <p className={s.sr} role="status" aria-live="polite">{note}</p>
    </section>
  )
}
