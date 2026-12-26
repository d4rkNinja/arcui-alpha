'use client'
/** Small shared primitives: layout, status, animated swaps and lists. Every original item composes these. */
import { AnimatePresence, motion } from 'motion/react'
import { useId, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react'
import { collapse, draw, enter, pop, transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { cx } from '../../utilities/cx'
import s from './kit.module.css'

export { s as kit }
export type Tone = 'neutral' | 'accent' | 'success' | 'warning' | 'danger'

type Box = HTMLAttributes<HTMLDivElement>

export function Panel({ title, description, actions, children, className, ...rest }: Omit<Box, 'title'> & { title?: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  const id = useId()
  return (
    <section className={cx(s.panel, className)} aria-labelledby={title ? id : undefined} {...(rest as HTMLAttributes<HTMLElement>)}>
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
    </section>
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

/** Keyed list whose rows enter, leave and reorder with shared motion. */
export function AnimatedList<T>({ items, getKey, children, label, className }: { items: T[]; getKey: (item: T) => string | number; children: (item: T, index: number) => ReactNode; label?: string; className?: string }) {
  return (
    <ul className={cx(s.list, className)} aria-label={label}>
      <AnimatePresence initial={false} mode="popLayout">
        {items.map((entry, index) => (
          <motion.li key={getKey(entry)} layout="position" {...enter} transition={transitions.layout} style={{ minWidth: 0 }}>
            {children(entry, index)}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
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

export const Initials = ({ name }: { name: string }) => (
  <span className={s.avatarDot} aria-hidden="true">{name.split(/\s+/).map((w) => w[0]).slice(0, 2).join('')}</span>
)

/** Polite announcement for results that are only visual otherwise. */
export const Announce = ({ children }: { children: ReactNode }) => <span className={s.srOnly} role="status">{children}</span>
