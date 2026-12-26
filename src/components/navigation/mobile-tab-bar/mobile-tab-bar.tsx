'use client'
import { motion } from 'motion/react'
import { Bell, House, Search, User } from 'lucide-react'
import { useId, useState, type KeyboardEvent, type ReactNode } from 'react'
import { transitions } from '../../../design-system/motion/presets'
import { cx } from '../../../utilities/cx'
import { kit, Step } from '../../kit/kit'

export type TabItem = { value: string; label: string; icon: ReactNode; panel?: ReactNode }
const sample: TabItem[] = [
  { value: 'home', label: 'Home', icon: <House size={20} />, panel: 'Your recent work appears here.' },
  { value: 'search', label: 'Search', icon: <Search size={20} />, panel: 'Search every project.' },
  { value: 'alerts', label: 'Alerts', icon: <Bell size={20} />, panel: 'You are all caught up.' },
  { value: 'me', label: 'Profile', icon: <User size={20} />, panel: 'Account and preferences.' },
]

/** Bottom tab bar with a shared highlight that slides to the chosen tab. */
export function MobileTabBar({ items = sample, onChange }: { items?: TabItem[]; onChange?: (v: string) => void }) {
  const uid = useId()
  const [value, setValue] = useState(items[0].value)
  const choose = (v: string) => { setValue(v); onChange?.(v) }
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    const next = (items.findIndex((i) => i.value === value) + step + items.length) % items.length
    choose(items[next].value)
    e.currentTarget.querySelectorAll('button')[next]?.focus()
  }
  return (
    <div className={kit.panel} style={{ maxWidth: 'var(--width-panel)' }}>
      <Step id={value}>
        <div id={`${uid}-panel`} role="tabpanel" aria-label={items.find((i) => i.value === value)?.label} className={cx(kit.center, kit.stack)} style={{ minHeight: 'var(--space-24)' }}>
          {items.find((i) => i.value === value)?.panel}
        </div>
      </Step>
      <div role="tablist" aria-label="Sections" onKeyDown={onKey} style={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'minmax(0, 1fr)', padding: 'var(--space-1)', borderRadius: 'var(--radius-pill)', background: 'var(--surface-muted)' }}>
        {items.map((item) => (
          <button key={item.value} type="button" role="tab" aria-selected={value === item.value} aria-controls={`${uid}-panel`} tabIndex={value === item.value ? 0 : -1} className={kit.bare} onClick={() => choose(item.value)} style={{ position: 'relative', display: 'grid', justifyItems: 'center', padding: 'var(--space-2)', minHeight: 'var(--touch-target)', color: value === item.value ? 'var(--accent-strong)' : 'var(--text-muted)' }}>
            {value === item.value && <motion.span layoutId={`${uid}-pill`} transition={transitions.layout} style={{ position: 'absolute', inset: 0, borderRadius: 'var(--radius-pill)', background: 'var(--surface)', boxShadow: 'var(--shadow-resting)' }} />}
            <motion.span aria-hidden="true" animate={{ y: value === item.value ? -1 : 0, scale: value === item.value ? 1.1 : 1 }} transition={transitions.press} style={{ position: 'relative' }}>{item.icon}</motion.span>
            <span className={kit.small} style={{ position: 'relative' }}>{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
