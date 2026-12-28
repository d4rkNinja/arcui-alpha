'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform, type AnimationPlaybackControls } from 'motion/react'
import { CalendarDays, Inbox, Repeat2, Sprout } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { iconSize, duration } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import css from './mobile-tab-bar.module.css'

export type TabItem = {
  value: string
  label: string
  icon: ReactNode
  /** Icon drawn inside the filled block. Defaults to the same icon. */
  activeIcon?: ReactNode
  /** Rolling count shown on the icon. */
  badge?: number
  /** What screen readers hear with the badge, such as "3 waiting". */
  badgeLabel?: string
  /** Optional panel content for demos. */
  panel?: ReactNode
}

export type TabLabels = 'active' | 'always' | 'none'

const sample: TabItem[] = [
  { value: 'shelves', label: 'Shelves', icon: <Sprout size={iconSize.lg} strokeWidth={1.5} />, panel: 'Fourteen varieties are running low. Runner beans and chard need repacking.' },
  { value: 'swaps', label: 'Swaps', icon: <Repeat2 size={iconSize.lg} strokeWidth={1.5} />, panel: 'Six seed swaps were logged this week. The newest was a bag of saved squash seed.' },
  { value: 'requests', label: 'Requests', icon: <Inbox size={iconSize.lg} strokeWidth={1.5} />, badge: 3, badgeLabel: '3 waiting', panel: 'Three packet requests are waiting for a volunteer to pack them.' },
  { value: 'rota', label: 'Rota', icon: <CalendarDays size={iconSize.lg} strokeWidth={1.5} />, panel: 'You are on the front desk on Saturday from nine until noon.' },
]

/** Id of a tab, for aria-labelledby on its panel. */
export const liquidTabId = (id: string, value: string) => `${id}-tab-${value}`
/** Id of a tab's panel, matching the tab's aria-controls. */
export const liquidPanelId = (id: string, value: string) => `${id}-panel-${value}`

const SLOT = 44
const LABEL_EXTRA = 8
const estimate = (label: string) => label.length * 7

