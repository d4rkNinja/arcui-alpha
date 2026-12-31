'use client'
import { animate, AnimatePresence, motion, useMotionValue, useTransform, type AnimationPlaybackControls } from 'motion/react'
import { FolderKanban, House, Inbox, UserRound } from 'lucide-react'
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { pop, transitions } from '../../../design-system/motion/presets'
import { distance, duration, iconSize, spring } from '../../../design-system/tokens/tokens'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { clamp, cx } from '../../../utilities/cx'
import { Button } from '../../actions/button/button'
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
  { value: 'home', label: 'Home', icon: <House size={iconSize.lg} strokeWidth={1.5} />, panel: 'Three deploys went out today and all checks passed.' },
  { value: 'projects', label: 'Projects', icon: <FolderKanban size={iconSize.lg} strokeWidth={1.5} />, panel: 'Four projects are active. Billing portal is due on Friday.' },
  { value: 'inbox', label: 'Inbox', icon: <Inbox size={iconSize.lg} strokeWidth={1.5} />, badge: 3, badgeLabel: '3 unread', panel: 'Three messages are waiting for a reply.' },
  { value: 'account', label: 'Account', icon: <UserRound size={iconSize.lg} strokeWidth={1.5} />, panel: 'Signed in as Maya Okafor on the Team plan.' },
]

/** Id of a tab, for aria-labelledby on its panel. */
export const liquidTabId = (id: string, value: string) => `${id}-tab-${value}`
/** Id of a tab's panel, matching the tab's aria-controls. */
export const liquidPanelId = (id: string, value: string) => `${id}-panel-${value}`

const SLOT = 44
const LABEL_EXTRA = 8
const STACK_PAD = 12
const estimate = (label: string) => label.length * 7

function Badge({ count, inverted }: { count: number; inverted?: boolean }) {
  return (
    <motion.span className={cx(css.badge, inverted && css.badgeInverted)} aria-hidden="true" {...pop}>
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span key={count} className={css.digit} initial={{ y: '70%', opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: '-70%', opacity: 0 }} transition={transitions.press}>{count}</motion.span>
      </AnimatePresence>
    </motion.span>
  )
}

/** Pill tab bar for app sections. A liquid lens slides to the chosen tab, its leading edge first, opens the label and fills the icons it passes over. The lens can be dragged. */
export function MobileTabBar({
  items = sample,
  value: controlled,
  defaultValue,
  onChange,
  labels = 'active',
  label = 'App sections',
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
  const shell = useRef<HTMLDivElement>(null)
  const measures = useRef<(HTMLSpanElement | null)[]>([])
  const tabs = useRef<(HTMLButtonElement | null)[]>([])

  useLayoutEffect(() => {
    setLabelW(items.map((_, i) => Math.ceil(measures.current[i]?.getBoundingClientRect().width ?? estimate(items[i].label))))
  }, [items])
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const measure = () => {
      const pad = shell.current ? getComputedStyle(shell.current) : null
      setAvail(el.clientWidth - (pad ? parseFloat(pad.paddingLeft) + parseFloat(pad.paddingRight) : 0))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // With every label showing, labels sit under their icons so four tabs still fit a phone.
  const under = items.map((_, i) => Math.max(SLOT, (labelW[i] ?? 0) + STACK_PAD))
  const mode: TabLabels = labels === 'always' && under.reduce((a, b) => a + b, 0) > avail ? 'active' : labels
  const stacked = mode === 'always'
  const shows = (i: number) => stacked || (mode === 'active' && i === selected)
  const widths = stacked ? under : items.map((_, i) => SLOT + (shows(i) ? (labelW[i] ?? 0) + LABEL_EXTRA : 0))
  const xs = widths.map((_, i) => widths.slice(0, i).reduce((a, b) => a + b, 0))
  const total = widths.reduce((a, b) => a + b, 0)

  // The lens is two edges, so the one facing the way it travels can arrive first and the other catch up.
  const lensStart = useMotionValue(xs[selected] ?? 0)
  const lensEnd = useMotionValue((xs[selected] ?? 0) + (widths[selected] ?? SLOT))
  const lensW = useTransform(() => Math.max(0, lensEnd.get() - lensStart.get()))
  const runs = useRef<AnimationPlaybackControls[]>([])
  const dragging = useRef(false)
  const first = useRef(true)
  const [held, setHeld] = useState(false)
  const clip = useTransform(() => `inset(0 calc(100% - ${lensEnd.get()}px) 0 ${lensStart.get()}px round var(--radius-pill))`)

  const settle = useCallback((x: number, w: number) => {
    runs.current.forEach((r) => r.stop())
    if (reduced || first.current) { lensStart.jump(x); lensEnd.jump(x + w); return }
    const forward = x > lensStart.get()
    runs.current = [animate(lensStart, x, forward ? spring.trail : spring.lead), animate(lensEnd, x + w, forward ? spring.lead : spring.trail)]
  }, [lensStart, lensEnd, reduced])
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

  const drag = useRef<{ x: number; lens: number; width: number; last: number; time: number; v: number; moved: boolean } | null>(null)
  const swallow = useRef(false)
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    swallow.current = false
    const r = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - r.left
    if (x < lensStart.get() || x > lensEnd.get()) return
    setHeld(true)
    drag.current = { x: e.clientX, lens: lensStart.get(), width: lensW.get(), last: e.clientX, time: e.timeStamp, v: 0, moved: false }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) < 4) return
    if (!d.moved) { d.moved = true; dragging.current = true; e.currentTarget.setPointerCapture(e.pointerId) }
    const dt = Math.max(1, e.timeStamp - d.time)
    d.v = ((e.clientX - d.last) / dt) * 1000
    d.last = e.clientX
    d.time = e.timeStamp
    const raw = d.lens + dx
    const max = total - d.width
    const at = raw < 0 ? raw * 0.35 : raw > max ? max + (raw - max) * 0.35 : raw
    runs.current.forEach((r) => r.stop())
    if (reduced) { lensStart.set(at); lensEnd.set(at + d.width); return }
    runs.current = [animate(lensStart, at, d.v > 0 ? spring.trail : spring.lead), animate(lensEnd, at + d.width, d.v > 0 ? spring.lead : spring.trail)]
  }
  const onUp = () => {
    const d = drag.current
    drag.current = null
    setHeld(false)
    if (!d?.moved) return
    dragging.current = false
    swallow.current = true
    const centre = clamp(lensStart.get() + d.v * 0.12, 0, total) + d.width / 2
    let idx = xs.findIndex((x, i) => centre >= x && centre < x + widths[i])
    if (idx < 0) idx = centre < total / 2 ? 0 : items.length - 1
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
          <AnimatePresence initial={false}>{it.badge ? <Badge key="badge" count={it.badge} inverted={overlay} /> : null}</AnimatePresence>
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
      <div ref={shell} className={cx(css.bar, className)} data-held={held || undefined} data-stacked={stacked || undefined}>
        <motion.div
          className={css.track}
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
          <motion.span className={css.lens} aria-hidden="true" style={{ x: lensStart, width: lensW }}><span /></motion.span>
          <motion.span className={css.overlay} aria-hidden="true" style={{ clipPath: clip }}>
            {items.map((it, i) => renderTab(it, i, true))}
          </motion.span>
          {items.map((it, i) => (
            <span key={it.value} ref={(el) => { measures.current[i] = el }} className={css.measure} aria-hidden="true">{it.label}</span>
          ))}
        </motion.div>
      </div>
    </div>
  )
}

