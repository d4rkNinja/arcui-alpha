'use client'
/** Small shared primitives: layout, status, animated swaps and lists. Every original item composes these. */
import { AnimatePresence, motion, type HTMLMotionProps } from 'motion/react'
import { useCallback, useId, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { collapse, draw, enter, pop, transitions } from '../../design-system/motion/presets'
import { duration, stagger } from '../../design-system/tokens/tokens'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { AnimatedCounter, type AnimatedCounterProps } from '../data-display/animated-counter/animated-counter'
import { v2Avatar } from '../../utilities/arc/v2-avatars'
import { cx } from '../../utilities/cx'
import s from './kit.module.css'

export { s as kit }
/** Rows past this index share one delay, so long lists never make people wait. */
const CASCADE = 8
export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

type Box = HTMLAttributes<HTMLDivElement>

export function Panel({ title, description, actions, children, className, ...rest }: Omit<Box, 'title'> & { title?: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  const id = useId()
  return (
    <motion.section className={cx(s.panel, className)} aria-labelledby={title ? id : undefined} {...enter} {...(rest as HTMLMotionProps<'section'>)}>
      {(title || actions) && (
        <header className={cx(s.row, s.between, s.wrap)}>
          <div className={s.grow}>
            {title && <h3 id={id} className={s.heading}>{title}</h3>}
            {description && <p className={s.muted}>{description}</p>}
          </div>
          {actions}
        </header>
      )}
      {children}
    </motion.section>
  )
}

export const Stack = ({ className, ...p }: Box) => <div className={cx(s.stack, className)} {...p} />
export const Row = ({ className, between, wrap, ...p }: Box & { between?: boolean; wrap?: boolean }) => (
  <div className={cx(s.row, between && s.between, wrap && s.wrap, className)} {...p} />
)
export const Grid = ({ min, className, style, ...p }: Box & { min?: string }) => (
  <div className={cx(s.grid, className)} style={{ '--grid-min': min, ...style } as CSSProperties} {...p} />
)

export const Pill = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={s.pill} data-tone={tone}>{children}</span>
)

/** Determinate bar that springs to its value (transform only). */
export function Meter({ value, max = 100, tone, label }: { value: number; max?: number; tone?: Tone; label: string }) {
  const ratio = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <div className={s.meter} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
      <motion.div className={s.meterFill} data-tone={tone} initial={{ scaleX: 0 }} animate={{ scaleX: ratio }} transition={transitions.spring} />
    </div>
  )
}

/** Crossfades content in place whenever `id` changes, so state changes keep their position. */
export function Swap({ id, children, className }: { id: string | number; children: ReactNode; className?: string }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span key={id} className={className} style={{ display: 'inline-block', minWidth: 0 }} {...enter}>
        {children}
      </motion.span>
    </AnimatePresence>
  )
}

/** Block-level version of Swap for whole panels and steps. */
export function Step({ id, children }: { id: string | number; children: ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={id} className={s.stack} {...enter}>
        {children}
      </motion.div>
    </AnimatePresence>
  )
}

export function Collapse({ open, children, id }: { open: boolean; children: ReactNode; id?: string }) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div id={id} style={{ overflow: 'hidden' }} {...collapse}>
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function Appear({ show, children, className }: { show: boolean; children: ReactNode; className?: string }) {
  return (
    <AnimatePresence initial={false}>
      {show && <motion.div className={className} {...pop}>{children}</motion.div>}
    </AnimatePresence>
  )
}

/**
 * Keyed list whose rows cascade in on first show, then enter, leave and reorder with shared motion. A later row opens
 * its own height, and a leaving one closes it, so neighbours are pushed along and never drawn on top of each other.
 */
