'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import * as Dropdown from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { Archive, ChevronDown, Copy, Download, FileText, Link2, Table2, Trash2 } from 'lucide-react'
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactElement } from 'react'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { ElasticIndicator, GlideHighlight } from '../../../design-system/motion/indicator'
import { transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button } from '../button/button'
import { ActionStateIcon, ActionStatusLine, sampleActions, ShortcutKeys, useActions, type Action, type ActionsController } from '../action-system/action-system'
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

/** Springs the menu to the height of whichever view it holds, so the question grows out of the list it replaced. */
function Morph({ view, children }: { view: string; children: React.ReactNode }) {
  const inner = useRef<HTMLDivElement>(null)
  const reduced = useReducedMotion()
  const [height, setHeight] = useState<number | 'auto'>('auto')
  useLayoutEffect(() => {
    const node = inner.current
    if (!node) return
    const measure = () => setHeight(node.offsetHeight || 'auto')
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [view])
  return (
    <motion.div className={s.morph} initial={false} animate={{ height }} transition={reduced ? { duration: 0 } : transitions.morph}>
      <div ref={inner} className={s.inner}>{children}</div>
    </motion.div>
  )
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
  const asked = confirmingHere ? actions.find((a) => a.id === confirmingHere) : undefined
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
    const frame = requestAnimationFrame(() => cancelItem.current?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(frame)
  }, [open, confirmingHere])

  const defaultTrigger = (
    <Button type="button" variant="secondary" className={cx(s.trigger, className)}>
      <span>{label}</span>
      <ChevronDown size={iconSize.md} className={s.chevron} aria-hidden="true" />
    </Button>
  )

  let order = 0
  return (
    <>
      <Dropdown.Root open={open} onOpenChange={change}>
        <Dropdown.Trigger asChild>{trigger ?? defaultTrigger}</Dropdown.Trigger>
        <Dropdown.Portal>
          <Dropdown.Content className={s.menu} align={align} sideOffset={6} collisionPadding={12} loop>
            <Morph view={confirmingHere ?? 'list'}>
              {asked ? (
                <div className={s.confirm}>
                  <Dropdown.Label className={s.question}>
                    {asked.icon && <span className={cx(s.questionIcon, asked.tone === 'danger' && s.questionDanger)} aria-hidden="true">{asked.icon}</span>}
                    <span>{asked.confirm}</span>
                  </Dropdown.Label>
                  <div className={s.choices}>
                    <Dropdown.Item ref={cancelItem} className={s.choice} onSelect={(e) => { e.preventDefault(); ctl.cancel() }}>Cancel</Dropdown.Item>
                    <Dropdown.Item className={cx(s.choice, s.go, asked.tone === 'danger' && s.goDanger)} data-tone={asked.tone} onSelect={(e) => { e.preventDefault(); void confirmNow() }}>{asked.label}</Dropdown.Item>
                  </div>
                </div>
              ) : (
                <>
                  <GlideHighlight className={s.highlight} />
                  {groups.map(([name, items], index) => (
                    <Fragment key={name || 'ungrouped'}>
                      {index > 0 && <Dropdown.Separator className={s.separator} />}
                      <Dropdown.Group>
                        {name && <Dropdown.Label className={s.groupLabel}>{name}</Dropdown.Label>}
                        {items.map((a) => {
                          const state = ctl.stateOf(a.id)
                          return (
                            <Dropdown.Item
                              key={a.id} ref={(el) => { if (el) rows.current.set(a.id, el); else rows.current.delete(a.id) }}
                              className={cx(s.item, a.tone === 'danger' && s.danger)} data-tone={a.tone} disabled={a.disabled} aria-busy={state === 'pending' || undefined}
                              style={{ '--i': Math.min(order++, 8) } as CSSProperties}
                              onSelect={(e) => { e.preventDefault(); void select(a.id) }}
                            >
                              <ActionStateIcon state={state} icon={a.icon} />
                              <span className={s.text}>
                                <span className={s.name}>{a.label}</span>
                                {a.description && <span className={s.description}>{a.description}</span>}
                              </span>
                              {a.shortcut && <ShortcutKeys shortcut={a.shortcut} className={s.keys} />}
                            </Dropdown.Item>
                          )
                        })}
                      </Dropdown.Group>
                    </Fragment>
                  ))}
                </>
              )}
            </Morph>
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
      {announce && <span className={s.hidden} role="status" aria-live="polite">{ctl.status && actions.some((a) => a.id === ctl.status?.id) ? ctl.status.message : ''}</span>}
    </>
  )
}