type Screen = TabItem & { description: string; rows: [string, string][] }

const screens: Screen[] = [
  { ...sample[0], description: 'Today in the Atlas workspace', rows: [['Deploy to production', '12 min ago'], ['Invoice INV-2041 paid', '1 hr ago'], ['New member, Jon Bell', '3 hr ago']] },
  { ...sample[1], description: 'Four active', rows: [['Billing portal', 'Due Friday'], ['Mobile onboarding', 'In review'], ['API v2 migration', '68% done']] },
  { ...sample[2], description: 'Three unread', rows: [['Priya Raman', 'Can you approve the copy?'], ['Support, ticket 482', 'Customer replied'], ['Leo Martins', 'Staging is ready']] },
  { ...sample[3], description: 'Maya Okafor', rows: [['Plan', 'Team'], ['Seats used', '8 of 10'], ['Two-factor sign in', 'On']] },
]

/** The reference state: a narrow app screen with the tab bar floating at the bottom, and one control for how labels show. Sample data. */
export function MobileTabBarDemo() {
  const id = useId()
  const reduced = useReducedMotion()
  const [value, setValue] = useState('home')
  const [direction, setDirection] = useState(1)
  const [labels, setLabels] = useState<TabLabels>('active')
  const [read, setRead] = useState(false)
  const items = read ? screens.map((s) => (s.value === 'inbox' ? { ...s, badge: 0, description: 'All caught up' } : s)) : screens
  const index = Math.max(0, items.findIndex((s) => s.value === value))
  const current = items[index]
  const go = (next: string) => {
    setDirection(items.findIndex((s) => s.value === next) > index ? 1 : -1)
    setValue(next)
  }
  return (
    <div data-house className={css.demoWrap}>
      <div className={css.demo}>
        <div className={css.screen}>
          <AnimatePresence initial={false} mode="popLayout">
            <motion.div
              key={value}
              className={css.panel}
              role="tabpanel"
              id={liquidPanelId(id, value)}
              aria-labelledby={liquidTabId(id, value)}
              // The old screen clears first, then the new one arrives from the side of its tab.
              initial={reduced ? false : { opacity: 0, x: distance.lg * direction }}
              animate={{ opacity: 1, x: 0, transition: reduced ? transitions.instant : { ...transitions.page, delay: duration.instant } }}
              exit={{ opacity: 0, x: reduced ? 0 : -distance.md * direction, transition: transitions.instant }}
            >
              <div className={css.screenHead}>
                <div>
                  <h3 className={css.screenTitle}>{current.label}</h3>
                  <p className={css.screenMeta}>{current.description}</p>
                </div>
                {current.value === 'inbox' && !read && <Button type="button" variant="ghost" size="sm" onClick={() => setRead(true)}>Mark all read</Button>}
              </div>
              <ul className={css.rows}>
                {current.rows.map(([name, note]) => (
                  <li key={name} className={css.rowItem}><span className={css.rowName}>{name}</span><span className={css.rowNote}>{note}</span></li>
                ))}
              </ul>
            </motion.div>
          </AnimatePresence>
        </div>
        <MobileTabBar id={id} items={items} value={value} onChange={go} labels={labels} />
      </div>
      <SegmentedControl
        label="Tab labels"
        value={labels}
        onValueChange={(v) => setLabels(v as TabLabels)}
        options={[{ value: 'active', label: 'Selected' }, { value: 'always', label: 'Every tab' }, { value: 'none', label: 'Icons' }]}
      />
    </div>
  )
}
