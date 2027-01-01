'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion, useDragControls, type PanInfo, type Transition } from 'motion/react'
import { Bell, Check, ChevronLeft, ChevronRight, GitBranch, RotateCcw, Settings, SlidersHorizontal, X } from 'lucide-react'
import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { useTimeout } from '../../../hooks/use-timers'
import { transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { Button, type ButtonStatus } from '../../actions/button/button'
import { AvatarGroup } from '../../data-display/avatar-group/avatar-group'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import styles from './nested-sheets.module.css'

type Mode = 'auto' | 'sheet' | 'dialog'
const STILL: Transition = { type: false }
interface Meta { title: string; backLabel?: string; /** Rendered height while open, so a layer above always covers it. */ height?: number }
interface StackApi {
  /** Ids of the open layers, bottom first. */
  stack: string[]
  /** Opens a layer on top. Pushing an id that is already open pops back to it. */
  push: (id: string) => void
  /** Closes the top layer. */
  pop: () => void
  /** Pops until the given id is on top. */
  popTo: (id: string) => void
  /** Closes every layer. */
  close: () => void
}
interface Internal extends StackApi {
  layer: HTMLElement | null
  presentation: 'sheet' | 'dialog'
  meta: Record<string, Meta>
  setMeta: (id: string, meta: Partial<Meta>) => void
}
const Ctx = createContext<Internal | null>(null)

/** Returns { stack, push, pop, popTo, close } for buttons inside or beside the layers. Throws outside SheetStack. */
export function useSheetStack(): StackApi {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useSheetStack must be used inside SheetStack')
  return ctx
}

export interface SheetStackProps {
  /** Page content, triggers and Sheet declarations. */
  children: ReactNode
  /** Controlled ids of the open layers, bottom first. */
  stack?: string[]
  /** Layers open at first when uncontrolled. */
  defaultStack?: string[]
  /** Called when layers are pushed or popped. */
  onStackChange?: (stack: string[]) => void
  /** auto uses bottom sheets below the breakpoint and centered dialogs above it. */
  mode?: Mode
  /** Width in px of the viewport, or of the container when contained, where auto switches to dialogs. */
  breakpoint?: number
  /** Fill the nearest positioned ancestor instead of the viewport. */
  contained?: boolean
}

/** Keeps the list of open layers and renders the surface they appear on. Declare every Sheet inside one SheetStack. */
export function SheetStack({ children, stack: stackProp, defaultStack = [], onStackChange, mode = 'auto', breakpoint = 640, contained = false }: SheetStackProps) {
  const reduced = useReducedMotion()
  const [own, setOwn] = useState(defaultStack)
  const stack = stackProp ?? own
  const stackRef = useRef(stack)
  const [layer, setLayer] = useState<HTMLElement | null>(null)
  const [width, setWidth] = useState(1024)
  const [meta, setMetaState] = useState<Record<string, Meta>>({})
  const openers = useRef<Record<string, HTMLElement | null>>({})
  const previous = useRef<string[]>(stack)

  useEffect(() => { stackRef.current = stack }, [stack])

  const commit = useCallback((next: string[]) => {
    stackRef.current = next
    if (stackProp === undefined) setOwn(next)
    onStackChange?.(next)
  }, [stackProp, onStackChange])

  const push = useCallback((id: string) => {
    const cur = stackRef.current
    const at = cur.indexOf(id)
    if (at >= 0) { commit(cur.slice(0, at + 1)); return }
    openers.current[id] = document.activeElement instanceof HTMLElement ? document.activeElement : null
    commit([...cur, id])
  }, [commit])
  const pop = useCallback(() => { if (stackRef.current.length) commit(stackRef.current.slice(0, -1)) }, [commit])
  const popTo = useCallback((id: string) => { const at = stackRef.current.indexOf(id); if (at >= 0) commit(stackRef.current.slice(0, at + 1)) }, [commit])
  const close = useCallback(() => { if (stackRef.current.length) commit([]) }, [commit])
  const setMeta = useCallback((id: string, m: Partial<Meta>) => setMetaState((s) => {
    const next: Meta = { ...(s[id] ?? { title: '' }), ...m }
    const was = s[id]
    return was && was.title === next.title && was.backLabel === next.backLabel && was.height === next.height ? s : { ...s, [id]: next }
  }), [])

  useEffect(() => {
    if (!layer) return
    const ro = new ResizeObserver(() => setWidth(contained ? layer.clientWidth : window.innerWidth))
    ro.observe(layer)
    return () => ro.disconnect()
  }, [layer, contained])

  // Return focus to whatever opened a layer once it is gone.
  useEffect(() => {
    const removed = previous.current.filter((id) => !stack.includes(id))
    previous.current = stack
    if (removed.length) openers.current[removed[0]]?.focus()
  }, [stack])

  useEffect(() => {
    if (!stack.length) return
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); pop() } }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [stack.length, pop])

  useEffect(() => {
    if (contained || !stack.length) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [contained, stack.length])

  const presentation = mode === 'auto' ? (width >= breakpoint ? 'dialog' : 'sheet') : mode
  const value = useMemo<Internal>(() => ({ stack, push, pop, popTo, close, layer, presentation, meta, setMeta }), [stack, push, pop, popTo, close, layer, presentation, meta, setMeta])

  return (
    <Ctx.Provider value={value}>
      {children}
      <div
        ref={setLayer}
        className={cx(styles.layer, contained ? styles.contained : styles.fixed, presentation === 'dialog' ? styles.dialogs : styles.sheets)}
        data-house
        data-active={stack.length > 0 || undefined}
      >
        <AnimatePresence>
          {stack.length > 0 && (
            <motion.div
              key="scrim"
              className={styles.scrim}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reduced ? STILL : transitions.enter}
              // The second click of a double click on a trigger lands here, on a scrim that did not exist for the first.
              onClick={(event) => { if (event.detail < 2) pop() }}
            />
          )}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}