function Badge({ count, inverted }: { count: number; inverted?: boolean }) {
  return (
    <span className={cx(css.badge, inverted && css.badgeInverted)} aria-hidden="true">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={count} className={css.digit} initial={{ y: '70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-70%', opacity: 0 }} transition={transitions.press}>{count}</motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Docked tab strip with ruled cells. A filled block slides to the chosen tab, opens its label and redraws the cells it passes over in the selected colors. */
export function MobileTabBar({
  items = sample,
  value: controlled,
  defaultValue,
  onChange,
  labels = 'active',
  label = 'Library sections',
  id,
  className,
}: {
  /** Tabs in order. */
  items?: TabItem[]
  /** Selected tab value, when controlled. */
  value?: string
  /** Initial tab value when uncontrolled. */
  defaultValue?: string
  /** Called when a tab is chosen by tap, drag or keyboard. */
  onChange?: (value: string) => void
  /** Which tabs show their label: the selected one, every tab, or none. */
  labels?: TabLabels
  /** Accessible name of the tab list. */
  label?: string
  /** Base id for tab and panel ids. Defaults to a generated id. */
  id?: string
  /** Extra class on the tab list. */
  className?: string
}) {
  const reduced = useReducedMotion()
  const auto = useId()
  const base = id ?? auto
  const [inner, setInner] = useState(defaultValue ?? items[0]?.value ?? '')
  const value = controlled ?? inner
  const selected = Math.max(0, items.findIndex((i) => i.value === value))
  const [labelW, setLabelW] = useState<number[]>(() => items.map((i) => estimate(i.label)))
  const [avail, setAvail] = useState(Infinity)
  const wrap = useRef<HTMLDivElement>(null)
  const measures = useRef<(HTMLSpanElement | null)[]>([])
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  useLayoutEffect(() => {
    setLabelW(items.map((_, i) => Math.ceil(measures.current[i]?.getBoundingClientRect().width ?? estimate(items[i].label))))
  }, [items])
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => setAvail(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const natural = (mode: TabLabels) => items.reduce((sum, _, i) => sum + SLOT + (mode === 'always' || (mode === 'active' && i === selected) ? (labelW[i] ?? 0) + LABEL_EXTRA : 0), 0)
  const mode: TabLabels = labels === 'always' && natural('always') > avail ? 'active' : labels
  const shows = (i: number) => mode === 'always' || (mode === 'active' && i === selected)
  const widths = items.map((_, i) => SLOT + (shows(i) ? (labelW[i] ?? 0) + LABEL_EXTRA : 0))
  const xs = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0))
  const total = widths.reduce((a, b) => a + b, 0)

  const lensX = useMotionValue(xs[selected] ?? 0)
  const lensW = useMotionValue(widths[selected] ?? SLOT)
  const runs = useRef<AnimationPlaybackControls[]>([])
  const dragging = useRef(false)
  const first = useRef(true)
  const clip = useTransform([lensX, lensW], ([x, w]: number[]) => `inset(var(--space-1) calc(100% - ${x + w}px + var(--space-1)) var(--space-1) calc(${x}px + var(--space-1)) round var(--indicator-radius))`)

  const settle = useCallback((x: number, w: number) => {
    runs.current.forEach((r) => r.stop())
    if (reduced || first.current) { lensX.set(x); lensW.set(w); return }
    runs.current = [animate(lensX, x, transitions.layout), animate(lensW, w, transitions.layout)]
  }, [lensX, lensW, reduced])
  const targetX = xs[selected] ?? 0
  const targetW = widths[selected] ?? SLOT
  useEffect(() => {
    if (dragging.current) return
    settle(targetX, targetW)
    const frame = requestAnimationFrame(() => { first.current = false })
    return () => cancelAnimationFrame(frame)
  }, [targetX, targetW, settle])
  useEffect(() => () => runs.current.forEach((r) => r.stop()), [])

  const choose = (v: string) => {
    if (controlled === undefined) setInner(v)
    if (v !== value) onChange?.(v)
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const n = items.length
    const next = e.key === 'ArrowRight' ? (selected + 1) % n : e.key === 'ArrowLeft' ? (selected - 1 + n) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1
    if (next < 0) return
    e.preventDefault()
    choose(items[next].value)
    tabs.current[next]?.focus()
  }

  const drag = useRef<{ x: number; lens: number; last: number; time: number; v: number; moved: boolean } | null>(null)
  const swallow = useRef(false)
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    swallow.current = false
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left
    if (x < lensX.get() || x > lensX.get() + lensW.get()) return
    drag.current = { x: e.clientX, lens: lensX.get(), last: e.clientX, time: e.timeStamp, v: 0, moved: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) < 4) return
    if (!d.moved) { d.moved = true; dragging.current = true; runs.current.forEach((r) => r.stop()); e.currentTarget.setPointerCapture(e.pointerId) }
    const dt = Math.max(1, e.timeStamp - d.time)
    d.v = ((e.clientX - d.last) / dt) * 1000
    d.last = e.clientX
    d.time = e.timeStamp
    const raw = d.lens + dx
    const min = 0
    const max = total - lensW.get()
    lensX.set(raw < min ? raw * 0.35 : raw > max ? max + (raw - max) * 0.35 : raw)
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    if (!d?.moved) return
    dragging.current = false
    swallow.current = true
    const centre = clamp(lensX.get() + d.v * 0.12, 0, total) + lensW.get() / 2
    let idx = xs.findIndex((x, i) => centre >= x && centre < x + widths[i])
    if (idx < 0) idx = centre < 0 ? 0 : items.length - 1
    if (idx === selected && Math.abs(d.v) > 300) idx = clamp(selected + (d.v > 0 ? 1 : -1), 0, items.length - 1)
    if (idx === selected) settle(targetX, targetW)
    else choose(items[idx].value)
  }

  const shift = reduced ? transitions.instant : transitions.layout
  const labelFade = (show: boolean) => (reduced || !show ? transitions.instant : { ...transitions.enter, delay: duration.standard })
  const renderTab = (it: TabItem, i: number, overlay: boolean) => {
    const show = shows(i)
    const icon = overlay ? (it.activeIcon ?? it.icon) : it.icon
    const content = (
      <>
        <span className={css.iconBox}>
          {icon}
          {it.badge ? <Badge count={it.badge} inverted={overlay} /> : null}
        </span>
        <motion.span className={css.label} initial={false} animate={{ opacity: show ? 1 : 0 }} transition={labelFade(show)}>{it.label}</motion.span>
      </>
    )
    if (overlay) {
      return <motion.span key={it.value} className={css.slot} initial={false} animate={{ x: xs[i], width: widths[i] }} transition={shift}>{content}</motion.span>
    }
    const name = it.badge ? `${it.label}, ${it.badgeLabel ?? it.badge}` : it.label
    return (
      <motion.button
        key={it.value}
        ref={(el) => { tabs.current[i] = el }}
        type="button"
        role="tab"
        id={liquidTabId(base, it.value)}
        aria-label={name}
        aria-selected={i === selected}
        aria-controls={liquidPanelId(base, it.value)}
        tabIndex={i === selected ? 0 : -1}
        className={cx(css.slot, css.tab)}
        initial={false}
        animate={{ x: xs[i], width: widths[i] }}
        transition={shift}
        onClick={() => { if (swallow.current) { swallow.current = false; return } choose(it.value) }}
      >
        {content}
      </motion.button>
    )
  }

  return (
    <div ref={wrap} data-house className={css.wrap}>
      <motion.div
        className={cx(css.bar, className)}
        role="tablist"
        aria-label={label}
        initial={false}
        animate={{ width: total }}
        transition={shift}
        onKeyDown={onKey}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
      >
        {items.map((it, i) => renderTab(it, i, false))}
        <motion.span className={css.lens} aria-hidden="true" style={{ x: lensX, width: lensW }}><span /></motion.span>
        <motion.span className={css.overlay} aria-hidden="true" style={{ clipPath: clip }}>
          {items.map((it, i) => renderTab(it, i, true))}
        </motion.span>
        {items.map((it, i) => (
          <span key={it.value} ref={(el) => { measures.current[i] = el }} className={css.measure} aria-hidden="true">{it.label}</span>
        ))}
      </motion.div>
    </div>
  )
}

