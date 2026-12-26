'use client'
/** Generic glyph marks for tools, connectors and model providers. They are simple icons, not brand logos. */
import { Activity, AlertCircle, Asterisk, Bot, CalendarDays, CreditCard, Database, FileText, Globe, GitBranch, Hash, HardDrive, Hexagon, Mail, Server, Sparkle, Triangle, type LucideIcon } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'
import { transitions } from '../../design-system/motion/presets'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import styles from './agent-approvals-marks.module.css'

export type Brand = 'vercel' | 'gmail' | 'postgresql' | 'linear' | 'github' | 'sentry' | 'stripe' | 'slack' | 'notion' | 'drive' | 'calendar' | 'pdf' | 'web' | 'copperline' | 'mcp'
export type Provider = 'anthropic' | 'openai' | 'google' | 'other'

const brands: Record<Brand, { icon: LucideIcon; tone: string; fill?: boolean }> = {
  vercel: { icon: Triangle, tone: 'var(--foreground)', fill: true },
  gmail: { icon: Mail, tone: 'var(--danger)' },
  postgresql: { icon: Database, tone: 'var(--series-1)' },
  linear: { icon: Hexagon, tone: 'var(--tone-violet)', fill: true },
  github: { icon: GitBranch, tone: 'var(--foreground)' },
  sentry: { icon: Activity, tone: 'var(--tone-violet)' },
  stripe: { icon: CreditCard, tone: 'var(--tone-violet)' },
  slack: { icon: Hash, tone: 'var(--tone-orchid)' },
  notion: { icon: FileText, tone: 'var(--foreground)' },
  drive: { icon: HardDrive, tone: 'var(--tone-amber)' },
  calendar: { icon: CalendarDays, tone: 'var(--tone-sky)' },
  pdf: { icon: FileText, tone: 'var(--danger)' },
  web: { icon: Globe, tone: 'var(--tone-sky)' },
  copperline: { icon: Globe, tone: 'var(--tone-amber)' },
  mcp: { icon: Server, tone: 'var(--text-secondary)' },
}

const providers: Record<Provider, { icon: LucideIcon; tone: string; fill?: boolean }> = {
  anthropic: { icon: Asterisk, tone: 'color-mix(in oklab, var(--warning) 60%, var(--danger))' },
  openai: { icon: Hexagon, tone: 'var(--foreground)' },
  google: { icon: Sparkle, tone: 'var(--series-1)', fill: true },
  other: { icon: Bot, tone: 'var(--text-secondary)' },
}

type MarkProps = { size?: 'sm' | 'md' | 'lg'; className?: string }

/** Rolling value: the old one leaves upward while the new one arrives from below. Tabular digits. */
export function Roll({ value, children }: { value: string | number; children?: ReactNode }) {
  const reduced = useReducedMotion()
  return (
    <span className={styles.roll}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={value} className={styles.rollItem} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6 }} transition={transitions.enter}>
          {children ?? value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

/** Text with a calm light sweep while work is in progress. Static when `active` is false or motion is reduced. */
export function Shimmer({ children, active = true }: { children: ReactNode; active?: boolean }) {
  return <span className={styles.shimmer} data-active={active}>{children}</span>
}

/** Decorative mark for a tool or connector. Always pair it with the written name. */
export function BrandMark({ brand, size = 'md' }: { brand: Brand } & MarkProps) {
  const spec = brands[brand] ?? { icon: AlertCircle, tone: 'var(--text-secondary)' }
  const Icon = spec.icon
  return (
    <span className={styles.mark} data-size={size} style={{ '--mark': spec.tone } as CSSProperties} aria-hidden="true">
      <Icon fill={spec.fill ? 'currentColor' : 'none'} />
    </span>
  )
}

/** Decorative mark for a model provider. */
export function ProviderMark({ provider, size = 'md' }: { provider: Provider } & MarkProps) {
  const spec = providers[provider] ?? providers.other
  const Icon = spec.icon
  return (
    <span className={styles.mark} data-size={size} style={{ '--mark': spec.tone } as CSSProperties} aria-hidden="true">
      <Icon fill={spec.fill ? 'currentColor' : 'none'} />
    </span>
  )
}