export function AnimatedList<T>({ items, getKey, children, label, className }: { items: T[]; getKey: (item: T) => string | number; children: (item: T, index: number) => ReactNode; label?: string; className?: string }) {
  // Only rows present on the first render cascade; rows added later open in place.
  const [initialKeys] = useState(() => new Set(items.map(getKey)))
  const reduced = useReducedMotion()
  const height = reduced ? { duration: 0 } : transitions.collapse
  // A closed row also takes back the gap beside it, so nothing snaps when it mounts or leaves.
  const [gap, setGap] = useState(0)
  const measure = useCallback((node: HTMLUListElement | null) => { if (node) setGap(parseFloat(getComputedStyle(node).rowGap) || 0) }, [])
  // Content is clipped only while the row is changing size, so focus rings and shadows are whole at rest.
  const closed = { height: 0, opacity: 0, marginBottom: -gap, overflow: 'hidden' }
  // Rows glide only when the ones that stay swap places. Arrivals and departures already push them through layout.
  const keys = items.map(getKey)
  const [order, setOrder] = useState({ keys, moves: 0 })
  if (keys.length !== order.keys.length || keys.some((key, i) => key !== order.keys[i])) {
    const before = order.keys.filter((key) => keys.includes(key))
    const after = keys.filter((key) => order.keys.includes(key))
    setOrder({ keys, moves: order.moves + (before.some((key, i) => key !== after[i]) ? 1 : 0) })
  }
  return (
    <ul ref={measure} className={cx(s.list, className)} aria-label={label}>
      <AnimatePresence>
        {items.map((entry, index) => {
          const first = initialKeys.has(getKey(entry))
          return (
            <motion.li
              key={getKey(entry)}
              layout="position"
              layoutDependency={order.moves}
              initial={first ? enter.initial : closed}
              animate={first
                ? { ...enter.animate, transition: { ...enter.transition, delay: Math.min(index, CASCADE) * stagger.item } }
                : { height: 'auto', opacity: 1, marginBottom: 0, transitionEnd: { overflow: 'visible' }, transition: { height, marginBottom: height, opacity: { ...transitions.enter, delay: reduced ? 0 : duration.instant } } }}
              exit={{ ...closed, transition: { height, marginBottom: height, opacity: transitions.instant } }}
              transition={{ layout: transitions.layout }}
              style={{ minWidth: 0 }}
            >
              {children(entry, index)}
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ul>
  )
}
/**
 * Hands focus back to whatever opened a panel or dialog that has no trigger of its own. Call `remember` as it opens and
 * `restore` as it closes; focus only moves if it would otherwise be lost. `dialog` wires both onto a DialogContent.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null)
  return useMemo(() => {
    const remember = () => {
      const at = document.activeElement
      if (at instanceof HTMLElement && at !== document.body) opener.current = at
    }
    const restore = () => requestAnimationFrame(() => {
      const at = document.activeElement
      if ((!at || at === document.body || at.closest('aside, [role="dialog"]')) && opener.current?.isConnected) opener.current.focus({ preventScroll: true })
    })
    return { remember, restore, dialog: { onOpenAutoFocus: remember, onCloseAutoFocus: (event: Event) => { event.preventDefault(); restore() } } }
  }, [])
}

/** A tick or cross that draws itself; decorative, so pair it with text. */
export function Mark({ ok = true, size = 'var(--icon-xl)' }: { ok?: boolean; size?: string }) {
  const reduced = useReducedMotion()
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={ok ? 'var(--success)' : 'var(--danger)'} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ width: size, height: size, flex: 'none' }}>
      <motion.path d={ok ? 'M5 13l4 4L19 7' : 'M6 6l12 12M18 6L6 18'} {...(reduced ? {} : draw)} />
    </svg>
  )
}

export const Spinner = ({ label = 'Loading' }: { label?: string }) => <span className={s.spinner} role="status" aria-label={label} />

/** A decorative glossy avatar, stable for a given name. Pair it with the written name. */
export const Initials = ({ name }: { name: string }) => <img className={s.avatarDot} src={v2Avatar(name)} alt="" />

/** Polite announcement for results that are only visual otherwise. */
export const Announce = ({ children }: { children: ReactNode }) => <span className={s.srOnly} role="status">{children}</span>

/** A rolling number that takes its type from the surrounding text. `label` is read out, never shown. */
export function InlineCounter({ label, ...counter }: AnimatedCounterProps) {
  return (
    <span className={s.inlineCounter}>
      {label && <span className={s.srOnly}>{label} </span>}
      <AnimatedCounter {...counter} />
    </span>
  )
}
