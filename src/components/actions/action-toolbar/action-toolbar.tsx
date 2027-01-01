'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Tooltip from '@radix-ui/react-tooltip'
import { AnimatePresence } from 'motion/react'
import { Ellipsis } from 'lucide-react'
import { useLayoutEffect, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { ActionConfirm, ActionStateIcon, ActionStatusLine, sampleActions, ShortcutKeys, useActions, useIsMac, type Action, type ActionsController } from '../action-system/action-system'
import { ActionMenu } from '../action-menu/action-menu'
import s from './action-toolbar.module.css'

export interface ActionToolbarProps {
  /** The actions to show. The ones that do not fit move into the More menu, in order. */
  actions?: Action[]
  /** Share the state of a useActions call made elsewhere. Without it the toolbar keeps its own. */
  controller?: ActionsController
  /** Register the actions' shortcuts on the window. Ignored when a controller is passed. */
  shortcuts?: boolean
  /** Accessible name of the toolbar. */
  label?: string
  /** Class on the root. */
  className?: string
}

const MORE = '__more'

function ariaKeys(shortcut: string, mac: boolean): string {
  return shortcut.toLowerCase().split('+').map((p) => (p === 'mod' ? (mac ? 'Meta' : 'Control') : p.length === 1 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join('+')
}

/** A toolbar that shows as many actions as fit, moves the rest into a More menu as it narrows, and moves focus with the arrow keys. */
export function ActionToolbar({ actions = sampleActions, controller, shortcuts = true, label = 'Document actions', className }: ActionToolbarProps) {
  const own = useActions(actions, { shortcuts: !controller && shortcuts })
  const ctl = controller ?? own
  const mac = useIsMac()
  const bar = useRef<HTMLDivElement>(null)
  const ruler = useRef<HTMLDivElement>(null)
  const [count, setCount] = useState(actions.length)
  const [active, setActive] = useState<string | null>(null)
  /** The keyboard focused item, which holds the highlight over wherever the pointer rests. */
  const [lit, setLit] = useState<string | null>(null)
  const signature = actions.map((a) => `${a.id}:${a.label}`).join('|')

  // Every action is also drawn once, invisibly, at its natural width. The fit is arithmetic on those widths.
  useLayoutEffect(() => {
    const barEl = bar.current
    const rulerEl = ruler.current
    if (!barEl || !rulerEl) return
    const fit = () => {
      const widths = Array.from(rulerEl.children).map((c) => c.getBoundingClientRect().width + (parseFloat(getComputedStyle(c).marginInlineStart) || 0))
      const moreWidth = widths.pop() ?? 0
      const style = getComputedStyle(barEl)
      const room = barEl.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const gap = parseFloat(getComputedStyle(rulerEl).columnGap) || 0
      const total = widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, widths.length - 1)
      let next = widths.length
      if (total > room) {
        let used = moreWidth
        next = 0
        for (const w of widths) {
          if (used + gap + w > room) break
          used += gap + w
          next += 1
        }
      }
      setCount(next)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(barEl)
    Array.from(rulerEl.children).forEach((c) => observer.observe(c))
    return () => observer.disconnect()
  }, [signature])

  const shown = Math.min(count, actions.length)
  const visible = actions.slice(0, shown)
  const overflow = actions.slice(shown)
  const ids = [...visible.map((a) => a.id), ...(overflow.length ? [MORE] : [])]
  const tabbable = active && ids.includes(active) ? active : ids[0]
  const asking = ctl.confirming ? visible.find((a) => a.id === ctl.confirming) : undefined

  const startsGroup = (index: number) => index > 0 && (actions[index]?.group ?? '') !== (actions[index - 1]?.group ?? '')

  const itemOf = (target: EventTarget | null) => {
    const el = target instanceof HTMLElement ? target.closest<HTMLElement>('[data-tb-item]') : null
    return el && bar.current?.contains(el) ? el : null
  }
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const el = itemOf(e.target)
    if (!el) return
    setActive(el.dataset.tbItem ?? null)
    let visible = false
    try { visible = el.matches(':focus-visible') } catch { visible = false }
    setLit(visible ? el.dataset.tbItem ?? null : null)
  }
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    if (!bar.current?.contains(e.relatedTarget as Node | null)) setLit(null)
  }
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = itemOf(e.target)
    if (!el || !bar.current) return
    const items = Array.from(bar.current.querySelectorAll<HTMLElement>('[data-tb-item]'))
    const at = items.indexOf(el)
    let next = -1
    if (e.key === 'ArrowRight') next = (at + 1) % items.length
    else if (e.key === 'ArrowLeft') next = (at - 1 + items.length) % items.length
    else if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = items.length - 1
    if (next < 0) return
    e.preventDefault()
    items[next]?.focus()
  }

  return (
    <Tooltip.Provider delayDuration={400} skipDelayDuration={200}>
      <div className={cx(s.root, className)}>
        <div ref={bar} role="toolbar" aria-label={label} aria-orientation="horizontal" className={s.bar} onFocus={onFocus} onBlur={onBlur} onKeyDown={onKeyDown}>
          <GlideHighlight hover="[data-tb-item]" className={s.highlight} />
          {visible.map((a, index) => {
            const state = ctl.stateOf(a.id)
            return (
              <Tooltip.Root key={a.id}>
                <Tooltip.Trigger asChild>
                  <Button
                    type="button" variant="ghost" size="sm" className={cx(s.item, a.tone === 'danger' && s.danger)} data-tb-item={a.id} data-group-start={startsGroup(index) || undefined} data-highlighted={lit === a.id || undefined} tabIndex={tabbable === a.id ? 0 : -1} aria-disabled={a.disabled || undefined}
                    aria-busy={state === 'pending' || undefined} aria-keyshortcuts={a.shortcut ? ariaKeys(a.shortcut, mac) : undefined}
                    onClick={() => { if (!a.disabled) void ctl.run(a.id) }}
                  >
                    <ActionStateIcon state={state} icon={a.icon} />
                    <span>{a.label}</span>
                  </Button>
                </Tooltip.Trigger>
                <Tooltip.Portal>
                  <Tooltip.Content className={s.tip} side="bottom" sideOffset={8} collisionPadding={12}>
                    <span className={s.tipLine}>
                      <span className={s.tipName}>{a.label}</span>
                      {a.shortcut && <ShortcutKeys shortcut={a.shortcut} />}
                    </span>
                    {a.description && <span className={s.tipDescription}>{a.description}</span>}
                  </Tooltip.Content>
                </Tooltip.Portal>
              </Tooltip.Root>
            )
          })}
          {overflow.length > 0 && (
            <ActionMenu
              actions={overflow} controller={ctl} announce={false} align="end"
              trigger={(
                <Button type="button" variant="ghost" size="sm" className={s.item} data-tb-item={MORE} data-highlighted={lit === MORE || undefined} tabIndex={tabbable === MORE ? 0 : -1}>
                  <Ellipsis size={iconSize.md} aria-hidden="true" />
                  <span>More</span>
                  <span className={s.count}>{overflow.length}</span>
                </Button>
              )}
            />
          )}
        </div>
        <div ref={ruler} className={s.ruler} aria-hidden="true" inert>
          {actions.map((a, index) => (
            <span key={a.id} className={cx(s.item, s.ghost)} data-group-start={startsGroup(index) || undefined}>
              <span className={s.rulerIcon}>{a.icon}</span>
              <span>{a.label}</span>
            </span>
          ))}
          <span className={cx(s.item, s.ghost)}>
            <span className={s.rulerIcon} />
            <span>More</span>
            <span className={s.count}>{actions.length}</span>
          </span>
        </div>
        <AnimatePresence initial={false}>
          {asking && <ActionConfirm key={asking.id} message={asking.confirm} confirmLabel={asking.label} tone={asking.tone} onConfirm={() => void ctl.confirm()} onCancel={ctl.cancel} />}
        </AnimatePresence>
        <ActionStatusLine controller={ctl} placeholder="Results appear here." className={s.status} />
      </div>
    </Tooltip.Provider>
  )
}

const WIDTHS = [
  { value: 'wide', label: 'Wide', units: 160 },
  { value: 'medium', label: 'Medium', units: 116 },
  { value: 'narrow', label: 'Narrow', units: 76 },
]

/** The toolbar over a sample document, with the window width switchable so the move into the More menu can be seen. */
export function ActionToolbarDemo() {
  const [width, setWidth] = useState('wide')
  const units = WIDTHS.find((w) => w.value === width)?.units ?? 160
  return (
    <div className={s.demo}>
      <section className={s.demoWindow} style={{ width: `min(100%, calc(var(--unit) * ${units}))` }} aria-label="Sample document">
        <header className={s.demoHead}>
          <h3>Q4 launch plan</h3>
          <p>Sample document, edited 12 minutes ago</p>
        </header>
        <ActionToolbar />
        <div className={s.demoPage}>
          <h4>Goals for the release</h4>
          <p>Ship usage-based billing to all teams by 18 November, with invoices that match the in-app meter.</p>
          <p>Priya owns the migration. Jonas reviews the pricing page before it goes live.</p>
        </div>
      </section>
      <SegmentedControl label="Window width" options={WIDTHS} value={width} onValueChange={setWidth} />
    </div>
  )
}