type SampleFile = { id: string; name: string; kind: 'doc' | 'sheet'; edited: string }
const sampleFiles: SampleFile[] = [
  { id: 'plan', name: 'Q4 launch plan', kind: 'doc', edited: 'Edited 12 minutes ago' },
  { id: 'pricing', name: 'Pricing page draft', kind: 'doc', edited: 'Edited yesterday' },
  { id: 'interviews', name: 'Customer interviews', kind: 'sheet', edited: 'Edited on Monday' },
]
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** A short file list where the menu and its shortcuts act on the selected file. The files are sample data and nothing is saved. */
export function ActionMenuDemo() {
  const reduced = useReducedMotion()
  const [files, setFiles] = useState(sampleFiles)
  const [picked, setPicked] = useState('plan')
  const copies = useRef(0)
  const selected = files.find((f) => f.id === picked) ?? files[0]
  const remove = (file: SampleFile) => {
    setFiles((list) => list.filter((f) => f.id !== file.id))
    setPicked((id) => (id === file.id ? (files.find((f) => f.id !== file.id)?.id ?? '') : id))
  }
  const restore = (file: SampleFile, at: number) => {
    setFiles((list) => (list.some((f) => f.id === file.id) ? list : [...list.slice(0, at), file, ...list.slice(at)]))
    setPicked(file.id)
  }
  const off = !selected
  const at = selected ? files.indexOf(selected) : 0
  const actions: Action[] = [
    {
      id: 'duplicate', label: 'Duplicate', shortcut: 'd', group: 'File', disabled: off, icon: <Copy size={iconSize.md} aria-hidden="true" />,
      run: async () => {
        await wait(500)
        copies.current += 1
        const copy: SampleFile = { ...selected, id: `${selected.id}-${copies.current}`, name: `${selected.name} copy`, edited: 'Created just now' }
        setFiles((list) => [...list.slice(0, at + 1), copy, ...list.slice(at + 1)])
        setPicked(copy.id)
      },
    },
    { id: 'link', label: 'Copy link', shortcut: 'mod+shift+c', group: 'File', disabled: off, icon: <Link2 size={iconSize.md} aria-hidden="true" />, run: () => wait(400) },
    { id: 'export', label: 'Download PDF', shortcut: 'mod+shift+e', group: 'File', disabled: off, icon: <Download size={iconSize.md} aria-hidden="true" />, run: () => wait(900) },
    {
      id: 'archive', label: 'Archive', shortcut: 'e', group: 'Remove', disabled: off, icon: <Archive size={iconSize.md} aria-hidden="true" />,
      run: async () => { await wait(400); remove(selected) }, undo: () => restore(selected, at),
    },
    {
      id: 'delete', label: 'Delete', shortcut: 'mod+backspace', group: 'Remove', tone: 'danger', disabled: off, icon: <Trash2 size={iconSize.md} aria-hidden="true" />,
      confirm: selected ? `Delete “${selected.name}” for everyone on the team?` : 'Delete this file?',
      run: async () => { await wait(600); remove(selected) },
    },
  ]
  const ctl = useActions(actions)
  return (
    <section className={s.demo} data-house aria-label="Sample files">
      <header className={s.demoHead}>
        <div className={s.demoTitle}>
          <h3>Files</h3>
          <p>{files.length} sample {files.length === 1 ? 'file' : 'files'}</p>
        </div>
        <ActionMenu actions={actions} controller={ctl} align="end" />
      </header>
      {files.length === 0 ? (
        <div className={s.demoEmpty}>
          <p>No files left.</p>
          <Button type="button" variant="soft" size="sm" onClick={() => { setFiles(sampleFiles); setPicked('plan') }}>Restore sample files</Button>
        </div>
      ) : (
        <ul className={s.demoList}>
          <ElasticIndicator selector='button[aria-pressed="true"]' className={s.demoPick} />
          <AnimatePresence initial={false}>
            {files.map((file) => (
              <motion.li
                key={file.id} layout={reduced ? false : 'position'}
                /* Rows clip only while they grow or fold, so the focus ring of a resting row is never cut. */
                initial={reduced ? false : { opacity: 0, height: 0, overflow: 'hidden' }} animate={{ opacity: 1, height: 'auto', transitionEnd: { overflow: 'visible' } }}
                exit={{ opacity: 0, height: 0, overflow: 'hidden' }} transition={reduced ? { duration: 0 } : transitions.collapse}
              >
                <button type="button" className={s.demoFile} aria-pressed={file.id === selected?.id} onClick={() => setPicked(file.id)}>
                  <span className={s.demoIcon} aria-hidden="true">{file.kind === 'doc' ? <FileText size={iconSize.lg} /> : <Table2 size={iconSize.lg} />}</span>
                  <span className={s.demoName}>
                    <span>{file.name}</span>
                    <span>{file.edited}</span>
                  </span>
                </button>
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <ActionStatusLine controller={ctl} placeholder="The menu acts on the selected file." className={s.demoStatus} />
    </section>
  )
}
