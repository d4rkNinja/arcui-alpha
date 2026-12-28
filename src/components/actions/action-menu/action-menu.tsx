'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { ChevronDown } from 'lucide-react'
import { Fragment, useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { useTimeout } from '../../../hooks/use-timers'
import { GlideHighlight } from '../../../design-system/motion/indicator'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import { ActionStateIcon, sampleActions, ShortcutKeys, useActions, type Action, type ActionsController } from '../action-system/action-system'
import s from './action-menu.module.css'

export interface ActionMenuProps {
  /** The actions to list. They are grouped by their group field, in order of first appearance. */
  actions?: Action[]
  /** Share the state of a useActions call made elsewhere, for example by an ActionToolbar. Without it the menu keeps its own. */
  controller?: ActionsController
  /** Register the actions' shortcuts on the window. Ignored when a controller is passed, which owns its shortcuts. */
  shortcuts?: boolean
  /** Text of the default trigger button. */
  label?: string
  /** Replaces the default trigger. Pass one button element. */
  trigger?: ReactElement
  /** Which edge of the trigger the menu lines up with. */
  align?: 'start' | 'center' | 'end'
  /** Announce status changes to screen readers. Turn off when another live region already does. */
  announce?: boolean
  /** Called when the menu opens or closes. */
  onOpenChange?: (open: boolean) => void
  /** Class on the default trigger. */
  className?: string
}

/** A dropdown menu built from an action list, with groups, shortcut keys, per-row pending and done states, and inline confirm for risky rows. */
export function ActionMenu({
  actions = sampleActions, controller, shortcuts = true, label = 'Actions', trigger, align = 'start', announce = true, onOpenChange, className,
}: ActionMenuProps) {
  const own = useActions(actions, { shortcuts: !controller && shortcuts })
  const ctl = controller ?? own
  const later = useTimeout()
  const [userOpen, setUserOpen] = useState(false)
  const confirmingHere = ctl.confirming && actions.some((a) => a.id === ctl.confirming) ? ctl.confirming : null
  // A shortcut can ask a question while the menu is closed, so the question forces the menu open.
  const open = userOpen || confirmingHere !== null
  const rows = useRef(new Map<string, HTMLDivElement>())
  const cancelItem = useRef<HTMLDivElement>(null)
  const previous = useRef<string | null>(null)

  const groups = useMemo(() => {
    const map = new Map<string, Action[]>()
    for (const a of actions) map.set(a.group ?? '', [...(map.get(a.group ?? '') ?? []), a])
    return Array.from(map)
  }, [actions])

  const change = (next: boolean) => {
    setUserOpen(next)
    if (!next && confirmingHere) ctl.cancel()
    onOpenChange?.(next)
  }

  useEffect(() => {
    const was = previous.current
    previous.current = confirmingHere
    if (confirmingHere) cancelItem.current?.focus({ preventScroll: true })
    else if (was) rows.current.get(was)?.focus({ preventScroll: true })
  }, [confirmingHere])

  const select = async (id: string) => {
    const result = await ctl.run(id)
    if (result === 'done') later(() => change(false), 700)
  }
  const confirmNow = async () => {
    const result = await ctl.confirm()
    if (result === 'done') later(() => change(false), 700)
  }

  // A question opened by a shortcut starts on the safe answer. Radix focuses the menu first, so wait a frame.
  useEffect(() => {
    if (!open || !confirmingHere) return
    const frame = requestAnimationFrame(() => {
      cancelItem.current?.focus({ preventScroll: true })
      // A long menu scrolls; both answers have to be in view.
      cancelItem.current?.nextElementSibling?.scrollIntoView?.({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [open, confirmingHere])

  const defaultTrigger = (
    <Button type="button" variant="secondary" className={cx(s.trigger, className)}>
      <span>{label}</span>
      <ChevronDown size={iconSize.md} className={s.chevron} aria-hidden="true" />
    </Button>
  )

  return (
    <>
      <Dropdown.Root open={open} onOpenChange={change}>
        <Dropdown.Trigger asChild>{trigger ?? defaultTrigger}</Dropdown.Trigger>
        <Dropdown.Portal>
          <Dropdown.Content
            className={s.menu} align={align} sideOffset={6} collisionPadding={12} loop
          >
            <GlideHighlight className={s.highlight} />
            {groups.map(([name, items], index) => (
              <Fragment key={name || 'ungrouped'}>
                {index > 0 && <Dropdown.Separator className={s.separator} />}
                <Dropdown.Group>
                  {name && <Dropdown.Label className={s.groupLabel}>{name}</Dropdown.Label>}
                  {items.map((a) => {
                    if (confirmingHere === a.id) {
                      return (
                        <Fragment key={a.id}>
                          <Dropdown.Label className={s.question}>{a.confirm}</Dropdown.Label>
                          <Dropdown.Item ref={cancelItem} className={s.choice} onSelect={(e) => { e.preventDefault(); ctl.cancel() }}>Cancel</Dropdown.Item>
                          <Dropdown.Item className={cx(s.choice, a.tone === 'danger' && s.danger)} data-tone={a.tone} onSelect={(e) => { e.preventDefault(); void confirmNow() }}>{a.label}</Dropdown.Item>
                        </Fragment>
                      )
                    }
                    const state = ctl.stateOf(a.id)
                    return (
                      <Dropdown.Item
                        key={a.id} ref={(el) => { if (el) rows.current.set(a.id, el); else rows.current.delete(a.id) }}
                        className={cx(s.item, a.tone === 'danger' && s.danger)} data-tone={a.tone} disabled={a.disabled} aria-busy={state === 'pending' || undefined}
                        onSelect={(e) => { e.preventDefault(); void select(a.id) }}
                      >
                        <ActionStateIcon state={state} icon={a.icon} />
                        <span className={s.text}>
                          <span className={s.name}>{a.label}</span>
                          {a.description && <span className={s.description}>{a.description}</span>}
                        </span>
                        {a.shortcut && <ShortcutKeys shortcut={a.shortcut} />}
                      </Dropdown.Item>
                    )
                  })}
                </Dropdown.Group>
              </Fragment>
            ))}
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
      {announce && <span className={s.hidden} role="status" aria-live="polite">{ctl.status && actions.some((a) => a.id === ctl.status?.id) ? ctl.status.message : ''}</span>}
    </>
  )
}

/** A release document with the menu trigger in the header action row. The sample actions only wait; nothing is saved or deleted. */
export function ActionMenuDemo() {
  return (
    <section className={s.demo} data-house aria-label="Release notes document">
      <header className={s.demoHead}>
        <div className={s.demoTitle}>
          <h3>Release notes</h3>
          <p>Draft · edited this morning</p>
        </div>
        <ActionMenu align="end" />
      </header>
      <div className={s.demoBody} aria-hidden="true">
        <span className={s.demoDocTitle} />
        <span className={s.demoLine} />
        <span className={s.demoLine} />
        <span className={s.demoLine} />
      </div>
      <footer className={s.demoFoot}>
        <span>3 sections drafted</span>
        <span>Sample document. Actions go nowhere.</span>
      </footer>
    </section>
  )
}
