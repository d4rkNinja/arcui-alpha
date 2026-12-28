'use client'
import { iconSize } from '../../../design-system/tokens/tokens'
import { AnimatePresence, motion, useDragControls, type PanInfo, type Transition } from 'motion/react'
import { Bell, Camera, Check, ChevronLeft, ChevronRight, ClipboardList, RotateCcw, X } from 'lucide-react'
import {
  createContext, useCallback, useContext, useEffect, useId, useMemo, useRef, useState,
  type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from '../../../hooks/use-reduced-motion'
import { transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { v2Avatar } from '../../../utilities/arc/v2-avatars'
import SegmentedControl from '../../inputs/segmented-control/segmented-control'
import { Switch } from '../../inputs/switch/switch'
import styles from './nested-sheets.module.css'

type Mode = 'auto' | 'sheet' | 'dialog'
const STILL: Transition = { type: false }
interface Meta { title: string; backLabel?: string }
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
  setMeta: (id: string, meta: Meta) => void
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
  const setMeta = useCallback((id: string, m: Meta) => setMetaState((s) => (s[id]?.title === m.title && s[id]?.backLabel === m.backLabel ? s : { ...s, [id]: m })), [])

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
              onClick={pop}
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

  useEffect(() => {
    if (!top) return
    const el = panel.current
    const first = el?.querySelector<HTMLElement>('[data-autofocus], input, button:not([data-sheet-chrome]), [href], [tabindex]:not([tabindex="-1"])')
    const id2 = requestAnimationFrame(() => (first ?? el)?.focus({ preventScroll: true }))
    return () => cancelAnimationFrame(id2)
  }, [top])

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

  const depth = reduced ? 0 : behind
  const rest = dialog
    ? { opacity: 1, y: -14 * depth, scale: 1 - 0.05 * depth }
    : { opacity: 1, y: -10 * depth, scale: 1 - 0.05 * depth }
  const from = reduced ? { opacity: 0 } : dialog ? { opacity: 0, y: 12, scale: 0.96 } : { opacity: 1, y: '100%', scale: 1 }
  const gone = reduced ? { opacity: 0 } : dialog ? { opacity: 0, y: 8, scale: 0.97 } : { opacity: 1, y: '100%', scale: 1 }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key={id}
          data-house
          className={cx(styles.slot, dialog ? styles.slotDialog : styles.slotSheet)}
          style={{ zIndex: index + 1, transformOrigin: dialog ? 'center' : 'center bottom' }}
          initial={from}
          animate={rest}
          exit={gone}
          transition={reduced ? STILL : transitions.spring}
          inert={!top}
        >
          <motion.div
            ref={panel}
            data-house
            role="dialog"
            aria-modal={top || undefined}
            aria-labelledby={`${uid}-title`}
            aria-describedby={description ? `${uid}-desc` : undefined}
            tabIndex={-1}
            className={cx(styles.panel, dialog ? styles.panelDialog : styles.panelSheet, className)}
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
              {index > 0 && (
                <button type="button" data-sheet-chrome className={styles.back} onClick={pop} aria-label={`Back to ${parent?.backLabel ?? parent?.title ?? 'previous'}`}>
                  <ChevronLeft size={iconSize.md} aria-hidden="true" />Back
                </button>
              )}
              <h2 id={`${uid}-title`} className={styles.title}>{title}</h2>
              <button type="button" data-sheet-chrome className={styles.chrome} onClick={close} aria-label={stack.length > 1 ? 'Close all' : 'Close'}>
                <X size={iconSize.md} aria-hidden="true" />
              </button>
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

const REPAIRS = ['Re-glue loose joints', 'Re-cane the seat', 'Strip and refinish']

export interface NestedSheetsProps {
  /** Starting presentation: auto, always bottom sheets, or always dialogs. */
  defaultMode?: Mode
  /** Customer named on the sample repair ticket. */
  name?: string
}

/** A repair ticket that opens a customer record and a repair type list as nested layers. Drag the top layer down or press Escape to go back one level. */
export function NestedSheets({ defaultMode = 'auto', name = 'Tobias Wren' }: NestedSheetsProps) {
  const [mode, setMode] = useState<string>(defaultMode)
  const [stack, setStack] = useState<string[]>([])
  const [repair, setRepair] = useState(REPAIRS[0])
  const [ready, setReady] = useState(true)
  const [photos, setPhotos] = useState(false)
  const avatar = v2Avatar(name)

  const reset = () => { setStack([]); setMode('auto'); setRepair(REPAIRS[0]); setReady(true); setPhotos(false) }

  const onRepairKey = (e: KeyboardEvent<HTMLButtonElement>, at: number) => {
    const dir = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!dir) return
    e.preventDefault()
    const next = (at + dir + REPAIRS.length) % REPAIRS.length
    setRepair(REPAIRS[next])
    const group = e.currentTarget.parentElement
    requestAnimationFrame(() => group?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus())
  }

  return (
    <div className={styles.demo} data-house>
      <div className={styles.bar}>
        <SegmentedControl label="Presentation" value={mode} onValueChange={setMode} options={[{ value: 'auto', label: 'By width' }, { value: 'sheet', label: 'Bottom sheets' }, { value: 'dialog', label: 'Centered' }]} />
        <button type="button" className={styles.reset} onClick={reset}><RotateCcw size={iconSize.sm} aria-hidden="true" />Reset</button>
      </div>
      <div className={styles.stage}>
        <SheetStack contained stack={stack} onStackChange={setStack} mode={mode as Mode}>
          <div className={styles.ticket}>
            <div className={styles.margin}>
              <img className={styles.avatar} src={avatar} alt="" width={56} height={56} />
              <span className={styles.name}>{name}</span>
              <span className={styles.role}>Customer</span>
              <span className={styles.marginMeta}>Three repairs since 2023</span>
            </div>
            <div className={styles.main}>
              <div className={styles.ticketHead}>
                <h3 className={styles.ticketTitle}>Ticket 2041</h3>
                <SheetTrigger sheet="ticket" className={styles.primary}><ClipboardList size={iconSize.md} aria-hidden="true" />Edit ticket</SheetTrigger>
              </div>
              <dl className={styles.facts}>
                <div className={styles.fact}><dt>Item</dt><dd>Ladder back chair</dd></div>
                <div className={styles.fact}><dt>Repair</dt><dd>{repair}</dd></div>
                <div className={styles.fact}><dt>Status</dt><dd>Waiting for the glue press</dd></div>
                <div className={styles.fact}><dt>Received</dt><dd>Tuesday 10:40, at the side door</dd></div>
                <div className={styles.fact}><dt>Promised</dt><dd>Friday, week 46</dd></div>
                <div className={styles.fact}><dt>Bench</dt><dd>Steam room, second trestle</dd></div>
              </dl>
              <p className={styles.note}>Sample ticket. Nothing is saved or sent.</p>
            </div>
          </div>

          <Sheet id="ticket" title="Repair ticket">
            <div className={styles.list}>
              <SheetTrigger sheet="customer" className={styles.rowButton}>
                <img className={styles.rowAvatar} src={avatar} alt="" width={36} height={36} />
                <span className={styles.rowText}><span className={styles.name}>{name}</span><span className={styles.role}>Customer</span></span>
                <ChevronRight size={iconSize.md} className={styles.chev} aria-hidden="true" />
              </SheetTrigger>
              <div className={styles.item}>
                <Bell size={iconSize.md} aria-hidden="true" /><span className={styles.itemLabel}>Text me when it is ready</span>
                <Switch aria-label="Text me when it is ready" checked={ready} onCheckedChange={setReady} />
              </div>
              <div className={styles.item}>
                <Camera size={iconSize.md} aria-hidden="true" /><span className={styles.itemLabel}>Weekly progress photos</span>
                <Switch aria-label="Weekly progress photos" checked={photos} onCheckedChange={setPhotos} />
              </div>
            </div>
          </Sheet>

          <Sheet id="customer" title="Customer" description="Sample customer. Edits stay on this page." footer={<DoneButton label="Save" />}>
            <label className={styles.field}>
              <span className={styles.fieldLabel}>Customer name</span>
              <input className={styles.input} defaultValue={name} />
            </label>
            <SheetTrigger sheet="repair" className={cx(styles.rowButton, styles.boxed)}>
              <span className={styles.rowText}><span className={styles.fieldLabel}>Repair type</span><span className={styles.name}>{repair}</span></span>
              <ChevronRight size={iconSize.md} className={styles.chev} aria-hidden="true" />
            </SheetTrigger>
          </Sheet>

          <Sheet id="repair" title="Repair type" backLabel="Customer" footer={<DoneButton label="Done" back />}>
            <div role="radiogroup" aria-label="Repair type" className={styles.list}>
              {REPAIRS.map((r, i) => (
                <button key={r} type="button" role="radio" aria-checked={repair === r} tabIndex={repair === r ? 0 : -1} className={cx(styles.item, styles.choice)} onClick={() => setRepair(r)} onKeyDown={(e) => onRepairKey(e, i)}>
                  <span className={styles.itemLabel}>{r}</span>
                  <Check size={iconSize.md} className={cx(styles.tick, repair === r && styles.tickOn)} aria-hidden="true" />
                </button>
              ))}
            </div>
          </Sheet>
        </SheetStack>
      </div>
    </div>
  )
}

function DoneButton({ label, back = false }: { label: string; back?: boolean }) {
  const { pop, close } = useSheetStack()
  return <button type="button" className={styles.primary} onClick={back ? pop : close}>{label}</button>
}