export interface SheetTriggerProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Id of the layer to push. */
  sheet: string
}

/** A button that opens a layer on top of the stack. Call preventDefault in onClick to skip the push. */
export function SheetTrigger({ sheet, onClick, type = 'button', ...props }: SheetTriggerProps) {
  const { push } = useSheetStack()
  return <button type={type} {...props} onClick={(e) => { onClick?.(e); if (!e.defaultPrevented) push(sheet) }} />
}

export interface SheetProps {
  /** Id used by push, popTo, SheetTrigger and the stack array. */
  id: string
  /** Heading and accessible name. */
  title: string
  /** A line under the header, wired as the description of the dialog. */
  description?: string
  /** Scrolling body content. */
  children: ReactNode
  /** A row pinned under the body, such as the main action. */
  footer?: ReactNode
  /** Name used by the back button of a layer opened from this one. Defaults to the title. */
  backLabel?: string
  /** Lets a drag or fling on the header dismiss the layer. */
  dismissible?: boolean
  /** Class on the panel. */
  className?: string
}

/** One layer of the stack. It renders nothing until its id is pushed. */
export function Sheet({ id, title, description, children, footer, backLabel, dismissible = true, className }: SheetProps) {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('Sheet must be used inside SheetStack')
  const { stack, layer, presentation, meta, setMeta, pop, close } = ctx
  const reduced = useReducedMotion()
  const uid = useId()
  const controls = useDragControls()
  const panel = useRef<HTMLDivElement>(null)
  const index = stack.indexOf(id)
  const open = index >= 0
  const behind = open ? stack.length - 1 - index : 0
  const top = open && behind === 0
  const dialog = presentation === 'dialog'
  const parent = index > 0 ? meta[stack[index - 1]] : undefined

  useEffect(() => { setMeta(id, { title, backLabel }) }, [id, title, backLabel, setMeta])

  // The panel node exists only while open. Its height is shared so the layer above is never shorter than this one.
  const [node, setNode] = useState<HTMLDivElement | null>(null)
  const attach = useCallback((el: HTMLDivElement | null) => { panel.current = el; setNode(el) }, [])
  useEffect(() => {
    if (!node || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setMeta(id, { height: node.offsetHeight }))
    ro.observe(node)
    return () => ro.disconnect()
  }, [node, id, setMeta])

  // Only a newly pushed layer takes focus. An uncovered one gets it back on the row that opened the layer above.
  const entered = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    if (!top || !node || entered.current === node) return
    const id2 = requestAnimationFrame(() => {
      entered.current = node
      const first = node.querySelector<HTMLElement>('[data-autofocus]')
        ?? Array.from(node.querySelectorAll<HTMLElement>('input, button, [href], [tabindex="0"]')).find((el) => !el.closest('[data-sheet-chrome]'))
      ;(first ?? node).focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(id2)
  }, [top, node])

  if (!layer) return null

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab') return
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), [role="switch"], [role="radio"][tabindex="0"], [tabindex="0"]'))
    if (!items.length) return
    const first = items[0]
    const last = items[items.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  }

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const h = panel.current?.offsetHeight ?? 400
    if (info.offset.y > h * 0.35 || info.velocity.y > 450) pop()
  }

  // The depth offset is a state, so reduced motion keeps it and only drops the travel.
  const depth = behind
  // A layer behind peeks above the one on top, however much taller that one is.
  const rise = Math.max(0, (meta[stack[stack.length - 1]]?.height ?? 0) - (meta[id]?.height ?? 0))
  const rest = { opacity: 1, y: depth ? -(dialog ? rise / 2 + 14 * depth : rise + 12 * depth) : 0, scale: 1 - 0.05 * depth }
  const from = reduced ? { opacity: 0 } : dialog ? { opacity: 0, y: 12, scale: 0.96 } : { opacity: 1, y: '100%', scale: 1 }
  const gone = reduced ? { opacity: 0 } : dialog ? { opacity: 0, y: 8, scale: 0.97 } : { opacity: 1, y: '100%', scale: 1 }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key={id}
          data-house
          className={cx(styles.slot, dialog ? styles.slotDialog : styles.slotSheet)}
          style={{ zIndex: index + 1, transformOrigin: 'center top' }}
          initial={from}
          animate={rest}
          exit={gone}
          transition={reduced ? STILL : transitions.spring}
          inert={!top}
        >
          <motion.div
            ref={attach}
            data-house
            role="dialog"
            aria-modal={top || undefined}
            aria-labelledby={`${uid}-title`}
            aria-describedby={description ? `${uid}-desc` : undefined}
            tabIndex={-1}
            className={cx(styles.panel, dialog ? styles.panelDialog : styles.panelSheet, className)}
            style={{ minHeight: parent?.height }}
            drag={reduced || !dismissible || !top ? false : 'y'}
            dragListener={false}
            dragControls={controls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.05, bottom: 0.8 }}
            onDragEnd={onDragEnd}
            onKeyDown={onKeyDown}
          >
            <div className={styles.header} onPointerDown={(e) => { if (dismissible && top && !(e.target as HTMLElement).closest('button')) controls.start(e) }}>
              {!dialog && <span className={styles.grab} aria-hidden="true" />}
              <span className={styles.side}>
                {index > 0 && (
                  <Button type="button" variant="ghost" size="sm" iconOnly data-sheet-chrome onClick={pop} aria-label={`Back to ${parent?.backLabel ?? parent?.title ?? 'previous'}`}>
                    <ChevronLeft size={iconSize.lg} aria-hidden="true" />
                  </Button>
                )}
              </span>
              <h2 id={`${uid}-title`} className={styles.title}>{title}</h2>
              <span className={cx(styles.side, styles.sideEnd)}>
                <Button type="button" variant="ghost" size="sm" iconOnly data-sheet-chrome onClick={close} aria-label={stack.length > 1 ? 'Close all' : 'Close'}>
                  <X size={iconSize.md} aria-hidden="true" />
                </Button>
              </span>
            </div>
            {description && <p id={`${uid}-desc`} className={styles.description}>{description}</p>}
            <div className={styles.body}>{children}</div>
            {footer && <div className={styles.footer}>{footer}</div>}
            <div className={styles.veil} style={{ opacity: top ? 0 : 1 }} aria-hidden="true" />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    layer,
  )
}