function PanelRows({ rows }: { rows: [string, string][] }) {
  return (
    <ul className={css.rows}>
      {rows.map(([name, note]) => (
        <li key={name} className={css.rowItem}><span className={css.rowName}>{name}</span><span className={css.rowNote}>{note}</span></li>
      ))}
    </ul>
  )
}

const desk: TabItem[] = [
  {
    ...sample[0],
    panel: <PanelRows rows={[['Runner beans', 'Repack into small envelopes'], ['Chard, perpetual', 'Repack, twelve left'], ['Cosmos, mixed', 'Stock fine until spring']]} />,
  },
  {
    ...sample[1],
    panel: <PanelRows rows={[['Saved squash seed', 'In from the Tuesday box'], ['Tomato, plum', 'Out to the school garden'], ['Sweet pea, mixed', 'Logged by the desk']]} />,
  },
  {
    ...sample[2],
    panel: <PanelRows rows={[['Kestrel lane allotment', 'Three packets, waiting'], ['Tuesday gardening club', 'Two packets, waiting'], ['The seed library itself', 'Restock envelope']]} />,
  },
  {
    ...sample[3],
    panel: <PanelRows rows={[['Saturday, nine to noon', 'You are on the front desk'], ['Tuesday packing night', 'Two volunteers short'], ['AGM, first of the month', 'Bring the rota printout']]} />,
  },
]

/** The reference state: the volunteer desk as a narrow app screen, the tab strip docked at the bottom and a control for how tab labels show. */
export function MobileTabBarDemo() {
  const id = useId()
  const reduced = useReducedMotion()
  const [value, setValue] = useState('shelves')
  const [labels, setLabels] = useState<TabLabels>('active')
  const current = desk.find((s) => s.value === value) ?? desk[0]
  return (
    <div data-house className={css.demoWrap}>
      <div className={css.demo}>
        <div className={css.screenHead}>
          <span className={css.screenTitle}>Volunteer desk</span>
          <span className={css.screenMeta}>Seed library</span>
        </div>
        <motion.div
          key={value}
          className={css.panel}
          role="tabpanel"
          id={liquidPanelId(id, value)}
          aria-labelledby={liquidTabId(id, value)}
          aria-live="polite"
          initial={reduced ? false : { opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          transition={reduced ? transitions.instant : transitions.enter}
        >
          {current.panel}
        </motion.div>
        <div className={css.dock}>
          <MobileTabBar id={id} items={desk} value={value} onChange={setValue} labels={labels} />
        </div>
      </div>
      <div className={css.demoFoot}>
        <span className={css.demoNote}>Sample screen. Drag the strip or use the arrow keys.</span>
        <SegmentedControl
          label="Tab labels"
          value={labels}
          onValueChange={(v) => setLabels(v as TabLabels)}
          options={[{ value: 'active', label: 'Selected' }, { value: 'always', label: 'Every tab' }, { value: 'none', label: 'Icons' }]}
        />
      </div>
    </div>
  )
}