const REGIONS = [
  { name: 'Frankfurt', code: 'eu-central' },
  { name: 'Virginia', code: 'us-east' },
  { name: 'Singapore', code: 'ap-south' },
  { name: 'São Paulo', code: 'sa-east' },
]
const TEAM = [{ name: 'Priya Raman' }, { name: 'Marcus Webb' }, { name: 'Elena Sato' }, { name: 'Jonas Berg' }, { name: 'Amara Okafor' }]

export interface NestedSheetsProps {
  /** Starting presentation: auto, always bottom sheets, or always dialogs. */
  defaultMode?: Mode
  /** Project named on the sample screen. */
  name?: string
}

/** A project card whose settings open as nested layers. Drag the top layer down or press Escape to go back one level. */
export function NestedSheets({ defaultMode = 'auto', name = 'Atlas web app' }: NestedSheetsProps) {
  const [mode, setMode] = useState<string>(defaultMode)
  const [stack, setStack] = useState<string[]>([])
  const [project, setProject] = useState(name)
  const [draft, setDraft] = useState(name)
  const [region, setRegion] = useState(0)
  const [previews, setPreviews] = useState(true)
  const [alerts, setAlerts] = useState(false)

  const reset = () => { setStack([]); setMode(defaultMode); setProject(name); setDraft(name); setRegion(0); setPreviews(true); setAlerts(false) }

  const onRegionKey = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = (at + dir + REGIONS.length) % REGIONS.length
    setRegion(next)
    const group = e.currentTarget.parentElement
    requestAnimationFrame(() => group?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus())
  }

  return (
    <div className={styles.demo} data-house>
      <div className={styles.stage}>
        <SheetStack contained stack={stack} onStackChange={setStack} mode={mode as Mode}>
          <div className={styles.screen}>
            <span className={styles.mark} aria-hidden="true"><GitBranch size={iconSize.xl} /></span>
            <h3 className={styles.project}>{project}</h3>
            <p className={styles.meta}>{REGIONS[region].name} region, 5 members</p>
            <AvatarGroup members={TEAM} size="sm" label="Project members" />
            <SheetTrigger sheet="settings" className={styles.primary}><Settings size={iconSize.md} aria-hidden="true" />Project settings</SheetTrigger>
          </div>

          <Sheet id="settings" title="Settings">
            <div className={styles.list}>
              <SheetTrigger sheet="general" className={styles.row} onClick={() => setDraft(project)}>
                <SlidersHorizontal size={iconSize.md} aria-hidden="true" className={styles.rowIcon} />
                <span className={styles.rowText}><span className={styles.label}>General</span><span className={styles.hint}>{project}</span></span>
                <ChevronRight size={iconSize.md} className={styles.chev} aria-hidden="true" />
              </SheetTrigger>
              <div className={styles.row}>
                <GitBranch size={iconSize.md} aria-hidden="true" className={styles.rowIcon} />
                <span className={styles.rowText}><span className={styles.label}>Preview deploys</span><span className={styles.hint}>One for every branch</span></span>
                <Switch aria-label="Preview deploys" checked={previews} onCheckedChange={setPreviews} />
              </div>
              <div className={styles.row}>
                <Bell size={iconSize.md} aria-hidden="true" className={styles.rowIcon} />
                <span className={styles.rowText}><span className={styles.label}>Failed build emails</span><span className={styles.hint}>Sent to every member</span></span>
                <Switch aria-label="Failed build emails" checked={alerts} onCheckedChange={setAlerts} />
              </div>
            </div>
            <p className={styles.note}>Sample settings. Changes stay on this page.</p>
          </Sheet>

          <Sheet id="general" title="General" footer={<SaveButton disabled={!draft.trim()} onSave={() => setProject(draft.trim())} />}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Project name</span>
              <input className={styles.input} value={draft} onChange={(e) => setDraft(e.target.value)} />
            </label>
            <div className={styles.list}>
              <SheetTrigger sheet="region" className={styles.row}>
                <span className={styles.rowText}><span className={styles.label}>Region</span><span className={styles.hint}>{REGIONS[region].name}</span></span>
                <ChevronRight size={iconSize.md} className={styles.chev} aria-hidden="true" />
              </SheetTrigger>
            </div>
          </Sheet>

          <Sheet id="region" title="Region" backLabel="General" footer={<DoneButton />}>
            <div role="radiogroup" aria-label="Region" className={styles.list}>
              {REGIONS.map((r, i) => (
                <button key={r.code} type="button" role="radio" aria-checked={region === i} tabIndex={region === i ? 0 : -1} className={cx(styles.row, styles.choice)} onClick={() => setRegion(i)} onKeyDown={(e) => onRegionKey(e, i)}>
                  <span className={styles.rowText}><span className={styles.label}>{r.name}</span><span className={styles.hint}>{r.code}</span></span>
                  <Check size={iconSize.md} className={cx(styles.tick, region === i && styles.tickOn)} aria-hidden="true" />
                </button>
              ))}
            </div>
          </Sheet>
        </SheetStack>
      </div>
      <div className={styles.controls}>
        <SegmentedControl label="Presentation" value={mode} onValueChange={setMode} options={[{ value: 'auto', label: 'Auto' }, { value: 'sheet', label: 'Sheets' }, { value: 'dialog', label: 'Dialogs' }]} />
        <Button type="button" variant="ghost" iconOnly aria-label="Reset" onClick={reset}><RotateCcw size={iconSize.md} aria-hidden="true" /></Button>
      </div>
    </div>
  )
}

function DoneButton() {
  const { pop } = useSheetStack()
  return <Button type="button" className={styles.full} onClick={pop}>Done</Button>
}

/** Sample save: a short wait, a drawn tick, then one layer back. */
function SaveButton({ onSave, disabled }: { onSave: () => void; disabled: boolean }) {
  const { pop } = useSheetStack()
  const later = useTimeout()
  const [status, setStatus] = useState<ButtonStatus>('idle')
  const save = () => {
    if (status !== 'idle') return
    setStatus('loading')
    later(() => {
      onSave()
      setStatus('success')
      later(() => { setStatus('idle'); pop() }, 600)
    }, 700)
  }
  return <Button type="button" className={styles.full} status={status} successLabel="Saved" disabled={disabled} onClick={save}>Save changes</Button>
}
